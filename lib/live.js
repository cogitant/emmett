const path = require('node:path');
const { BrowserWindow, screen, powerMonitor } = require('electron');

// Shows a moving background behind the desktop icons, on every screen.
function createLive({ platform, native }) {
  let look = null;
  let windows = [];
  let checking;
  let locked = false;
  powerMonitor.on('lock-screen', () => { locked = true; });
  powerMonitor.on('unlock-screen', () => { locked = false; });

  async function open() {
    const wanted = look;
    for (const display of screen.getAllDisplays()) {
      const win = new BrowserWindow({
        ...display.bounds, show: false, frame: false, focusable: false, skipTaskbar: true, resizable: false, hasShadow: false,
        thickFrame: false, // Otherwise Windows keeps an invisible 8 pixel frame that shows the old picture at the edges.
        enableLargerThanScreen: true,
        // macOS and Linux have a window type for this; Windows needs the helper below.
        ...(platform === 'win32' ? {} : { type: 'desktop' }),
        webPreferences: { backgroundThrottling: false },
      });
      windows.push(win);
      win.setIgnoreMouseEvents(true);
      await win.loadFile(path.join(__dirname, '..', 'ui', 'live.html'), { hash: encodeURIComponent(JSON.stringify(wanted)) });
      if (win.isDestroyed() || look !== wanted) return;
      if (platform === 'win32') {
        const area = screen.dipToScreenRect(win, display.bounds);
        const handle = win.getNativeWindowHandle().readBigUInt64LE().toString();
        await native('behind', handle, area.x, area.y, area.width, area.height);
      }
      win.showInactive();
      win.on('closed', () => {
        // Restarting Explorer takes the background with it, so it is put back.
        if (!windows.includes(win)) return;
        close();
        setTimeout(() => { if (look === wanted) open().catch(console.error); }, 5000);
      });
    }
    checking = setInterval(async () => {
      // Rests on battery, on the lock screen and behind full-screen games or films.
      let covered = false;
      if (platform === 'win32') covered = (await native('windows').catch(() => [])).some((w) => w.active && w.fullscreen);
      const run = !locked && !covered && !powerMonitor.isOnBatteryPower();
      for (const win of windows) if (!win.isDestroyed()) win.webContents.executeJavaScript(`setRunning(${run})`).catch(() => {});
    }, 5000);
  }
  function close() {
    clearInterval(checking);
    const old = windows;
    windows = [];
    for (const win of old) if (!win.isDestroyed()) win.destroy();
  }
  const restart = () => { if (look) { close(); open().catch(console.error); } };
  for (const event of ['display-added', 'display-removed']) screen.on(event, restart);

  return {
    async start(design) {
      close();
      look = design;
      try { await open(); } catch (error) { look = null; close(); throw error; }
    },
    stop() { look = null; close(); },
    on: () => look !== null,
    windows: () => windows,
  };
}

module.exports = { createLive };

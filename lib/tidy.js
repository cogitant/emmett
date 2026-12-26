const AWAY_SECONDS = 60;

// Minimizes or closes windows you have not used for a while.
// options() = { minutes, action: 'minimize' | 'close', keep: [app names] }
function createTidy({ screen, idleSeconds, options, ownPid }) {
  const unused = new Map(); // window id -> seconds without use
  const handled = new Set(); // asked once; asked again only after the user returns to the window
  const log = [];
  const norm = (name) => String(name ?? '').toLowerCase().replace(/\.(exe|app)$/, '').trim();

  async function tick(seconds) {
    // Time away from the computer does not count, so nothing disappears while you are at lunch.
    if (idleSeconds() >= AWAY_SECONDS) return;
    const { minutes, action, keep } = options();
    const kept = new Set(keep.map(norm));
    const windows = await screen.list();
    const open = new Set(windows.map((win) => win.id));
    for (const id of unused.keys()) if (!open.has(id)) { unused.delete(id); handled.delete(id); }

    for (const win of windows) {
      if (win.active) { unused.set(win.id, 0); handled.delete(win.id); continue; }
      const time = unused.has(win.id) ? unused.get(win.id) + seconds : 0;
      unused.set(win.id, time);
      const close = action === 'close';
      if (time < minutes * 60 || handled.has(win.id) || win.pid === ownPid || kept.has(norm(win.app)) || win.fullscreen || (win.minimized && !close)) continue;
      handled.add(win.id);
      try {
        if (await screen.act(win, close) === false) continue;
        log.unshift({ app: win.app, title: win.title, action, at: Date.now() });
        log.length = Math.min(log.length, 20);
      } catch { /* The window may have closed by itself. */ }
    }
  }

  return { tick, log: () => log, reset() { unused.clear(); handled.clear(); } };
}

module.exports = { createTidy };

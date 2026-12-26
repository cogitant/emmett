const { app, BrowserWindow, ipcMain, dialog, shell, powerSaveBlocker, powerMonitor, Notification, Tray, Menu, nativeImage, clipboard, globalShortcut, net, screen: displays } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const run = require('./lib/run');
const { createCleaner } = require('./lib/cleaner');
const { detectSettings, describe, outline } = require('./lib/settings');
const { createProfiles } = require('./lib/profiles');
const { createStartup } = require('./lib/startup');
const { createWallpaper } = require('./lib/wallpaper');
const { createPrefs } = require('./lib/prefs');
const createSignin = require('./lib/signin');
const jsonStore = require('./lib/store');
const createNative = require('./lib/native');
const { createScreen } = require('./lib/screen');
const { createTidy } = require('./lib/tidy');
const { createActions } = require('./lib/actions');
const { createLive } = require('./lib/live');
const createWords = require('./lib/words');
const findBigFiles = require('./lib/bigfiles');
const { createApps } = require('./lib/apps');
const { createMarket } = require('./lib/market');
const { createCheckup } = require('./lib/checkup');
const share = require('./lib/share');

const { platform, env } = process;
const home = os.homedir();
const STARTUP_SCREENS = {
  win32: 'ms-settings:startupapps',
  darwin: 'x-apple.systempreferences:com.apple.LoginItems-Settings.extension',
};
let win;
let quitting = false;
let staysOpen = () => false; // True when closing the window should leave Emmett running.

let blocker = null;
const awake = {
  read: async () => (blocker === null ? 'off' : 'on'),
  async write(raw) {
    if (raw === 'on' && blocker === null) blocker = powerSaveBlocker.start('prevent-display-sleep');
    if (raw === 'off' && blocker !== null) { powerSaveBlocker.stop(blocker); blocker = null; }
  },
};

const stored = (name) => jsonStore(path.join(app.getPath('userData'), name));

async function machine() {
  const disk = await fs.promises.statfs(home);
  return {
    system: { win32: 'Windows', darwin: 'macOS' }[platform] ?? 'Linux',
    name: os.hostname(),
    processor: os.cpus()[0]?.model.trim() ?? 'Unknown',
    threads: os.availableParallelism(),
    memoryTotal: os.totalmem(),
    // macOS counts reusable cache as used, so its number would cause false alarms.
    memoryFree: platform === 'darwin' ? null : os.freemem(),
    diskTotal: disk.blocks * disk.bsize,
    diskFree: disk.bavail * disk.bsize,
    onBattery: powerMonitor.isOnBatteryPower(),
  };
}

// Processor use since the last time this was asked.
let lastTimes;
function load() {
  const times = os.cpus().map(({ times }) => times).reduce((sum, t) => {
    const all = t.user + t.nice + t.sys + t.idle + t.irq;
    return { all: sum.all + all, idle: sum.idle + t.idle };
  }, { all: 0, idle: 0 });
  const before = lastTimes ?? { all: 0, idle: 0 };
  lastTimes = times;
  const all = times.all - before.all;
  return { processor: all ? 1 - (times.idle - before.idle) / all : 0, memoryFree: platform === 'darwin' ? null : os.freemem() };
}

const size = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`);

// Emmett was called Axolio before version 0.6, and Poise before that. Copies the old settings once and leaves the originals alone.
function bringOldSettings() {
  const here = app.getPath('userData');
  const old = ['Axolio', 'Poise'].map((name) => path.join(app.getPath('appData'), name)).find((dir) => fs.existsSync(path.join(dir, 'prefs.json')));
  if (here !== path.join(app.getPath('appData'), 'Emmett') || fs.existsSync(path.join(here, 'prefs.json')) || !old) return;
  fs.mkdirSync(here, { recursive: true });
  for (const name of fs.readdirSync(old).filter((file) => file.endsWith('.json'))) {
    try { fs.copyFileSync(path.join(old, name), path.join(here, name), fs.constants.COPYFILE_EXCL); } catch (error) { console.error(error.message); }
  }
}

async function start() {
  bringOldSettings();
  const protectedDirs = ['documents', 'downloads', 'desktop', 'pictures', 'music', 'videos'].map((name) => app.getPath(name));
  const native = platform === 'win32' ? createNative() : null;
  const cleaner = createCleaner({ platform, home, env, tmp: os.tmpdir(), protectedDirs, run });
  const settings = await detectSettings({ platform, release: os.release(), run, awake, native });
  const profiles = createProfiles({ settings, ...stored('profile-state.json'), modes: stored('modes.json') });
  const startup = createStartup({ platform, home, env, run });
  const prefs = createPrefs(stored('prefs.json'));
  const wallpaper = createWallpaper({ platform, run, ...stored('wallpaper.json') });
  const signin = createSignin({ app, platform, home, env });
  const screen = createScreen({ platform, env, run, native });
  const { t, all: allWords } = createWords({ language: () => prefs.all().language, system: app.getLocale() });
  const openPath = async (file) => { const problem = await shell.openPath(file); if (problem) throw new Error(problem); };
  const actions = createActions({
    platform, run, native, open: (url) => shell.openExternal(url), clearClipboard: () => clipboard.clear(), folder: (name) => openPath(app.getPath(name)),
    async reports() {
      const file = path.join(app.getPath('temp'), 'emmett-battery-report.html');
      await run('powercfg', ['/batteryreport', '/output', file]);
      await openPath(file);
    },
  });
  const live = createLive({ platform, native });
  let tray;
  staysOpen = () => prefs.all().background || live.on();
  const restartApp = () => { app.relaunch(); app.quit(); };
  const openMain = () => { if (win && !win.isDestroyed()) { win.show(); win.focus(); } else openWindow(false); };
  const drawTray = () => {
    if (!staysOpen()) { tray?.destroy(); tray = null; return; }
    if (!tray) {
      tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png')).resize({ width: 16, height: 16, quality: 'best' }));
      tray.setToolTip('Emmett');
      tray.on('click', openMain);
    }
    tray.setContextMenu(Menu.buildFromTemplate([{ label: t('Open Emmett'), click: openMain }, { label: t('Restart Emmett'), click: restartApp }, { label: t('Quit'), click: () => app.quit() }]));
  };
  const tidy = createTidy({
    screen, ownPid: process.pid, idleSeconds: () => powerMonitor.getSystemIdleTime(),
    options: () => { const p = prefs.all(); return { minutes: p.tidyMinutes, action: p.tidyAction, keep: p.tidyKeep }; },
  });
  await profiles.resume();
  let lastScan = [];

  ipcMain.handle('machine', machine);
  ipcMain.handle('profiles', () => profiles.list());
  ipcMain.handle('activate', (_, id) => profiles.activate(id));
  ipcMain.handle('restore', () => profiles.restore());
  // One unreadable setting must not hide the others.
  ipcMain.handle('settings', async (_, groups) => (await Promise.allSettled(
    settings.filter((setting) => !groups || groups.includes(setting.group)).map(describe),
  )).flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])));
  ipcMain.handle('outline', () => settings.map(outline));
  ipcMain.handle('set', (_, id, choice) => profiles.set(id, choice));
  ipcMain.handle('startup', async () => ({ apps: startup && await startup.list(), hasScreen: platform in STARTUP_SCREENS }));
  ipcMain.handle('startup-set', (_, id, enabled) => startup.set(id, enabled === true));
  ipcMain.handle('startup-screen', () => shell.openExternal(STARTUP_SCREENS[platform]));
  ipcMain.handle('scan', async () => (lastScan = await cleaner.scan()));
  ipcMain.handle('clean', async (_, ids) => {
    // The question is asked here, not in the page, so nothing can be deleted without it.
    const chosen = lastScan.filter((item) => ids.includes(item.id));
    if (!chosen.length) return null;
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      message: t('Permanently delete about {0}?', size(chosen.reduce((sum, item) => sum + item.bytes, 0))),
      detail: `${chosen.map((item) => `• ${t(item.label)} (${size(item.bytes)})`).join('\n')}\n\n${t('This cannot be undone.')}`,
      buttons: [t('Cancel'), t('Delete')], defaultId: 0, cancelId: 0, noLink: true,
    });
    return response === 1 ? cleaner.clean(chosen.map((item) => item.id)) : null;
  });

  ipcMain.handle('mode-save', (_, mode) => profiles.saveMode(mode));
  ipcMain.handle('mode-remove', (_, id) => profiles.removeMode(id));
  // Answered at once because the page needs its theme before it is first drawn.
  ipcMain.on('prefs', (event) => { event.returnValue = { prefs: prefs.all(), language: allWords() }; });
  ipcMain.handle('pref', (_, key, value) => {
    prefs.set(key, value);
    if (key.startsWith('tidy') || key === 'parts') tidy.reset();
    if (key === 'background' || key === 'language') drawTray();
    if (key === 'language') win.reload();
    if (key.startsWith('breaks')) restedAt = Date.now();
    if (key === 'parts' || key === 'shortcuts') listenForKeys();
    closeLauncher();
  });
  ipcMain.handle('prefs-reset', () => { prefs.reset(); live.stop(); drawTray(); listenForKeys(); closeLauncher(); win.reload(); });
  ipcMain.handle('load', load);
  ipcMain.handle('titlebar', (event, symbolColor) => {
    if (!/^#[0-9a-f]{6}$/.test(symbolColor)) throw new Error('Not a colour');
    if (platform !== 'darwin' && event.sender === win.webContents) win.setTitleBarOverlay({ color: '#00000000', symbolColor, height: BAR });
  });

  const others = async () => (await screen.list()).filter((w) => w.pid !== process.pid);
  ipcMain.handle('tidy', async () => {
    if (!await screen.supported()) return { supported: false };
    return { supported: true, log: tidy.log(), apps: [...new Set((await others()).map((w) => w.app).filter(Boolean))].sort() };
  });
  ipcMain.handle('tidy-now', async () => {
    const targets = (await others()).filter((w) => !w.minimized);
    for (const w of targets) await screen.act(w, false);
    return targets.length;
  });
  ipcMain.handle('memory', async () => {
    const [apps, windows] = await Promise.all([screen.memory(), others().catch(() => [])]);
    const open = new Set(windows.map((w) => w.app));
    return apps.map((item) => ({ ...item, closable: open.has(item.app) }));
  });
  ipcMain.handle('app-close', async (_, name) => {
    for (const w of (await others()).filter((w) => w.app === name)) await screen.act(w, true);
  });
  const watch = async () => {
    const { tidyOn, parts } = prefs.all();
    try { if (tidyOn && parts.includes('tidy') && await screen.supported()) await tidy.tick(5); } catch (error) { console.error(error); }
    setTimeout(watch, 5000);
  };
  watch();

  ipcMain.handle('live', async (_, look) => {
    if (look === null) live.stop();
    prefs.set('live', look);
    try { if (look) await live.start(look); } catch (error) { prefs.set('live', null); throw error; } finally { drawTray(); }
  });

  // Launcher and keyboard shortcuts.
  const apps = createApps({ platform, home, run, native, fileIcon: async (file) => (await app.getFileIcon(file, { size: 'normal' })).toDataURL() });
  const uses = stored('launches.json');
  let launcher;
  const closeLauncher = () => { if (launcher && !launcher.isDestroyed()) launcher.destroy(); launcher = null; };
  function toggleLauncher() {
    if (launcher && !launcher.isDestroyed()) { closeLauncher(); return; }
    const { workArea } = displays.getDisplayNearestPoint(displays.getCursorScreenPoint());
    const [width, height] = [640, 460];
    launcher = new BrowserWindow({
      x: Math.round(workArea.x + (workArea.width - width) / 2), y: Math.round(workArea.y + (workArea.height - height) / 3), width, height,
      show: false, frame: false, resizable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Emmett', backgroundColor: '#17191c',
      webPreferences: { preload: path.join(__dirname, 'preload.js') },
    });
    guard(launcher);
    const mine = launcher;
    mine.once('ready-to-show', () => { mine.show(); mine.focus(); });
    mine.on('blur', () => { if (launcher === mine) closeLauncher(); });
    mine.loadFile(path.join(__dirname, 'ui', 'launcher.html'));
  }
  // Everything a shortcut or the launcher can start.
  async function open(target, confirmed = false) {
    const [, kind, id] = target.match(/^(view|mode|action|app|favourite):(.+)$/s) ?? [, target];
    if (kind === 'launcher') { toggleLauncher(); return; }
    if (kind === 'view') { openMain(); win.webContents.send('go', id); } else if (kind === 'app') await apps.open(id);
    else if (kind === 'favourite') await openFavourite(Number(id));
    else if (kind === 'action') {
      if (!confirmed && actions.list().find((action) => action.id === id)?.confirm) throw new Error('Needs a second press');
      await actions.run(id);
    } else if (kind === 'mode') {
      const mode = profiles.list().find((item) => item.id === id);
      if (!mode) throw new Error('Unknown profile');
      await (mode.active ? profiles.restore() : profiles.activate(id));
      if (Notification.isSupported()) new Notification({ title: 'Emmett', body: t(mode.active ? 'Your old settings are back.' : '{0} is on.', t(mode.name)) }).show();
      if (win && !win.isDestroyed()) win.webContents.send('changed');
    }
    const counts = uses.load() ?? {};
    uses.save({ ...counts, [target]: (counts[target] ?? 0) + 1 });
  }
  let taken = [];
  function listenForKeys() {
    globalShortcut.unregisterAll();
    const { shortcuts, parts } = prefs.all();
    if (!parts.includes('launcher')) { taken = []; return; }
    taken = shortcuts.filter(({ keys, target }) => {
      try { return !globalShortcut.register(keys, () => open(target).catch(console.error)); } catch { return true; }
    }).map(({ keys }) => keys);
  }
  app.on('will-quit', () => globalShortcut.unregisterAll());
  ipcMain.handle('launch-items', async () => {
    const counts = uses.load() ?? {};
    const items = [
      ...(await apps.list().catch(() => [])).map(({ id, name }) => ({ target: `app:${id}`, name, kind: 'App' })),
      ...getFavourites().map(({ name }, i) => ({ target: `favourite:${i}`, name, kind: 'Favourites' })),
      ...profiles.list().map(({ id, name, active }) => ({ target: `mode:${id}`, name, kind: 'Mode', fixed: true, active })),
      ...actions.list().map(({ id, label, confirm }) => ({ target: `action:${id}`, name: label, kind: 'Action', fixed: true, confirm })),
    ];
    return items.map((item) => ({ ...item, uses: counts[item.target] ?? 0 }));
  });
  ipcMain.handle('launch', async (event, target, confirmed) => {
    if (event.sender !== win?.webContents) closeLauncher();
    await open(String(target), confirmed === true);
  });
  ipcMain.handle('launch-icon', (_, id) => apps.icon(id));
  ipcMain.handle('launch-close', closeLauncher);
  ipcMain.handle('keys-taken', () => taken);

  // Sharing. `incoming` stays here, so the page can only apply what was checked.
  const beforeImport = stored('before-import.json');
  const incoming = new Map();
  const offer = (id, content) => { incoming.set(id, content); return { id, content }; };
  const packed = ({ pick, name, by }) => share.pack({ prefs: prefs.all(), modes: profiles.list(), pick: pick.map(String), name, by });
  const fileName = (name) => `${String(name).normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).toLowerCase() || 'my-setup'}.emmett`;
  ipcMain.handle('share-save', async (_, choice) => {
    const { filePath } = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), fileName(choice.name)), filters: [{ name: 'Emmett', extensions: ['emmett'] }] });
    if (!filePath) return false;
    await fs.promises.writeFile(filePath, packed(choice));
    return true;
  });
  ipcMain.handle('share-open', async () => {
    const { filePaths } = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Emmett', extensions: ['emmett'] }] });
    if (!filePaths.length) return null;
    if ((await fs.promises.stat(filePaths[0])).size > 500000) throw new Error('Not an Emmett file');
    return offer('file', share.read(await fs.promises.readFile(filePaths[0], 'utf8')));
  });
  ipcMain.handle('share-apply', (_, id, chosen) => {
    const content = incoming.get(id);
    if (!content) throw new Error('Nothing to apply');
    beforeImport.save({ prefs: prefs.all(), modes: profiles.backup() });
    for (const [key, value] of Object.entries(share.merge(prefs.all(), content, chosen))) prefs.set(key, value);
    const have = profiles.list();
    // A mode whose settings do not exist on this computer cannot be used, so it is left out.
    if (chosen.includes('modes')) for (const mode of content.modes ?? []) if (!have.some(({ name }) => name === mode.name)) try { profiles.saveMode(mode); } catch { /* Not for this computer. */ }
    tidy.reset(); listenForKeys(); closeLauncher(); win.reload();
  });
  ipcMain.handle('share-can-undo', () => beforeImport.load()?.prefs !== undefined);
  ipcMain.handle('share-undo', () => {
    const saved = beforeImport.load();
    if (!saved?.prefs) return;
    // The moving background and language are not part of sharing, so they stay as they are now.
    for (const [key, value] of Object.entries(saved.prefs)) if (!['live', 'language', 'market', 'background', 'online', 'agreed', 'proMenu'].includes(key)) try { prefs.set(key, value); } catch { /* From an older version. */ }
    profiles.putBack(saved.modes);
    beforeImport.save({});
    tidy.reset(); listenForKeys(); closeLauncher(); win.reload();
  });
  const market = createMarket({ dir: path.join(__dirname, 'market'), fetch: (...args) => net.fetch(...args) });
  // The project's own repository, once there is one; people can choose another in the app.
  const marketRepo = () => prefs.all().market || require('./package.json').market;
  ipcMain.handle('market', async () => {
    const repo = marketRepo();
    let problem = false;
    const offline = Boolean(repo) && prefs.all().online !== true;
    const community = repo && !offline ? await market.community(repo).catch((error) => { console.error(error.message); problem = true; return []; }) : [];
    return { repo, problem, offline, items: [...community, ...await market.included()].map(({ id, source, content }) => ({ source, ...offer(id, content) })) };
  });
  ipcMain.handle('market-publish', async (_, choice) => {
    const repo = marketRepo();
    if (!repo) throw new Error('No community address');
    // The file goes to the clipboard, never into the address, and the user sends it on GitHub themselves.
    clipboard.writeText(packed(choice));
    await shell.openExternal(`https://github.com/${repo}/new/HEAD/market?filename=${encodeURIComponent(fileName(choice.name))}`);
  });

  const checkup = createCheckup({ platform, run, cleaner, startup, settings, describe, memory: () => screen.memory(), undo: stored('checkup-undo.json'),
    diskOf: async () => { const pc = await machine(); return [{ name: '/', free: pc.diskFree, total: pc.diskTotal }]; } });
  const SCREENS = { devices: 'devmgmt.msc', services: 'services.msc', reliability: 'perfmon', update: 'ms-settings:windowsupdate', security: 'windowsdefender:' };
  ipcMain.handle('checkup', () => checkup.scan({ online: prefs.all().online === true }));
  ipcMain.handle('checkup-fix', (_, ids, pause) => checkup.fix(ids, pause));
  ipcMain.handle('checkup-can-undo', () => checkup.canUndo());
  ipcMain.handle('checkup-undo', () => checkup.restore());
  ipcMain.handle('checkup-open', async (_, name) => {
    if (!Object.hasOwn(SCREENS, name)) throw new Error('Unknown screen');
    if (SCREENS[name].includes(':')) await shell.openExternal(SCREENS[name]);
    else await run.start('cmd.exe', ['/c', 'start', '', SCREENS[name], ...(name === 'reliability' ? ['/rel'] : [])]);
  });

  // Help, policies and the user's own data.
  const legal = path.join(__dirname, 'legal');
  const business = require('./legal/business.json');
  const MISSING = '[not filled in yet]';
  ipcMain.handle('restart', () => restartApp());
  ipcMain.handle('quit', () => app.quit());
  ipcMain.handle('business', () => ({ details: business, version: app.getVersion() }));
  ipcMain.handle('policy', async (_, id) => {
    if (!['privacy', 'terms', 'refunds', 'cookies', 'licences'].includes(id)) throw new Error('Unknown policy');
    const text = await fs.promises.readFile(path.join(legal, `${id}.md`), 'utf8');
    const filled = text.replace(/\{\{(\w+)\}\}/g, (_match, key) => business[key] || MISSING);
    return { text: filled, missing: filled.includes(MISSING) };
  });
  const projectRepo = require('./package.json').market;
  const feedbackWay = projectRepo ? 'github' : business.email ? 'email' : 'file';
  // Only what helps to find a fault: no computer name, no user name.
  ipcMain.handle('feedback-way', () => ({ way: feedbackWay, facts: [`Emmett ${app.getVersion()}`, `${{ win32: 'Windows', darwin: 'macOS' }[platform] ?? 'Linux'} ${os.release()}`] }));
  ipcMain.handle('feedback-send', async (_, text) => {
    if (typeof text !== 'string' || text.length > 6000) throw new Error('Too long');
    if (feedbackWay === 'file') {
      const { filePath } = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'emmett-feedback.txt') });
      if (filePath) await fs.promises.writeFile(filePath, text);
      return Boolean(filePath);
    }
    clipboard.writeText(text);
    await shell.openExternal(feedbackWay === 'github' ? `https://github.com/${projectRepo}/issues/new` : `mailto:${business.email}?subject=Emmett`);
    return true;
  });
  const userData = app.getPath('userData');
  const dataFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((file) => file.endsWith('.json')).map((file) => path.join(dir, file)) : []);
  ipcMain.handle('data-save', async () => {
    const { filePath } = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'emmett-data.json') });
    if (!filePath) return false;
    const all = Object.fromEntries(dataFiles(userData).map((file) => [path.basename(file, '.json'), JSON.parse(fs.readFileSync(file, 'utf8'))]));
    await fs.promises.writeFile(filePath, JSON.stringify(all, null, 2));
    return true;
  });
  ipcMain.handle('data-delete', async () => {
    // An active mode holds the computer's earlier settings, so they go back first.
    if (profiles.list().some((mode) => mode.active) && (await profiles.restore()).length) return false;
    live.stop();
    // Older versions left copies, which would otherwise be brought back at the next start.
    const older = userData === path.join(app.getPath('appData'), 'Emmett') ? ['Axolio', 'Poise'].map((name) => path.join(app.getPath('appData'), name)) : [];
    await win.webContents.session.clearStorageData();
    await win.webContents.session.clearCache();
    for (const file of [userData, ...older].flatMap(dataFiles)) fs.rmSync(file);
    // Leaves at once, because closing the window normally would save its size again.
    app.relaunch();
    app.exit();
    return true;
  });

  // Small saved lists for the library parts.
  const LISTS = ['todo', 'clock', 'colours'];
  const listStore = (name) => { if (!LISTS.includes(name)) throw new Error('Unknown list'); return stored(`${name}.json`); };
  ipcMain.handle('list', (_, name) => listStore(name).load() ?? []);
  ipcMain.handle('list-save', (_, name, value) => {
    if (!Array.isArray(value) || JSON.stringify(value).length > 1e6) throw new Error('Not a list');
    listStore(name).save(value);
  });
  ipcMain.handle('copy', (_, text) => clipboard.writeText(String(text).slice(0, 1e6)));

  // Favourites open by position, so the page can never ask for any other file.
  const favourites = stored('favourites.json');
  const getFavourites = () => favourites.load() ?? [];
  ipcMain.handle('favourites', getFavourites);
  ipcMain.handle('favourite-add', async (_, kind, address) => {
    let added;
    if (kind === 'site') {
      const url = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`);
      added = [{ name: url.hostname.replace(/^www\./, ''), site: url.href }];
    } else {
      const { filePaths } = await dialog.showOpenDialog(win, { properties: [kind === 'folder' ? 'openDirectory' : 'openFile', 'dontAddToRecent'] });
      added = filePaths.map((file) => ({ name: path.basename(file).replace(/\.(exe|lnk|app|desktop)$/i, ''), file }));
    }
    favourites.save([...getFavourites(), ...added].slice(0, 100));
  });
  ipcMain.handle('favourite-remove', (_, index) => favourites.save(getFavourites().filter((_, i) => i !== index)));
  async function openFavourite(index) {
    const item = getFavourites()[index];
    if (!item) throw new Error('Unknown favourite');
    if (item.site) await shell.openExternal(item.site); else await openPath(item.file);
  }
  ipcMain.handle('favourite-open', (_, index) => openFavourite(index));

  let bigFiles = [];
  const knownFile = (file) => { if (!bigFiles.some((item) => item.path === file)) throw new Error('Unknown file'); return file; };
  ipcMain.handle('bigfiles', async () => { const result = await findBigFiles(home); bigFiles = result.files; return result; });
  ipcMain.handle('bigfile-show', (_, file) => shell.showItemInFolder(knownFile(file)));
  ipcMain.handle('bigfile-trash', (_, file) => shell.trashItem(knownFile(file)));

  ipcMain.handle('report', async () => {
    const pc = await machine();
    const gpu = await app.getGPUInfo('complete').catch(() => null);
    return [
      ['Computer', pc.name], ['System', `${pc.system} ${os.release()}`], ['Processor', pc.processor], ['Threads', String(pc.threads)],
      ['Memory', size(pc.memoryTotal)], ['Storage', `${size(pc.diskFree)} / ${size(pc.diskTotal)}`],
      ['Graphics', gpu?.gpuDevice?.map((g) => g.deviceString).filter(Boolean).join(', ') || gpu?.auxAttributes?.glRenderer || 'Unknown'],
      ['Screens', displays.getAllDisplays().map((d) => `${Math.round(d.size.width * d.scaleFactor)} × ${Math.round(d.size.height * d.scaleFactor)}, ${Math.round(d.displayFrequency)} Hz`).join('; ')],
      ['Running for', `${Math.floor(os.uptime() / 3600)} h ${Math.floor(os.uptime() / 60) % 60} min`],
      ['Emmett', `${app.getVersion()} (Electron ${process.versions.electron})`],
    ];
  });

  let restedAt = Date.now();
  setInterval(() => {
    const { breaksOn, breaksMinutes, parts } = prefs.all();
    // Being away counts as a break.
    if (!breaksOn || !parts.includes('breaks') || powerMonitor.getSystemIdleTime() > 120) { restedAt = Date.now(); return; }
    if (Date.now() - restedAt < breaksMinutes * 60000) return;
    restedAt = Date.now();
    const text = t('Look at something far away for 20 seconds.');
    if (Notification.isSupported()) new Notification({ title: t('Time to rest your eyes'), body: text }).show();
    if (win && !win.isDestroyed()) win.webContents.send('break', text);
  }, 10000);

  ipcMain.handle('actions', () => actions.list());
  ipcMain.handle('action', (_, id) => actions.run(id));
  ipcMain.handle('extension', async () => {
    await openPath(path.join(app.isPackaged ? process.resourcesPath : __dirname, 'browser-extension'));
  });

  const notes = stored('notes.json');
  ipcMain.handle('notes', () => notes.load() ?? '');
  ipcMain.handle('notes-save', (_, text) => {
    if (typeof text !== 'string' || text.length > 1e6) throw new Error('Too long');
    notes.save(text);
  });

  // Kept here because timers inside a hidden window can run late.
  let alarm;
  ipcMain.handle('alarm', (_, ms, message) => {
    clearTimeout(alarm);
    if (ms === null) return;
    if (!(ms > 0 && ms <= 4 * 60 * 60 * 1000)) throw new Error('Bad time');
    alarm = setTimeout(() => {
      if (Notification.isSupported()) new Notification({ title: 'Emmett', body: String(message).slice(0, 200) }).show();
      if (win && !win.isDestroyed()) win.webContents.send('alarm');
    }, ms);
  });
  ipcMain.handle('signin', () => signin.get());
  ipcMain.handle('signin-set', (_, on) => signin.set(on === true));
  ipcMain.handle('wallpaper', () => wallpaper.get());
  ipcMain.handle('wallpaper-undo', () => wallpaper.undo());
  ipcMain.handle('wallpaper-choose', async () => {
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: t('Choose a background'), defaultPath: app.getPath('pictures'), properties: ['openFile'],
      filters: [{ name: t('Pictures'), extensions: ['jpg', 'jpeg', 'png', 'bmp'] }],
    });
    if (!filePaths.length) return false;
    await wallpaper.set(filePaths[0]);
    return true;
  });
  ipcMain.handle('wallpaper-draw', async (_, name, data) => {
    const png = Buffer.from(data);
    if (!/^[a-z]{1,20}$/.test(name) || png.length > 100e6 || png.toString('latin1', 1, 4) !== 'PNG') throw new Error('Not a picture');
    // Kept in Pictures so the background still works if Emmett is removed.
    const file = path.join(app.getPath('pictures'), 'Emmett', `emmett-${name}.png`);
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    await fs.promises.writeFile(file, png);
    await wallpaper.set(file);
  });

  listenForKeys();
  openWindow(prefs.all().startMinimized);
  app.on('activate', openMain);
  app.on('second-instance', openMain);
  const saved = prefs.all().live;
  if (saved) live.start(saved).catch(console.error).finally(drawTray);
  drawTray();

  const { startMode } = prefs.all();
  const modes = profiles.list();
  if (modes.some((mode) => mode.id === startMode) && !modes.some((mode) => mode.active)) await profiles.activate(startMode);
}

const BAR = 48; // Height of the title bar; also set in style.css.

// A window only ever shows Emmett's own page.
function guard(window) {
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

function openWindow(minimized) {
  const size = stored('window.json');
  const { width = 1100, height = 760, maximized = false } = size.load() ?? {};
  win = new BrowserWindow({
    width, height, show: false, minWidth: 760, minHeight: 520, title: 'Emmett',
    // Emmett draws its own title bar; the system adds only its window buttons, on top of the theme.
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#888888', height: BAR },
    autoHideMenuBar: true, icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.once('ready-to-show', () => {
    if (minimized) win.minimize();
    else if (maximized) win.maximize();
    else win.show();
  });
  win.on('close', (event) => {
    if (staysOpen() && !quitting) { event.preventDefault(); win.hide(); }
    const { width, height } = win.getNormalBounds();
    size.save({ width, height, maximized: win.isMaximized() });
  });
  guard(win);
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
}

if (app.requestSingleInstanceLock()) {
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => { if (platform !== 'darwin') app.quit(); });
  app.whenReady().then(start).catch((error) => {
    dialog.showErrorBox('Emmett could not start', error.message);
    app.quit();
  });
} else {
  app.quit();
}

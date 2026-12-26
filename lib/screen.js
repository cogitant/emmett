const fs = require('node:fs/promises');
const path = require('node:path');

// What Emmett can see and do with other apps' windows on each system.
// list() gives { id, pid, app, title, active, minimized, fullscreen }.
function createScreen({ platform, env, run, native }) {
  const ps = async () => {
    const totals = new Map();
    for (const [, kb, name] of (await run('ps', ['-axo', 'rss=,comm='])).matchAll(/^\s*(\d+)\s+(.+)$/gm)) {
      const app = path.basename(name.trim());
      totals.set(app, (totals.get(app) ?? 0) + kb * 1024);
    }
    return [...totals].map(([app, bytes]) => ({ app, bytes })).sort((a, b) => b.bytes - a.bytes).slice(0, 10);
  };

  if (platform === 'win32') {
    return {
      supported: async () => true,
      list: () => native('windows'),
      act: (win, close) => native('act', win.id, win.pid, close),
      memory: () => native('memory'),
    };
  }
  if (platform === 'darwin') {
    const script = (code, ...args) => run('osascript', ['-l', 'JavaScript', '-e', code, ...args]);
    // macOS works with whole apps here: hiding or quitting all of an app's windows together.
    return {
      supported: async () => true,
      list: async () => JSON.parse(await script(`JSON.stringify(Application('System Events').processes.whose({ backgroundOnly: false })().map((p) => ({
        id: String(p.unixId()), pid: p.unixId(), app: p.name(), title: p.name(), active: p.frontmost(), minimized: !p.visible(), fullscreen: false })))`)),
      act: (win, close) => script(close
        ? 'function run([name]) { Application(name).quit(); }'
        : 'function run([name]) { Application("System Events").processes.byName(name).visible = false; }', win.app),
      memory: ps,
    };
  }
  return {
    // Wayland does not let apps see each other's windows.
    supported: async () => env.XDG_SESSION_TYPE !== 'wayland' && run('wmctrl', ['-m']).then(() => true, () => false),
    async list() {
      const [text, front] = await Promise.all([run('wmctrl', ['-lp']), run('xprop', ['-root', '_NET_ACTIVE_WINDOW']).catch(() => '')]);
      const active = parseInt(front.match(/0x[0-9a-f]+/i)?.[0] ?? '0', 16);
      return Promise.all([...text.matchAll(/^(0x[0-9a-f]+)\s+(-?\d+)\s+(\d+)\s+\S+\s+(.*)$/gm)]
        .filter(([, , desktop]) => desktop !== '-1')
        .map(async ([, id, , pid, title]) => ({
          id, pid: Number(pid), title, active: parseInt(id, 16) === active, minimized: false, fullscreen: false,
          app: (await fs.readFile(`/proc/${pid}/comm`, 'utf8').catch(() => title)).trim(),
        })));
    },
    act: (win, close) => run('wmctrl', close ? ['-ic', win.id] : ['-ir', win.id, '-b', 'add,hidden']),
    memory: ps,
  };
}

module.exports = { createScreen };

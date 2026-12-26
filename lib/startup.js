const fs = require('node:fs/promises');
const path = require('node:path');

const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const APPROVED = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run';

async function registryValues(run, key) {
  const text = await run('reg', ['query', key]).catch(() => '');
  return new Map([...text.matchAll(/^ {4}(.+?) {4}REG_\w+ {4}(.*?)\r?$/gm)].map((m) => [m[1], m[2]]));
}

// Startup apps can be paused, never removed. Returns null where only the system's own screen can do it.
function createStartup({ platform, home, env, run }) {
  if (platform === 'win32') {
    const list = async () => {
      const [apps, approved] = await Promise.all([registryValues(run, RUN), registryValues(run, APPROVED)]);
      // shortcut: names reg.exe prints with unreadable characters are hidden, since writing them back would miss; use a native registry module if users need them.
      return [...apps.keys()].filter((name) => !name.includes('\uFFFD') && name !== '(Default)').map((name) => ({
        id: name, label: name,
        // Same marker Task Manager uses: an odd first byte means disabled.
        enabled: parseInt((approved.get(name) ?? '02').slice(0, 2), 16) % 2 === 0,
      }));
    };
    return {
      list,
      async set(id, enabled) {
        if (!(await list()).some((app) => app.id === id)) throw new Error('Unknown startup app');
        await run('reg', ['add', APPROVED, '/v', id, '/t', 'REG_BINARY', '/d', (enabled ? '02' : '03') + '0'.repeat(22), '/f']);
      },
    };
  }
  if (platform === 'linux') {
    const dir = path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'autostart');
    const OFF = /^(Hidden=true|X-GNOME-Autostart-enabled=false)\s*$/m;
    const list = async () => {
      const files = (await fs.readdir(dir).catch(() => [])).filter((name) => name.endsWith('.desktop'));
      return Promise.all(files.map(async (id) => {
        const text = await fs.readFile(path.join(dir, id), 'utf8').catch(() => '');
        return { id, label: text.match(/^Name=(.+)$/m)?.[1] ?? id, enabled: !OFF.test(text) };
      }));
    };
    return {
      list,
      async set(id, enabled) {
        if (!(await list()).some((app) => app.id === id)) throw new Error('Unknown startup app');
        const file = path.join(dir, id);
        const text = (await fs.readFile(file, 'utf8')).replace(/^(Hidden|X-GNOME-Autostart-enabled)=.*\r?\n?/gm, '');
        await fs.writeFile(file, enabled ? text : text.replace(/^\[Desktop Entry\].*$/m, '$&\nHidden=true'));
      },
    };
  }
  return null;
}

module.exports = { createStartup };

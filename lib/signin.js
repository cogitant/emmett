const fs = require('node:fs');
const path = require('node:path');

// Opens Emmett when the user signs in. Electron covers Windows and macOS; Linux needs a small file.
module.exports = function createSignin({ app, platform, home, env }) {
  if (!app.isPackaged) return { get: () => null, set() {} };
  if (platform !== 'linux') {
    return {
      get: () => app.getLoginItemSettings().openAtLogin,
      set: (openAtLogin) => app.setLoginItemSettings({ openAtLogin }),
    };
  }
  const file = path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'autostart', 'emmett.desktop');
  return {
    get: () => fs.existsSync(file),
    set(on) {
      if (!on) return fs.rmSync(file, { force: true });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const command = process.execPath.replace(/["\\`$]/g, '\\$&').replaceAll('%', '%%');
      fs.writeFileSync(file, `[Desktop Entry]\nType=Application\nName=Emmett\nExec="${command}"\n`);
    },
  };
};

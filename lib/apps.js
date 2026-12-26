const fs = require('node:fs/promises');
const path = require('node:path');

// Finds the installed apps, and opens only apps from that list.
const NOT_APPS = /uninstall|readme|release notes|\bhelp\b|\bmanual\b|documentation|website|\bfaq\b/i;

function createApps({ platform, home, run, native, fileIcon }) {
  let known = null;
  let readAt = 0;
  const icons = new Map();

  async function find() {
    if (platform === 'win32') {
      const text = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        '[Console]::OutputEncoding = [Text.Encoding]::UTF8; ConvertTo-Json -Compress -InputObject @(Get-StartApps | Select-Object Name, AppID)']);
      return JSON.parse(text).filter(({ Name, AppID }) => Name && !NOT_APPS.test(Name) && !/^https?:|\.(chm|txt|html?|url|pdf|rtf)$/i.test(AppID))
        .map(({ Name, AppID }) => ({ id: AppID, name: Name }));
    }
    const read = (dir) => fs.readdir(dir).then((names) => names.map((name) => path.join(dir, name)), () => []);
    if (platform === 'darwin') {
      const files = (await Promise.all(['/Applications', '/Applications/Utilities', '/System/Applications', path.join(home, 'Applications')].map(read))).flat();
      return files.filter((file) => file.endsWith('.app')).map((file) => ({ id: file, name: path.basename(file, '.app') }));
    }
    const files = (await Promise.all([path.join(home, '.local/share/applications'), '/usr/share/applications', '/var/lib/flatpak/exports/share/applications', '/var/lib/snapd/desktop/applications'].map(read))).flat();
    const entries = await Promise.all(files.filter((file) => file.endsWith('.desktop')).map(async (file) => {
      const text = await fs.readFile(file, 'utf8').catch(() => '');
      return /^(NoDisplay|Hidden)=true/m.test(text) ? null : { id: path.basename(file, '.desktop'), name: text.match(/^Name=(.+)$/m)?.[1] };
    }));
    return entries.filter((entry) => entry?.name);
  }

  async function list() {
    // Newly installed apps appear within five minutes.
    if (!known || Date.now() - readAt > 300000) {
      const seen = new Set();
      known = (await find()).filter(({ name }) => !seen.has(name.toLowerCase()) && seen.add(name.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
      readAt = Date.now();
    }
    return known;
  }
  const check = async (id) => { if (!(await list()).some((app) => app.id === id)) throw new Error('Unknown app'); };

  return {
    list,
    async open(id) {
      await check(id);
      // Explorer reports failure even when it worked, so its answer means nothing.
      if (platform === 'win32') await run.start('explorer.exe', [`shell:AppsFolder\\${id}`]).catch(() => {});
      else if (platform === 'darwin') await run('open', [id]);
      else await run.start('gtk-launch', [id]);
    },
    async icon(id) {
      await check(id);
      if (!icons.has(id)) {
        icons.set(id, platform === 'win32' ? await native('icon', id).then((data) => `data:image/png;base64,${data}`, () => null)
          : platform === 'darwin' ? await fileIcon(id).catch(() => null) : null);
      }
      return icons.get(id);
    },
  };
}

module.exports = { createApps };

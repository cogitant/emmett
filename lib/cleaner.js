const fs = require('node:fs/promises');
const path = require('node:path');

const DAY = 24 * 60 * 60 * 1000;

const inside = (child, parent) => {
  const rel = path.relative(parent, child);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
};

// Resolves links first, so a cache folder that points at Documents is refused.
async function safeRoot(root, protectedDirs) {
  let real;
  try { real = await fs.realpath(root); } catch { return null; }
  for (const dir of protectedDirs) {
    const realDir = await fs.realpath(dir).catch(() => path.resolve(dir));
    if (inside(real, realDir) || inside(realDir, real)) return null;
  }
  return real;
}

async function measure(target) {
  const stat = await fs.lstat(target);
  let bytes = stat.isDirectory() ? 0 : stat.size;
  let newest = stat.mtimeMs;
  if (stat.isDirectory()) {
    for (const name of await fs.readdir(target)) {
      const child = await measure(path.join(target, name));
      bytes += child.bytes;
      newest = Math.max(newest, child.newest);
    }
  }
  return { bytes, newest };
}

// Deletes file by file: one locked file is skipped instead of stopping the rest.
// lstat never follows links, so only the link itself is removed.
async function remove(target) {
  try {
    const stat = await fs.lstat(target);
    if (!stat.isDirectory()) {
      await fs.unlink(target);
      return { freed: stat.size, skipped: 0 };
    }
    const total = { freed: 0, skipped: 0 };
    for (const name of await fs.readdir(target)) {
      const child = await remove(path.join(target, name));
      total.freed += child.freed;
      total.skipped += child.skipped;
    }
    if (!total.skipped) await fs.rmdir(target);
    return total;
  } catch (error) {
    return { freed: 0, skipped: error.code === 'ENOENT' ? 0 : 1 };
  }
}

const children = async (dir) =>
  (await fs.readdir(dir).catch(() => [])).map((name) => path.join(dir, name));

const RECYCLE_SIZE = `
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Bin {
  [StructLayout(LayoutKind.Sequential)] public struct Info { public int cb; public long size; public long count; }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern int SHQueryRecycleBin(string root, ref Info info);
}
'@
$info = New-Object Bin+Info
$info.cb = [Runtime.InteropServices.Marshal]::SizeOf($info)
$result = [Bin]::SHQueryRecycleBin($null, [ref]$info)
if ($result -ne 0) { exit 1 }
$info.size`;

function createCleaner({ platform, home, env, tmp, protectedDirs, run }) {
  const powershell = (script) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script]);
  // Unconfigured Linux folders are reported as the home folder itself; that would block everything.
  const guarded = protectedDirs.filter((dir) => path.resolve(dir) !== path.resolve(home));

  async function locations() {
    if (platform === 'win32') {
      const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
      const chromium = async (...parts) =>
        (await children(path.join(local, ...parts, 'User Data')))
          .filter((dir) => /^(Default|Profile \d+)$/.test(path.basename(dir)))
          .flatMap((dir) => [path.join(dir, 'Cache'), path.join(dir, 'Code Cache')]);
      return [
        // The name check stops a misconfigured TEMP such as D:\ from being treated as junk.
        { id: 'temp', label: 'Old temporary files', hint: 'Left behind by apps and untouched for 7 days', minAgeDays: 7, checked: true,
          roots: /^te?mp/i.test(path.basename(tmp)) ? [tmp] : [] },
        { id: 'browsers', label: 'Browser caches', hint: 'Close your browser first. Sign-ins and history stay', checked: true,
          roots: [
            ...await chromium('Google', 'Chrome'),
            ...await chromium('Microsoft', 'Edge'),
            ...await chromium('BraveSoftware', 'Brave-Browser'),
            ...(await children(path.join(local, 'Mozilla', 'Firefox', 'Profiles'))).map((dir) => path.join(dir, 'cache2')),
          ] },
        { id: 'crashes', label: 'Crash reports', hint: 'Only useful for investigating a crash', checked: true,
          roots: [path.join(local, 'CrashDumps')] },
        { id: 'developer', label: 'Developer caches', hint: 'npm and pip download these again when needed', checked: false,
          roots: [path.join(local, 'npm-cache', '_cacache'), path.join(local, 'pip', 'Cache')] },
        { id: 'trash', label: 'Recycle Bin', hint: 'Everything in it, on every drive', checked: false, recycleBin: true },
      ];
    }
    if (platform === 'darwin') {
      const caches = path.join(home, 'Library', 'Caches');
      return [
        { id: 'browsers', label: 'Browser caches', hint: 'Close your browser first. Sign-ins and history stay', checked: true,
          roots: [path.join(caches, 'Google', 'Chrome'), path.join(caches, 'Firefox'), path.join(caches, 'Microsoft Edge'), path.join(caches, 'BraveSoftware')] },
        { id: 'crashes', label: 'Crash reports', hint: 'Only useful for investigating a crash', checked: true,
          roots: [path.join(home, 'Library', 'Logs', 'DiagnosticReports')] },
        { id: 'developer', label: 'Developer caches', hint: 'Homebrew, npm and pip download these again when needed', checked: false,
          roots: [path.join(caches, 'Homebrew'), path.join(caches, 'pip'), path.join(home, '.npm', '_cacache')] },
        { id: 'trash', label: 'Trash', hint: 'Everything in your Trash', checked: false, roots: [path.join(home, '.Trash')] },
      ];
    }
    const cache = env.XDG_CACHE_HOME || path.join(home, '.cache');
    const trash = path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'Trash');
    return [
      { id: 'browsers', label: 'Browser caches', hint: 'Close your browser first. Sign-ins and history stay', checked: true,
        roots: ['google-chrome', 'chromium', 'mozilla', 'microsoft-edge', 'BraveSoftware'].map((name) => path.join(cache, name)) },
      { id: 'thumbnails', label: 'Picture previews', hint: 'Small previews only, never your pictures', checked: true,
        roots: [path.join(cache, 'thumbnails')] },
      { id: 'developer', label: 'Developer caches', hint: 'npm and pip download these again when needed', checked: false,
        roots: [path.join(cache, 'pip'), path.join(home, '.npm', '_cacache')] },
      { id: 'trash', label: 'Trash', hint: 'Everything in your Trash', checked: false,
        roots: [path.join(trash, 'files'), path.join(trash, 'info')] },
    ];
  }

  const recycleBinBytes = async () => Number(await powershell(RECYCLE_SIZE)) || 0;

  async function entries({ roots, minAgeDays }) {
    const found = [];
    for (const root of roots) {
      const real = await safeRoot(root, guarded);
      if (!real) continue;
      for (const target of await children(real)) {
        // An entry we cannot fully read may be in use, so it is left alone.
        const size = await measure(target).catch(() => null);
        if (!size) continue;
        if (minAgeDays && Date.now() - size.newest < minAgeDays * DAY) continue;
        found.push({ target, bytes: size.bytes });
      }
    }
    return found;
  }

  async function scan() {
    return Promise.all((await locations()).map(async (location) => {
      const { id, label, hint, checked } = location;
      try {
        const bytes = location.recycleBin
          ? await recycleBinBytes()
          : (await entries(location)).reduce((sum, entry) => sum + entry.bytes, 0);
        return { id, label, hint, checked, bytes };
      } catch {
        return { id, label, hint: 'Could not be checked', checked: false, bytes: 0 };
      }
    }));
  }

  async function clean(ids) {
    const total = { freed: 0, skipped: 0 };
    for (const location of (await locations()).filter(({ id }) => ids.includes(id))) {
      if (location.recycleBin) {
        try {
          const before = await recycleBinBytes();
          await powershell('Clear-RecycleBin -Force -ErrorAction Stop');
          total.freed += before - await recycleBinBytes();
        } catch { total.skipped += 1; }
        continue;
      }
      for (let { target } of await entries(location)) {
        if (location.minAgeDays) {
          // Windows refuses to rename a folder with open files, which tells us an app still uses it.
          try { await fs.rename(target, target + '.emmett'); target += '.emmett'; }
          catch { total.skipped += 1; continue; }
        }
        const result = await remove(target);
        total.freed += result.freed;
        total.skipped += result.skipped;
      }
    }
    return total;
  }

  return { scan, clean };
}

module.exports = { createCleaner };

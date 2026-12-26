const { pathToFileURL } = require('node:url');

const WINDOWS_API = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type @'
using System.Runtime.InteropServices;
using System.Text;
public static class Desk {
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool SystemParametersInfo(int action, int size, StringBuilder value, int flags);
}
'@
`;
// PowerShell also treats curly quotes as quotes, so all of them are doubled.
const quote = (text) => `'${text.replace(/['\u2018-\u201b]/g, '$&$&')}'`;

// Each system reads and writes its own raw value, so undo puts back exactly what was there.
function backend(platform, run) {
  if (platform === 'win32') {
    const powershell = (script) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_API + script]);
    return {
      read: async () => (await powershell(`$path = New-Object Text.StringBuilder 1024
if (-not [Desk]::SystemParametersInfo(0x73, 1024, $path, 0)) { exit 1 }
$path.ToString()`)).trim(),
      write: (raw) => powershell(`if (-not [Desk]::SystemParametersInfo(20, 0, (New-Object Text.StringBuilder ${quote(raw)}), 3)) { exit 1 }`),
      fromFile: (file) => file,
      toUrl: (raw) => raw && pathToFileURL(raw).href,
    };
  }
  if (platform === 'darwin') {
    return {
      read: async () => (await run('osascript', ['-e', 'tell application "System Events" to get picture of desktop 1'])).trim(),
      write: (raw) => run('osascript', ['-e', 'on run argv', '-e',
        'tell application "System Events" to set picture of every desktop to (item 1 of argv)', '-e', 'end run', raw]),
      fromFile: (file) => file,
      toUrl: (raw) => raw && pathToFileURL(raw).href,
    };
  }
  const schema = 'org.gnome.desktop.background';
  const keys = ['picture-uri', 'picture-uri-dark'];
  return {
    // Older GNOME has no separate dark picture; that entry stays null.
    read: async () => [
      (await run('gsettings', ['get', schema, keys[0]])).trim(),
      await run('gsettings', ['get', schema, keys[1]]).then((text) => text.trim(), () => null),
    ],
    async write(raw) {
      for (const [i, value] of raw.entries()) if (value !== null) await run('gsettings', ['set', schema, keys[i], value]);
    },
    fromFile(file, before) {
      const uri = `'${pathToFileURL(file).href.replaceAll("'", '%27')}'`;
      return [uri, before[1] === null ? null : uri];
    },
    toUrl: (raw) => raw[0].slice(1, -1),
  };
}

// state = { before: raw value from before Emmett first changed the background }
function createWallpaper({ platform, run, load, save }) {
  const system = backend(platform, run);
  return {
    async get() {
      try { return { supported: true, url: system.toUrl(await system.read()), canUndo: load()?.before !== undefined }; }
      catch { return { supported: false }; }
    },
    async set(file) {
      const before = await system.read();
      if (load()?.before === undefined) save({ before });
      await system.write(system.fromFile(file, before));
    },
    async undo() {
      const before = load()?.before;
      if (before === undefined) return;
      await system.write(before);
      save({});
    },
  };
}

module.exports = { createWallpaper };

// Each setting reads and writes the system's own raw value, so restoring is exact.
// `values` maps the choices shown on screen to those raw values.
// `fallback` is the choice in effect when the system has no stored value (raw is null).
// `group` decides the screen it appears on.

const ON_OFF = { on: '1', off: '0' };

const windowsScript = (body) => `
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Shell {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string type, string title);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int how);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessageTimeout(IntPtr window, int message, IntPtr a, string b, int flags, int wait, out IntPtr result);
}
'@
$none = [IntPtr]::Zero
${body}`;
// Tells open windows that colours or the taskbar changed.
const BROADCAST = windowsScript(`$out = $none
foreach ($area in 'ImmersiveColorSet', 'TraySettings') { [void][Shell]::SendMessageTimeout([IntPtr]0xffff, 0x1A, $none, $area, 2, 1000, [ref]$out) }`);
// Windows only reads the icon setting when Explorer starts, so the icon list is also shown or hidden directly.
const showIcons = (show) => windowsScript(`$view = $none
foreach ($type in 'Progman', 'WorkerW') {
  $top = $none
  while ($view -eq $none -and ($top = [Shell]::FindWindowEx($none, $top, $type, [NullString]::Value)) -ne $none) {
    $view = [Shell]::FindWindowEx($top, $none, 'SHELLDLL_DefView', [NullString]::Value)
  }
}
$list = [Shell]::FindWindowEx($view, $none, 'SysListView32', [NullString]::Value)
if ($view -eq $none -or $list -eq $none) { exit 1 }
[void][Shell]::ShowWindow($list, ${show ? 5 : 0})`);

async function windows(run, release, native) {
  const powershell = (script) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script]);
  let timer;
  const broadcast = () => {
    clearTimeout(timer);
    // One message after the last change is enough for a whole mode.
    timer = setTimeout(() => powershell(BROADCAST).catch(() => {}), 200);
    timer.unref();
  };

  // One setting may cover several registry names; its raw value joins them with commas.
  const registry = (group, id, label, hint, key, names, values = ON_OFF, fallback = 'on', after = async () => broadcast()) => {
    const readOne = async (name) => {
      const text = await run('reg', ['query', key, '/v', name]).catch(() => '');
      const match = text.match(/REG_DWORD\s+0x([0-9a-f]+)/i);
      return match ? String(parseInt(match[1], 16)) : '';
    };
    return {
      group, id, label, hint, values, fallback, always: true,
      async read() {
        const found = await Promise.all(names.map(readOne));
        return found.some(Boolean) ? found.join(',') : null;
      },
      async write(raw) {
        const parts = raw === null ? names.map(() => '') : raw.split(',');
        for (const [i, name] of names.entries()) {
          if (parts[i]) await run('reg', ['add', key, '/v', name, '/t', 'REG_DWORD', '/d', parts[i], '/f']);
          else if (await readOne(name)) await run('reg', ['delete', key, '/v', name, '/f']);
        }
        await after(raw);
      },
    };
  };
  const cv = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion';
  const colors = `${cv}\\Themes\\Personalize`;
  const explorer = `${cv}\\Explorer\\Advanced`;
  const isWindows11 = Number(release.split('.')[2]) >= 22000;
  const settings = [
    registry('system', 'notifications', 'Notifications', 'Pop-ups from apps. Some apps notice after you sign in again', `${cv}\\PushNotifications`, ['ToastEnabled']),
    registry('performance', 'effects', 'Transparency effects', 'See-through menus and taskbar', colors, ['EnableTransparency']),
    registry('desktop', 'dark', 'Dark mode', 'For Windows and the apps that follow it', colors, ['AppsUseLightTheme', 'SystemUsesLightTheme'], { on: '0,0', off: '1,1' }, 'off'),
    registry('desktop', 'icons', 'Desktop icons', 'Hiding them deletes nothing', explorer, ['HideIcons'], { on: '0', off: '1' }, 'on',
      (raw) => powershell(showIcons(raw !== '1'))),
    ...(isWindows11 ? [registry('taskbar', 'align', 'Taskbar position', 'Where the Start button and apps sit', explorer, ['TaskbarAl'], { left: '0', center: '1' }, 'center')] : []),
    registry('taskbar', 'search', 'Taskbar search', '', `${cv}\\Search`, ['SearchboxTaskbarMode'], { hidden: '0', icon: '1', box: '2' }, 'box'),
    registry('taskbar', 'taskview', 'Task View button', 'Shows all open windows and desktops', explorer, ['ShowTaskViewButton']),
    registry('taskbar', 'dock', 'Taskbar badges', 'Unread counts on taskbar icons', explorer, ['TaskbarBadges']),
    registry('taskbar', 'seconds', 'Seconds on the clock', 'Uses slightly more power', explorer, ['ShowSecondsInSystemClock'], ON_OFF, 'off'),
    registry('files', 'extensions', 'File name endings', 'Such as .jpg or .exe, in folders you open next', explorer, ['HideFileExt'], { on: '0', off: '1' }, 'off'),
    registry('files', 'hidden', 'Hidden files', 'In folders you open next', explorer, ['Hidden'], { on: '1', off: '2' }, 'off'),
    registry('performance', 'gamemode', 'Game Mode', 'Gives games priority over background work', 'HKCU\\Software\\Microsoft\\GameBar', ['AutoGameModeEnabled']),
    registry('performance', 'capture', 'Background game recording', 'Turning it off can make games smoother', `${cv}\\GameDVR`, ['AppCaptureEnabled']),
    registry('system', 'clipboard', 'Clipboard history', 'Press Windows + V to see what you copied', 'HKCU\\Software\\Microsoft\\Clipboard', ['EnableClipboardHistory'], ON_OFF, 'off'),
    registry('system', 'storagesense', 'Storage Sense', 'Lets Windows clear temporary files by itself', `${cv}\\StorageSense\\Parameters\\StoragePolicy`, ['01'], ON_OFF, 'off'),
    registry('desktop', 'barcolor', 'Accent colour on the taskbar', 'Works with dark mode', colors, ['ColorPrevalence'], ON_OFF, 'off'),
    registry('desktop', 'titlecolor', 'Accent colour on window title bars', '', 'HKCU\\Software\\Microsoft\\Windows\\DWM', ['ColorPrevalence'], ON_OFF, 'off'),
    registry('taskbar', 'combine', 'Combine taskbar buttons', 'Group windows of the same app', explorer, ['TaskbarGlomLevel'], { always: '0', full: '1', never: '2' }, 'always'),
    registry('taskbar', 'alldisplays', 'Taskbar on every screen', '', explorer, ['MMTaskbarEnabled']),
    registry('taskbar', 'corner', 'Show desktop corner', 'Click the far end of the taskbar to see the desktop', explorer, ['TaskbarSd']),
    ...(isWindows11 ? [
      registry('taskbar', 'startlayout', 'Start menu layout', '', explorer, ['Start_Layout'], { even: '0', pins: '1', recommended: '2' }, 'even'),
      registry('taskbar', 'endtask', 'End task button', 'Right-click a taskbar app to force it to close', `${explorer}\\TaskbarDeveloperSettings`, ['TaskbarEndTask'], ON_OFF, 'off'),
      registry('desktop', 'snaplayouts', 'Snap layout suggestions', 'Shown over the maximize button', explorer, ['EnableSnapAssistFlyout']),
    ] : []),
    registry('files', 'compact', 'Compact lists', 'Fit more files on screen', explorer, ['UseCompactMode'], ON_OFF, 'off'),
    registry('files', 'checkboxes', 'Tick boxes on files', '', explorer, ['AutoCheckSelect'], ON_OFF, 'off'),
    registry('files', 'openon', 'File Explorer opens on', '', explorer, ['LaunchTo'], { thispc: '1', home: '2' }, 'home'),
    registry('privacy', 'adid', 'Advertising ID', 'Lets apps show ads based on what you do', `${cv}\\AdvertisingInfo`, ['Enabled']),
    registry('privacy', 'tips', 'Windows tips', 'Suggestions shown as notifications', `${cv}\\ContentDeliveryManager`, ['SubscribedContent-338389Enabled']),
    registry('privacy', 'suggested', 'Suggested apps', 'Lets Windows add promoted apps by itself', `${cv}\\ContentDeliveryManager`, ['SilentInstalledAppsEnabled']),
    registry('privacy', 'recent', 'Remember recent files', 'In Start and File Explorer', explorer, ['Start_TrackDocs']),
    registry('privacy', 'explorerads', 'Offers in File Explorer', '', explorer, ['ShowSyncProviderNotifications']),
  ];

  // These are live Windows settings. `how` is the way Windows wants the new value handed over.
  const live = (group, id, label, hint, get, set, how, values = ON_OFF, { size = 0, start = [0] } = {}) => ({
    group, id, label, hint, values, always: true,
    read: async () => (await native('get', get, size, start)).join(','),
    write(raw) {
      const numbers = raw.split(',').map(Number);
      if (how === 'pointer') return native('setpointer', set, numbers[0]);
      return native('set', set, how === 'size' ? numbers[0] : size, how === 'size' ? [0] : numbers);
    },
  });
  if (native) {
    settings.push(
      live('performance', 'animations', 'Windows animations', 'Fades and slides inside windows', 0x1042, 0x1043, 'pointer'),
      live('performance', 'winmotion', 'Minimize and maximize animation', '', 0x48, 0x49, 'list', { on: '8,1', off: '8,0' }, { size: 8, start: [8, 0] }),
      live('performance', 'drag', 'Show windows while dragging', 'Off shows only an outline', 0x26, 0x25, 'size'),
      live('performance', 'shadow', 'Pointer shadow', '', 0x101A, 0x101B, 'pointer'),
      live('desktop', 'snap', 'Snap windows to the edges', 'Drag a window to a side to fill half the screen', 0x82, 0x83, 'size'),
      live('pointer', 'pointerspeed', 'Pointer speed', '', 0x70, 0x71, 'pointer', { slow: '6', normal: '10', fast: '14' }),
      live('pointer', 'precision', 'Pointer acceleration', 'Many gamers prefer this off', 0x03, 0x04, 'list', { on: '6,10,1', off: '0,0,0' }, { start: [0, 0, 0] }),
      live('pointer', 'wheel', 'Scroll speed', '', 0x68, 0x69, 'size', { slow: '1', normal: '3', fast: '6' }),
    );
  }

  // shortcut: many newer laptops offer only the Balanced plan, so they get no power choice; add power mode overlays if users ask.
  const plans = await run('powercfg', ['/list']).catch(() => '');
  const values = Object.fromEntries(Object.entries({
    saver: 'a1841308-3541-4fab-bc81-f71556f20b4a',
    balanced: '381b4222-f694-41f0-9685-ff5bb260df2e',
    performance: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c',
  }).filter(([, guid]) => plans.toLowerCase().includes(guid)));
  if (Object.keys(values).length > 1) {
    settings.push({
      group: 'performance', id: 'power', label: 'Power plan', hint: 'Trade battery life and heat for speed', values,
      async read() {
        const text = await run('powercfg', ['/getactivescheme']);
        return text.match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i)[0].toLowerCase();
      },
      write: (raw) => run('powercfg', ['/setactive', raw]),
    });
  }
  return settings;
}

function mac(run) {
  const defaults = (group, id, label, hint, domain, name, values, fallback, owner, type = '-bool') => ({
    group, id, label, hint, values, fallback,
    async read() {
      return (await run('defaults', ['read', domain, name]).catch(() => '')).trim() || null;
    },
    async write(raw) {
      if (raw !== null) await run('defaults', ['write', domain, name, type, type === '-bool' ? String(raw === '1') : raw]);
      else if (await this.read() !== null) await run('defaults', ['delete', domain, name]);
      await run('killall', [owner]);
    },
  });
  const dock = 'com.apple.dock';
  // macOS gives apps no supported way to switch its own Focus or power modes without an administrator password.
  return [
    defaults('performance', 'effects', 'App launch animation', 'Bouncing icons in the Dock', dock, 'launchanim', ON_OFF, 'on', 'Dock'),
    {
      group: 'desktop', id: 'dark', label: 'Dark mode', hint: 'macOS asks for permission the first time', values: { on: 'Dark', off: 'Light' }, fallback: 'off',
      read: async () => (await run('defaults', ['read', '-g', 'AppleInterfaceStyle']).catch(() => '')).trim() || null,
      write: (raw) => run('osascript', ['-e', `tell application "System Events" to tell appearance preferences to set dark mode to ${raw === 'Dark'}`]),
    },
    defaults('desktop', 'icons', 'Desktop icons', 'Hiding them deletes nothing. Finder restarts briefly', 'com.apple.finder', 'CreateDesktop', ON_OFF, 'on', 'Finder'),
    defaults('taskbar', 'dock', 'Always show the Dock', 'Turn off to hide it until you need it', dock, 'autohide', { on: '0', off: '1' }, 'on', 'Dock'),
    defaults('taskbar', 'align', 'Dock position', '', dock, 'orientation', { left: 'left', bottom: 'bottom', right: 'right' }, 'bottom', 'Dock', '-string'),
    defaults('taskbar', 'magnify', 'Dock magnification', 'Icons grow under the pointer', dock, 'magnification', ON_OFF, 'off', 'Dock'),
    defaults('taskbar', 'recentapps', 'Recent apps in the Dock', '', dock, 'show-recents', ON_OFF, 'on', 'Dock'),
    defaults('taskbar', 'minimizeinto', 'Minimize windows into their app icon', '', dock, 'minimize-to-application', ON_OFF, 'off', 'Dock'),
    defaults('taskbar', 'genie', 'Minimize effect', '', dock, 'mineffect', { genie: 'genie', scale: 'scale' }, 'genie', 'Dock', '-string'),
    defaults('files', 'extensions', 'File name endings', 'Such as .jpg or .pdf', 'NSGlobalDomain', 'AppleShowAllExtensions', ON_OFF, 'off', 'Finder'),
    defaults('files', 'hidden', 'Hidden files', '', 'com.apple.finder', 'AppleShowAllFiles', ON_OFF, 'off', 'Finder'),
    defaults('files', 'pathbar', 'Path bar', 'Shows where a folder is', 'com.apple.finder', 'ShowPathbar', ON_OFF, 'off', 'Finder'),
    defaults('files', 'statusbar', 'Status bar', 'Shows item count and free space', 'com.apple.finder', 'ShowStatusBar', ON_OFF, 'off', 'Finder'),
  ];
}

function linux(run) {
  const gnome = (group, id, label, hint, schema, key, values = { on: 'true', off: 'false' }) => ({
    group, id, label, hint, values,
    read: async () => (await run('gsettings', ['get', schema, key])).trim(),
    write: (raw) => run('gsettings', ['set', schema, key, raw]),
  });
  const ui = 'org.gnome.desktop.interface';
  return [
    gnome('system', 'notifications', 'Notifications', 'Pop-ups from apps', 'org.gnome.desktop.notifications', 'show-banners'),
    gnome('performance', 'effects', 'Animations', 'Moving windows and menus', ui, 'enable-animations'),
    gnome('desktop', 'dark', 'Dark mode', 'For apps that follow it', ui, 'color-scheme', { on: "'prefer-dark'", off: "'default'" }),
    gnome('desktop', 'warm', 'Night light', 'Warmer colours in the evening', 'org.gnome.settings-daemon.plugins.color', 'night-light-enabled'),
    gnome('taskbar', 'corner', 'Hot corner', 'Open the overview from the top corner', ui, 'enable-hot-corners'),
    gnome('taskbar', 'seconds', 'Seconds on the clock', '', ui, 'clock-show-seconds'),
    gnome('taskbar', 'weekday', 'Weekday on the clock', '', ui, 'clock-show-weekday'),
    gnome('taskbar', 'percent', 'Battery percentage', '', ui, 'show-battery-percentage'),
    gnome('desktop', 'centered', 'Open new windows in the centre', '', 'org.gnome.mutter', 'center-new-windows'),
    gnome('desktop', 'snap', 'Snap windows to the edges', '', 'org.gnome.mutter', 'edge-tiling'),
    gnome('system', 'sounds', 'System sounds', '', 'org.gnome.desktop.sound', 'event-sounds'),
    gnome('privacy', 'recent', 'Remember recent files', '', 'org.gnome.desktop.privacy', 'remember-recent-files'),
    gnome('privacy', 'tempclean', 'Remove old temporary files', '', 'org.gnome.desktop.privacy', 'remove-old-temp-files'),
    gnome('pointer', 'tap', 'Tap to click', 'On a touchpad', 'org.gnome.desktop.peripherals.touchpad', 'tap-to-click'),
    gnome('pointer', 'natural', 'Natural scrolling', 'On a touchpad', 'org.gnome.desktop.peripherals.touchpad', 'natural-scroll'),
    {
      group: 'performance', id: 'power', label: 'Power mode', hint: 'Trade battery life and heat for speed',
      values: { saver: 'power-saver', balanced: 'balanced', performance: 'performance' },
      read: async () => (await run('powerprofilesctl', ['get'])).trim(),
      write: (raw) => run('powerprofilesctl', ['set', raw]),
    },
  ];
}

// Returns only the settings this machine can really read. `always` skips the check where it cannot fail.
async function detectSettings({ platform, release = '', run, awake, native }) {
  const candidates = platform === 'win32' ? await windows(run, release, native) : platform === 'darwin' ? mac(run) : linux(run);
  const readable = await Promise.all(candidates.map((s) => s.always || s.read().then(() => true, () => false)));
  return [
    ...candidates.filter((_, i) => readable[i]),
    { group: 'system', id: 'awake', label: 'Keep the screen awake', hint: 'While Emmett is open', values: { on: 'on', off: 'off' }, ...awake },
  ];
}

const outline = ({ group, id, label, hint, values }) => ({ group, id, label, hint, choices: Object.keys(values) });

async function describe(setting) {
  const raw = await setting.read();
  const choice = raw === null ? setting.fallback : Object.keys(setting.values).find((key) => setting.values[key] === raw);
  return { ...outline(setting), choice: choice ?? null };
}

module.exports = { detectSettings, describe, outline };

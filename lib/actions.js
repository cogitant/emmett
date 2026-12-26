// One-click actions for each system: [id, group, name, hint, what it does, needs a second click].
function createActions({ platform, run, native, open, clearClipboard, folder, reports }) {
  const key = (code) => () => native('key', code);
  const settings = (page) => () => open(`ms-settings:${page}`);
  const start = (program, ...args) => () => run.start('cmd.exe', ['/c', 'start', '', program, ...args]);
  const shell = (script) => () => run('powershell.exe', ['-NoProfile', '-Command', script]);
  const mac = (script) => () => run('osascript', ['-e', script]);
  const folders = ['downloads', 'documents', 'pictures', 'desktop'].map((name) =>
    [name, 'Open', name[0].toUpperCase() + name.slice(1), 'Opens the folder', () => folder(name)]);
  const clipboard = ['clipboard', 'Repair', 'Clear the clipboard', 'Forgets what you last copied', clearClipboard];

  const list = platform === 'win32' ? [
    ['lock', 'Power', 'Lock the computer', 'Your apps keep running', () => run('rundll32.exe', ['user32.dll,LockWorkStation'])],
    ['screen', 'Power', 'Turn the screen off', 'Move the mouse to wake it', () => native('screenoff')],
    ['sleep', 'Power', 'Sleep', 'Saves power straight away', shell("Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"), true],
    ['signout', 'Power', 'Sign out', 'Closes your apps. Save your work first', () => run('shutdown', ['/l']), true],
    ['restart', 'Power', 'Restart', 'Closes your apps. Save your work first', () => run('shutdown', ['/r', '/t', '5']), true],
    ['shutdown', 'Power', 'Shut down', 'Closes your apps. Save your work first', () => run('shutdown', ['/s', '/t', '5']), true],
    ['play', 'Sound', 'Play or pause', 'Works with most music and video apps', key(0xB3)],
    ['next', 'Sound', 'Next track', '', key(0xB0)],
    ['previous', 'Sound', 'Previous track', '', key(0xB1)],
    ['mute', 'Sound', 'Mute or unmute', '', key(0xAD)],
    ['louder', 'Sound', 'Volume up', '', key(0xAF)],
    ['quieter', 'Sound', 'Volume down', '', key(0xAE)],
    ['snip', 'Screen', 'Take a screenshot', 'Choose the area to capture', () => open('ms-screenclip:')],
    ['magnifier', 'Screen', 'Magnifier', 'Makes part of the screen bigger', start('magnify')],
    ['keyboard', 'Screen', 'On-screen keyboard', 'Type with the mouse or touch', start('osk')],
    ['project', 'Screen', 'Second screen', 'Copy or extend your display', start('displayswitch')],
    ['shell', 'Repair', 'Restart the taskbar', 'Fixes a stuck taskbar. Open folders will close', shell('Stop-Process -Name explorer -Force'), true],
    ['dns', 'Repair', 'Refresh internet addresses', 'Can fix sites that will not load', () => run('ipconfig', ['/flushdns'])],
    ['icons', 'Repair', 'Refresh icons', 'Fixes blank or wrong icons', () => run('ie4uinit.exe', ['-show'])],
    clipboard,
    ['battery', 'Repair', 'Battery report', 'How healthy your battery is, for laptops', () => reports('battery')],
    ['reliability', 'Repair', 'Crash history', 'What went wrong lately, day by day', start('perfmon', '/rel')],
    ['tasks', 'Open', 'Task Manager', 'See everything that is running', start('taskmgr')],
    ['cleanmgr', 'Open', 'Disk Cleanup', 'The cleaner built into Windows', start('cleanmgr')],
    ['devices', 'Open', 'Device Manager', 'Drivers and connected hardware', start('devmgmt.msc')],
    ['display', 'Open', 'Display settings', 'Resolution, brightness and scale', settings('display')],
    ['nightlight', 'Open', 'Night light', 'Warmer colours in the evening', settings('nightlight')],
    ['sound', 'Open', 'Sound settings', 'Speakers and microphones', settings('sound')],
    ['bluetooth', 'Open', 'Bluetooth', 'Connect headphones and more', settings('bluetooth')],
    ['wifi', 'Open', 'Network settings', 'Wi-Fi and internet', settings('network-status')],
    ['apps', 'Open', 'Uninstall apps', 'Remove programs you do not use', settings('appsfeatures')],
    ['update', 'Open', 'Windows Update', 'Check for updates', settings('windowsupdate')],
    ...folders,
  ] : platform === 'darwin' ? [
    ['screen', 'Power', 'Turn the screen off', 'Move the mouse to wake it', () => run('pmset', ['displaysleepnow'])],
    ['sleep', 'Power', 'Sleep', 'Saves power straight away', () => run('pmset', ['sleepnow']), true],
    ['restart', 'Power', 'Restart', 'Closes your apps. Save your work first', mac('tell application "System Events" to restart'), true],
    ['shutdown', 'Power', 'Shut down', 'Closes your apps. Save your work first', mac('tell application "System Events" to shut down'), true],
    ['mute', 'Sound', 'Mute or unmute', '', mac('set volume output muted (not (output muted of (get volume settings)))')],
    ['louder', 'Sound', 'Volume up', '', mac('set volume output volume ((output volume of (get volume settings)) + 10)')],
    ['quieter', 'Sound', 'Volume down', '', mac('set volume output volume ((output volume of (get volume settings)) - 10)')],
    ['snip', 'Screen', 'Take a screenshot', 'Choose the area to capture', () => run('open', ['-a', 'Screenshot'])],
    ['shell', 'Repair', 'Restart the Dock and Finder', 'Fixes a stuck Dock', async () => { await run('killall', ['Dock']); await run('killall', ['Finder']); }, true],
    clipboard,
    ['tasks', 'Open', 'Activity Monitor', 'See everything that is running', () => run('open', ['-a', 'Activity Monitor'])],
    ['disk', 'Open', 'Disk Utility', 'Check and repair disks', () => run('open', ['-a', 'Disk Utility'])],
    ['settings', 'Open', 'System Settings', '', () => run('open', ['-a', 'System Settings'])],
    ...folders,
  ] : [
    ['lock', 'Power', 'Lock the computer', 'Your apps keep running', () => run('loginctl', ['lock-session'])],
    ['sleep', 'Power', 'Sleep', 'Saves power straight away', () => run('systemctl', ['suspend']), true],
    ['restart', 'Power', 'Restart', 'Closes your apps. Save your work first', () => run('systemctl', ['reboot']), true],
    ['shutdown', 'Power', 'Shut down', 'Closes your apps. Save your work first', () => run('systemctl', ['poweroff']), true],
    ['mute', 'Sound', 'Mute or unmute', '', () => run('pactl', ['set-sink-mute', '@DEFAULT_SINK@', 'toggle'])],
    ['louder', 'Sound', 'Volume up', '', () => run('pactl', ['set-sink-volume', '@DEFAULT_SINK@', '+5%'])],
    ['quieter', 'Sound', 'Volume down', '', () => run('pactl', ['set-sink-volume', '@DEFAULT_SINK@', '-5%'])],
    ['dns', 'Repair', 'Refresh internet addresses', 'Can fix sites that will not load', () => run('resolvectl', ['flush-caches'])],
    clipboard,
    ...folders,
  ];
  return {
    list: () => list.map(([id, group, label, hint, , confirm = false]) => ({ id, group, label, hint, confirm })),
    async run(id) {
      const action = list.find(([name]) => name === id);
      if (!action) throw new Error('Unknown action');
      await action[4]();
    },
  };
}

module.exports = { createActions };

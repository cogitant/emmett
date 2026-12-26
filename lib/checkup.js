const dns = require('node:dns/promises');
const os = require('node:os');

// Looks for things that slow the computer down or do not work. Looking never changes anything.
const PROBE = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$r = @{}
function Read-Part($name, [scriptblock]$look) { try { $r[$name] = @(& $look) } catch { $r[$name] = $null } }
function Get-Events($log, $provider, $ids, $days) { @(Get-WinEvent -FilterHashtable @{ LogName = $log; ProviderName = $provider; Id = $ids; StartTime = (Get-Date).AddDays(-$days) } -MaxEvents 200 -ErrorAction SilentlyContinue) }
$first = @{}; foreach ($p in Get-Process) { if ($null -ne $p.CPU) { $first[$p.Id] = $p.CPU } }; $clock = [Diagnostics.Stopwatch]::StartNew()
Read-Part drives { Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { @{ name = $_.DeviceID; free = $_.FreeSpace; total = $_.Size } } }
Read-Part devices { Get-CimInstance Win32_PnPEntity -Filter 'ConfigManagerErrorCode<>0' | ForEach-Object { @{ name = "$($_.Name)"; code = $_.ConfigManagerErrorCode } } }
Read-Part services { Get-CimInstance Win32_Service -Filter "StartMode='Auto' AND State<>'Running'" | ForEach-Object { @{ name = $_.DisplayName; code = $_.ExitCode } } }
Read-Part crashes { Get-Events Application 'Application Error' 1000 7 | ForEach-Object { "$($_.Properties[0].Value)" } | Group-Object | ForEach-Object { @{ name = $_.Name; count = $_.Count } } }
Read-Part shutdowns { (Get-Events System 'Microsoft-Windows-Kernel-Power' 41 30).Count }
Read-Part diskerrors { (Get-Events System 'disk' @(7, 51, 153) 30).Count + (Get-Events System 'Ntfs' 55 30).Count }
Read-Part disks { Get-PhysicalDisk | ForEach-Object { @{ name = $_.FriendlyName; health = "$($_.HealthStatus)" } } }
Read-Part system { $n = (Get-Partition -DriveLetter $env:SystemDrive[0]).DiskNumber; Get-PhysicalDisk | Where-Object DeviceId -eq "$n" | ForEach-Object { "$($_.MediaType)" } }
Read-Part antivirus { Get-CimInstance -Namespace root/SecurityCenter2 AntiVirusProduct | ForEach-Object { @{ name = $_.displayName; on = ($_.productState -band 0xF000) -eq 0x1000 } } }
Read-Part firewall { Get-NetFirewallProfile | ForEach-Object { @{ name = $_.Name; on = "$($_.Enabled)" -eq 'True' } } }
Read-Part update { $d = (New-Object -ComObject Microsoft.Update.AutoUpdate).Results.LastInstallationSuccessDate; if ($d) { [int]((Get-Date) - $d).TotalDays } }
Read-Part restart { (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending') -or (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') }
$rest = 2500 - $clock.ElapsedMilliseconds; if ($rest -gt 0) { Start-Sleep -Milliseconds $rest }
Read-Part busy { $s = $clock.Elapsed.TotalSeconds * [Environment]::ProcessorCount; Get-Process | Where-Object { $_.Id -ne $PID -and $null -ne $_.CPU -and $first.ContainsKey($_.Id) } | ForEach-Object { @{ name = $_.ProcessName; share = ($_.CPU - $first[$_.Id]) / $s } } | Group-Object { $_.name } | ForEach-Object { @{ name = $_.Name; share = ($_.Group | ForEach-Object { $_.share } | Measure-Object -Sum).Sum } } | Sort-Object { $_.share } -Descending | Select-Object -First 3 }
ConvertTo-Json -InputObject $r -Compress -Depth 4`;

const size = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`);
const names = (items) => items.slice(0, 5).map(({ name }) => name).join(', ') + (items.length > 5 ? '…' : '');

// Turns the facts into findings. A fact that is null could not be read, and is said so instead of guessed.
// group: slow, broken or safety. level: bad, tip, ok or unknown. `fix` can be chosen; `open` leads to the right screen.
function judge(facts) {
  const found = [];
  const add = (group, level, id, title, args = [], detail = '', more = {}) => found.push({ group, level, id, title, args, detail, ...more });
  const check = (key, group, label, look) => {
    if (facts[key] === undefined) return;
    if (facts[key] === null) { add(group, 'unknown', key, label); return; }
    if (!look(facts[key])) add(group, 'ok', key, label);
  };

  check('drives', 'slow', 'Free storage', (drives) => {
    const low = drives.filter(({ free, total }) => total > 0 && free / total < 0.1);
    for (const drive of low) add('slow', 'bad', `drive${drive.name}`, 'Drive {0} is almost full: {1} left', [drive.name, size(drive.free)], 'A nearly full drive can slow the computer down and stop updates.', { open: 'view:bigfiles' });
    return low.length;
  });
  check('junk', 'slow', 'Temporary files', (bytes) => bytes > 300e6
    && (add('slow', 'tip', 'junk', '{0} of temporary files can go', [size(bytes)], 'Old temporary files, browser caches and crash reports. You confirm before anything is deleted.', { fix: 'clean' }), true));
  check('memory', 'slow', 'Memory', ({ used, apps }) => used > 0.85
    && (add('slow', 'bad', 'memory', 'Memory is {0}% full', [Math.round(used * 100)], apps ? 'Using the most right now: {0}' : '', { detailArgs: [apps], open: 'view:monitor' }), true));
  check('busy', 'slow', 'Busy apps', (apps) => {
    const heavy = apps.filter(({ share }) => share > 0.2);
    for (const { name, share } of heavy) add('slow', 'bad', `busy${name}`, '{0} uses {1}% of your processor', [name, Math.round(share * 100)], 'Fine if it is working on something for you. If not, close it and open it again.', { open: 'view:monitor' });
    return heavy.length;
  });
  check('startup', 'slow', 'Startup apps', (apps) => apps.length > 4
    && (add('slow', 'tip', 'startup', '{0} apps open when you sign in', [apps.length], 'Pause the ones you do not need straight away. They still open when you click them.', { fix: 'startup', items: apps }), true));
  check('system', 'slow', 'Windows drive', ([kind]) => kind === 'HDD'
    && (add('slow', 'tip', 'system', 'Windows is on a hard disk', [], 'Moving Windows to an SSD usually makes a computer much faster.'), true));
  check('uptime', 'slow', 'Time since last restart', (days) => days > 7
    && (add('slow', 'tip', 'uptime', 'Not restarted for {0} days', [Math.floor(days)], 'A restart clears problems that build up over time.'), true));
  check('settings', 'slow', 'Performance settings', (settings) => {
    const before = found.length;
    if (settings.power === 'saver') add('slow', 'tip', 'power', 'The power plan saves battery instead of running fast', [], 'Switches to Balanced.', { fix: 'power' });
    if (settings.capture === 'on') add('slow', 'tip', 'capture', 'Games are recorded in the background', [], 'Turning this off can make games smoother.', { fix: 'capture' });
    if (settings.gamemode === 'off') add('slow', 'tip', 'gamemode', 'Game Mode is off', [], 'Turning it on gives games priority over background work.', { fix: 'gamemode' });
    if (settings.effects === 'on' && facts.weak) add('slow', 'tip', 'effects', 'See-through effects are on', [], 'Turning them off helps computers with little memory.', { fix: 'effects' });
    return found.length > before;
  });

  check('devices', 'broken', 'Devices and drivers', (devices) => {
    // 22 is switched off on purpose, 45 is simply not plugged in.
    const faults = devices.filter(({ code }) => code !== 22 && code !== 45);
    const missing = faults.filter(({ code }) => code === 28);
    const stopped = faults.filter(({ code }) => code !== 28);
    if (missing.length) add('broken', 'bad', 'drivers', 'No driver installed for: {0}', [names(missing)], 'Look in Windows Update under optional updates, or on the website of your computer or motherboard maker.', { open: 'update' });
    if (stopped.length) add('broken', 'bad', 'devices', 'Not working: {0}', [names(stopped)], 'Open Device Manager, right-click it and choose Update driver. If you no longer use it, you can uninstall it there.', { open: 'devices' });
    return faults.length;
  });
  check('services', 'broken', 'Background services', (services) => {
    // 1077 means it was never needed since the last restart.
    const failed = services.filter(({ code }) => code !== 0 && code !== 1077);
    if (failed.length) add('broken', 'bad', 'services', 'Stopped by an error: {0}', [names(failed)], 'Updating or reinstalling the program it belongs to usually helps.', { open: 'services' });
    return failed.length;
  });
  check('crashes', 'broken', 'App crashes in the last week', (apps) => {
    const often = apps.filter(({ count }) => count > 2);
    for (const { name, count } of often.slice(0, 5)) add('broken', 'bad', `crash${name}`, '{0} crashed {1} times this week', [name, count], 'Update it, or uninstall it and install it again.', { open: 'reliability' });
    return often.length;
  });
  check('shutdowns', 'broken', 'Sudden shutdowns', ([count]) => count > 0
    && (add('broken', count > 2 ? 'bad' : 'tip', 'shutdowns', 'The computer stopped without shutting down {0} times this month', [count], 'This is a power cut, a held power button or a crash. If it was not you, check for heat and a loose power cable.', { open: 'reliability' }), true));
  check('internet', 'broken', 'Internet', ({ ok, ms }) => (!ok || ms > 400)
    && (add('broken', ok ? 'tip' : 'bad', 'internet', ok ? 'Finding websites is slow' : 'The internet does not answer', [], 'Refreshes the saved internet addresses, which often helps.', { fix: 'dns' }), true));

  check('disks', 'safety', 'Drive health', (disks) => {
    const failing = disks.filter(({ health }) => health !== 'Healthy');
    if (failing.length) add('safety', 'bad', 'disks', 'A drive reports problems: {0}', [names(failing)], 'Copy your important files to another drive now, before anything else.');
    return failing.length;
  });
  check('diskerrors', 'safety', 'Drive errors', ([count]) => count > 0
    && (add('safety', 'bad', 'diskerrors', 'Windows had {0} drive errors this month', [count], 'Back up your files. A loose cable or a failing drive can cause this.'), true));
  check('antivirus', 'safety', 'Virus protection', (products) => !products.some(({ on }) => on)
    && (add('safety', 'bad', 'antivirus', 'No virus protection is on', [], 'Turn it on in Windows Security.', { open: 'security' }), true));
  check('firewall', 'safety', 'Firewall', (profiles) => {
    const off = profiles.filter(({ on }) => !on);
    if (off.length) add('safety', 'bad', 'firewall', 'The firewall is off for: {0}', [names(off)], 'Turn it on in Windows Security.', { open: 'security' });
    return off.length;
  });
  check('update', 'safety', 'Windows updates', ([days]) => days > 45
    && (add('safety', 'bad', 'update', 'No Windows update installed for {0} days', [days], 'Updates fix security holes and many faults.', { open: 'update' }), true));
  check('restart', 'safety', 'Waiting updates', ([waiting]) => waiting
    && (add('safety', 'tip', 'restart', 'A restart is needed to finish an update', [], 'Save your work and restart when it suits you.'), true));
  return found;
}

async function internet() {
  const begin = performance.now();
  // A name Windows itself uses to test the connection.
  const ok = await dns.lookup('www.msftconnecttest.com').then(() => true, () => false);
  return { ok, ms: performance.now() - begin };
}

// `undo` stores { settings: { id: raw value }, startup: [paused apps] }.
function createCheckup({ platform, run, cleaner, startup, settings, describe, memory, diskOf, undo }) {
  const find = (id) => settings.find((setting) => setting.id === id);
  const WANTED = { power: 'balanced', capture: 'off', gamemode: 'on', effects: 'off' };

  async function scan({ online = false } = {}) {
    const safe = (promise) => Promise.resolve(promise).catch(() => null);
    const choices = async () => Object.fromEntries((await Promise.all(Object.keys(WANTED).map(find).filter(Boolean).map((setting) => describe(setting).catch(() => null)))).filter(Boolean).map(({ id, choice }) => [id, choice]));
    const [probe, junk, apps, chosen, reached, drives] = await Promise.all([
      platform === 'win32' ? run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PROBE]).then(JSON.parse) : {},
      cleaner.scan(), startup?.list(), choices(), online ? internet() : undefined, platform === 'win32' ? undefined : diskOf(),
    ].map(safe));
    const parts = ['drives', 'devices', 'services', 'crashes', 'shutdowns', 'diskerrors', 'disks', 'system', 'antivirus', 'firewall', 'update', 'restart', 'busy'];
    const facts = probe ?? Object.fromEntries(parts.map((name) => [name, null]));
    if (platform === 'win32') for (const name of ['shutdowns', 'diskerrors', 'system', 'update', 'restart']) if (!facts[name]?.length) facts[name] = null;
    if (platform !== 'win32') facts.drives = drives;
    facts.junk = junk && junk.filter((item) => item.checked).reduce((sum, item) => sum + item.bytes, 0);
    facts.startup = apps === undefined ? undefined : apps && apps.filter((app) => app.enabled).map(({ id, label }) => ({ id, label }));
    facts.settings = chosen;
    facts.internet = reached;
    // macOS counts reusable cache as used memory, so its number would cause false alarms.
    if (platform !== 'darwin') facts.memory = { used: 1 - os.freemem() / os.totalmem(), apps: await memory().then((list) => list.slice(0, 3).map(({ app }) => app).join(', '), () => '') };
    facts.weak = os.totalmem() < 9e9;
    facts.uptime = os.uptime() / 86400;
    return judge(facts);
  }

  // Makes the chosen changes and remembers how things were. Returns what did not work.
  async function fix(ids, pause = []) {
    const failed = [];
    const before = undo.load() ?? { settings: {}, startup: [] };
    for (const id of ids) {
      try {
        if (Object.hasOwn(WANTED, id)) {
          const setting = find(id);
          before.settings[id] ??= await setting.read();
          undo.save(before);
          await setting.write(setting.values[WANTED[id]]);
        } else if (id === 'startup') {
          for (const app of pause) {
            before.startup = [...new Set([...before.startup, app])];
            undo.save(before);
            await startup.set(app, false);
          }
        } else if (id === 'internet') await run(...(platform === 'win32' ? ['ipconfig', ['/flushdns']] : platform === 'darwin' ? ['dscacheutil', ['-flushcache']] : ['resolvectl', ['flush-caches']]));
        else throw new Error('Unknown improvement');
      } catch (error) { console.error(error); failed.push(id); }
    }
    return failed;
  }

  const canUndo = () => { const saved = undo.load(); return Boolean(saved && (saved.startup.length || Object.keys(saved.settings).length)); };
  // What fails to go back stays saved, so it can be tried again.
  async function restore() {
    const left = { settings: {}, startup: [] };
    const saved = undo.load() ?? left;
    for (const [id, raw] of Object.entries(saved.settings)) await find(id)?.write(raw).catch(() => { left.settings[id] = raw; });
    for (const app of saved.startup) await startup.set(app, true).catch((error) => { if (error.message !== 'Unknown startup app') left.startup.push(app); });
    undo.save(left);
    return !canUndo();
  }
  return { scan, fix, canUndo, restore };
}

module.exports = { createCheckup, judge };

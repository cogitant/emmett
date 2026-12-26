const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { detectSettings, describe } = require('../lib/settings');
const { createProfiles } = require('../lib/profiles');
const { createStartup } = require('../lib/startup');
const { createWallpaper } = require('../lib/wallpaper');
const { createPrefs } = require('../lib/prefs');

const fake = (id, raw, values = { on: '1', off: '0' }) => ({
  id, label: id, values, raw, fallback: 'on',
  async read() { return this.raw; },
  async write(next) { if (this.broken) throw new Error('no'); this.raw = next; },
});
function setup(saved = null) {
  const disk = { state: saved, modes: null };
  const settings = [fake('notifications', null), fake('effects', '1'), fake('awake', 'off', { on: 'on', off: 'off' })];
  const make = () => createProfiles({ settings, load: () => disk.state, save: (s) => { disk.state = structuredClone(s); },
    modes: { load: () => disk.modes, save: (m) => { disk.modes = structuredClone(m); } } });
  return { disk, settings, make, profiles: make() };
}

test('a profile restores exact old values, even after a restart', async () => {
  const { settings, make, profiles } = setup();
  assert.deepEqual(await profiles.activate('focus'), []);
  assert.deepEqual(settings.map((s) => s.raw), ['0', '1', 'on']);
  assert.deepEqual(await make().restore(), []);
  assert.deepEqual(settings.map((s) => s.raw), [null, '1', 'off']);
});

test('switching profiles goes back to the original values, not the first profile', async () => {
  const { settings, profiles } = setup();
  await profiles.activate('focus');
  await profiles.activate('performance');
  assert.deepEqual(settings.map((s) => s.raw), [null, '0', 'off']);
  await profiles.restore();
  assert.deepEqual(settings.map((s) => s.raw), [null, '1', 'off']);
});

test('a failed restore is reported and can be retried', async () => {
  const { disk, settings, profiles } = setup();
  await profiles.activate('focus');
  settings[0].broken = true;
  assert.deepEqual(await profiles.restore(), ['notifications']);
  assert.equal(disk.state.active, 'focus');
  settings[0].broken = false;
  assert.deepEqual(await profiles.restore(), []);
  assert.equal(settings[0].raw, null);
});

test('a manual change survives turning the profile off', async () => {
  const { settings, profiles } = setup();
  await profiles.activate('quiet');
  await profiles.set('effects', 'off');
  await profiles.restore();
  assert.equal(settings[1].raw, '0');
  await assert.rejects(profiles.set('effects', 'constructor'));
});

test('settings adapt to what the machine offers', async () => {
  const awake = { read: async () => 'off', write: async () => {} };
  const none = async () => { throw new Error('missing'); };
  const ids = async (platform, run) => (await detectSettings({ platform, run, awake })).map((s) => s.id);
  assert.deepEqual(await ids('linux', none), ['awake']);
  assert.ok(!(await ids('win32', none)).includes('power'));
  const pc = async (cmd, args) => {
    if (args[0] === '/list') return '381b4222-f694-41f0-9685-ff5bb260df2e *\r\n8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';
    if (args[0] === '/getactivescheme') return 'GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (Balanced)';
    return '\r\n    ToastEnabled    REG_DWORD    0x0\r\n';
  };
  const settings = await detectSettings({ platform: 'win32', run: pc, awake });
  assert.deepEqual((await describe(settings.find((s) => s.id === 'power'))).choices, ['balanced', 'performance']);
  assert.equal((await describe(settings[0])).choice, 'off');
  assert.ok(!settings.some((s) => s.id === 'align'), 'taskbar position needs Windows 11');
});

test('windows startup apps: reads state and only changes listed apps', async () => {
  const writes = [];
  const run = async (cmd, args) => {
    if (args[0] === 'add') return writes.push(args);
    return args[1].includes('StartupApproved')
      ? '    My App    REG_BINARY    030000000000000000000000\r\n'
      : 'HKEY_CURRENT_USER\\...\\Run\r\n    My App    REG_SZ    "C:\\a b\\app.exe" --x\r\n    Other    REG_SZ    o.exe\r\n';
  };
  const startup = createStartup({ platform: 'win32', run });
  assert.deepEqual((await startup.list()).map((a) => [a.id, a.enabled]), [['My App', false], ['Other', true]]);
  await startup.set('Other', false);
  assert.ok(writes[0].includes('030000000000000000000000'));
  await assert.rejects(startup.set('Missing', false));
});

test('linux startup apps: pausing and resuming keeps the rest of the file', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'emmett-test-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const file = path.join(home, '.config/autostart/a.desktop');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const original = '[Desktop Entry]\nName=App\nExec=app\n';
  fs.writeFileSync(file, original);
  const startup = createStartup({ platform: 'linux', home, env: {} });
  await startup.set('a.desktop', false);
  assert.equal((await startup.list())[0].enabled, false);
  await startup.set('a.desktop', true);
  assert.equal(fs.readFileSync(file, 'utf8'), original);
});

test('own modes: create, use, edit and delete, and they survive a restart', async () => {
  const { settings, make, profiles } = setup();
  profiles.saveMode({ name: ' Mine ', color: 'red;', changes: { effects: 'off', awake: 'nonsense', missing: 'on' } });
  const mine = make().list().at(-1);
  assert.deepEqual([mine.name, mine.builtIn, mine.changes.map((c) => c.id)], ['Mine', false, ['effects']]);
  assert.match(mine.color, /^#[0-9a-f]{6}$/);
  await profiles.activate(mine.id);
  assert.equal(settings[1].raw, '0');
  assert.throws(() => profiles.removeMode(mine.id));
  assert.throws(() => profiles.saveMode({ ...mine, changes: { effects: 'on' } }));
  await profiles.restore();
  profiles.removeMode(mine.id);
  assert.ok(!profiles.list().some((p) => p.id === mine.id));
  assert.throws(() => profiles.saveMode({ name: '', changes: { effects: 'off' } }));
  assert.throws(() => profiles.saveMode({ name: 'Empty', changes: {} }));
});

test('an edited built-in mode can go back to its original', () => {
  const { profiles } = setup();
  const focus = () => profiles.list().find((p) => p.id === 'focus');
  profiles.saveMode({ id: 'focus', name: 'Study', changes: { effects: 'off' } });
  assert.deepEqual([focus().name, focus().edited, focus().builtIn], ['Study', true, true]);
  profiles.removeMode('focus');
  assert.deepEqual([focus().name, focus().edited], ['Focus', false]);
});

test('a setting with two registry values restores both exactly', async () => {
  const registry = new Map([['AppsUseLightTheme', '1']]);
  const run = async (cmd, args) => {
    const name = args[3];
    if (args[0] === 'query' && registry.has(name)) return `    ${name}    REG_DWORD    0x${registry.get(name)}`;
    if (args[0] === 'add') return registry.set(name, args[7]);
    if (args[0] === 'delete' && registry.delete(name)) return '';
    throw new Error('missing');
  };
  const settings = await detectSettings({ platform: 'win32', release: '10.0.26200', run, awake: { read: async () => 'off' } });
  const dark = settings.find((s) => s.id === 'dark');
  const before = await dark.read();
  await dark.write(dark.values.on);
  assert.deepEqual([...registry.values()], ['0', '0']);
  assert.equal((await describe(dark)).choice, 'on');
  await dark.write(before);
  assert.deepEqual([...registry], [['AppsUseLightTheme', '1']]);
  assert.ok(settings.some((s) => s.id === 'align'));
});

test('background: undo returns to the picture from before the first change', async () => {
  let saved = null;
  const desk = { 'picture-uri': "'file:///old.png'", 'picture-uri-dark': "'file:///dark.png'" };
  const run = async (cmd, [action, , key, value]) => { if (action === 'set') desk[key] = value; return desk[key] + '\n'; };
  const wallpaper = createWallpaper({ platform: 'linux', run, load: () => saved, save: (s) => { saved = s; } });
  await wallpaper.set(path.resolve("it's.png"));
  await wallpaper.set(path.resolve('two.png'));
  assert.match(desk['picture-uri-dark'], /two\.png'$/);
  assert.equal((await wallpaper.get()).canUndo, true);
  await wallpaper.undo();
  assert.deepEqual(Object.values(desk), ["'file:///old.png'", "'file:///dark.png'"]);
  assert.equal((await wallpaper.get()).canUndo, false);
});

test('background: file names cannot break out of the Windows command', async () => {
  const scripts = [];
  const run = async (cmd, args) => { scripts.push(args.at(-1)); return 'C:\\old.jpg'; };
  await createWallpaper({ platform: 'win32', run, load: () => null, save() {} }).set("C:\\a'; bad \u2019.png");
  assert.ok(scripts[1].includes("'C:\\a''; bad \u2019\u2019.png'"));
});

test('preferences ignore damaged or unknown values', () => {
  const prefs = createPrefs({ load: () => ({ theme: 5, radius: 20, junk: 1 }), save() {} });
  assert.deepEqual([prefs.all().theme, prefs.all().radius, prefs.all().junk], ['auto', 20, undefined]);
  assert.throws(() => prefs.set('radius', 99));
  assert.throws(() => prefs.set('constructor', 1));
});

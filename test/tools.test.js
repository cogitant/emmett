const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { calculate, convert, password, contrast, readableOn } = require('../ui/tools');
const { COLOURS, FACES, MOODS, MARK, AVATAR } = require('../ui/brand');
const share = require('../lib/share');
const { createMarket } = require('../lib/market');
const { createCheckup, judge } = require('../lib/checkup');
const { createPrefs } = require('../lib/prefs');
const findBigFiles = require('../lib/bigfiles');

test('calculator', () => {
  for (const [text, answer] of [['1+2*3', 7], ['(1+2)*3', 9], ['0.1+0.2', 0.3], ['-2^2', -4], ['2^-1', 0.5], ['2^3^2', 512], ['50%', 0.5], ['200×15%', 30], ['1,5+1', 2.5], ['8÷4−1', 1]]) assert.equal(calculate(text), answer, text);
  for (const bad of ['', '2+', '(1', '1/0', 'alert(1)', '1 2', '1.2.3']) assert.throws(() => calculate(bad), bad);
});
test('converter', () => {
  assert.equal(convert('Length', 'Miles', 'Kilometres', 1), 1.609344);
  assert.equal(convert('Temperature', 'Fahrenheit', 'Celsius', 212), 100);
  assert.equal(convert('Temperature', 'Celsius', 'Kelvin', 0), 273.15);
});
test('passwords have the right length and mix', () => {
  for (let i = 0; i < 50; i++) assert.match(password(8, true), /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d]).{8}$/);
  assert.match(password(20, false), /^[a-zA-Z\d]{20}$/);
});
test('contrast', () => {
  assert.equal(Math.round(contrast('#000000', '#ffffff')), 21);
  assert.equal(readableOn('#ffe600'), '#10201f');
});
test('the mark and avatar are complete, and every mood shows a face', () => {
  assert.doesNotMatch(MARK + AVATAR + Object.values(COLOURS).join(), /undefined|NaN/);
  const css = fs.readFileSync(path.join(__dirname, '..', 'ui', 'brand.css'), 'utf8');
  for (const mood of MOODS) assert.ok(css.includes(`[data-mood="${mood}"]`), mood);
  for (const face of Object.keys(FACES)) assert.ok(css.includes(`.${face}`), face);
  const used = fs.readdirSync(path.join(__dirname, '..', 'ui')).filter((file) => file.endsWith('.js')).map((file) => fs.readFileSync(path.join(__dirname, '..', 'ui', file), 'utf8')).join();
  for (const [, mood] of used.matchAll(/buddy\.(?:show|stay)\('(\w+)'/g)) assert.ok(MOODS.includes(mood), mood);
});
const themed = { id: 'ownabc', name: 'Mine', blur: 0, bg: '#000000', card: '#111111', text: '#ffffff', accent: '#ff0000', nav: '#222222', blob1: '#333333', blob2: '#333333', blob3: '#333333' };
test('a shared setup survives the trip and leaves private things behind', () => {
  const prefs = createPrefs({ load: () => null, save() {} });
  prefs.set('themes', [themed]);
  prefs.set('theme', 'ownabc');
  prefs.set('shortcuts', [{ keys: 'Control+Alt+B', target: 'app:C:\\Secret\\bank.exe' }, { keys: 'Control+Alt+F', target: 'mode:focus' }]);
  const text = share.pack({ prefs: prefs.all(), modes: [], pick: ['look', 'shortcuts'], name: 'My look', by: '' });
  assert.doesNotMatch(text, /bank/);
  const content = share.read(text);
  const other = createPrefs({ load: () => null, save() {} });
  for (const [key, value] of Object.entries(share.merge(other.all(), content, ['look', 'shortcuts']))) other.set(key, value);
  assert.equal(other.all().theme, other.all().themes[0].id);
  assert.notEqual(other.all().theme, 'ownabc');
  assert.deepEqual(other.all().shortcuts.map(({ target }) => target), ['launcher', 'mode:focus']);
  // Trying the same file twice adds nothing new.
  assert.equal(share.merge(other.all(), content, ['themes']).themes.length, 1);
});
test('a hostile shared file changes nothing it should not', () => {
  for (const bad of ['', '[]', '{}', 'null', '{"format":"emmett","version":2}', '{"format":"emmett","version":1}', 'x'.repeat(600000)]) assert.throws(() => share.read(bad));
  const content = share.read(JSON.stringify({ format: 'emmett', version: 1, name: 'x\u202e\n', background: true, look: { theme: 'dark', accent: 'url(x)', live: 1 }, layout: { nav: 'evil', zoom: 9999 },
    shortcuts: { shortcuts: [{ keys: 'Control+Alt+X', target: 'app:cmd', extra: 1 }] }, themes: [{ ...themed, bg: 'red;x' }, 5], modes: [{ name: 'M', color: 'x', changes: { power: 'balanced', __proto__x: 'on' } }] }));
  assert.deepEqual(content.look, { theme: 'dark' });
  assert.equal(content.name, 'x');
  assert.deepEqual([content.layout, content.themes, content.background], [undefined, undefined, undefined]);
  assert.deepEqual(content.shortcuts?.shortcuts ?? [], []);
  assert.deepEqual(content.modes, [{ name: 'M', blurb: '', color: '#2f9e8f', changes: { power: 'balanced' } }]);
});
test('the marketplace reads the included shelf and skips broken community files', async () => {
  const good = JSON.stringify({ format: 'emmett', version: 1, name: 'Good', look: { theme: 'dark' } });
  const asked = [];
  const fetch = async (url) => { asked.push(url); return { ok: true, status: 200, text: async () => (url.includes('api.github.com')
    ? JSON.stringify([{ type: 'file', name: 'good.emmett', size: 10 }, { type: 'file', name: 'bad.emmett', size: 10 }, { type: 'file', name: '..%2fx.emmett', size: 1 }, { type: 'file', name: 'huge.emmett', size: 9e9 }]) : url.endsWith('good.emmett') ? good : 'oops') }; };
  const market = createMarket({ dir: path.join(__dirname, '..', 'market'), fetch });
  assert.equal((await market.included()).length, 8);
  assert.deepEqual((await market.community('a/b')).map(({ content }) => content.name), ['Good']);
  assert.equal(asked.length, 3);
});
test('shortcuts need two helper keys and a known kind of target', () => {
  const prefs = createPrefs({ load: () => null, save() {} });
  for (const bad of [{ keys: 'Control+C', target: 'launcher' }, { keys: 'Control+Alt+K', target: 'run:cmd' }, { keys: 'Control+Alt+', target: 'launcher' }, null]) assert.throws(() => prefs.set('shortcuts', [bad]));
  prefs.set('shortcuts', [{ keys: 'Control+Shift+F5', target: 'view:notes' }]);
});
test('the checkup reports real problems, ignores harmless ones and admits what it could not read', () => {
  const found = judge({ drives: [{ name: 'C:', free: 5e9, total: 200e9 }, { name: 'D:', free: 9e11, total: 1e12 }], devices: [{ name: 'Old port', code: 22 }, { name: 'Card', code: 28 }, { name: 'Pad', code: 10 }],
    services: [{ name: 'Fine', code: 0 }, { name: 'Broken', code: 1067 }], crashes: null, uptime: 3, busy: [{ name: 'app', share: 0.5 }], settings: { power: 'saver', capture: 'off' } });
  const of = (level) => found.filter((item) => item.level === level).map(({ id }) => id);
  assert.deepEqual(of('bad'), ['driveC:', 'busyapp', 'drivers', 'devices', 'services']);
  assert.deepEqual([of('tip'), of('unknown'), of('ok')], [['power'], ['crashes'], ['uptime']]);
});
test('improvements can be undone, and a failed undo is kept', async () => {
  let saved = null; let raw = 'old'; let stuck = true; const apps = { a: true };
  const checkup = createCheckup({ platform: 'linux', settings: [{ id: 'power', values: { balanced: 'new' }, read: async () => raw, write: async (value) => { if (value === 'old' && stuck) throw new Error('no'); raw = value; } }],
    startup: { set: async (id, on) => { apps[id] = on; } }, undo: { load: () => saved, save: (value) => { saved = structuredClone(value); } } });
  assert.deepEqual(await checkup.fix(['power', 'startup', 'nonsense'], ['a']), ['nonsense']);
  assert.deepEqual(await checkup.fix(['power']), []);
  assert.deepEqual([raw, apps.a, checkup.canUndo()], ['new', false, true]);
  assert.equal(await checkup.restore(), false);
  stuck = false;
  assert.equal(await checkup.restore(), true);
  assert.deepEqual([raw, apps.a, checkup.canUndo()], ['old', true, false]);
});
test('reset keeps own themes, designs and language', () => {
  const theme = { id: 'ownabc', name: 'Mine', blur: 0, bg: '#000000', card: '#111111', text: '#ffffff', accent: '#ff0000', nav: '#222222', blob1: '#333333', blob2: '#333333', blob3: '#333333' };
  const prefs = createPrefs({ load: () => null, save() {} });
  prefs.set('themes', [theme]);
  prefs.set('radius', 3);
  prefs.set('language', 'es');
  prefs.reset();
  assert.deepEqual([prefs.all().themes.length, prefs.all().radius, prefs.all().language], [1, 12, 'es']);
  assert.throws(() => prefs.set('themes', [{ ...theme, bg: 'url(x)' }]));
  assert.throws(() => prefs.set('live', { style: 'glow', colors: ['#000000'], seed: 1, soft: 1, grain: 1, speed: 1 }));
});
test('large file finder skips hidden, system and linked folders', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emmett-big-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [dir, size] of [['Videos', 300], ['.hidden', 900], ['AppData', 900], ['Docs', 50]]) { fs.mkdirSync(path.join(root, dir)); fs.writeFileSync(path.join(root, dir, 'f'), Buffer.alloc(size)); }
  fs.symlinkSync(path.join(root, 'AppData'), path.join(root, 'link'), 'junction');
  const { files, complete } = await findBigFiles(root, { min: 100 });
  assert.deepEqual([files.map((f) => f.folder), complete], [['Videos'], true]);
});
test('every translation keeps its placeholders', () => {
  const dir = path.join(__dirname, '..', 'locales');
  const marks = (text) => (text.match(/\{\d\}/g) ?? []).sort().join();
  for (const file of fs.readdirSync(dir)) for (const [english, other] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')))) {
    assert.equal(marks(other), marks(english), `${file}: ${english}`);
    assert.ok(other.trim(), `${file}: ${english}`);
  }
});

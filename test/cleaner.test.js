const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createCleaner } = require('../lib/cleaner');

const OLD = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

function setup(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'emmett-test-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const put = (file, { old = false, size = 10 } = {}) => {
    const full = path.join(home, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, 'x'.repeat(size));
    if (old) for (let p = full; p !== home; p = path.dirname(p)) fs.utimesSync(p, OLD, OLD);
    return full;
  };
  const make = (options = {}) => createCleaner({
    platform: 'win32', home, env: { LOCALAPPDATA: path.join(home, 'Local') }, tmp: path.join(home, 'Temp'),
    protectedDirs: [path.join(home, 'Documents')],
    run: async () => { throw new Error('no commands in tests'); }, ...options,
  });
  return { home, put, make };
}
const bytes = (scan, id) => scan.find((item) => item.id === id).bytes;

test('temp: removes old entries and keeps recent or partly recent ones', async (t) => {
  const { put, make } = setup(t);
  const old = put('Temp/old/a.txt', { old: true });
  const mixedOld = put('Temp/mixed/a.txt', { old: true });
  const mixedNew = put('Temp/mixed/b.txt');
  const recent = put('Temp/recent.txt');
  const cleaner = make();
  assert.equal(bytes(await cleaner.scan(), 'temp'), 10);
  assert.deepEqual(await cleaner.clean(['temp']), { freed: 10, skipped: 0 });
  assert.ok(!fs.existsSync(path.dirname(old)));
  for (const file of [mixedOld, mixedNew, recent]) assert.ok(fs.existsSync(file), file);
});

test('only the chosen category is cleaned, and scanning deletes nothing', async (t) => {
  const { put, make } = setup(t);
  const crash = put('Local/CrashDumps/a.dmp');
  const npm = put('Local/npm-cache/_cacache/b');
  const history = put('Local/Google/Chrome/User Data/Default/History');
  const cache = put('Local/Google/Chrome/User Data/Default/Cache/f');
  await make().scan();
  assert.ok(fs.existsSync(crash));
  await make().clean(['crashes', 'browsers', 'nonsense']);
  assert.ok(!fs.existsSync(crash) && !fs.existsSync(cache));
  assert.ok(fs.existsSync(npm) && fs.existsSync(history));
});

test('links are never followed into protected folders', async (t) => {
  const { home, put, make } = setup(t);
  const doc = put('Documents/keep.txt');
  put('Local/CrashDumps/a.dmp');
  fs.symlinkSync(path.join(home, 'Documents'), path.join(home, 'Local/CrashDumps/link'), 'junction');
  fs.mkdirSync(path.join(home, 'Local/pip'), { recursive: true });
  fs.symlinkSync(path.join(home, 'Documents'), path.join(home, 'Local/pip/Cache'), 'junction');
  await make().clean(['crashes', 'developer']);
  assert.ok(fs.existsSync(doc));
});

test('a temp setting that points at the wrong place is ignored', async (t) => {
  const { home, put, make } = setup(t);
  const doc = put('Documents/Temp/keep.txt', { old: true });
  const other = put('Projects/keep.txt', { old: true });
  await make({ tmp: path.join(home, 'Documents', 'Temp') }).clean(['temp']);
  await make({ tmp: path.join(home, 'Projects') }).clean(['temp']);
  assert.ok(fs.existsSync(doc) && fs.existsSync(other));
});

test('linux works when the documents folder is reported as home', async (t) => {
  const { home, put, make } = setup(t);
  put('.cache/thumbnails/a.png');
  const cleaner = make({ platform: 'linux', env: {}, protectedDirs: [home] });
  assert.equal(bytes(await cleaner.scan(), 'thumbnails'), 10);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { createTidy } = require('../lib/tidy');
const { unusedTabs } = require('../browser-extension/background');

function setup(options = {}) {
  const win = (id, extra) => ({ id, pid: Number(id), app: `app${id}`, title: id, active: false, minimized: false, fullscreen: false, ...extra });
  const world = { away: 0, windows: [win('1', { active: true }), win('2')], acts: [] };
  const tidy = createTidy({
    ownPid: 99, idleSeconds: () => world.away, options: () => ({ minutes: 5, action: 'minimize', keep: [], ...options }),
    screen: { list: async () => world.windows, act: async (w, close) => { world.acts.push([w.id, close]); } },
  });
  return { win, world, tidy, wait: async (minutes) => { for (let i = 0; i < minutes; i++) await tidy.tick(60); } };
}

test('tidy waits the full time, acts once, and starts again after use', async () => {
  const { world, wait } = setup();
  await wait(5);
  assert.deepEqual(world.acts, []);
  await wait(1);
  assert.deepEqual(world.acts, [['2', false]]);
  await wait(20);
  assert.equal(world.acts.length, 1);
  world.windows[1].active = true;
  await wait(1);
  world.windows[1].active = false;
  await wait(4);
  assert.equal(world.acts.length, 1);
  await wait(1);
  assert.equal(world.acts.length, 2);
});

test('tidy does not count time away from the computer', async () => {
  const { world, wait } = setup();
  await wait(3);
  world.away = 600;
  await wait(60);
  assert.deepEqual(world.acts, []);
});

test('tidy leaves the active, kept, fullscreen and own windows alone', async () => {
  const { win, world, wait } = setup({ action: 'close', keep: ['Editor.exe'] });
  world.windows = [win('1', { active: true }), win('3', { app: 'editor' }), win('4', { fullscreen: true }), win('99'), win('5', { minimized: true })];
  await wait(30);
  assert.deepEqual(world.acts, [['5', true]]);
});

test('tab extension keeps tabs in use', () => {
  const now = 1e9;
  const old = { lastAccessed: now - 6 * 60000, groupId: -1 };
  const tabs = [{ ...old, id: 1 }, { ...old, id: 2, active: true }, { ...old, id: 3, pinned: true }, { ...old, id: 4, audible: true },
    { ...old, id: 5, groupId: 7 }, { id: 6, lastAccessed: now - 60000, groupId: -1 }, { id: 7, groupId: -1 }];
  assert.deepEqual(unusedTabs(tabs, 5, now).map((tab) => tab.id), [1]);
});

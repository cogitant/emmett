const { randomUUID } = require('node:crypto');

const PROFILES = [
  { id: 'focus', name: 'Focus', color: '#2f9e8f', blurb: 'For deep work or study', changes: { notifications: 'off', awake: 'on' } },
  { id: 'quiet', name: 'No Distraction', color: '#6c7fd8', blurb: 'The calmest screen possible', changes: { notifications: 'off', dock: 'off', effects: 'off', icons: 'off', awake: 'on' } },
  { id: 'performance', name: 'Performance', color: '#e0673c', blurb: 'For heavy apps', changes: { power: 'performance', effects: 'off', animations: 'off', winmotion: 'off' } },
  { id: 'battery', name: 'Battery Saver', color: '#5aa845', blurb: 'For time away from a charger', changes: { power: 'saver', effects: 'off', seconds: 'off', awake: 'off' } },
  { id: 'gaming', name: 'Gaming', color: '#c13fd0', blurb: 'Full power, no interruptions', changes: { power: 'performance', gamemode: 'on', capture: 'off', notifications: 'off', effects: 'off', awake: 'on' } },
  { id: 'movie', name: 'Movie', color: '#b83a55', blurb: 'Dark, quiet and always awake', changes: { notifications: 'off', dark: 'on', awake: 'on' } },
  { id: 'presenting', name: 'Presenting', color: '#2f83c9', blurb: 'A tidy screen to share', changes: { notifications: 'off', icons: 'off', dock: 'off', awake: 'on' } },
  { id: 'night', name: 'Night', color: '#4b4fa8', blurb: 'Easier on your eyes after dark', changes: { dark: 'on', warm: 'on', notifications: 'off' } },
  { id: 'creative', name: 'Creative', color: '#d99a1c', blurb: 'Speed with all the visual polish', changes: { power: 'performance', effects: 'on', animations: 'on', awake: 'on' } },
  { id: 'minimal', name: 'Minimal', color: '#7d8a89', blurb: 'Only the essentials on your desktop', changes: { icons: 'off', search: 'hidden', taskview: 'off', dock: 'off', seconds: 'off' } },
];

// state = { active: profile id or null, before: { settingId: raw value to put back } }
// `modes` stores the user's own profiles, and edited built-in ones under their original id.
function createProfiles({ settings, load, save, modes }) {
  let own = modes.load() ?? {};
  const storeModes = (next) => { modes.save(next); own = next; };
  const all = () => [
    ...PROFILES.map((profile) => own[profile.id] ?? profile),
    ...Object.values(own).filter(({ id }) => !PROFILES.some((profile) => profile.id === id)),
  ];
  let state = load() ?? { active: null, before: {} };
  const find = (id) => settings.find((setting) => setting.id === id);
  const store = (next) => { save(next); state = next; };

  const changesFor = (profile) => Object.entries(profile.changes)
    .map(([id, choice]) => ({ setting: find(id), choice }))
    .filter(({ setting, choice }) => setting && Object.hasOwn(setting.values, choice));

  const list = () => all().map((profile) => ({
    id: profile.id, name: profile.name, blurb: profile.blurb, color: profile.color, active: state.active === profile.id,
    builtIn: PROFILES.some(({ id }) => id === profile.id), edited: Object.hasOwn(own, profile.id),
    changes: changesFor(profile).map(({ setting, choice }) => ({ id: setting.id, label: setting.label, choice })),
  })).filter((profile) => profile.changes.length);

  // Settings that fail to go back stay saved, so the user can try again.
  async function restore() {
    const failed = {};
    const problems = [];
    for (const [id, raw] of Object.entries(state.before)) {
      const setting = find(id);
      if (!setting) continue;
      try { await setting.write(raw); } catch { failed[id] = raw; problems.push(setting.label); }
    }
    store({ active: problems.length ? state.active : null, before: failed });
    return problems;
  }

  async function activate(id) {
    const profile = all().find((p) => p.id === id);
    if (!profile) throw new Error('Unknown profile');
    if (state.active) {
      const problems = await restore();
      if (problems.length) return problems;
    }
    const changes = changesFor(profile);
    const before = {};
    for (const { setting } of changes) before[setting.id] = await setting.read();
    // Saved before anything changes, so a crash halfway can still be undone.
    store({ active: id, before });
    const problems = [];
    for (const { setting, choice } of changes) {
      try { await setting.write(setting.values[choice]); } catch { problems.push(setting.label); }
    }
    return problems;
  }

  async function set(id, choice) {
    const setting = find(id);
    if (!setting || !Object.hasOwn(setting.values, choice)) throw new Error('Unknown setting');
    await setting.write(setting.values[choice]);
    // A manual choice wins: turning the profile off later must not undo it.
    if (id in state.before) {
      const { [id]: _, ...before } = state.before;
      store({ ...state, before });
    }
  }

  // Keep-awake ends when Emmett closes, so an active profile needs it switched on again.
  async function resume() {
    if ('awake' in state.before) await find('awake').write('on');
  }

  const text = (value, max) => String(value ?? '').trim().slice(0, max);

  // Saves a new mode, or replaces the one with the same id.
  function saveMode({ id, name, blurb, color, changes }) {
    if (id && !all().some((profile) => profile.id === id)) throw new Error('Unknown profile');
    if (id && id === state.active) throw new Error('Turn the profile off first');
    const mode = {
      id: id || `own-${randomUUID()}`, name: text(name, 40), blurb: text(blurb, 80),
      color: /^#[0-9a-f]{6}$/i.test(color) ? color : '#2f9e8f',
      changes: Object.fromEntries(Object.entries(changes ?? {}).filter(([key, choice]) => find(key) && Object.hasOwn(find(key).values, choice))),
    };
    if (!mode.name || !Object.keys(mode.changes).length) throw new Error('A mode needs a name and a change');
    storeModes({ ...own, [mode.id]: mode });
  }

  // Deletes the user's own mode, or returns an edited built-in one to its original.
  function removeMode(id) {
    if (id === state.active) throw new Error('Turn the profile off first');
    const { [id]: _, ...rest } = own;
    storeModes(rest);
  }

  // The user's own modes as stored, to undo an import.
  const backup = () => own;
  return { list, activate, restore, set, resume, saveMode, removeMode, backup, putBack: storeModes };
}

module.exports = { createProfiles };

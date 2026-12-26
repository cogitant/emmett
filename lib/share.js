const { randomUUID } = require('node:crypto');
const { valid } = require('./prefs');

// A shared file holds looks and choices only: never notes, tasks, favourites, app names or anything about the computer.
const GROUPS = {
  look: ['theme', 'accent', 'motion', 'ambient', 'ambientStyle', 'ambientSpeed', 'glow', 'radius'],
  layout: ['nav', 'labels', 'zoom', 'opening', 'startView', 'parts', 'home'],
  avatar: ['buddy', 'skin', 'buddySize'],
  tools: ['tidyMinutes', 'tidyAction', 'timerFocus', 'timerBreak', 'breaksMinutes'],
  shortcuts: ['shortcuts'],
};
const THEME = ['id', 'name', 'blur', 'bg', 'card', 'text', 'accent', 'nav', 'blob1', 'blob2', 'blob3'];
const DESIGN = ['id', 'name', 'style', 'colors', 'seed', 'soft', 'grain', 'speed'];
const only = (item, keys) => Object.fromEntries(keys.filter((key) => Object.hasOwn(item, key)).map((key) => [key, item[key]]));
const line = (value, max) => (typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, max) : '');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
// Shortcuts to someone's own modes or apps mean nothing on another computer.
const portable = ({ target }) => !/^(app:|mode:own)/.test(target);

// `pick` lists what to include: a group, 'themes', 'designs', 'modes', or one item such as 'theme:own123'.
function pack({ prefs, modes, pick, name, by }) {
  const wants = (kind, id) => pick.includes(`${kind}s`) || pick.includes(`${kind}:${id}`);
  const file = { format: 'emmett', version: 1, name: line(name, 40) || 'My setup', by: line(by, 40) };
  for (const [group, keys] of Object.entries(GROUPS)) if (pick.includes(group)) file[group] = only(prefs, keys);
  if (file.shortcuts) file.shortcuts = { shortcuts: file.shortcuts.shortcuts.filter(portable) };
  file.themes = prefs.themes.filter((theme) => wants('theme', theme.id) || file.look?.theme === theme.id);
  file.designs = prefs.designs.filter((design) => wants('design', design.id));
  file.modes = modes.filter((mode) => (mode.edited && pick.includes('modes')) || pick.includes(`mode:${mode.id}`))
    .map((mode) => ({ name: mode.name, blurb: mode.blurb, color: mode.color, changes: Object.fromEntries(mode.changes.map(({ id, choice }) => [id, choice])) }));
  for (const kind of ['themes', 'designs', 'modes']) if (!file[kind].length) delete file[kind];
  return JSON.stringify(file, null, 1);
}

// Reads a file from someone else. Everything unknown or out of range is dropped, so a file can only ever change looks and choices.
function read(text) {
  if (typeof text !== 'string' || text.length > 500000) throw new Error('Not an Emmett file');
  let file;
  try { file = JSON.parse(text); } catch { throw new Error('Not an Emmett file'); }
  if (!isObject(file) || file.format !== 'emmett' || file.version !== 1) throw new Error('Not an Emmett file');
  const clean = { name: line(file.name, 40) || 'Shared setup', by: line(file.by, 40) };
  for (const [group, keys] of Object.entries(GROUPS)) {
    if (!isObject(file[group])) continue;
    const good = Object.fromEntries(keys.filter((key) => Object.hasOwn(file[group], key) && valid(key, file[group][key])).map((key) => [key, file[group][key]]));
    if (good.shortcuts) good.shortcuts = good.shortcuts.filter(portable).map(({ keys, target }) => ({ keys, target }));
    if (Object.keys(good).length) clean[group] = good;
  }
  const items = (kind, keep) => {
    const good = (Array.isArray(file[kind]) ? file[kind].slice(0, 50) : []).filter(isObject).map(keep).filter(Boolean);
    if (good.length) clean[kind] = good;
  };
  items('themes', (item) => { const theme = { ...only(item, THEME), name: line(item.name, 40) }; return valid('themes', [theme]) && theme; });
  items('designs', (item) => { const design = { ...only(item, DESIGN), name: line(item.name, 40) }; return valid('designs', [design]) && design; });
  items('modes', (item) => {
    const changes = isObject(item.changes) ? Object.fromEntries(Object.entries(item.changes).slice(0, 80).filter(([key, value]) => /^[a-z]{1,30}$/i.test(key) && typeof value === 'string' && value.length < 30)) : {};
    return line(item.name, 40) && Object.keys(changes).length ? { name: line(item.name, 40), blurb: line(item.blurb, 80), color: /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : '#2f9e8f', changes } : null;
  });
  if (Object.keys(clean).length === 2) throw new Error('Nothing in this file can be used');
  return clean;
}

// Works out the new preferences. Shared themes and designs are added beside the user's own, never over them.
function merge(prefs, content, chosen) {
  const next = {};
  const renamed = new Map();
  const add = (kind) => {
    const list = [...prefs[kind]];
    for (const item of content[kind]) {
      const same = list.find((other) => JSON.stringify({ ...other, id: '' }) === JSON.stringify({ ...item, id: '' }));
      const id = same?.id ?? `own${randomUUID().replaceAll('-', '').slice(0, 14)}`;
      renamed.set(item.id, id);
      if (!same) list.push({ ...item, id });
    }
    next[kind] = list.slice(0, 50);
  };
  for (const kind of ['themes', 'designs']) if (content[kind] && (chosen.includes(kind) || (kind === 'themes' && chosen.includes('look')))) add(kind);
  for (const group of Object.keys(GROUPS)) if (content[group] && chosen.includes(group)) Object.assign(next, content[group]);
  if (renamed.has(next.theme)) next.theme = renamed.get(next.theme);
  else if (next.theme?.startsWith('own')) delete next.theme;
  // Keeps the user's own app shortcuts, and lets their keys win.
  if (next.shortcuts) next.shortcuts = [...prefs.shortcuts, ...next.shortcuts.filter(({ keys }) => !prefs.shortcuts.some((mine) => mine.keys === keys))].slice(0, 50);
  return next;
}

module.exports = { pack, read, merge, GROUPS };

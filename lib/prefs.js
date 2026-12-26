// Every preference: its default, and a check that a value is allowed.
const oneOf = (...allowed) => (value) => allowed.includes(value);
const bool = (value) => typeof value === 'boolean';
const whole = (min, max) => (value) => Number.isInteger(value) && value >= min && value <= max;
const names = (value) => Array.isArray(value) && value.length <= 100 && value.every((name) => typeof name === 'string' && name.length <= 80);
const hex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const named = (v) => /^own[0-9a-z]{1,20}$/.test(v.id) && typeof v.name === 'string' && v.name.length > 0 && v.name.length <= 40;
const looks = (v) => v !== null && typeof v === 'object' && ['glow', 'waves', 'hills', 'stars', 'pixels', 'rings', 'dots', 'beams'].includes(v.style)
  && Array.isArray(v.colors) && v.colors.length >= 2 && v.colors.length <= 6 && v.colors.every(hex)
  && whole(1, 1e6)(v.seed) && whole(0, 100)(v.soft) && whole(0, 100)(v.grain) && whole(0, 10)(v.speed);
const ownTheme = (v) => v !== null && typeof v === 'object' && named(v) && whole(0, 40)(v.blur)
  && ['bg', 'card', 'text', 'accent', 'nav', 'blob1', 'blob2', 'blob3'].every((key) => hex(v[key]));
const list = (valid) => (value) => Array.isArray(value) && value.length <= 50 && value.every(valid);
// The user's own work stays when the preferences are reset.
const KEEP = ['themes', 'designs', 'language', 'shortcuts', 'market', 'online', 'agreed'];
// Two helper keys at least, so a shortcut can never take over something like Ctrl+C everywhere.
const shortcut = (v) => v !== null && typeof v === 'object' && /^((Control|Alt|Shift|Super)\+){2,4}([A-Z0-9]|F\d{1,2}|Space|Up|Down|Left|Right)$/.test(v.keys)
  && typeof v.target === 'string' && v.target.length <= 300 && /^(launcher$|(view|mode|action|app):.)/.test(v.target);
const PREFS = {
  theme: ['auto', (v) => typeof v === 'string' && /^[a-z0-9-]{1,30}$/.test(v)],
  accent: ['', (v) => typeof v === 'string' && /^(#[0-9a-f]{6})?$/i.test(v)],
  motion: ['auto', oneOf('auto', 'full', 'off')],
  ambient: [true, bool],
  ambientStyle: ['drift', oneOf('drift', 'pulse', 'orbit', 'float')],
  ambientSpeed: [2, whole(1, 3)],
  glow: [false, bool],
  themes: [[], list(ownTheme)],
  designs: [[], list((v) => looks(v) && named(v))],
  live: [null, (v) => v === null || looks(v)],
  background: [false, bool],
  buddy: [true, bool],
  skin: ['plum', oneOf('plum', 'blue', 'green', 'grey', 'theme')],
  buddySize: [64, oneOf(48, 64, 96)],
  shortcuts: [[{ keys: 'Control+Shift+Space', target: 'launcher' }], list(shortcut)],
  market: ['', (v) => typeof v === 'string' && /^([\w-]{1,39}\/[\w.-]{1,100})?$/.test(v)],
  online: [null, (v) => v === null || bool(v)], // null: not asked yet, which counts as no.
  agreed: [0, whole(0, 999)],
  proMenu: [true, bool],
  language: ['auto', (v) => typeof v === 'string' && /^[a-z]{2,4}$/.test(v)],
  breaksOn: [false, bool],
  breaksMinutes: [20, whole(5, 180)],
  radius: [12, whole(0, 24)],
  opening: ['pixels', oneOf('pixels', 'fade', 'none')],
  startView: ['home', (v) => typeof v === 'string' && /^[a-z]{1,20}$/.test(v)],
  startMinimized: [false, bool],
  startMode: ['', (v) => typeof v === 'string' && v.length <= 60],
  nav: ['left', oneOf('left', 'right', 'bottom')],
  labels: [true, bool],
  zoom: [100, oneOf(90, 100, 110, 125)],
  parts: [['modes', 'launcher', 'checkup', 'tidy', 'storage', 'optimize', 'desktop', 'appearance', 'market'], names],
  home: [['tips', 'gauges', 'modes', 'activity', 'details'], names],
  tidyOn: [false, bool],
  tidyMinutes: [5, whole(1, 240)],
  tidyAction: ['minimize', oneOf('minimize', 'close')],
  // Closing a terminal stops whatever runs in it, so terminals start on this list.
  tidyKeep: [['WindowsTerminal', 'Terminal', 'powershell', 'cmd'], names],
  timerFocus: [25, whole(1, 180)],
  timerBreak: [5, whole(1, 60)],
  timerMode: ['', (v) => typeof v === 'string' && v.length <= 60],
};

function createPrefs({ load, save }) {
  const saved = load() ?? {};
  const current = Object.fromEntries(Object.entries(PREFS).map(([key, [fallback, valid]]) =>
    [key, valid(saved[key]) ? saved[key] : fallback]));
  return {
    all: () => ({ ...current }),
    reset() {
      const next = Object.fromEntries(Object.entries(PREFS).map(([key, [fallback]]) => [key, KEEP.includes(key) ? current[key] : fallback]));
      save(next);
      Object.assign(current, next);
    },
    set(key, value) {
      if (!Object.hasOwn(PREFS, key) || !PREFS[key][1](value)) throw new Error('Unknown preference');
      save({ ...current, [key]: value });
      current[key] = value;
    },
  };
}

const valid = (key, value) => Object.hasOwn(PREFS, key) && Boolean(PREFS[key][1](value));
module.exports = { createPrefs, valid };

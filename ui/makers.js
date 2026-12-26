// Makers: your own themes and your own desktop backgrounds.
const newId = () => `own${Date.now().toString(36)}`;
const colourInput = (value, label, oninput) => el('input', { type: 'color', value, ariaLabel: label, oninput: (event) => oninput(event.target.value) });
const slider = (value, min, max, oninput) => el('input', { type: 'range', min, max, value, oninput: (event) => oninput(Number(event.target.value)) });
const hexOf = (css) => {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  return `#${[...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('')}`;
};

const THEME_COLOURS = { bg: 'Background', card: 'Panels', text: 'Text', accent: 'Buttons', nav: 'Menu', blob1: 'Glow one', blob2: 'Glow two', blob3: 'Glow three' };
function editTheme(theme) {
  // A new theme starts from the look you have now.
  const probe = el('i');
  document.body.append(probe);
  const now = (name) => { probe.style.color = `var(--${name})`; return hexOf(getComputedStyle(probe).color); };
  const draft = theme ? { ...theme } : { id: newId(), name: '', blur: 12, ...Object.fromEntries(Object.keys(THEME_COLOURS).map((key) => [key, now(key.startsWith('blob') ? 'accent' : key)])) };
  probe.remove();

  const name = el('input', { type: 'text', value: draft.name, maxLength: 40 });
  const note = el('p', { role: 'status' });
  const sample = el('div', { className: 'theme-sample' }, el('i'), el('div', { className: 'card' }, el('strong', {}, 'This is how it looks'), el('p', { className: 'muted' }, 'Smaller text looks like this.'), el('span', { className: 'primary' }, 'Button')));
  const preview = () => {
    for (const [key, value] of Object.entries(themeVars(draft))) sample.style.setProperty(key, value);
    const weak = contrast(draft.text, draft.bg) < 4.5 || contrast(draft.text, draft.card) < 4.5;
    note.textContent = weak ? t('This text will be hard to read. Pick colours further apart.') : '';
  };
  const dialog = openDialog(theme ? 'Edit theme' : 'Make your own theme', [
    sample, note,
    el('label', { className: 'field' }, 'Name', name),
    el('div', { className: 'rows' }, ...Object.entries(THEME_COLOURS).map(([key, label]) => row(label, '', colourInput(draft[key], t(label), (value) => { draft[key] = value; preview(); }))),
      row('Glass blur', 'How frosted the panels look', slider(draft.blur, 0, 40, (value) => { draft.blur = value; preview(); }))),
  ], 'Save theme', async () => {
    draft.name = name.value.trim();
    if (!draft.name) return 'Give it a name.';
    await setPref('themes', [...prefs.themes.filter((other) => other.id !== draft.id), draft]);
    await setPref('accent', '');
    await setPref('theme', draft.id);
    applyLook();
    colourWindowButtons();
    await show('appearance', true);
    say('{0} is saved.', draft.name);
  });
  preview();
  return dialog;
}

// The background maker keeps its picture while you visit other screens.
let making = { ...BACKGROUNDS.aurora };
function backgroundMaker(use) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('Preview of your background'));
  const pause = playBackground(canvas, () => (moves() ? making : { ...making, speed: 0 }));
  const resting = setInterval(() => pause(!document.hidden && document.hasFocus()), 500);
  const change = (key) => (value) => { making = { ...making, [key]: value }; };
  const controls = el('div', { className: 'rows' });
  function draw() {
    const { colors } = making;
    const set = (i) => (value) => change('colors')(making.colors.map((color, j) => (i === j ? value : color)));
    controls.replaceChildren(
      row('Style', '', dropdown(STYLES, making.style, (event) => change('style')(event.target.value))),
      el('div', { className: 'row wrap' }, el('span', { className: 'text' }, el('strong', {}, 'Colours'), el('br'), el('span', { className: 'muted' }, 'The first one fills the back')),
        el('span', { className: 'actions' }, ...colors.map((color, i) => colourInput(color, `${t('Colours')} ${i + 1}`, set(i))),
          colors.length < 6 ? button('+', 'secondary small', () => { change('colors')([...colors, colors.at(-1)]); draw(); }) : null,
          colors.length > 2 ? button('−', 'secondary small', () => { change('colors')(colors.slice(0, -1)); draw(); }) : null)),
      row('Softness', '', slider(making.soft, 0, 100, change('soft'))),
      row('Film grain', '', slider(making.grain, 0, 100, change('grain'))),
      row('Movement', 'All the way left keeps it still', slider(making.speed, 0, 10, change('speed'))));
  }
  draw();
  const actions = el('div', { className: 'actions' },
    button('Surprise me', 'secondary', () => {
      const pick = (items) => items[Math.floor(Math.random() * items.length)];
      making = { ...making, style: pick(Object.keys(STYLES)), colors: pick(Object.values(BACKGROUNDS)).colors, seed: 1 + Math.floor(Math.random() * 1e6), soft: Math.floor(Math.random() * 101) };
      draw();
    }),
    button('New shape', 'secondary', () => change('seed')(1 + Math.floor(Math.random() * 1e6))),
    button('Save design', 'secondary', () => {
      const name = el('input', { type: 'text', maxLength: 40 });
      openDialog('Save design', [el('label', { className: 'field' }, 'Name', name)], 'Save design', async () => {
        if (!name.value.trim()) return 'Give it a name.';
        await setPref('designs', [...prefs.designs, { ...making, id: newId(), name: name.value.trim() }]);
        await show('desktop', true);
        say('{0} is saved.', name.value.trim());
      });
    }),
    button('Use as still background', 'primary', use.still),
    button('Use as moving background', 'primary', use.moving));
  const node = el('section', { className: 'card maker' }, canvas, el('div', {}, controls), actions);
  return { node, load(look) { const { id, name, ...rest } = look; making = rest; draw(); node.scrollIntoView({ behavior: moves() ? 'smooth' : 'auto', block: 'nearest' }); }, stop: () => clearInterval(resting) };
}

const main = document.getElementById('main');
const status = document.getElementById('status');

// Text is always added as text, never as HTML: app names come from other programs.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  // Fixed text is translated here, in one place. Text from the user or other apps goes in as textContent instead.
  for (const key of ['title', 'ariaLabel', 'placeholder']) if (props[key]) node[key] = t(props[key]);
  node.append(...children.filter((child) => child !== null).map((child) => (typeof child === 'string' ? t(child) : child)));
  return node;
}
const size = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`);
const CHOICES = {
  on: 'On', off: 'Off', saver: 'Battery saver', balanced: 'Balanced', performance: 'Best performance',
  left: 'Left', center: 'Center', right: 'Right', bottom: 'Bottom', hidden: 'Hidden', icon: 'Icon only', box: 'Search box',
  always: 'Always', full: 'When full', never: 'Never', even: 'Balanced', pins: 'More pins', recommended: 'More suggestions',
  thispc: 'This PC', home: 'Home', slow: 'Slow', normal: 'Normal', fast: 'Fast', genie: 'Genie', scale: 'Scale',
};
const THEMES = {
  auto: 'Match my system', light: 'Emmett Light', dark: 'Emmett Dark', glass: 'Liquid Glass', 'glass-dark': 'Liquid Glass Dark',
  aurora: 'Aurora', sunset: 'Sunset', ocean: 'Ocean', forest: 'Forest', lavender: 'Lavender', rose: 'Rose', frost: 'Frost',
  midnight: 'Midnight', neon: 'Neon', terminal: 'Terminal', mono: 'Mono', contrast: 'High contrast',
};
const SECTIONS = {
  performance: 'Performance', system: 'Everyday', privacy: 'Privacy', pointer: 'Mouse and scrolling', desktop: 'Look and layout',
  taskbar: { win32: 'Taskbar and Start', darwin: 'Dock' }[emmett.platform] ?? 'Top bar', files: 'Files and folders',
};
// Only English reads better in small letters here; German nouns, for example, must keep their capital.
const small = (text) => (emmett.language.code === 'en' ? text.toLowerCase() : text);
const pair = (label, choice) => `${t(label)}: ${small(t(CHOICES[choice]))}`;
const heading = (title, lead) => [el('h1', {}, title), el('p', { className: 'lead' }, lead)];

let hideTimer;
function say(message, ...args) {
  status.textContent = t(message, ...args);
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { status.textContent = ''; }, 7000);
}

// Runs one job at a time and locks the page, so a double click cannot start it twice.
async function work(job) {
  const controls = [...document.querySelectorAll('button, input, select')].filter((node) => !node.disabled);
  const focused = document.activeElement;
  controls.forEach((node) => { node.disabled = true; });
  try { await job(); } catch (error) {
    console.error(error);
    say('That did not work. Your system may not allow this change.');
  } finally {
    controls.forEach((node) => { node.disabled = false; });
    // Disabling a control drops keyboard focus, so it is handed back.
    if (controls.includes(focused) && focused.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true });
  }
}

const button = (label, className, onclick) => el('button', { className, onclick }, label);
const row = (label, hint, control, before = null) => el('label', { className: 'row' }, before,
  el('span', { className: 'text' }, el('strong', {}, label), hint ? el('span', { className: 'muted' }, el('br'), hint) : null), control);

const dropdown = (options, value, onchange) => {
  const select = el('select', { onchange }, ...Object.entries(options).map(([key, label]) => el('option', { value: key }, label)));
  select.value = value;
  return select;
};
const toggle = (checked, onchange) => {
  const box = el('input', { type: 'checkbox', className: 'switch', checked, onchange });
  box.setAttribute('role', 'switch');
  return box;
};

async function setPref(key, value) {
  await emmett.pref(key, value);
  prefs[key] = value;
}
const EASE = 'cubic-bezier(.2, .8, .2, 1)';
let lastClick = { x: innerWidth / 2, y: innerHeight / 2 };
addEventListener('pointerdown', ({ clientX: x, clientY: y }) => { lastClick = { x, y }; }, true);
const reach = ({ x, y }) => Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

// The new look spreads out in a circle from where you clicked.
function changeLook(key, value) {
  return work(async () => {
    await setPref(key, value);
    if (moves() && !document.hidden) {
      const { x, y } = lastClick;
      const change = document.startViewTransition(applyLook);
      // The effect is cancelled if the window gets covered; the new look still applies.
      change.ready.then(() => root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach({ x, y })}px at ${x}px ${y}px)`] },
        { duration: 650, easing: EASE, pseudoElement: '::view-transition-new(root)' },
      ), () => {});
      await change.updateCallbackDone;
    } else applyLook();
    colourWindowButtons();
  });
}

// A ring of colour spreads across the window when a mode turns on.
function wave(color) {
  if (!moves()) return;
  const size = reach(lastClick) * 2;
  const ring = el('div', { className: 'wave' });
  Object.assign(ring.style, { width: `${size}px`, height: `${size}px`, left: `${lastClick.x - size / 2}px`, top: `${lastClick.y - size / 2}px` });
  ring.style.setProperty('--mode', color);
  document.body.append(ring);
  ring.animate([{ transform: 'scale(0)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], { duration: 1100, easing: EASE }).finished.finally(() => ring.remove());
}

// Groups of settings with a search box above them.
function settingSections(settings, groups) {
  const rows = [];
  const sections = groups.map((group) => {
    const mine = settings.filter((setting) => setting.group === group);
    if (!mine.length) return null;
    const nodes = mine.map((setting) => {
      const node = settingRow(setting);
      rows.push([node, `${t(setting.label)} ${t(setting.hint)} ${t(SECTIONS[group])}`.toLowerCase()]);
      return node;
    });
    return el('section', { className: 'section' }, el('h2', {}, SECTIONS[group]), el('div', { className: 'rows' }, ...nodes));
  }).filter(Boolean);
  const none = el('p', { className: 'muted', hidden: true }, 'No setting matches. Try another word.');
  const search = el('input', { type: 'search', className: 'search', placeholder: t('Search {0} settings', settings.length), ariaLabel: 'Search settings' });
  search.oninput = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    for (const [node, text] of rows) node.hidden = !words.every((word) => text.includes(word));
    for (const section of sections) section.hidden = ![...section.querySelectorAll('.row')].some((node) => !node.hidden);
    none.hidden = sections.some((section) => !section.hidden);
  };
  return [search, ...sections, none];
}

function settingRow(setting) {
  const isSwitch = setting.choice !== null && setting.choices.join() === 'on,off';
  const read = () => (isSwitch ? (control.checked ? 'on' : 'off') : control.value);
  const write = (choice) => { if (isSwitch) control.checked = choice === 'on'; else control.value = choice ?? ''; };
  const onchange = () => work(async () => {
    const choice = read();
    try { await emmett.set(setting.id, choice); } catch (error) { write(setting.choice); throw error; }
    setting.choice = choice;
    say(pair(setting.label, choice));
  });
  const control = isSwitch ? toggle(false, onchange)
    : dropdown(Object.fromEntries(setting.choices.map((choice) => [choice, CHOICES[choice]])), '', onchange);
  if (setting.choice === null) control.prepend(el('option', { value: '', disabled: true }, 'Custom'));
  write(setting.choice);
  return row(setting.label, setting.hint, control);
}

// A window with a form. `save` returns a message when something is missing.
function openDialog(title, content, label, save) {
  const error = el('p', { role: 'alert' });
  const dialog = el('dialog', { onclose: () => dialog.remove(), ariaLabel: title });
  const form = el('form', {}, el('h2', {}, title), ...content, error,
    el('div', { className: 'actions' }, el('button', { className: 'primary' }, label), el('button', { type: 'button', className: 'secondary', onclick: () => dialog.close() }, 'Cancel')));
  form.onsubmit = (event) => {
    event.preventDefault();
    work(async () => {
      const problem = await save();
      error.textContent = problem ? t(problem) : '';
      if (!problem) dialog.close();
    });
  };
  dialog.append(form);
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// Creates a mode, or edits the one given.
async function editMode(mode = { name: '', blurb: '', color: '#2f9e8f', changes: [] }) {
  const settings = await emmett.outline();
  const name = el('input', { type: 'text', value: mode.name, maxLength: 40, required: true });
  const blurb = el('input', { type: 'text', value: mode.blurb, maxLength: 80 });
  const color = el('input', { type: 'color', value: mode.color });
  const picks = settings.map((setting) => dropdown(
    { '': 'Leave as it is', ...Object.fromEntries(setting.choices.map((choice) => [choice, CHOICES[choice]])) },
    mode.changes.find((change) => change.id === setting.id)?.choice ?? ''));
  const error = el('p', { role: 'alert' });
  const dialog = el('dialog', { onclose: () => dialog.remove() });
  const form = el('form', {},
    el('h2', {}, mode.id ? t('Edit {0}', t(mode.name)) : t('New mode')),
    el('label', { className: 'field' }, 'Name', name),
    el('label', { className: 'field' }, 'Description', blurb),
    el('label', { className: 'field' }, 'Colour', color),
    ...Object.entries(SECTIONS).flatMap(([group, title]) => {
      const mine = settings.flatMap((setting, i) => (setting.group === group ? [row(setting.label, '', picks[i])] : []));
      return mine.length ? [el('h3', {}, title), el('div', { className: 'rows' }, ...mine)] : [];
    }),
    error,
    el('div', { className: 'actions' }, el('button', { className: 'primary' }, 'Save mode'),
      el('button', { type: 'button', className: 'secondary', onclick: () => dialog.close() }, 'Cancel')));
  form.onsubmit = (event) => {
    event.preventDefault();
    const changes = Object.fromEntries(settings.map((setting, i) => [setting.id, picks[i].value]).filter(([, choice]) => choice));
    if (!name.value.trim()) { error.textContent = t('Give it a name.'); return; }
    if (!Object.keys(changes).length) { error.textContent = t('Choose at least one setting to change.'); return; }
    work(async () => {
      await emmett.modeSave({ id: mode.id, name: name.value, blurb: blurb.value, color: color.value, changes });
      dialog.close();
      await show('modes', true);
      say('{0} is saved.', name.value.trim());
    });
  };
  dialog.setAttribute('aria-label', mode.id ? t('Edit {0}', t(mode.name)) : t('New mode'));
  dialog.append(form);
  document.body.append(dialog);
  dialog.showModal();
}

const views = {
  async modes() {
    const change = (action, done) => () => work(async () => {
      const problems = await action();
      await refreshPill();
      await show('modes', true);
      buddy.show(problems.length ? 'alert' : 'done');
      if (problems.length) say('Could not change: {0}. Try again, or change it in Optimize or Desktop.', problems.map((name) => t(name)).join(', ')); else say(...done);
    });
    const remove = (mode) => () => work(async () => {
      await emmett.modeRemove(mode.id);
      if (prefs.startMode === mode.id && !mode.builtIn) await setPref('startMode', '');
      await show('modes', true);
      if (mode.builtIn) say('The original mode is back.'); else say('{0} is deleted.', mode.name);
    });
    // Deleting asks for a second click, since a deleted mode cannot come back.
    const removeButton = (mode) => {
      const node = button(mode.builtIn ? 'Reset' : 'Delete', 'secondary', () => {
        node.textContent = t(mode.builtIn ? 'Really reset?' : 'Really delete?');
        node.onclick = remove(mode);
      });
      return node;
    };
    const card = (mode) => {
      const orb = el('span', { className: 'orb' });
      const node = el('section', { className: `card mode${mode.active ? ' active' : ''}` },
        el('header', {}, orb, el('div', {}, el('h3', {}, mode.name), el('p', { className: 'muted' }, mode.blurb))),
        el('ul', {}, ...mode.changes.map(({ label, choice }) => el('li', { textContent: pair(label, choice) }))),
        el('div', { className: 'actions' }, ...(mode.active
          ? [button(t('Turn off {0}', t(mode.name)), 'secondary', change(emmett.restore, ['Your old settings are back.']))]
          : [button(t('Turn on {0}', t(mode.name)), 'primary', change(() => { wave(mode.color); return emmett.activate(mode.id); }, ['{0} is on.', t(mode.name)])),
            button('Edit', 'secondary', () => work(() => editMode(mode))),
            shareOne('mode', mode.id, mode.name),
            mode.edited ? removeButton(mode) : ''])));
      node.style.setProperty('--mode', mode.color);
      return node;
    };
    return [
      ...heading('Modes', 'Switch several settings at once. Turning a mode off puts your old settings back.'),
      el('div', { className: 'actions top' }, button('Create your own mode', 'primary', () => work(() => editMode()))),
      el('div', { className: 'grid' }, ...(await emmett.profiles()).map(card)),
    ];
  },

  async storage() {
    const results = el('div', {});
    const scan = async () => {
      results.replaceChildren(el('p', { className: 'muted' }, 'Looking for files you may not need…'));
      buddy.stay('work');
      const items = await emmett.scan().finally(() => buddy.stay('calm'));
      const boxes = items.map((item) => el('input', { type: 'checkbox', value: item.id, checked: item.checked && item.bytes > 0, disabled: !item.bytes }));
      const remove = button('', 'primary', () => work(async () => {
        const result = await emmett.clean(boxes.filter((box) => box.checked).map((box) => box.value));
        if (!result) return say('Nothing was deleted.');
        await scan();
        buddy.show('done', 4000);
        if (result.skipped) say('Freed {0}. Skipped {1} items that are in use or protected.', size(result.freed), result.skipped); else say('Freed {0}.', size(result.freed));
      }));
      const update = () => {
        const total = items.reduce((sum, item, i) => sum + (boxes[i].checked ? item.bytes : 0), 0);
        remove.textContent = t('Delete {0}…', size(total));
        remove.disabled = !boxes.some((box) => box.checked);
      };
      boxes.forEach((box) => { box.onchange = update; });
      update();
      results.replaceChildren(
        el('div', { className: 'rows' }, ...items.map((item, i) => row(item.label, item.hint, el('span', { className: 'size' }, size(item.bytes)), boxes[i]))),
        el('div', { className: 'actions' }, remove, button('Scan again', 'secondary', () => work(scan))));
    };
    results.append(button('Scan this computer', 'primary', () => work(scan)));
    return [...heading('Free up space', 'Scanning deletes nothing. Your documents, pictures and downloads are never included.'), results];
  },

  async optimize() {
    const [settings, startup] = await Promise.all([emmett.settings(['performance', 'system', 'privacy', 'pointer']), emmett.startup()]);
    const appRow = (app) => {
      const box = toggle(app.enabled, () => work(async () => {
        try { await emmett.startupSet(app.id, box.checked); say(box.checked ? '{0} will open when you sign in.' : '{0} will not open when you sign in.', app.label); }
        catch (error) { box.checked = !box.checked; throw error; }
      }));
      return row(app.label, '', box);
    };
    return [
      ...heading('Optimize', 'Speed, privacy and everyday settings. Only what this computer supports is shown.'),
      ...settingSections(settings, ['performance', 'system', 'privacy', 'pointer']),
      el('h2', {}, 'Startup apps'),
      startup.apps?.length ? el('div', { className: 'rows' }, ...startup.apps.map(appRow))
        : el('p', { className: 'muted' }, startup.apps ? 'Emmett found no startup apps it can change.' : 'Your system manages these on its own screen.'),
      startup.hasScreen ? el('div', { className: 'actions' }, button('Open system startup settings', 'secondary', () => work(emmett.startupScreen))) : null,
    ];
  },

  async desktop() {
    const [settings, wallpaper] = await Promise.all([emmett.settings(['desktop', 'taskbar', 'files']), emmett.wallpaper()]);
    const change = (action, done) => () => work(async () => {
      if (await action() === false) return;
      await show('desktop', true);
      say(done);
    });
    const stopLive = async () => { if (prefs.live) { await emmett.live(null); prefs.live = null; } };
    const still = change(async () => {
      const canvas = paint(document.createElement('canvas'), making, Math.round(screen.width * devicePixelRatio), Math.round(screen.height * devicePixelRatio));
      const blob = await new Promise((done) => { canvas.toBlob(done, 'image/png'); });
      await stopLive();
      await emmett.wallpaperDraw('own', new Uint8Array(await blob.arrayBuffer()));
    }, 'Your background is changed.');
    const moving = change(async () => { const look = { ...making, speed: making.speed || 3 }; await emmett.live(look); prefs.live = look; }, 'Your background is moving now.');
    const maker = backgroundMaker({ still, moving });
    onLeave(maker.stop);
    const swatch = (name, look) => el('button', { className: 'swatch', onclick: () => maker.load(look) }, paint(document.createElement('canvas'), look, 320, 180), el('b', { textContent: name }));
    return [
      ...heading('Desktop', 'Change how your desktop looks. Only what this computer supports is shown.'),
      el('h2', {}, 'Background'),
      ...(wallpaper.supported ? [
        el('div', { className: 'card current' },
          wallpaper.url ? el('img', { src: wallpaper.url, alt: t('Your current background') }) : null,
          el('div', { className: 'actions' },
            prefs.live ? button('Stop the moving background', 'primary', change(stopLive, 'Your background is still again.')) : null,
            button('Choose a picture', prefs.live ? 'secondary' : 'primary', change(async () => { const chosen = await emmett.wallpaperChoose(); if (chosen) await stopLive(); return chosen; }, 'Your background is changed.')),
            wallpaper.canUndo ? button('Put my old background back', 'secondary', change(emmett.wallpaperUndo, 'Your old background is back.')) : null)),
        prefs.live ? el('p', { className: 'muted' }, 'Emmett keeps running beside the clock while the background moves. It rests on battery and behind full-screen games.') : null,
        el('h2', {}, 'Make your own'),
        maker.node,
        el('h2', {}, 'Start from a design'),
        el('div', { className: 'swatches' }, ...Object.entries(BACKGROUNDS).map(([name, look]) => swatch(t(name[0].toUpperCase() + name.slice(1)), look))),
        prefs.designs.length ? el('h2', {}, 'Your designs') : null,
        prefs.designs.length ? el('div', { className: 'swatches' }, ...prefs.designs.map((look) => el('div', { className: 'own' }, swatch(look.name, look), shareOne('design', look.id, look.name),
          sure('Delete', 'Really delete?', () => work(async () => { await setPref('designs', prefs.designs.filter((other) => other.id !== look.id)); await show('desktop', true); }))))) : null,
      ] : [el('p', { className: 'muted' }, 'Emmett cannot change the background on this system.')]),
      el('h2', {}, 'Settings'),
      ...settingSections(settings, ['desktop', 'taskbar', 'files']),
    ];
  },

  async appearance() {
    const swatches = [...Object.entries(THEMES), ...prefs.themes.map((theme) => [theme.id, theme.name])].map(([id, name]) => {
      const own = prefs.themes.find((theme) => theme.id === id);
      const node = el('button', { className: 'swatch', ariaPressed: String(prefs.theme === id) },
        el('span', { className: 'sample' }, el('i'), el('i'), el('i')), el('b', own ? { textContent: name } : {}, own ? null : name));
      node.dataset.theme = id;
      if (own) for (const [key, value] of Object.entries(themeVars(own))) node.style.setProperty(key, value);
      node.onclick = async () => {
        await changeLook('theme', id);
        swatches.forEach((other) => { other.ariaPressed = String(other.dataset.theme === prefs.theme); });
      };
      return node;
    });
    const accent = el('input', { type: 'color', value: prefs.accent || '#0f4f4c', onchange: () => changeLook('accent', accent.value) });
    const radius = el('input', { type: 'range', min: 0, max: 24, value: prefs.radius,
      oninput: () => root.style.setProperty('--r', `${radius.value}px`), onchange: () => changeLook('radius', Number(radius.value)) });
    return [
      ...heading('Themes', 'Make Emmett yours. Changes apply straight away.'),
      el('div', { className: 'actions top' }, button('Make your own theme', 'primary', () => editTheme())),
      el('h2', {}, 'Theme'),
      el('div', { className: 'swatches' }, ...swatches),
      prefs.themes.length ? el('h2', {}, 'Your themes') : null,
      prefs.themes.length ? el('div', { className: 'rows' }, ...prefs.themes.map((theme) => el('div', { className: 'row' }, el('strong', { className: 'text', textContent: theme.name }),
        button('Edit', 'secondary', () => editTheme(theme)),
        shareOne('theme', theme.id, theme.name),
        sure('Delete', 'Really delete?', () => work(async () => {
          await setPref('themes', prefs.themes.filter((other) => other.id !== theme.id));
          if (prefs.theme === theme.id) await setPref('theme', 'auto');
          applyLook();
          colourWindowButtons();
          await show('appearance', true);
        }))))) : null,
      el('h2', {}, 'Effects'),
      el('div', { className: 'rows' },
        row('Accent colour', 'Used for buttons and switches', el('span', { className: 'actions' }, accent,
          button('Use theme colour', 'secondary', () => changeLook('accent', '')))),
        row('Corners', 'From square to very round', radius),
        row('Animations', '', dropdown({ auto: 'Match my system', full: 'Always on', off: 'Off' }, prefs.motion, (event) => changeLook('motion', event.target.value))),
row('Moving colours', 'Pauses when you use another app', toggle(prefs.ambient, (event) => changeLook('ambient', event.target.checked))),
        row('How they move', '', dropdown({ drift: 'Drift', pulse: 'Pulse', orbit: 'Orbit', float: 'Float' }, prefs.ambientStyle, (event) => changeLook('ambientStyle', event.target.value))),
        row('Speed', '', dropdown({ 1: 'Slow', 2: 'Normal', 3: 'Fast' }, prefs.ambientSpeed, (event) => changeLook('ambientSpeed', Number(event.target.value)))),
        row('Colours in every theme', 'Adds a soft glow to themes that have none', toggle(prefs.glow, (event) => changeLook('glow', event.target.checked)))),
    ];
  },
};

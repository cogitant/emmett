// Sharing, the marketplace, the launcher screen and the PC checkup.
const KINDS = {
  look: 'Theme and effects', themes: 'Your themes', designs: 'Your designs', layout: 'Layout and parts', avatar: 'Avatar',
  modes: 'Modes you made or changed', shortcuts: 'Keyboard shortcuts', tools: 'Timer and Tidy times',
};
const tick = (id, label, hint, checked = true) => {
  const box = el('input', { type: 'checkbox', checked, value: id });
  return el('label', { className: 'row check' }, box, el('span', { className: 'text' }, el('strong', {}, label), hint ? el('span', { className: 'muted', textContent: ` ${hint}` }) : null));
};
const ticked = (node) => [...node.querySelectorAll('input[type=checkbox]:checked')].map((box) => box.value);
// The page reloads to show an imported look, so its message waits for the new page.
const sayAfter = (text) => sessionStorage.setItem('say', text);
{ const text = sessionStorage.getItem('say'); sessionStorage.removeItem('say'); if (text) setTimeout(() => { say(text); buddy.show('done'); }, 1500); }

// Makes a file from everything, or from one theme, design or mode.
async function shareDialog({ pick = null, title = '', publish = false } = {}) {
  const modes = await emmett.profiles();
  const have = { themes: prefs.themes.length, designs: prefs.designs.length, modes: modes.filter((mode) => mode.edited).length };
  const name = el('input', { type: 'text', maxLength: 40, value: title });
  const by = el('input', { type: 'text', maxLength: 40 });
  const choices = el('div', { className: 'rows' }, ...Object.entries(KINDS).filter(([id]) => have[id] !== 0).map(([id, label]) => tick(id, label, have[id] ? `(${have[id]})` : '')));
  const mine = tick('mine', 'I made this or may share it, and I want it to be public', '', false);
  openDialog(publish ? 'Share with everyone' : 'Save to a file', [
    el('p', { className: 'muted' }, 'Your notes, tasks, favourites, pictures and app names are never included.'),
    el('label', { className: 'field' }, 'Name', name), el('label', { className: 'field' }, 'Made by (optional)', by),
    pick ? null : choices,
    publish ? el('p', {}, 'GitHub opens in your browser and your file is copied. Paste it there and send it for review. What you publish is public.') : null,
    publish ? mine : null,
  ].filter(Boolean), publish ? 'Copy and open GitHub' : 'Save file', async () => {
    if (publish && !mine.querySelector('input').checked) return 'Please confirm that you may share this.';
    const chosen = pick ?? ticked(choices);
    if (!name.value.trim()) return 'Give it a name.';
    if (!chosen.length) return 'Choose at least one thing.';
    const choice = { pick: chosen, name: name.value.trim(), by: by.value.trim() };
    if (publish) await emmett.marketPublish(choice); else if (await emmett.shareSave(choice)) { say('Saved. Send the file to anyone who has Emmett.'); buddy.show('done'); }
  });
}
const shareOne = (kind, id, title) => button('Share', 'secondary', () => work(() => shareDialog({ pick: [`${kind}:${id}`], title })));

// Shows what is inside before anything changes.
function useDialog({ id, content }) {
  const about = (kind) => (Array.isArray(content[kind]) ? content[kind].map((item) => item.name).join(', ') : '');
  const choices = el('div', { className: 'rows' }, ...Object.keys(KINDS).filter((kind) => content[kind]).map((kind) => tick(kind, { themes: 'Themes', designs: 'Backgrounds', modes: 'Modes' }[kind] ?? KINDS[kind], about(kind), kind !== 'shortcuts')));
  openDialog('Choose what to use', [el('h3', { textContent: content.name }), content.by ? el('p', { className: 'muted', textContent: t('Made by {0}', content.by) }) : '',
    el('p', { className: 'muted' }, 'You can undo this afterwards. Backgrounds and modes are only added; you switch them on yourself.'), choices], 'Use it', async () => {
    const chosen = ticked(choices);
    if (!chosen.length) return 'Choose at least one thing.';
    sayAfter('Done. You can undo it in the Marketplace or in Settings.');
    await emmett.shareApply(id, chosen);
  });
}
const openShared = () => work(async () => {
  let found;
  try { found = await emmett.shareOpen(); } catch { say('This is not a file Emmett can use.'); return; }
  if (found) useDialog(found);
});
const undoShared = () => work(async () => { sayAfter('Your setup from before is back.'); await emmett.shareUndo(); });
const shareRows = async () => el('div', { className: 'rows' },
  row('Send your setup', 'Pick what to include and save it as one file', button('Save to a file', 'secondary', () => work(() => shareDialog()))),
  row('Try someone else’s setup', 'You see what is inside before anything changes', button('Open a file', 'secondary', openShared)),
  await emmett.shareCanUndo() ? row('Undo the last one you tried', 'Puts back your look, modes and shortcuts from before', button('Undo', 'secondary', undoShared)) : null);

function marketCard(item) {
  const { content, source } = item;
  const picture = el('div', { className: 'market-picture' });
  const [design] = content.designs ?? [];
  if (design) picture.append(paint(document.createElement('canvas'), design, 360, 200));
  const [theme] = content.themes ?? [];
  if (theme) {
    const sample = el('div', { className: 'market-theme' }, el('i'), el('b', { textContent: 'Aa' }), el('span'));
    for (const [key, value] of Object.entries(themeVars(theme))) sample.style.setProperty(key, value);
    picture.append(sample);
  }
  for (const mode of design || theme ? [] : content.modes ?? []) { const orb = el('span', { className: 'orb' }); orb.style.setProperty('--mode', mode.color); picture.append(orb); }
  const inside = Object.keys(KINDS).filter((kind) => content[kind]).map((kind) => t({ themes: 'Themes', designs: 'Backgrounds', modes: 'Modes' }[kind] ?? KINDS[kind])).join(' · ');
  return el('section', { className: 'card part market' }, picture, el('div', {}, el('h3', { textContent: content.name }),
    el('p', { className: 'muted', textContent: source === 'included' ? t('Comes with Emmett') : content.by ? t('Made by {0}', content.by) : t('From the community') }), el('p', { className: 'muted', textContent: inside })),
  el('div', { className: 'actions' }, button('Try it', 'primary', () => useDialog(item)), source === 'community' ? button('Report', 'secondary', () => work(() => feedbackDialog({ about: `${content.name} (${item.id})` }))) : null));
}

const keyNames = (keys) => keys.replace('Control', 'Ctrl').replace('Super', emmett.platform === 'win32' ? 'Win' : 'Super').replaceAll('+', ' + ');
function keysFrom(event) {
  const key = /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : /^Digit\d$/.test(event.code) ? event.code.slice(5)
    : /^F\d{1,2}$/.test(event.code) ? event.code : { Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' }[event.code];
  const helpers = [event.ctrlKey && 'Control', event.altKey && 'Alt', event.shiftKey && 'Shift', event.metaKey && 'Super'].filter(Boolean);
  return { keys: key && helpers.length > 1 ? [...helpers, key].join('+') : null, helpers };
}

const LEVELS = { slow: 'What slows this computer down', broken: 'What is not working', safety: 'Safety' };
let lastCheck = null;

Object.assign(views, {
  async launcher() {
    const [items, taken] = await Promise.all([launchItems(), emmett.keysTaken()]);
    const label = (target) => (target === 'launcher' ? t('Open the launcher') : items.find((item) => item.target === target)?.label ?? t('No longer available'));
    const save = (next) => work(async () => { await setPref('shortcuts', next); await show('launcher', true); });
    let keys = null;
    const recorder = el('input', { type: 'text', readOnly: true, placeholder: 'Click, then press the keys', ariaLabel: 'Keys for the shortcut' });
    recorder.onkeydown = (event) => {
      if (event.key === 'Tab') return;
      event.preventDefault();
      const pressed = keysFrom(event);
      keys = pressed.keys;
      recorder.value = keys ? keyNames(keys) : pressed.helpers.join(' + ');
    };
    const choice = el('select', { ariaLabel: 'What it opens' }, el('option', { value: 'launcher' }, 'Open the launcher'),
      ...Object.entries(Object.groupBy(items.filter((item) => !item.confirm && item.kind !== 'Favourites'), (item) => item.kind)).map(([kind, list]) =>
        el('optgroup', { label: t(kind) }, ...list.map((item) => el('option', { value: item.target, textContent: item.label })))));
    const add = () => {
      if (!keys) { say('Use at least two of Ctrl, Alt, Shift and Windows, plus one more key.'); return; }
      save([...prefs.shortcuts.filter((item) => item.keys !== keys), { keys, target: choice.value }]);
    };
    return [...heading('Launcher', 'Find and open anything on this computer. Your most used apps come first.'),
      ...searchPanel({ items, limit: 400, tiles: true, open: async (item) => { await emmett.launch(item.target, item.confirm); buddy.show('done'); } }),
      el('h2', {}, 'Keyboard shortcuts'),
      el('p', { className: 'muted' }, 'They work in every app while Emmett is running. To keep it running, turn on Keep running when closed in Settings.'),
      el('div', { className: 'rows' }, ...prefs.shortcuts.map((item) => el('div', { className: 'row' }, el('kbd', { textContent: keyNames(item.keys) }),
        el('span', { className: 'text' }, el('strong', { textContent: label(item.target) }), taken.includes(item.keys) ? el('span', { className: 'muted' }, el('br'), 'Another app already uses these keys') : null),
        removeX(label(item.target), () => save(prefs.shortcuts.filter((other) => other !== item)))))),
      el('div', { className: 'inline spaced' }, recorder, choice, button('Add shortcut', 'secondary', add))];
  },

  async market() {
    const { repo, problem, offline, items } = await emmett.market();
    const address = el('input', { type: 'text', value: prefs.market, placeholder: 'name/repository', ariaLabel: 'GitHub address of the community shelf' });
    const form = el('form', { className: 'inline' }, address, el('button', { className: 'secondary' }, 'Save'));
    form.onsubmit = (event) => {
      event.preventDefault();
      const value = address.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '');
      if (value && !/^[\w-]{1,39}\/[\w.-]{1,100}$/.test(value)) { say('Write it as name/repository.'); return; }
      work(async () => { await setPref('market', value); await show('market', true); });
    };
    const shelf = (title, source) => { const list = items.filter((item) => item.source === source); return list.length ? [el('h2', {}, title), el('div', { className: 'grid' }, ...list.map(marketCard))] : []; };
    return [...heading('Marketplace', 'Themes, backgrounds and modes to try. They cost nothing, and you can undo the last one you tried.'),
      el('div', { className: 'actions top' }, repo ? button('Share with everyone', 'primary', () => work(() => shareDialog({ publish: true }))) : null, button('Save to a file', repo ? 'secondary' : 'primary', () => work(() => shareDialog())), button('Open a file', 'secondary', openShared),
        await emmett.shareCanUndo() ? button('Undo the last one you tried', 'secondary', undoShared) : null),
      offline ? el('p', { className: 'note' }, 'Online features are off, so the community shelf is not loaded. You can allow them in Help.') : null,
      problem ? el('p', { role: 'status' }, 'The community shelf could not be reached. Check your internet or the address below.') : null,
      ...shelf('From the community', 'community'), ...shelf('Comes with Emmett', 'included'),
      el('h2', {}, 'Community shelf'),
      el('p', { className: 'muted' }, 'The shelf is the market folder of a public GitHub project. Opening this screen reads it from GitHub.'), form];
  },

  async checkup() {
    const found = lastCheck;
    const text = (item) => t(item.title, ...item.args);
    const start = () => work(async () => {
      buddy.stay('work');
      say('Checking this computer. This takes a few seconds…');
      try { lastCheck = await emmett.checkup(); } finally { buddy.stay('calm'); status.textContent = ''; }
      buddy.show(lastCheck.some((item) => item.level === 'bad') ? 'alert' : 'done');
      await show('checkup');
    });
    if (!found) {
      return [...heading('PC checkup', 'Looks for what slows this computer down and what is not working. Looking changes nothing.'),
        el('section', { className: 'card' }, el('p', {}, 'It checks storage, memory, startup apps, devices, drivers, services, crashes, internet, drive health, updates and protection. The results stay on this computer.'), button('Check this computer', 'primary', start))];
    }
    const of = (level) => found.filter((item) => item.level === level);
    const openButton = (item) => (item.open ? button('Open', 'secondary', () => {
      const [kind, id] = item.open.split(':');
      if (kind !== 'view') work(() => emmett.checkupOpen(item.open)); else show(has(id) ? id : 'library');
    }) : null);
    const card = (item) => {
      const box = item.fix ? el('input', { type: 'checkbox', value: item.id, checked: item.fix !== 'startup' && item.fix !== 'clean', ariaLabel: text(item) }) : null;
      if (box) box.dataset.fix = item.fix;
      const extra = item.items ? el('div', { className: 'pauses' }, ...item.items.map((app) => {
        const pause = el('input', { type: 'checkbox', value: app.id, onchange: () => { box.checked = Boolean(extra.querySelector(':checked')); } });
        pause.dataset.pause = '';
        return el('label', {}, pause, el('span', { textContent: app.label }));
      })) : null;
      return el('div', { className: `row finding is-${item.level}` }, box ?? el('i', { className: 'light' }),
        el('div', { className: 'text' }, el('strong', { textContent: text(item) }), item.detail ? el('p', { className: 'muted', textContent: t(item.detail, ...item.detailArgs ?? []) }) : null, extra), openButton(item));
    };
    const problems = found.filter((item) => item.level === 'bad' || item.level === 'tip');
    const list = el('div', {}, ...Object.entries(LEVELS).flatMap(([group, title]) => {
      const rows = problems.filter((item) => item.group === group);
      return rows.length ? [el('h2', {}, title), el('div', { className: 'rows' }, ...rows.map(card))] : [];
    }));
    const improve = () => work(async () => {
      const boxes = [...list.querySelectorAll('input[data-fix]:checked')];
      const pause = [...list.querySelectorAll('input[data-pause]:checked')].map((box) => box.value);
      const ids = boxes.filter((box) => box.dataset.fix !== 'clean' && (box.dataset.fix !== 'startup' || pause.length)).map((box) => box.value);
      const clean = boxes.some((box) => box.dataset.fix === 'clean');
      if (!ids.length && !clean) { say('Choose at least one improvement.'); return; }
      buddy.stay('work');
      let failed;
      try {
        failed = await emmett.checkupFix(ids, pause);
        if (clean) await emmett.clean((await emmett.scan()).filter((item) => item.checked && item.bytes).map((item) => item.id));
        lastCheck = await emmett.checkup();
      } finally { buddy.stay('calm'); }
      await show('checkup', true);
      buddy.show(failed.length ? 'alert' : 'done');
      if (failed.length) say('Could not change: {0}.', found.filter((item) => failed.includes(item.id)).map(text).join(', ')); else say('Done, and checked again.');
    });
    // Cleaning deletes files, so that needs a second click; everything else can be undone.
    const improveButton = button('Make the ticked improvements', 'primary', () => {
      if (!list.querySelector('[data-fix=clean]:checked') || improveButton.dataset.asked) { improve(); return; }
      improveButton.dataset.asked = '1';
      improveButton.textContent = `${t('Really delete?')} (${problems.find((item) => item.fix === 'clean').args[0]})`;
      setTimeout(() => { delete improveButton.dataset.asked; improveButton.textContent = t('Make the ticked improvements'); }, 4000);
    });
    const undo = () => work(async () => { const all = await emmett.checkupUndo(); lastCheck = await emmett.checkup(); await show('checkup', true); say(all ? 'Your old settings are back.' : 'Some settings could not be put back. Try again.'); });
    const summary = [t('{0} problems, {1} possible improvements, {2} things are fine.', of('bad').length, of('tip').length, of('ok').length), ...problems.map((item) => `• ${text(item)}`)];
    return [...heading('PC checkup', 'Looks for what slows this computer down and what is not working. Looking changes nothing.'),
      el('section', { className: 'card summary' }, el('div', { className: 'counts' }, ...[['bad', 'Problems'], ['tip', 'Improvements'], ['ok', 'Fine']].map(([level, label]) => el('div', {}, el('b', { textContent: of(level).length }), el('span', {}, label)))),
        el('p', {}, !problems.length ? 'Everything it could check looks fine.' : problems.some((item) => item.fix) ? 'Tick what you want to improve. The rest needs your own hands, and Open takes you to the right place.' : 'Emmett cannot fix these safely by itself. Open takes you to the right place.'),
        el('div', { className: 'actions' }, problems.some((item) => item.fix) ? improveButton : null, button('Check again', 'secondary', start),
          button('Copy summary', 'secondary', () => copyText(summary.join('\n'))), await emmett.checkupCanUndo() ? button('Undo improvements', 'secondary', undo) : null)),
      list,
      of('unknown').length ? el('p', { className: 'muted', textContent: t('Could not be checked: {0}', of('unknown').map(text).join(', ')) }) : null,
      el('details', { className: 'card' }, el('summary', {}, 'What looks fine'), el('p', { textContent: of('ok').map(text).join(' · ') }))];
  },
});
emmett.onGo((view) => show(view));
emmett.onChanged(() => { refreshPill(); if (['home', 'modes'].includes(current)) show(current, true); });
// Shortcuts inside the window: Ctrl+K searches, Ctrl+1 to 9 follow the order of the menu.
addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || document.querySelector('dialog[open]')) return;
  if (event.key === 'k' && has('launcher')) { event.preventDefault(); show('launcher').then(() => main.querySelector('.search').focus()); }
  const place = nav.querySelectorAll('button')[Number(event.key) - 1];
  if (/^[1-9]$/.test(event.key) && place) { event.preventDefault(); place.click(); }
});

drawNav();
refreshPill().catch(console.error);
show(prefs.startView);
if (prefs.agreed < TERMS) welcome();

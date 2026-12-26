// The home screen, the library, Emmett's own settings, and the smaller parts.
const percent = (share) => `${Math.round(share * 100)}%`;
const savePref = (key, read) => (event) => work(async () => { await setPref(key, read(event.target)); });
const savePrefAnd = (key, then) => (event) => work(async () => { await setPref(key, event.target.checked); then(); });
const minutesBox = (key, min, max) => el('input', { type: 'number', min, max, value: prefs[key], onchange(event) {
  const value = Math.min(max, Math.max(min, Math.round(Number(event.target.value)) || prefs[key]));
  event.target.value = value;
  work(() => setPref(key, value));
} });
// Asks for a second click before doing something that is hard to undo.
function sure(label, question, action, className = 'secondary') {
  let asked = false;
  const node = button(label, className, () => {
    if (asked) { action(); return; }
    asked = true;
    node.textContent = t(question);
    setTimeout(() => { asked = false; node.textContent = t(label); }, 4000);
  });
  return node;
}

const ARC = 'M126 361A150 150 0 1 1 386 361';
function gauge(label, id) {
  const fill = svg('path', { d: ARC, pathLength: 100, class: 'fill', 'stroke-dasharray': '0 200' });
  const value = el('p', { className: 'value' });
  const detail = el('p', { className: 'muted' });
  const node = el('section', { className: 'card gauge' }, svg('svg', { viewBox: '86 106 340 300', 'aria-hidden': 'true' }, svg('path', { d: ARC, class: 'track' }), fill),
    el('div', { className: 'reading' }, value), el('h3', {}, label), detail);
  if (id && has(id)) node.append(button('Open', 'secondary', () => show(id)));
  // Starts empty, then fills once it is on screen.
  const set = (share, text) => requestAnimationFrame(() => {
    fill.setAttribute('stroke-dasharray', `${share * 100} 200`);
    value.textContent = percent(share);
    detail.textContent = text;
  });
  return { node, set };
}

const samples = []; // Processor use, one every two seconds, for the last two minutes.
const SAMPLES = 60;
function activityChart() {
  const line = svg('path', { class: 'line' });
  const area = svg('path', { class: 'area' });
  const plot = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, area, line);
  const cross = el('i', { className: 'cross', hidden: true });
  const tip = el('span', { className: 'tip', hidden: true });
  const box = el('div', { className: 'plot' }, el('span', { className: 'top' }, '100%'), el('span', { className: 'middle' }, '50%'), el('span', { className: 'bottom' }, '0%'), plot, cross, tip);
  const xOf = (i) => ((i + SAMPLES - samples.length) / (SAMPLES - 1)) * 100;
  let pointer = null;
  function draw() {
    const points = samples.map((share, i) => `${xOf(i).toFixed(2)} ${(100 - share * 100).toFixed(2)}`);
    line.setAttribute('d', points.length > 1 ? `M${points.join('L')}` : '');
    area.setAttribute('d', points.length > 1 ? `M${points.join('L')}L100 100L${xOf(0)} 100Z` : '');
    const i = pointer === null ? -1 : Math.round(pointer * (SAMPLES - 1)) - (SAMPLES - samples.length);
    const found = samples[i] !== undefined;
    cross.hidden = tip.hidden = !found;
    if (!found) return;
    const ago = (samples.length - 1 - i) * 2;
    cross.style.left = tip.style.left = `${xOf(i)}%`;
    tip.toggleAttribute('data-flip', xOf(i) > 70);
    tip.textContent = ago ? t('{0}, {1} seconds ago', percent(samples[i]), ago) : percent(samples[i]);
  }
  plot.onpointermove = (event) => { const r = plot.getBoundingClientRect(); pointer = (event.clientX - r.left) / r.width; draw(); };
  plot.onpointerleave = () => { pointer = null; draw(); };
  draw();
  return { node: el('section', { className: 'card wide' }, el('h3', {}, 'Processor use'), el('p', { className: 'muted' }, 'Last two minutes. Point at the line for details'), box), draw };
}

const HOME_CARDS = { tips: 'Suggestions', gauges: 'Gauges', modes: 'Mode buttons', activity: 'Processor chart', details: 'Computer details' };

// The timer keeps running while you use other screens.
const timer = { phase: 'idle', endsAt: 0, length: 1, usedMode: null };
const clock = document.getElementById('clock');
const timeLeft = () => Math.max(0, timer.endsAt - Date.now());
const asClock = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
clock.onclick = () => show('timer');
setInterval(() => {
  clock.hidden = timer.phase === 'idle';
  clock.textContent = `${t(timer.phase === 'break' ? 'Break' : 'Focus')} ${asClock(timeLeft())}`;
}, 500);
function chime() {
  const audio = new AudioContext();
  [523, 659, 784].forEach((pitch, i) => {
    const at = audio.currentTime + i * 0.18;
    const note = new OscillatorNode(audio, { frequency: pitch });
    const volume = new GainNode(audio, { gain: 0 });
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.2, at + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    note.connect(volume).connect(audio.destination);
    note.start(at);
    note.stop(at + 1);
    if (i === 2) note.onended = () => audio.close();
  });
}
async function startPhase(phase) {
  const minutes = phase === 'break' ? prefs.timerBreak : prefs.timerFocus;
  await emmett.alarm(minutes * 60000, t(phase === 'break' ? 'Break is over. Ready for another round?' : 'Well done. Time for a break.'));
  buddy.stay(phase === 'focus' ? 'focus' : 'calm');
  Object.assign(timer, { phase, length: minutes * 60000, endsAt: Date.now() + minutes * 60000 });
}
async function endTimerMode() {
  const id = timer.usedMode;
  timer.usedMode = null;
  // Only turns off the mode the timer turned on, not one you chose since.
  if (id && (await emmett.profiles()).some((mode) => mode.id === id && mode.active)) await emmett.restore();
  await refreshPill();
}
async function stopTimer() {
  await emmett.alarm(null);
  timer.phase = 'idle';
  buddy.stay('calm');
  await endTimerMode();
}
emmett.onAlarm(async () => {
  try {
    chime();
    buddy.show('done', 5000);
    if (timer.phase === 'focus') { await startPhase('break'); await endTimerMode(); } else timer.phase = 'idle';
    if (current === 'timer') await show('timer', true);
  } catch (error) { console.error(error); say('The timer could not continue.'); }
});

Object.assign(views, {
  async home() {
    // The battery service may never answer; the home screen must not wait for it.
    const plugged = new Promise((done) => { setTimeout(done, 1000, { level: 1, charging: true }); });
    const [pc, modes, battery] = await Promise.all([emmett.machine(), emmett.profiles(), Promise.race([navigator.getBattery(), plugged])]);
    const shows = (id) => prefs.home.includes(id);
    const active = modes.find((mode) => mode.active);
    const hour = new Date().getHours();
    const greeting = hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening';

    const tips = [];
    if (pc.diskFree / pc.diskTotal < 0.1 && has('storage')) tips.push([t('Only {0} of storage left', size(pc.diskFree)), 'Free up space', 'storage']);
    if (pc.memoryFree !== null && pc.memoryFree / pc.memoryTotal < 0.15) tips.push(['Memory is almost used up', has('monitor') ? 'See what uses it' : 'Find the Memory part', has('monitor') ? 'monitor' : 'library']);
    if (pc.onBattery && active?.id !== 'battery' && has('modes')) tips.push(['You are on battery. Battery Saver can help', 'See modes', 'modes']);
    if (!prefs.tidyOn && has('tidy')) tips.push(['Emmett can clear away windows you stopped using', 'Set up Tidy', 'tidy']);

    const storage = gauge('Storage', 'storage');
    const memory = gauge('Memory', 'monitor');
    const processor = gauge('Processor');
    const chart = activityChart();
    storage.set(1 - pc.diskFree / pc.diskTotal, t('{0} free', size(pc.diskFree)));
    const sample = async () => {
      const load = await emmett.load();
      samples.push(load.processor);
      if (load.processor > 0.9) buddy.show('alert', 2100);
      if (samples.length > SAMPLES) samples.shift();
      processor.set(load.processor, t('{0} threads', pc.threads));
      if (load.memoryFree === null) memory.node.hidden = true;
      else memory.set(1 - load.memoryFree / pc.memoryTotal, t('{0} free', size(load.memoryFree)));
      chart.draw();
    };
    if (shows('gauges') || shows('activity')) {
      await sample();
      // Rests while you use another app, so watching the computer does not slow it down.
      const ticking = setInterval(() => { if (!document.hidden && document.hasFocus()) sample().catch(console.error); }, 2000);
      onLeave(() => clearInterval(ticking));
    }

    const quick = (mode) => {
      const node = el('button', { className: `quick${mode.active ? ' active' : ''}`, ariaPressed: String(mode.active) }, el('span', { className: 'orb' }), mode.name);
      node.style.setProperty('--mode', mode.color);
      node.onclick = () => work(async () => {
        if (!mode.active) wave(mode.color);
        const problems = await (mode.active ? emmett.restore() : emmett.activate(mode.id));
        await refreshPill();
        await show('home', true);
        buddy.show(problems.length ? 'alert' : 'done');
        if (problems.length) say('Could not change: {0}.', problems.map((name) => t(name)).join(', ')); else if (mode.active) say('Your old settings are back.'); else say('{0} is on.', t(mode.name));
      });
      return node;
    };
    const level = Math.round(battery.level * 100);
    const fact = (label, value) => el('div', {}, el('dt', { className: 'muted' }, label), el('dd', { textContent: value }));
    return [
      el('header', { className: 'hero' }, el('h1', {}, greeting), el('p', { className: 'lead' }, active ? t('{0} is on.', t(active.name)) : tips.length ? 'A few ideas for this computer.' : 'Everything looks good.')),
      shows('tips') && tips.length ? el('div', { className: 'tips' }, ...tips.map(([text, action, view]) => el('div', { className: 'card tip-card' }, el('strong', {}, text), button(action, 'primary', () => show(view))))) : null,
      shows('modes') && has('modes') ? el('div', { className: 'quicks' }, ...modes.map(quick)) : null,
      el('div', { className: 'bento' },
        ...(shows('gauges') ? [storage.node, memory.node, processor.node] : []),
        shows('activity') ? chart.node : null,
        shows('details') ? el('section', { className: 'card' }, el('h3', { textContent: pc.name }), el('dl', {},
          fact('System', pc.system), fact('Processor', pc.processor), fact('Memory', size(pc.memoryTotal)), fact('Storage', size(pc.diskTotal)),
          fact('Power', pc.onBattery ? t('{0}% on battery', level) : level < 100 ? t('{0}%, plugged in', level) : t('Plugged in')))) : null),
    ];
  },

  async library() {
    const change = (id, add) => work(async () => {
      if (!add && id === 'timer' && timer.phase !== 'idle') await stopTimer();
      if (!add && id === 'sounds') stopSounds();
      await setPref('parts', add ? [...prefs.parts, id] : prefs.parts.filter((part) => part !== id));
      drawNav(add ? id : undefined);
      await refreshPill();
      await show('library', true);
      if (add) buddy.show('done');
      say(add ? '{0} is in your menu.' : '{0} is removed. Add it back here any time.', t(nameOf(id)));
    });
    const card = ([id, [name, about]]) => el('section', { className: `card part${has(id) ? ' active' : ''}` }, el('span', { className: 'badge' }, icon(id)),
      el('div', {}, el('h3', {}, name), el('p', { className: 'muted' }, about)),
      el('div', { className: 'actions' }, has(id) ? button('Open', 'primary', () => show(id)) : button('Add', 'primary', () => change(id, true)),
        has(id) ? button('Remove', 'secondary', () => change(id, false)) : null));
    const all = Object.entries(PARTS);
    const missing = all.filter(([id]) => !has(id));
    return [
      ...heading('Library', 'Build your own Emmett. Every part comes with the app, so adding one is instant and works offline.'),
      missing.length ? el('div', { className: 'actions top' }, button('Add everything', 'primary', () => work(async () => {
        await setPref('parts', Object.keys(PARTS));
        drawNav();
        await refreshPill();
        await show('library', true);
        buddy.show('hello');
        say('Everything is in your menu.');
      }))) : null,
      ...Object.entries({ system: 'Your computer', focus: 'Focus and calm', tools: 'Handy tools' }).flatMap(([group, title]) =>
        [el('h2', {}, title), el('div', { className: 'grid' }, ...all.filter(([, part]) => part[2] === group).map(card))]),
    ];
  },

  async settings() {
    const [modes, signin] = await Promise.all([emmett.profiles(), emmett.signin()]);
    const text = (node) => node.value;
    const checked = (node) => node.checked;
    const signinBox = signin === null ? null : toggle(signin, () => work(async () => {
      try { await emmett.signinSet(signinBox.checked); } catch (error) { signinBox.checked = !signinBox.checked; throw error; }
    }));
    const buddyPref = (key, read) => (event) => work(async () => { await setPref(key, read(event.target)); buddy.apply(); });
    // Language names are shown in their own language, so they are never translated.
    const languages = el('select', { onchange: () => work(() => setPref('language', languages.value)) }, el('option', { value: 'auto' }, 'Match my system'),
      ...Object.entries(emmett.language.names).map(([code, name]) => el('option', { value: code, textContent: name })));
    languages.value = prefs.language;
    const layout = (key, read) => (event) => work(async () => { await setPref(key, read(event.target)); applyLook(); markNav(); });
    const screens = Object.fromEntries(['home', ...Object.keys(PARTS).filter(has), 'library'].map((id) => [id, nameOf(id)]));
    return [
      ...heading('Settings', 'How Emmett itself looks, starts and behaves.'),
      el('h2', {}, 'Language'),
      el('div', { className: 'rows' }, row('Language', 'Text without a translation yet stays in English', languages)),
      el('h2', {}, 'Avatar'),
      el('div', { className: 'rows' },
        row('Show the avatar', 'Shows what Emmett is doing. Click it for a tip', toggle(prefs.buddy, buddyPref('buddy', checked))),
        row('Colour', '', dropdown({ plum: 'Plum', blue: 'Blue', green: 'Green', grey: 'Grey', theme: 'Match theme' }, prefs.skin, buddyPref('skin', text))),
        row('Size', '', dropdown({ 48: 'Small', 64: 'Normal', 96: 'Large' }, prefs.buddySize, buddyPref('buddySize', (node) => Number(node.value))))),
      el('h2', {}, 'Layout'),
      el('div', { className: 'rows' },
        row('Menu position', '', dropdown({ left: 'Left', right: 'Right', bottom: 'Bottom' }, prefs.nav, layout('nav', text))),
        row('Names under icons', '', toggle(prefs.labels, layout('labels', checked))),
        row('Size of everything', '', dropdown({ 90: 'Small', 100: 'Normal', 110: 'Large', 125: 'Extra large' }, prefs.zoom, layout('zoom', (node) => Number(node.value)))),
        row('Themes and effects', '', button(has('appearance') ? 'Open' : 'Find in Library', 'secondary', () => show(has('appearance') ? 'appearance' : 'library')))),
      el('h2', {}, 'Home screen'),
      el('div', { className: 'rows' }, ...Object.entries(HOME_CARDS).map(([id, name]) => row(name, '', toggle(prefs.home.includes(id),
        savePref('home', (node) => (node.checked ? [...prefs.home, id] : prefs.home.filter((other) => other !== id))))))),
      el('h2', {}, 'Parts'),
      el('div', { className: 'rows' }, row('Remove or add parts of Emmett', t('{0} of {1} in your menu', Object.keys(PARTS).filter(has).length, Object.keys(PARTS).length), button('Open Library', 'secondary', () => show('library')))),
      el('h2', {}, 'When Emmett starts'),
      el('div', { className: 'rows' },
        signinBox && row('Open when I sign in', '', signinBox),
        row('Keep running when closed', 'Stays beside the clock, so Tidy, breaks and moving backgrounds keep working', toggle(prefs.background, savePref('background', checked))),
        row('Start minimized', 'Opens quietly in the taskbar or Dock', toggle(prefs.startMinimized, savePref('startMinimized', checked))),
        row('Opening animation', '', dropdown({ pixels: 'Logo', fade: 'Fade', none: 'None' }, prefs.opening, savePref('opening', text))),
        row('First screen', '', dropdown(screens, screens[prefs.startView] ? prefs.startView : 'home', savePref('startView', text))),
        has('modes') ? row('Turn on a mode', 'Unless one is already on', dropdown({ '': 'None', ...Object.fromEntries(modes.map((mode) => [mode.id, mode.name])) }, prefs.startMode, savePref('startMode', text))) : null),
      el('h2', {}, 'Share your setup'),
      await shareRows(),
      el('h2', {}, 'More'),
      el('div', { className: 'rows' }, row('Privacy and your data', 'Policies, online features, and saving or deleting your data', button('Open', 'secondary', () => show('help'))),
        row('Emmett Pro', 'Coming soon', button('Open', 'secondary', () => show('pro')))),
      el('h2', {}, 'Start over'),
      el('div', { className: 'rows' }, row('Reset Emmett', 'Look, layout and parts go back to normal. Your modes, notes and computer settings stay',
        sure('Reset', 'Really reset?', () => work(emmett.prefsReset)))),
    ];
  },

  async tidy() {
    const state = await emmett.tidy();
    if (!state.supported) {
      return [...heading('Tidy', 'Clears away windows you stopped using.'),
        el('p', {}, 'This system does not let Emmett see other windows. On Linux, Tidy needs an X11 session and the wmctrl program.')];
    }
    const keepable = [...new Set([...state.apps, ...prefs.tidyKeep])].sort((a, b) => a.localeCompare(b));
    const verb = (action) => (action === 'close' ? 'Closed' : 'Minimized');
    const reload = () => show('tidy', true);
    return [
      ...heading('Tidy', 'Keeps your screen clear by putting away what you stopped using.'),
      el('h2', {}, 'Windows'),
      el('div', { className: 'rows' },
        row('Tidy unused windows', 'Works while Emmett is open. Time away from the computer does not count', toggle(prefs.tidyOn, savePref('tidyOn', (node) => node.checked))),
        row('After this many minutes', 'From 1 to 240', minutesBox('tidyMinutes', 1, 240)),
        row('What to do', '', dropdown({ minimize: 'Minimize the window', close: 'Close the window' }, prefs.tidyAction,
          (event) => work(async () => { await setPref('tidyAction', event.target.value); await reload(); })))),
      prefs.tidyAction === 'close' ? el('p', { className: 'note', role: 'note' }, 'Closing is like clicking the X. Most apps ask before losing work, but not all do, so keep those apps in the list below.') : null,
      el('div', { className: 'actions' }, button('Minimize everything else now', 'primary', () => work(async () => { const count = await emmett.tidyNow(); say('Windows minimized: {0}.', count); }))),
      el('h2', {}, 'Never touch these apps'),
      el('div', { className: 'rows' }, ...keepable.map((app) => row(app, '', toggle(prefs.tidyKeep.includes(app),
        savePref('tidyKeep', (node) => (node.checked ? [...prefs.tidyKeep, app] : prefs.tidyKeep.filter((other) => other !== app))))))),
      state.log.length ? el('h2', {}, 'Recently tidied') : null,
      state.log.length ? el('div', { className: 'rows' }, ...state.log.map((item) => el('div', { className: 'row' },
        el('span', { className: 'text' }, el('strong', { textContent: item.app }), el('br'), el('span', { className: 'muted', textContent: item.title })),
        el('span', { className: 'muted' }, `${t(verb(item.action))} ${new Date(item.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`)))) : null,
      el('h2', {}, 'Browser tabs'),
      el('section', { className: 'card' }, el('p', {}, 'Browsers only let their own extensions close tabs, so Emmett comes with one for Chrome, Edge and Brave.'),
        el('ol', {}, el('li', {}, 'Open your browser’s extensions page and turn on Developer mode.'), el('li', {}, 'Choose “Load unpacked” and pick the folder this button opens.'),
          el('li', {}, 'Click the Emmett icon in the browser, set the minutes and switch it on.')),
        button('Open the extension folder', 'secondary', () => work(emmett.extension))),
    ];
  },

  async timer() {
    const running = timer.phase !== 'idle';
    const modes = has('modes') ? await emmett.profiles() : [];
    const fill = svg('path', { d: ARC, pathLength: 100, class: 'fill', 'stroke-dasharray': '0 200' });
    const time = el('p', { className: 'time', role: 'timer' });
    const draw = () => {
      const left = timer.phase === 'idle' ? prefs.timerFocus * 60000 : timeLeft();
      time.textContent = asClock(left);
      fill.setAttribute('stroke-dasharray', `${timer.phase === 'idle' ? 100 : (left / timer.length) * 100} 200`);
    };
    draw();
    const ticking = setInterval(draw, 250);
    onLeave(() => clearInterval(ticking));
    const start = () => work(async () => {
      await startPhase('focus');
      const mode = modes.find(({ id }) => id === prefs.timerMode);
      if (mode && !modes.some(({ active }) => active)) { wave(mode.color); await emmett.activate(mode.id); timer.usedMode = mode.id; await refreshPill(); }
      await show('timer', true);
    });
    const minutes = (key, min, max) => { const box = minutesBox(key, min, max); box.addEventListener('change', () => setTimeout(draw, 100)); return box; };
    return [
      ...heading('Focus timer', 'Work in rounds. Emmett plays a sound when it is time to rest.'),
      el('section', { className: 'card timer' }, svg('svg', { viewBox: '86 106 340 300', 'aria-hidden': 'true' }, svg('path', { d: ARC, class: 'track' }), fill),
        time, el('p', { className: 'muted' }, running ? (timer.phase === 'break' ? 'Break' : 'Focusing') : 'Ready'),
        running ? button('Stop', 'secondary', () => work(async () => { await stopTimer(); await show('timer', true); })) : button('Start focusing', 'primary', start)),
      el('div', { className: 'rows' }, row('Focus minutes', '', minutes('timerFocus', 1, 180)), row('Break minutes', '', minutes('timerBreak', 1, 60)),
        modes.length ? row('Mode while focusing', 'Turns off again at the break', dropdown({ '': 'None', ...Object.fromEntries(modes.map((mode) => [mode.id, mode.name])) }, prefs.timerMode, savePref('timerMode', (node) => node.value))) : null),
    ];
  },

  async notes() {
    const box = el('textarea', { value: await emmett.notes(), maxLength: 1e6, placeholder: 'Write anything…', ariaLabel: 'Your notes' });
    const state = el('p', { className: 'muted', role: 'status' }, 'Saved on this computer only.');
    let waiting;
    const save = async () => {
      clearTimeout(waiting);
      waiting = null;
      try { await emmett.notesSave(box.value); state.textContent = 'Saved.'; } catch (error) { console.error(error); state.textContent = 'Not saved. Copy your text somewhere safe.'; }
    };
    box.oninput = () => { state.textContent = 'Saving…'; clearTimeout(waiting); waiting = setTimeout(save, 400); };
    onLeave(() => { if (waiting) save(); });
    return [...heading('Quick notes', 'A page for thoughts, saved as you type.'), box, state];
  },

  async monitor() {
    const apps = await emmett.memory();
    const most = Math.max(...apps.map((app) => app.bytes), 1);
    return [
      ...heading('Memory', 'The apps using the most memory right now.'),
      el('div', { className: 'rows memory' }, ...apps.map((app) => {
        const bar = el('i', { className: 'bar' });
        bar.style.setProperty('--share', app.bytes / most);
        return el('div', { className: 'row' }, el('span', { className: 'text' }, el('strong', { textContent: app.app }), bar), el('span', { className: 'size' }, size(app.bytes)),
          app.closable ? sure('Close', 'Really close?', () => work(async () => {
            await emmett.appClose(app.app);
            say('Asked {0} to close.', app.app);
            setTimeout(() => { if (current === 'monitor') show('monitor', true); }, 1500);
          })) : el('span'));
      })),
      el('div', { className: 'actions' }, button('Refresh', 'secondary', () => work(() => show('monitor', true)))),
      el('p', { className: 'muted' }, 'Only apps with an open window can be closed here. The rest belong to the system or run in the background.'),
    ];
  },

  async actions() {
    const card = ({ id, label, hint, confirm }) => {
      const run = () => work(async () => { await emmett.action(id); say('Done.');
        buddy.show('done'); });
      return el('section', { className: 'card part' }, el('div', {}, el('h3', {}, label), el('p', { className: 'muted' }, hint)),
        confirm ? sure('Run', 'Really run?', run, 'primary') : button('Run', 'primary', run));
    };
    return [...heading('Quick actions', 'Handy things in one click.'), ...Object.entries(Object.groupBy(await emmett.actions(), (action) => action.group)).flatMap(([group, items]) => [el('h2', {}, group), el('div', { className: 'grid' }, ...items.map(card))])];
  },
});

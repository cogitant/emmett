// The smaller tools you can add from the library.
const copyText = (text) => work(async () => { await emmett.copy(text); say('Copied.'); buddy.show('done'); });
const removeX = (label, onclick) => el('button', { className: 'secondary small', ariaLabel: `${t('Remove')} ${label}`, onclick }, '×');
const locale = emmett.language.code;

// Background sounds are made on the spot from random noise, so there is nothing to download.
const SOUNDS = { rain: 'Rain', ocean: 'Ocean', wind: 'Wind', brown: 'Deep hum', white: 'White noise' };
const sounds = { audio: null, playing: {} };
function startSound(id) {
  const audio = sounds.audio ??= new AudioContext();
  const buffer = audio.createBuffer(2, audio.sampleRate * 8, audio.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = id === 'white' || id === 'rain' ? white * 0.25 : last * 3;
    }
    // Blends the end into the start, so the loop has no click.
    const blend = audio.sampleRate / 4;
    for (let i = 0; i < blend; i++) { const share = i / blend; const j = data.length - blend + i; data[j] = data[j] * (1 - share) + data[i] * share; }
  }
  const source = new AudioBufferSourceNode(audio, { buffer, loop: true, loopStart: 0.25 });
  const volume = new GainNode(audio, { gain: 0 });
  const filter = new BiquadFilterNode(audio, { rain: { type: 'bandpass', frequency: 1800, Q: 0.4 }, wind: { type: 'bandpass', frequency: 420, Q: 1.2 }, ocean: { type: 'lowpass', frequency: 900 } }[id] ?? { type: 'lowpass', frequency: 12000 });
  const swell = new GainNode(audio, { gain: 0.6 });
  source.connect(filter).connect(swell).connect(volume).connect(audio.destination);
  const nodes = [source];
  if (id === 'ocean' || id === 'wind') {
    const slow = new OscillatorNode(audio, { frequency: id === 'ocean' ? 0.1 : 0.17 });
    slow.connect(new GainNode(audio, { gain: 0.4 })).connect(swell.gain);
    slow.start();
    nodes.push(slow);
  }
  source.start(0, 0.25);
  sounds.playing[id] = { nodes, volume };
}
function setSound(id, level) {
  if (level > 0 && !sounds.playing[id]) startSound(id);
  const sound = sounds.playing[id];
  if (!sound) return;
  sound.level = level;
  sound.volume.gain.setTargetAtTime((level / 100) ** 2, sounds.audio.currentTime, 0.2);
  if (level > 0) return;
  delete sounds.playing[id];
  setTimeout(() => sound.nodes.forEach((node) => node.stop()), 1200);
}
const stopSounds = () => Object.keys(sounds.playing).forEach((id) => setSound(id, 0));

const stopwatch = { startedAt: null, saved: 0, laps: [] };
const elapsed = () => stopwatch.saved + (stopwatch.startedAt ? Date.now() - stopwatch.startedAt : 0);
const asTime = (ms) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${Math.floor(ms / 100) % 10}`;

emmett.onBreak((text) => { say(text); buddy.show('sleep', 20000); });

Object.assign(views, {
  async todo() {
    let items = await emmett.list('todo');
    const holder = el('div', { className: 'rows' });
    const save = (next) => work(async () => { await emmett.listSave('todo', next); items = next; draw(); });
    function draw() {
      holder.hidden = !items.length;
      holder.replaceChildren(...items.map((item, i) => {
        const box = el('input', { type: 'checkbox', checked: item.done, onchange: () => { save(items.map((other, j) => (i === j ? { ...item, done: box.checked } : other))); if (box.checked) buddy.show('done'); } });
        return el('div', { className: 'row' }, el('label', { className: 'text check' }, box, el('span', { className: item.done ? 'done' : '', textContent: item.text })), removeX(item.text, () => save(items.filter((_, j) => i !== j))));
      }));
    }
    draw();
    const input = el('input', { type: 'text', maxLength: 200, placeholder: 'What needs doing?', ariaLabel: 'New task' });
    const form = el('form', { className: 'inline' }, input, el('button', { className: 'primary' }, 'Add'));
    form.onsubmit = (event) => { event.preventDefault(); const text = input.value.trim(); if (!text) return; input.value = ''; save([...items, { text, done: false }]); };
    return [...heading('To-do list', 'Small steps count.'), form, holder];
  },

  async favourites() {
    const items = await emmett.favourites();
    const add = (kind, address) => work(async () => { await emmett.favouriteAdd(kind, address); await show('favourites', true); });
    const address = el('input', { type: 'text', placeholder: 'example.com', ariaLabel: 'Website address' });
    const form = el('form', { className: 'inline' }, address, el('button', { className: 'secondary' }, 'Add website'));
    form.onsubmit = (event) => { event.preventDefault(); if (address.value.trim()) add('site', address.value.trim()); };
    return [...heading('Favourites', 'Your apps, folders and websites in one place.'),
      el('div', { className: 'actions top' }, button('Add an app or file', 'primary', () => add('file')), button('Add a folder', 'secondary', () => add('folder'))), form,
      items.length ? el('div', { className: 'grid' }, ...items.map((item, i) => el('section', { className: 'card fav' },
        el('button', { className: 'fav-open', onclick: () => work(() => emmett.favouriteOpen(i)) }, el('b', { textContent: (item.name[0] ?? '?').toUpperCase() }), el('span', { textContent: item.name })),
        removeX(item.name, () => work(async () => { await emmett.favouriteRemove(i); await show('favourites', true); }))))) : el('p', { className: 'muted' }, 'Nothing here yet.')];
  },

  async sounds() {
    return [...heading('Calm sounds', 'Mix sounds to block out noise. They keep playing on other screens.'),
      el('div', { className: 'rows' }, ...Object.entries(SOUNDS).map(([id, name]) => row(name, '', slider(sounds.playing[id]?.level ?? 0, 0, 100, (value) => setSound(id, value))))),
      el('div', { className: 'actions' }, button('Stop all', 'secondary', () => { stopSounds(); show('sounds', true); }))];
  },

  async breathe() {
    const steps = [['Breathe in', 4000, 1.6], ['Hold', 4000, 1.6], ['Breathe out', 6000, 1]];
    const ball = el('div', { className: 'breath' });
    const words = el('p', { className: 'value', role: 'status' }, 'Ready');
    let waiting;
    const step = (i) => {
      const [text, ms, size] = steps[i % 3];
      words.textContent = t(text);
      ball.style.transitionDuration = `${ms}ms`;
      ball.style.scale = size;
      waiting = setTimeout(() => step(i + 1), ms);
    };
    const start = button('Start', 'primary', () => { clearTimeout(waiting); start.hidden = true; step(0); });
    onLeave(() => clearTimeout(waiting));
    return [...heading('Breathe', 'One calm minute can change an afternoon.'), el('section', { className: 'card breathing' }, ball, words, start)];
  },

  async breaks() {
    return [...heading('Eye breaks', 'A gentle reminder to look away from the screen.'), el('div', { className: 'rows' },
      row('Remind me to rest my eyes', 'Works while Emmett is open. Being away counts as a break', toggle(prefs.breaksOn, savePref('breaksOn', (node) => node.checked))),
      row('Every this many minutes', 'Many eye doctors suggest 20', minutesBox('breaksMinutes', 5, 180)))];
  },

  async clock() {
    let places = await emmett.list('clock');
    const face = el('p', { className: 'time', role: 'timer' });
    const laps = el('ol', {}, ...stopwatch.laps.map((lap) => el('li', { textContent: lap })));
    const world = el('div', { className: 'rows' });
    const save = (next) => work(async () => { await emmett.listSave('clock', next); places = next; draw(); });
    const cityOf = (zone) => zone.split('/').at(-1).replaceAll('_', ' ');
    function draw() {
      world.hidden = !places.length;
      world.replaceChildren(...places.map((zone) => el('div', { className: 'row' }, el('strong', { className: 'text', textContent: cityOf(zone) }),
        el('span', { className: 'size', textContent: new Date().toLocaleString(locale, { timeZone: zone, weekday: 'short', hour: '2-digit', minute: '2-digit' }) }), removeX(cityOf(zone), () => save(places.filter((other) => other !== zone))))));
    }
    draw();
    face.textContent = asTime(elapsed());
    const ticking = setInterval(() => { face.textContent = asTime(elapsed()); }, 100);
    const minute = setInterval(draw, 15000);
    onLeave(() => { clearInterval(ticking); clearInterval(minute); });
    const again = () => show('clock', true);
    const zones = Intl.supportedValuesOf('timeZone');
    return [...heading('Clock', 'A stopwatch, and the time in other places.'),
      el('section', { className: 'card stopwatch' }, face, el('div', { className: 'actions' },
        stopwatch.startedAt ? button('Pause', 'primary', () => { stopwatch.saved = elapsed(); stopwatch.startedAt = null; again(); }) : button('Start', 'primary', () => { stopwatch.startedAt = Date.now(); again(); }),
        stopwatch.startedAt ? button('Lap', 'secondary', () => { stopwatch.laps.push(asTime(elapsed())); again(); }) : button('Clear', 'secondary', () => { Object.assign(stopwatch, { saved: 0, laps: [] }); again(); })), laps),
      el('h2', {}, 'World clock'), world,
      el('div', { className: 'actions' }, dropdown({ '': 'Add a place…', ...Object.fromEntries(zones.map((zone) => [zone, zone.replaceAll('_', ' ')])) }, '', (event) => { if (!places.includes(event.target.value)) save([...places, event.target.value]); event.target.value = ''; }))];
  },

  async calendar() {
    const today = new Date();
    let shown = new Date(today.getFullYear(), today.getMonth(), 1);
    const title = el('h2', { ariaLive: 'polite' });
    const grid = el('div', { className: 'month' });
    const firstDay = (() => { const info = new Intl.Locale(navigator.language); return (info.getWeekInfo?.() ?? info.weekInfo)?.firstDay ?? 1; })() % 7;
    const draw = () => {
      title.textContent = shown.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
      const names = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + firstDay + i).toLocaleDateString(locale, { weekday: 'short' }));
      const gap = (shown.getDay() - firstDay + 7) % 7;
      const days = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
      grid.replaceChildren(...names.map((name) => el('b', { textContent: name })), ...Array.from({ length: gap }, () => el('span')), ...Array.from({ length: days }, (_, i) => {
        const now = i + 1 === today.getDate() && shown.getMonth() === today.getMonth() && shown.getFullYear() === today.getFullYear();
        return el('span', { className: now ? 'today' : '', textContent: i + 1 });
      }));
    };
    const move = (months) => () => { shown = new Date(shown.getFullYear(), shown.getMonth() + months, 1); draw(); };
    draw();
    return [...heading('Calendar', 'The month at a glance.'), el('section', { className: 'card' }, title, grid,
      el('div', { className: 'actions' }, button('Earlier', 'secondary', move(-1)), button('Today', 'secondary', () => { shown = new Date(today.getFullYear(), today.getMonth(), 1); draw(); }), button('Later', 'secondary', move(1))))];
  },

  async calculator() {
    const input = el('input', { type: 'text', className: 'big', ariaLabel: 'Calculation', placeholder: '12 × (3 + 4)' });
    const answer = el('p', { className: 'answer', role: 'status' });
    input.oninput = () => { try { answer.textContent = input.value.trim() ? `= ${calculate(input.value)}` : ''; } catch { answer.textContent = '…'; } };
    const press = (key) => { if (key === 'C') input.value = ''; else if (key === '⌫') input.value = input.value.slice(0, -1); else if (key === '=') { try { input.value = String(calculate(input.value)); } catch { /* Unfinished: leave it. */ } } else input.value += key; input.oninput(); };
    input.onkeydown = (event) => { if (event.key === 'Enter') press('='); };
    return [...heading('Calculator', 'Type or press the buttons.'), el('section', { className: 'card calculator' }, input, answer,
      el('div', { className: 'keys' }, ...['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '%', '='].map((key) => button(key, key === '=' ? 'primary' : 'secondary', () => press(key))), button('⌫', 'secondary', () => press('⌫'))))];
  },

  async converter() {
    const amount = el('input', { type: 'number', value: 1, step: 'any', ariaLabel: 'Amount' });
    const answer = el('p', { className: 'answer', role: 'status' });
    let group = 'Length';
    let from;
    let to;
    const holder = el('div', { className: 'actions' });
    const update = () => { answer.textContent = amount.value === '' ? '' : `= ${convert(group, from.value, to.value, Number(amount.value))} ${small(t(to.value))}`; };
    const draw = () => {
      const units = Object.fromEntries(Object.keys(UNITS[group]).map((unit) => [unit, unit]));
      from = dropdown(units, Object.keys(units)[0], update);
      to = dropdown(units, Object.keys(units)[1], update);
      holder.replaceChildren(amount, from, '→', to);
      update();
    };
    amount.oninput = update;
    draw();
    return [...heading('Converter', 'Length, weight, temperature and more.'), el('section', { className: 'card' },
      dropdown(Object.fromEntries(Object.keys(UNITS).map((name) => [name, name])), group, (event) => { group = event.target.value; draw(); }), holder, answer)];
  },

  async passwords() {
    let length = 18;
    let symbols = true;
    const box = el('output', { className: 'secret' });
    const make = () => { box.textContent = password(length, symbols); };
    make();
    const count = el('span', { className: 'size', textContent: length });
    return [...heading('Password maker', 'Made on this computer and never saved or sent.'), el('section', { className: 'card' }, box,
      el('div', { className: 'actions' }, button('Copy', 'primary', () => copyText(box.textContent)), button('Make another', 'secondary', make))),
      el('div', { className: 'rows spaced' }, row('Length', '', el('span', { className: 'actions' }, slider(length, 8, 64, (value) => { length = value; count.textContent = value; make(); }), count)),
        row('Symbols', '', toggle(symbols, (event) => { symbols = event.target.checked; make(); })))];
  },

  async colours() {
    let saved = await emmett.list('colours');
    const holder = el('div', { className: 'rows' });
    const save = (next) => work(async () => { await emmett.listSave('colours', next); saved = next; draw(); });
    const rgb = (color) => `rgb(${[1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(', ')})`;
    function draw() {
      holder.hidden = !saved.length;
      holder.replaceChildren(...saved.map((color) => {
        const dot = el('i', { className: 'dot' });
        dot.style.background = color;
        return el('div', { className: 'row' }, dot, el('strong', { className: 'text', textContent: color }), button(color, 'secondary', () => copyText(color)), button(rgb(color), 'secondary', () => copyText(rgb(color))), removeX(color, () => save(saved.filter((other) => other !== color))));
      }));
    }
    draw();
    const pick = async () => {
      // Pressing Escape cancels, which is not an error.
      try { const { sRGBHex } = await new EyeDropper().open(); await save([sRGBHex, ...saved.filter((other) => other !== sRGBHex)].slice(0, 24)); } catch (error) { if (error.name !== 'AbortError') throw error; }
    };
    return [...heading('Colour picker', 'Pick any colour you can see on your screen.'), el('div', { className: 'actions top' }, button('Pick a colour', 'primary', pick)), holder];
  },

  async bigfiles() {
    const results = el('div', {});
    const scan = () => work(async () => {
      buddy.stay('work');
      results.replaceChildren(el('p', { className: 'muted' }, 'Looking through your folders…'));
      try {
        const { files, complete } = await emmett.bigfiles();
        results.replaceChildren(files.length ? el('div', { className: 'rows' }, ...files.map((file) => {
          const node = el('div', { className: 'row' }, el('span', { className: 'text' }, el('strong', { textContent: file.name }), el('br'), el('span', { className: 'muted', textContent: file.folder })), el('span', { className: 'size', textContent: size(file.bytes) }),
            button('Show', 'secondary', () => work(() => emmett.bigfileShow(file.path))),
            sure('Recycle', 'Really recycle?', () => work(async () => { await emmett.bigfileTrash(file.path); node.remove(); say('Moved to the recycle bin. You can still restore it.'); })));
          return node;
        })) : el('p', {}, 'No files over 100 MB. Nicely done.'), complete ? '' : el('p', { className: 'muted' }, 'There were many folders, so some were not checked.'));
      } finally { buddy.stay('calm'); }
    });
    return [...heading('Large files', 'Finds files over 100 MB in your own folders. Nothing is removed unless you choose it.'), el('div', { className: 'actions top' }, button('Find large files', 'primary', scan)), results];
  },

  async report() {
    const facts = await emmett.report();
    return [...heading('Computer report', 'Useful when asking someone for help.'), el('div', { className: 'rows' }, ...facts.map(([label, value]) => el('div', { className: 'row' }, el('span', { className: 'muted' }, label), el('strong', { className: 'text right', textContent: value })))),
      el('div', { className: 'actions' }, button('Copy report', 'primary', () => copyText(facts.map((fact) => fact.join(': ')).join('\n'))))];
  },
});

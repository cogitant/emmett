// The avatar sits in the corner, shows what the app is doing and says what it has to tell you.
const buddy = (() => {
  const node = document.getElementById('buddy');
  node.innerHTML = AVATAR; // Fixed drawing from brand.js.
  const drawing = node.firstChild;
  let base = 'calm';
  let special = null;
  let until = 0;
  let tick = 0;
  let quietSince = Date.now();
  let pets = 0;

  function draw() {
    tick++;
    const now = Date.now();
    let mood = now < until ? special : base;
    if (mood === 'calm') {
      if (now - quietSince > 120000 || !document.hasFocus()) mood = 'sleep';
      else if (tick % 9 === 0) mood = 'blink';
      else if (tick % 31 > 27) mood = 'left';
      else if (tick % 47 > 43) mood = 'right';
    }
    node.dataset.mood = mood;
  }
  setInterval(() => { if (prefs.buddy && !document.hidden) draw(); }, 420);
  for (const event of ['pointermove', 'keydown']) addEventListener(event, () => { quietSince = Date.now(); }, { passive: true });
  const self = {
    // Shows a mood for a moment.
    show(mood, ms = 2500) { special = mood; until = Date.now() + ms; draw(); if (moves() && mood !== 'work') drawing.animate([{ translate: '0 0' }, { translate: '0 -4px' }, { translate: '0 0' }], { duration: 380, easing: 'ease-out' }); },
    // Sets the mood it returns to.
    stay(mood) { base = mood; draw(); },
    get base() { return base; },
    apply() { node.hidden = !prefs.buddy; root.style.setProperty('--buddy', prefs.buddy ? `${prefs.buddySize * 1.25 + 30}px` : '0px'); node.style.width = `${prefs.buddySize * 1.25}px`; root.style.setProperty('--avatar', COLOURS[prefs.skin]); draw(); },
  };
  const LINES = ['Hello, I am Emmett. I look after this computer.', 'Run a PC checkup to see what could be better.', 'I can hide in Settings if you need space.'];
  node.onclick = () => { self.show('hello'); say(LINES[pets++ % LINES.length]); };
  self.apply();
  return self;
})();

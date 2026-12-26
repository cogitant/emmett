// Search for apps, modes, actions and screens. Used by the Launcher screen and by the small window a shortcut opens.
const fold = (text) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const iconCache = new Map();

function searchPanel({ items, limit, open, tiles = false }) {
  const input = el('input', { type: 'search', className: 'search', placeholder: 'Search apps, modes and actions', ariaLabel: 'Search apps, modes and actions' });
  const list = el('div', { className: tiles ? 'tiles' : 'results', role: 'listbox' });
  const none = el('p', { className: 'muted' }, 'Nothing found.');
  let shown = [];
  let at = 0;
  let asked = null;
  const seen = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      seen.unobserve(target);
      const { id } = target.dataset;
      if (!iconCache.has(id)) iconCache.set(id, emmett.launchIcon(id).catch(() => null));
      iconCache.get(id).then((url) => { if (url) target.replaceChildren(el('img', { src: url, alt: '' })); });
    }
  });

  const score = (item, words) => {
    const name = fold(item.label);
    if (!words) return 1;
    if (name.startsWith(words)) return 4;
    if (name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(words))) return 3;
    return name.includes(words) ? 2 : 0;
  };
  async function run(item, node) {
    if (item.confirm && asked !== item) { asked = item; node.querySelector('span').textContent = t('Press again to run it'); return; }
    asked = null;
    await open(item);
  }
  function mark() {
    [...list.children].forEach((node, i) => { node.setAttribute('aria-selected', i === at); if (i === at && !tiles) node.scrollIntoView({ block: 'nearest' }); });
  }
  function draw() {
    const words = fold(input.value.trim());
    shown = items.map((item) => [score(item, words), item]).filter(([points]) => points)
      .sort(([a, x], [b, y]) => b - a || y.uses - x.uses || (x.kind === 'App' ? 0 : 1) - (y.kind === 'App' ? 0 : 1) || x.label.localeCompare(y.label)).map(([, item]) => item);
    if (tiles && !words) shown = shown.filter((item) => item.kind === 'App');
    shown = shown.slice(0, limit);
    at = 0;
    asked = null;
    list.replaceChildren(...shown.map((item) => {
      const picture = el('i', { className: 'app-icon', ariaHidden: true });
      picture.textContent = (item.label[0] ?? '?').toUpperCase();
      if (item.kind === 'App') { picture.dataset.id = item.target.slice(4); seen.observe(picture); }
      const node = el('button', { className: 'result', role: 'option', onclick: () => work(() => run(item, node)) }, picture, el('b', { textContent: item.label }), el('span', { className: 'muted' }, item.kind));
      return node;
    }));
    none.hidden = shown.length > 0;
    mark();
  }
  input.oninput = draw;
  input.onkeydown = (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && shown.length) { event.preventDefault(); at = (at + step + shown.length) % shown.length; asked = null; mark(); }
    if (event.key === 'Enter' && shown[at]) { event.preventDefault(); list.children[at].click(); setTimeout(() => input.focus()); }
  };
  draw();
  return [input, list, none];
}

async function launchItems() {
  const screens = ['home', ...prefs.parts.filter((id) => Object.hasOwn(PARTS, id)), 'library', 'settings', 'help', 'pro'].map((id) => ({ target: `view:${id}`, name: CORE[id] ?? PARTS[id][0], kind: 'Screen', fixed: true, uses: 0 }));
  // Names of apps and favourites belong to the user; only Emmett's own names are translated.
  return [...await emmett.launchItems(), ...screens].map((item) => ({ ...item, label: item.fixed ? t(item.name) : item.name }));
}

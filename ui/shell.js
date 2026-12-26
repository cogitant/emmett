// The frame around every screen: menu, title bar and moving between screens.
const ICONS = {
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.8v.1',
  pro: 'M12 3l7 4v6c0 4-3 6.5-7 8-4-1.5-7-4-7-8V7zM12 9v6M9 12h6',
  refresh: 'M20 5v5h-5M4 19v-5h5M19 10a7.5 7.5 0 0 0-13-3M5 14a7.5 7.5 0 0 0 13 3',
  restart: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.5v4h-4',
  checkup: 'M3 12h4l2-5 4 10 2-5h6M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  launcher: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5M8 11h6M11 8v6',
  market: 'M4 9l1-5h14l1 5M4 9v11h16V9M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M9 20v-6h6v6',
  bigfiles: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h4',
  report: 'M5 4h14v17H5zM9 2h6v4H9zM9 11h6M9 15h6',
  todo: 'M4 6l2 2 3-4M4 16l2 2 3-4M13 6h7M13 16h7',
  sounds: 'M4 10v4h4l5 4V6L8 10zM17 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12',
  breathe: 'M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7',
  breaks: 'M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  favourites: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.4-5.5-3-5.5 3 1-6.4L3 9.7l6.200-.9z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l4 2',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2',
  calculator: 'M5 3h14v18H5zM8 6h8v3H8zM8 13h1M12 13h1M16 13h0M8 17h1M12 17h1M16 17h0',
  converter: 'M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4',
  passwords: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  colours: 'M14 6l4 4M12 8l4 4-8 8H4v-4zM15 5l2-2a2 2 0 0 1 4 4l-2 2',
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
  modes: 'M20.5 9A9 9 0 1 1 15 3.5M12 8a4 4 0 1 0 4 4M12 12l8-8M16 4h4v4',
  tidy: 'M8 4h11a1 1 0 0 1 1 1v10M4 8h11a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM6 16h7',
  storage: 'M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
  optimize: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  desktop: 'M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 20h8M12 16v4',
  appearance: 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11zM12 17a3 3 0 0 0 3-3',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l3 2M9 2h6',
  notes: 'M5 3h14v12l-6 6H5zM13 21v-6h6M9 8h6M9 12h3',
  monitor: 'M3 12h4l3-8 4 16 3-8h4',
  actions: 'M13 2L4 14h7l-1 8 9-12h-7z',
  library: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
};
const nameOf = (id) => CORE[id] ?? PARTS[id][0];
const has = (id) => Object.hasOwn(PARTS, id) && prefs.parts.includes(id);

function svg(tag, attributes, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}
const icon = (id) => svg('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }, svg('path', { d: ICONS[id] }));

const nav = document.querySelector('nav');
const marker = el('i', { className: 'marker' });
let current = 'home';

function drawNav(added) {
  const ids = ['home', ...Object.keys(PARTS).filter(has), 'library', ...(prefs.proMenu ? ['pro'] : []), 'settings', 'help'];
  nav.replaceChildren(marker, ...ids.map((id) => {
    const node = el('button', { title: nameOf(id), ariaLabel: nameOf(id), onclick: () => show(id) }, icon(id), el('span', {}, nameOf(id)));
    node.dataset.view = id;
    if (id === added) node.className = 'added';
    return node;
  }));
  markNav();
}

// The highlight slides from the old button to the new one.
function markNav() {
  for (const node of nav.querySelectorAll('button')) {
    const on = node.dataset.view === current;
    if (on) node.setAttribute('aria-current', 'page'); else node.removeAttribute('aria-current');
    if (!on) continue;
    Object.assign(marker.style, { width: `${node.offsetWidth}px`, height: `${node.offsetHeight}px`, transform: `translate(${node.offsetLeft}px, ${node.offsetTop}px)` });
    node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}
new ResizeObserver(markNav).observe(nav);

// Shows the active mode in the title bar on every screen.
const pill = document.getElementById('pill');
async function refreshPill() {
  const active = has('modes') && (await emmett.profiles()).find((mode) => mode.active);
  pill.hidden = !active;
  if (!active) return;
  pill.replaceChildren(el('span', { className: 'orb' }), t('{0} is on.', t(active.name)));
  pill.style.setProperty('--mode', active.color);
}
pill.onclick = () => show('modes');

let latest = 0;
let leave = null; // A screen with something running sets this, to stop it when you go elsewhere.
const onLeave = (stop) => { leave = stop; };

// `still` redraws the screen in place, without the entrance animation.
async function show(name, still = false) {
  if (!CORE[name] && !has(name)) name = 'home';
  const request = ++latest;
  const before = current;
  current = name;
  markNav();
  let content;
  leave?.();
  leave = null;
  try { content = await views[name](); } catch (error) {
    console.error(error);
    content = heading('This screen could not load', 'Choose another screen, or try again.');
  }
  // A slower, older screen must not replace the one just chosen.
  if (request !== latest) return;
  const order = [...nav.querySelectorAll('button')].map((node) => node.dataset.view);
  main.dataset.from = order.indexOf(name) >= order.indexOf(before) ? 'below' : 'above';
  const { scrollTop } = main;
  main.toggleAttribute('data-still', still);
  main.replaceChildren(...content.filter(Boolean));
  main.scrollTop = still ? scrollTop : 0;
  main.focus({ preventScroll: true });
}

main.onpointermove = (event) => {
  const card = event.target.closest('.card');
  if (!card) return;
  const box = card.getBoundingClientRect();
  card.style.setProperty('--x', `${event.clientX - box.left}px`);
  card.style.setProperty('--y', `${event.clientY - box.top}px`);
};

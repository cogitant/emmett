// Applies the look before the page is first drawn, so no wrong colours flash up.
const prefs = { ...emmett.prefs };
// Finds the words in the chosen language. {0} and {1} are filled with the extra values.
function t(text, ...args) { return (emmett.language.words[text] ?? text).replace(/\{(\d)\}/g, (_, i) => args[i]); }
const root = document.documentElement;
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
const moves = () => prefs.motion === 'full' || (prefs.motion === 'auto' && !lessMotion.matches);

// Fills in the rest of a theme from the few colours the user picked.
function themeVars(theme) {
  const soft = theme.blur ? 'b8' : '';
  return {
    '--bg': theme.bg, '--card': theme.card + soft, '--popup': theme.card, '--text': theme.text, '--accent': theme.accent, '--on-accent': readableOn(theme.accent),
    '--muted': `color-mix(in srgb, ${theme.text} 78%, ${theme.bg})`, '--line': `color-mix(in srgb, ${theme.text} 18%, ${theme.bg})`,
    '--nav': theme.nav + soft, '--nav-text': readableOn(theme.nav), '--nav-on': theme.accent, '--nav-on-text': readableOn(theme.accent),
    '--blob1': theme.blob1, '--blob2': theme.blob2, '--blob3': theme.blob3, '--blur': `${theme.blur}px`, '--shine': `color-mix(in srgb, ${theme.text} 14%, transparent)`,
    'color-scheme': contrast(theme.bg, '#000000') > contrast(theme.bg, '#ffffff') ? 'light' : 'dark',
  };
}
let themed = [];
function applyLook() {
  for (const key of themed) root.style.removeProperty(key);
  const own = prefs.themes.find((theme) => theme.id === prefs.theme);
  const vars = own ? themeVars(own) : {};
  themed = Object.keys(vars);
  for (const key of themed) root.style.setProperty(key, vars[key]);
  root.dataset.theme = own ? 'own' : prefs.theme;
  root.lang = emmett.language.code;
  root.dataset.glow = prefs.glow ? 'on' : 'off';
  root.dataset.motionStyle = prefs.ambientStyle;
  root.style.setProperty('--slow', [1.8, 1, 0.45][prefs.ambientSpeed - 1]);
  root.dataset.motion = moves() ? 'full' : 'off';
  root.dataset.ambient = prefs.ambient ? 'on' : 'off';
  root.dataset.nav = prefs.nav;
  root.dataset.labels = prefs.labels ? 'on' : 'off';
  emmett.zoom(prefs.zoom);
  root.style.setProperty('--r', `${prefs.radius}px`);
  if (prefs.accent) {
    root.style.setProperty('--accent', prefs.accent);
    root.style.setProperty('--on-accent', readableOn(prefs.accent));
  } else if (!own) {
    root.style.removeProperty('--accent');
    root.style.removeProperty('--on-accent');
  }
}
// The window buttons sit on the page itself, so only their symbols need the theme's text colour.
function colourWindowButtons() {
  const [red, green, blue] = getComputedStyle(document.body).color.match(/[\d.]+/g).map(Number);
  emmett.titlebar(`#${[red, green, blue].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`).catch(console.error);
}
addEventListener('DOMContentLoaded', colourWindowButtons);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', colourWindowButtons);
root.dataset.opening = prefs.opening;
applyLook();
lessMotion.addEventListener('change', applyLook);
// Moving backgrounds rest while you use another app, so they cost nothing then.
addEventListener('blur', () => { root.dataset.resting = ''; });
addEventListener('focus', () => { delete root.dataset.resting; });

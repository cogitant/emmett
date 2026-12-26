// The Emmett mark and the avatar, drawn as shapes. Also used by scripts/make-icons.js, so every icon comes from here.
// The mark: three setting sliders that form an E.
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="#8a4f7d"/>
<g transform="translate(64 64) scale(1)" fill="#fbf9f4"><rect class="level" x="-32" y="-29" width="64" height="12" rx="6"/><rect class="level" x="-32" y="-6" width="32" height="12" rx="6"/><rect class="level" x="-32" y="17" width="64" height="12" rx="6"/><circle class="knob" cx="19" cy="0" r="10"/></g></svg>`;

// The avatar: a small computer of square blocks, each [x, y, width, height]. Its screen shows what the app is doing.
const COLOURS = {
  plum: 'light-dark(#8a4f7d, #a9689a)', blue: 'light-dark(#3a55b4, #93a8f0)', green: 'light-dark(#2f6b57, #7cc5ab)',
  grey: 'light-dark(#4b5563, #b6bfcc)', theme: 'var(--accent)',
};
const BODY = [[3, 2, 14, 10], [1, 5, 2, 4], [17, 5, 2, 4], [8, 12, 4, 2], [5, 14, 10, 2]];
const FACES = {
  eyes: [[6, 5, 2, 3], [12, 5, 2, 3]],
  shut: [[6, 7, 2, 1], [12, 7, 2, 1]],
  smile: [[6, 5, 2, 1], [5, 6, 1, 1], [8, 6, 1, 1], [12, 5, 2, 1], [11, 6, 1, 1], [14, 6, 1, 1]],
  line: [[6, 10, 8, 1]],
  dots: [[5, 6, 2, 2], [9, 6, 2, 2], [13, 6, 2, 2]],
  tick: [[5, 6, 2, 2], [7, 8, 2, 2], [9, 6, 2, 2], [11, 4, 2, 2]],
  mark: [[9, 4, 2, 4], [9, 9, 2, 2]],
};
const MOODS = ['calm', 'blink', 'left', 'right', 'sleep', 'hello', 'focus', 'work', 'done', 'alert'];
const blocks = (list) => list.map(([x, y, width, height]) => `<rect x="${x}" y="${y}" width="${width}" height="${height}"/>`).join('');
const AVATAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 18" shape-rendering="crispEdges" aria-hidden="true"><g fill="var(--avatar)">${blocks(BODY)}</g>
<g fill="var(--bg)">${Object.entries(FACES).map(([name, list]) => `<g class="face ${name}">${blocks(list)}</g>`).join('')}</g></svg>`;

if (typeof module !== 'undefined') module.exports = { COLOURS, FACES, MOODS, MARK, AVATAR };

// The page shown behind the desktop icons. main.js passes the design in the address and calls setRunning.
const look = JSON.parse(decodeURIComponent(location.hash.slice(1)));
const canvas = document.querySelector('canvas');
// Soft styles look the same at half size and cost a quarter of the work.
const scale = ['glow', 'beams', 'waves'].includes(look.style) ? 0.5 : 1;
canvas.width = Math.round(innerWidth * scale);
canvas.height = Math.round(innerHeight * scale);
const setRunning = playBackground(canvas, look);

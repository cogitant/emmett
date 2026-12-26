// Backgrounds are drawn, not downloaded, so they are sharp at any screen size and can move.
// A design = { style, colors (the first is the base), seed, soft 0-100, grain 0-100, speed 0-10 }. Speed 0 is still.
const STYLES = { glow: 'Glow', waves: 'Waves', hills: 'Hills', stars: 'Stars', pixels: 'Pixels', rings: 'Rings', dots: 'Dots', beams: 'Beams' };
const design = (style, colors, seed = 1, soft = 60, grain = 0, speed = 3) => ({ style, colors, seed, soft, grain, speed });
const BACKGROUNDS = {
  calm: design('glow', ['#0f4f4c', '#2f9e8f', '#fbe3b8', '#0a3337'], 4),
  aurora: design('glow', ['#06141f', '#12a67c', '#6a3fd0', '#0f6fa8'], 7),
  sunset: design('hills', ['#4a1942', '#ffc66b', '#ff8a5c', '#a52a6a', '#2b0f2e'], 3),
  ocean: design('waves', ['#04162b', '#0c5fa8', '#13a0a8', '#2a3fae'], 5),
  dawn: design('glow', ['#dfe9f7', '#ffc9b0', '#b9d3ff', '#f6d8ee'], 2),
  meadow: design('hills', ['#dcebc8', '#fff2b8', '#8cc474', '#5da06a', '#2f6b4f'], 8),
  neon: design('beams', ['#0d0718', '#c4209a', '#1190b8', '#5a1fb0'], 6),
  night: design('stars', ['#070b1c', '#22336b', '#ffffff', '#8fb8ff'], 9),
  blocks: design('pixels', ['#3a2136', '#8a4f7d', '#f0dcea', '#c98ab9'], 11, 40),
  ripple: design('rings', ['#17191c', '#3a4048', '#8fd0c6'], 12),
};

// The same seed always gives the same picture.
function randomFrom(seed) {
  let state = seed * 2654435761 >>> 0;
  return () => {
    state = state + 0x6D2B79F5 | 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const alpha = (color, share) => color + Math.round(Math.min(1, Math.max(0, share)) * 255).toString(16).padStart(2, '0');

const DRAW = {
  glow(ctx, w, h, { colors, soft }, random, t) {
    for (let i = 0; i < 6; i++) {
      const [x, y, r, a, b] = [random(), random(), random(), random() * 6, random() * 6];
      const px = (x + 0.12 * Math.sin(t * 0.5 + a)) * w;
      const py = (y + 0.12 * Math.cos(t * 0.4 + b)) * h;
      const radius = (0.25 + r * 0.25 + soft / 400) * w;
      const color = colors[1 + i % (colors.length - 1)];
      const glow = ctx.createRadialGradient(px, py, 0, px, py, radius);
      // Several stops give a soft edge; two would show a visible ring.
      for (const [at, share] of [[0, 0.75], [0.35, 0.48], [0.7, 0.14], [1, 0]]) glow.addColorStop(at, alpha(color, share));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }
  },
  waves(ctx, w, h, { colors, soft }, random, t) {
    for (let i = 0; i < 6; i++) {
      const [a, b, c] = [random() * 6, 1 + random() * 1.5, random()];
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 8; x += w / 90) {
        ctx.lineTo(x, h * (0.25 + i * 0.13) + h * 0.07 * Math.sin((x / w) * 6.3 * b + a + t * (0.4 + c * 0.4)) + h * 0.03 * Math.sin((x / w) * 13 + a - t * 0.3));
      }
      ctx.lineTo(w, h);
      ctx.fillStyle = alpha(colors[1 + i % (colors.length - 1)], 0.8 - soft / 160);
      ctx.fill();
    }
  },
  hills(ctx, w, h, { colors, soft }, random, t) {
    const x = w * (0.25 + random() * 0.5);
    const y = h * (0.34 + 0.015 * Math.sin(t * 0.5));
    const sun = ctx.createRadialGradient(x, y, 0, x, y, w * (0.2 + soft / 300));
    for (const [at, share] of [[0, 1], [0.13, 0.95], [0.16, 0.5], [0.5, 0.16], [1, 0]]) sun.addColorStop(at, alpha(colors[1], share));
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
    const layers = Math.max(3, colors.length - 2);
    for (let i = 0; i < layers; i++) {
      const [a, b, c] = [random() * 9, random() * 9, random() * 9];
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let px = 0; px <= w + 8; px += w / 160) {
        // Nearer hills drift faster, which gives depth.
        const u = px / w + t * 0.008 * (i + 1);
        ctx.lineTo(px, h * (0.5 + i * 0.4 / layers) - h * (0.07 * Math.sin(u * 5 + a) + 0.035 * Math.sin(u * 12 + b) + 0.012 * Math.sin(u * 31 + c)));
      }
      ctx.lineTo(w, h);
      ctx.fillStyle = colors[Math.min(colors.length - 1, 2 + i)];
      ctx.fill();
    }
  },
  stars(ctx, w, h, { colors, soft }, random, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, alpha(colors[1], 0));
    sky.addColorStop(1, alpha(colors[1], 0.3 + soft / 150));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const [x, y, s, a] = [random(), random(), random(), random() * 6];
      ctx.globalAlpha = (0.35 + 0.65 * s) * (0.65 + 0.35 * Math.sin(t * (1 + s) + a));
      ctx.fillStyle = colors[2 + i % Math.max(1, colors.length - 2)] ?? '#ffffff';
      ctx.beginPath();
      ctx.arc(((x + t * 0.002 * (1 + s)) % 1) * w, y * h, (0.4 + s * s * 1.6) * w / 1400, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
  pixels(ctx, w, h, { colors, soft }, random, t) {
    const cell = Math.ceil(w / (56 - soft * 0.4));
    for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
      const [chance, pick, a] = [random(), random(), random() * 6];
      const near = 0.5 + 0.5 * Math.sin(x / w * 5 + t * 0.35) * Math.cos(y / h * 4 - t * 0.25);
      ctx.fillStyle = alpha(colors[1 + Math.floor(pick * (colors.length - 1))], near * near * (0.1 + 0.75 * chance) * (0.75 + 0.25 * Math.sin(t + a)));
      ctx.fillRect(x, y, cell, cell);
    }
  },
  rings(ctx, w, h, { colors, soft }, random, t) {
    const [x, y] = [w * (0.2 + random() * 0.6), h * (0.2 + random() * 0.6)];
    const step = w * 0.055;
    ctx.lineWidth = step * (0.15 + soft / 160);
    for (let i = 0; i < 26; i++) {
      const radius = (i + (t * 0.25) % 1) * step;
      const turn = i - Math.floor(t * 0.25);
      ctx.strokeStyle = alpha(colors[1 + (((turn % (colors.length - 1)) + colors.length - 1) % (colors.length - 1))], 0.75 * (1 - i / 26) * Math.min(1, radius / step));
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 7);
      ctx.stroke();
    }
  },
  dots(ctx, w, h, { colors, soft }, random, t) {
    const gap = w / 44;
    const a = random() * 6;
    for (let y = gap / 2, row = 0; y < h; y += gap, row++) for (let x = gap / 2, col = 0; x < w; x += gap, col++) {
      const wave = 0.5 + 0.5 * Math.sin(col * 0.28 + a + t * 0.7) * Math.cos(row * 0.33 + t * 0.5);
      ctx.fillStyle = alpha(colors[1 + (row + col) % (colors.length - 1)], 0.25 + 0.7 * wave);
      ctx.beginPath();
      ctx.arc(x, y, gap * (0.05 + wave * (0.12 + soft / 400)), 0, 7);
      ctx.fill();
    }
  },
  beams(ctx, w, h, { colors, soft }, random, t) {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.6 + random() * 0.5);
    for (let i = 0; i < 9; i++) {
      const [x, size, a] = [random(), random(), random() * 6];
      const width = w * (0.05 + size * 0.12 + soft / 700);
      const px = (x - 0.5) * w * 1.5 + w * 0.06 * Math.sin(t * 0.5 + a);
      const beam = ctx.createLinearGradient(px - width, 0, px + width, 0);
      const color = colors[1 + i % (colors.length - 1)];
      beam.addColorStop(0, alpha(color, 0));
      beam.addColorStop(0.5, alpha(color, 0.65));
      beam.addColorStop(1, alpha(color, 0));
      ctx.fillStyle = beam;
      ctx.fillRect(px - width, -w, width * 2, w * 2);
    }
    ctx.restore();
  },
};

let grainTile;
function addGrain(ctx, w, h, amount) {
  if (!grainTile) {
    grainTile = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
    const tile = grainTile.getContext('2d');
    const pixels = tile.createImageData(128, 128);
    const random = randomFrom(99);
    for (let i = 0; i < pixels.data.length; i += 4) { pixels.data.fill(random() * 255, i, i + 3); pixels.data[i + 3] = 255; }
    tile.putImageData(pixels, 0, 0);
  }
  ctx.save();
  ctx.globalAlpha = amount / 100 * 0.35;
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = ctx.createPattern(grainTile, 'repeat');
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawBackground(canvas, look, time = 0) {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = look.colors[0];
  ctx.fillRect(0, 0, width, height);
  DRAW[look.style](ctx, width, height, look, randomFrom(look.seed), time * look.speed / 3);
  if (look.grain) addGrain(ctx, width, height, look.grain);
  return canvas;
}
const paint = (canvas, look, width, height) => drawBackground(Object.assign(canvas, { width, height }), look);

// Plays a moving background, about 30 times a second. Returns a function that pauses or resumes it.
function playBackground(canvas, look) {
  let running = true;
  let time = 0;
  let last = 0;
  requestAnimationFrame(function frame(now) {
    if (!canvas.isConnected) return;
    if (running && now - last >= 32) {
      time += Math.min(now - last, 100) / 1000;
      last = now;
      drawBackground(canvas, typeof look === 'function' ? look() : look, time);
    }
    requestAnimationFrame(frame);
  });
  return (on) => { running = on; };
}

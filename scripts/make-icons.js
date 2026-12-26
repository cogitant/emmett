// Draws the icon files from the mark in ui/brand.js. Run: npm run icons
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { MARK } = require('../ui/brand');
const assets = path.join(__dirname, '..', 'assets');
const logo = MARK;
// Small icons get a larger E, so it stays readable.
const small = logo.replace('scale(1)', 'scale(1.3)').replace('rx="28"', 'rx="24"');
fs.writeFileSync(path.join(assets, 'logo.svg'), `${logo}\n`);

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('about:blank');
  const render = async (size) => Buffer.from(await win.webContents.executeJavaScript(`(async () => {
    const c = document.createElement('canvas'); c.width = c.height = ${size};
    const img = new Image(${size}, ${size});
    img.src = 'data:image/svg+xml,' + encodeURIComponent(${JSON.stringify(size < 64 ? small : logo)});
    await img.decode();
    c.getContext('2d').drawImage(img, 0, 0, ${size}, ${size});
    return c.toDataURL('image/png').split(',')[1];
  })()`), 'base64');

  const large = await render(512);
  fs.writeFileSync(path.join(assets, 'icon.png'), large);
  fs.writeFileSync(path.join(assets, 'tray.png'), await render(32));
  fs.writeFileSync(path.join(__dirname, '..', 'browser-extension', 'icon.png'), await render(128));

  // .ico and .icns are small containers around PNG images.
  const sizes = [16, 24, 32, 48, 256];
  const images = [];
  for (const size of sizes) images.push(await render(size));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((size, i) => {
    const at = 6 + 16 * i;
    head[at] = head[at + 1] = size % 256; // 0 means 256
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(images[i].length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += images[i].length;
  });
  fs.writeFileSync(path.join(assets, 'icon.ico'), Buffer.concat([head, ...images]));

  const icns = Buffer.alloc(16);
  icns.write('icns', 0);
  icns.writeUInt32BE(16 + large.length, 4);
  icns.write('ic09', 8);
  icns.writeUInt32BE(8 + large.length, 12);
  fs.writeFileSync(path.join(assets, 'icon.icns'), Buffer.concat([icns, large]));
  app.quit();
}).catch((error) => { console.error(error); app.exit(1); });

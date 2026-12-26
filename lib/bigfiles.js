const fs = require('node:fs/promises');
const path = require('node:path');

// Finds the largest files in the user's own folders. Links and hidden or system folders are left out.
const SKIP = new Set(['appdata', 'library', 'node_modules']);
module.exports = async function findBigFiles(root, { min = 100e6, max = 50, seconds = 30 } = {}) {
  const found = [];
  const until = Date.now() + seconds * 1000;
  const queue = [root];
  while (queue.length && Date.now() < until) {
    // Several folders at once, but few enough to keep the computer responsive.
    await Promise.all(queue.splice(-16).map(async (dir) => {
      for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { if (!entry.name.startsWith('.') && !SKIP.has(entry.name.toLowerCase())) queue.push(full); continue; }
        if (!entry.isFile()) continue;
        const stat = await fs.lstat(full).catch(() => null);
        if (stat && stat.size >= min) found.push({ path: full, name: entry.name, folder: path.relative(root, dir) || '.', bytes: stat.size, used: stat.mtimeMs });
      }
    }));
  }
  return { files: found.sort((a, b) => b.bytes - a.bytes).slice(0, max), complete: !queue.length };
};

const fs = require('node:fs/promises');
const path = require('node:path');
const { read } = require('./share');

const FILE = /^[\w-]{1,60}\.emmett$/;

// The shelf that comes with the app, plus a public GitHub repository where people add their own files to its market/ folder.
function createMarket({ dir, fetch }) {
  const included = async () => {
    const files = (await fs.readdir(dir)).filter((name) => FILE.test(name)).sort();
    return Promise.all(files.map(async (file) => ({ id: `included/${file}`, source: 'included', content: read(await fs.readFile(path.join(dir, file), 'utf8')) })));
  };
  async function get(url) {
    const answer = await fetch(url, { signal: AbortSignal.timeout(10000), credentials: 'omit', redirect: 'error' });
    if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`);
    return answer.text();
  }
  async function community(repo) {
    const listing = JSON.parse(await get(`https://api.github.com/repos/${repo}/contents/market`));
    if (!Array.isArray(listing)) throw new Error('No market folder');
    const files = listing.filter((entry) => entry.type === 'file' && FILE.test(entry.name) && entry.size <= 200000).slice(0, 100);
    const items = [];
    // A few at a time. One broken file must not hide the others.
    for (let i = 0; i < files.length; i += 8) {
      items.push(...await Promise.all(files.slice(i, i + 8).map(async ({ name }) => {
        try { return { id: `${repo}/${name}`, source: 'community', content: read(await get(`https://raw.githubusercontent.com/${repo}/HEAD/market/${name}`)) }; } catch { return null; }
      })));
    }
    return items.filter(Boolean);
  }
  return { included, community };
}

module.exports = { createMarket };

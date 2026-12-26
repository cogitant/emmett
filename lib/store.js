const fs = require('node:fs');

// One small JSON file. Written beside the real file then swapped in, so a crash cannot leave half a file.
module.exports = (file) => ({
  load() {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  },
  save(value) {
    fs.writeFileSync(file + '.new', JSON.stringify(value));
    fs.renameSync(file + '.new', file);
  },
});

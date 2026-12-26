const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');

test('every language has the same texts', () => {
  const keys = (file) => Object.keys(JSON.parse(read('locales', file))).sort();
  const files = fs.readdirSync(path.join(root, 'locales'));
  for (const file of files) assert.deepEqual(keys(file), keys(files[0]), file);
});

test('policies only ask for business details that exist', () => {
  const business = JSON.parse(read('legal', 'business.json'));
  for (const file of fs.readdirSync(path.join(root, 'legal')).filter((name) => name.endsWith('.md'))) {
    for (const [, key] of read('legal', file).matchAll(/\{\{(\w+)\}\}/g)) assert.ok(key in business, `${file}: ${key}`);
  }
});

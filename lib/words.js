const fs = require('node:fs');
const path = require('node:path');

// Translations live in locales/<code>.json as { "English text": "translated text" }.
// Text without a translation stays in English.
const dir = path.join(__dirname, '..', 'locales');
const NAMES = { en: 'English' };
for (const file of fs.readdirSync(dir)) {
  if (!/^[a-z]{2,4}\.json$/.test(file)) continue;
  const code = file.slice(0, -5);
  const name = new Intl.DisplayNames([code], { type: 'language' }).of(code);
  NAMES[code] = name[0].toLocaleUpperCase(code) + name.slice(1);
}

module.exports = function createWords({ language, system }) {
  const code = () => {
    const wanted = language() === 'auto' ? system.slice(0, 2).toLowerCase() : language();
    return Object.hasOwn(NAMES, wanted) ? wanted : 'en';
  };
  const words = () => (code() === 'en' ? {} : JSON.parse(fs.readFileSync(path.join(dir, `${code()}.json`), 'utf8')));
  return {
    all: () => ({ code: code(), names: NAMES, words: words() }),
    t: (text, ...args) => (words()[text] ?? text).replace(/\{(\d)\}/g, (_, i) => args[i]),
  };
};

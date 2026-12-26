// Plain calculations for the library parts, kept apart from the screens so they can be tested.

// Works out + - * / ^ % and brackets without running the text as code.
function calculate(text) {
  const tokens = text.replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-').replaceAll(',', '.').match(/\d+\.?\d*|\.\d+|[-+*/^%()]|\S/g) ?? [];
  let i = 0;
  const fail = () => { throw new Error('Check the calculation'); };
  const sum = () => { let left = product(); while (tokens[i] === '+' || tokens[i] === '-') left = tokens[i++] === '+' ? left + product() : left - product(); return left; };
  const product = () => { let left = sign(); while (tokens[i] === '*' || tokens[i] === '/') left = tokens[i++] === '*' ? left * sign() : left / sign(); return left; };
  const sign = () => { if (tokens[i] === '-') { i++; return -sign(); } if (tokens[i] === '+') { i++; return sign(); } return power(); };
  const power = () => { let base = value(); while (tokens[i] === '%') { i++; base /= 100; } if (tokens[i] !== '^') return base; i++; return base ** sign(); };
  const value = () => {
    const token = tokens[i++];
    if (token === '(') { const inner = sum(); if (tokens[i++] !== ')') fail(); return inner; }
    return /^[\d.]+$/.test(token ?? '') ? Number(token) : fail();
  };
  const answer = sum();
  if (i < tokens.length || !Number.isFinite(answer)) fail();
  return Number(answer.toPrecision(12)); // Hides tiny errors such as 0.30000000000000004.
}

// Size of each unit compared with the first one in its group.
const UNITS = {
  Length: { Metres: 1, Kilometres: 1000, Centimetres: 0.01, Millimetres: 0.001, Miles: 1609.344, Yards: 0.9144, Feet: 0.3048, Inches: 0.0254 },
  Weight: { Kilograms: 1, Grams: 0.001, Tonnes: 1000, Pounds: 0.45359237, Ounces: 0.028349523125 },
  Volume: { Litres: 1, Millilitres: 0.001, 'US gallons': 3.785411784, 'US cups': 0.2365882365, 'UK pints': 0.56826125 },
  Data: { Megabytes: 1, Kilobytes: 0.001, Gigabytes: 1000, Terabytes: 1e6, Megabits: 0.125 },
  Speed: { 'Km per hour': 1, 'Miles per hour': 1.609344, 'Metres per second': 3.6, Knots: 1.852 },
  Time: { Seconds: 1, Minutes: 60, Hours: 3600, Days: 86400, Weeks: 604800 },
  Temperature: { Celsius: null, Fahrenheit: null, Kelvin: null },
};
function convert(group, from, to, amount) {
  if (group !== 'Temperature') return Number((amount * UNITS[group][from] / UNITS[group][to]).toPrecision(10));
  const celsius = { Celsius: amount, Fahrenheit: (amount - 32) / 1.8, Kelvin: amount - 273.15 }[from];
  return Number({ Celsius: celsius, Fahrenheit: celsius * 1.8 + 32, Kelvin: celsius + 273.15 }[to].toPrecision(10));
}

const LETTERS = { lower: 'abcdefghijkmnopqrstuvwxyz', upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ', digits: '23456789', symbols: '!@#$%&*?-_+=' };
// A fair random number below `limit` from the system's secure source.
function randomBelow(limit) {
  const top = 2 ** 32 - (2 ** 32 % limit);
  const box = new Uint32Array(1);
  do crypto.getRandomValues(box); while (box[0] >= top);
  return box[0] % limit;
}
function password(length, symbols) {
  const groups = [LETTERS.lower, LETTERS.upper, LETTERS.digits, ...(symbols ? [LETTERS.symbols] : [])];
  const every = groups.join('');
  // One from each group, so sites that demand a mix always accept it.
  const letters = Array.from({ length }, (_, i) => { const from = groups[i] ?? every; return from[randomBelow(from.length)]; });
  for (let i = length - 1; i > 0; i--) { const j = randomBelow(i + 1); [letters[i], letters[j]] = [letters[j], letters[i]]; }
  return letters.join('');
}

function luminance(color) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// How well two colours stand apart. Text needs at least 4.5.
function contrast(one, two) {
  const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
const readableOn = (color) => (contrast(color, '#ffffff') >= contrast(color, '#10201f') ? '#ffffff' : '#10201f');

if (typeof module !== 'undefined') module.exports = { calculate, convert, UNITS, password, contrast, readableOn };

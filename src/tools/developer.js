import { textTool } from './TextTool.jsx';

const tool = (group) => (id, name, desc, sample, run, second) => ({
  id, group, category: 'developer', name, desc, component: textTool({ sample, run, second }),
});
const encode = tool('Encode & decode');
const json = tool('JSON & data');
const web = tool('Web & network');
const naming = tool('Naming');
const gen = tool('Generators');

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
const bytes = (s) => Array.from(enc.encode(s));
const fromBase = (s, base) => dec.decode(Uint8Array.from(s.trim().split(/\s+/), (x) => {
  const n = parseInt(x, base);
  const valid = base === 16 ? /^[0-9a-f]{1,2}$/i : /^[01]{1,8}$/;
  if (!valid.test(x)) throw new Error(`Not a valid byte: ${x}`);
  return n;
}));

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(s) {
  const bits = bytes(s).map((b) => b.toString(2).padStart(8, '0')).join('');
  const out = (bits.match(/.{1,5}/g) || []).map((c) => B32[parseInt(c.padEnd(5, '0'), 2)]).join('');
  return out.padEnd(Math.ceil(out.length / 8) * 8, '=');
}
function unbase32(s) {
  const bits = [...s.toUpperCase().replace(/[=\s]/g, '')].map((c) => {
    const n = B32.indexOf(c);
    if (n < 0) throw new Error(`Not a Base32 character: ${c}`);
    return n.toString(2).padStart(5, '0');
  }).join('');
  return dec.decode(Uint8Array.from(bits.match(/.{8}/g) || [], (b) => parseInt(b, 2)));
}

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const codes = ('.- -... -.-. -.. . ..-. --. .... .. .--- -.- .-.. -- -. --- .--. --.- .-. ... - ..- ...- .-- -..- -.-- --.. '
  + '----- .---- ..--- ...-- ....- ..... -.... --... ---.. ----.').split(' ');

const parse = (s) => JSON.parse(s);
const pretty = (v) => JSON.stringify(v, null, 2);
const sortKeys = (v) => Array.isArray(v) ? v.map(sortKeys)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v;
const flatten = (v, path = '', out = {}) => {
  if (v && typeof v === 'object' && Object.keys(v).length) {
    for (const k of Object.keys(v)) flatten(v[k], path ? `${path}.${k}` : k, out);
  } else out[path] = v;
  return out;
};
function unflatten(flat) {
  const root = {};
  for (const [path, value] of Object.entries(flat)) {
    const keys = path.split('.');
    if (keys.some((k) => ['__proto__', 'constructor', 'prototype'].includes(k))) throw new Error('Unsafe key name.');
    let node = root;
    keys.slice(0, -1).forEach((k) => { node[k] ??= {}; node = node[k]; });
    node[keys.at(-1)] = value;
  }
  return root;
}
const tsType = (v, pad = '') => {
  if (v === null) return 'null';
  if (Array.isArray(v)) {
    const types = [...new Set(v.map((x) => tsType(x, pad)))];
    return types.length ? `Array<${types.join(' | ')}>` : 'unknown[]';
  }
  if (typeof v !== 'object') return typeof v;
  const inner = Object.entries(v).map(([k, x]) => `${pad}  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${tsType(x, `${pad}  `)};`);
  return `{\n${inner.join('\n')}\n${pad}}`;
};
function csv(text) {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); rows.push([]); cell = ''; }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter((r) => r.some((x) => x !== ''));
}
function xml(s) {
  const doc = new DOMParser().parseFromString(s, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('The XML is not well formed. Check for unclosed or mismatched tags.');
  return doc;
}
const xmlLines = (el, pad = '') => {
  if (!el.children.length) return pad + new XMLSerializer().serializeToString(el);
  if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return pad + new XMLSerializer().serializeToString(el);
  const open = `<${el.tagName}${[...el.attributes].map((a) => ` ${a.name}="${a.value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`).join('')}>`;
  return [pad + open, ...[...el.children].map((c) => xmlLines(c, `${pad}  `)), `${pad}</${el.tagName}>`].join('\n');
};

const words = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w.toLowerCase());
const cap = (w) => w[0].toUpperCase() + w.slice(1);
const perLine = (fn) => (s) => s.split('\n').map((l) => fn(words(l))).join('\n');

function randomFrom(chars, length) {
  const limit = 256 - (256 % chars.length);
  const b = new Uint8Array(1);
  let out = '';
  while (out.length < length) { crypto.getRandomValues(b); if (b[0] < limit) out += chars[b[0] % chars.length]; }
  return out;
}
const count = (s, fallback, max) => Math.min(max, Math.max(1, parseInt(s, 10) || fallback));
const many = (s, fn) => Array.from({ length: count(s, 5, 500) }, fn).join('\n');

const regex = (pattern) => new RegExp(pattern.trim(), 'g');

function ipv4(ip) {
  const p = ip.split('.');
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) throw new Error('Enter a valid IPv4 address.');
  return p.reduce((n, x) => n * 256 + Number(x), 0);
}
const dotted = (n) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
function subnet(s) {
  const [ip, bitText] = s.trim().split('/');
  const bits = Number(bitText);
  if (!bitText || !Number.isInteger(bits) || bits < 0 || bits > 32) throw new Error('Use the form 192.168.1.10/24');
  const size = 2 ** (32 - bits);
  const net = Math.floor(ipv4(ip) / size) * size;
  const small = bits >= 31;
  return [`Network: ${dotted(net)}`, `Mask: ${dotted(2 ** 32 - size)}`, `Last address: ${dotted(net + size - 1)}`,
    `Hosts: ${dotted(small ? net : net + 1)} to ${dotted(small ? net + size - 1 : net + size - 2)}`,
    `Usable hosts: ${small ? size : size - 2}`].join('\n');
}

function rgb(hex) {
  const h = hex.trim().replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`Not a HEX colour: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}
const lum = (hex) => rgb(hex).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);

function diff(a, b) {
  const x = a.split('\n');
  const y = b.split('\n');
  if (x.length * y.length > 4e6) throw new Error('These texts are too long to compare here.');
  const t = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) { out.push(`  ${x[i]}`); i++; j++; }
    else if (j >= y.length || (i < x.length && t[i + 1][j] >= t[i][j + 1])) out.push(`- ${x[i++]}`);
    else out.push(`+ ${y[j++]}`);
  }
  return out.join('\n');
}

const STATUS = ['200 OK', '201 Created', '204 No Content', '301 Moved Permanently', '302 Found', '304 Not Modified',
  '400 Bad Request', '401 Unauthorized', '403 Forbidden', '404 Not Found', '405 Method Not Allowed', '409 Conflict',
  '422 Unprocessable Content', '429 Too Many Requests', '500 Internal Server Error', '502 Bad Gateway',
  '503 Service Unavailable', '504 Gateway Timeout'];

const quote = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
const b64url = (s) => JSON.parse(dec.decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
const sha = (algo) => async (s) => Array.from(new Uint8Array(await crypto.subtle.digest(algo, enc.encode(s))), (b) => b.toString(16).padStart(2, '0')).join('');

export const developerTools = [
  web('jwt', 'JWT Decoder', 'Read a token. The signature is not verified.', 'eyJhbGciOiJIUzI1NiJ9.eyJuYW1lIjoiQXNoYSIsImV4cCI6MTg5MzQ1NjAwMH0.c2ln', (s) => {
    const [h, p] = s.trim().split('.');
    if (!p) throw new Error('A JWT has three parts separated by dots.');
    const payload = b64url(p);
    const exp = payload.exp ? `\n\nExpires: ${new Date(payload.exp * 1000).toISOString()}` : '';
    return `${pretty(b64url(h))}\n${pretty(payload)}${exp}`;
  }),
  web('regex', 'Regex Tester', 'Pattern in the first box, text in the second.', '(\\w+)@(\\w+)\\.com', (p, t) => {
    const found = [...t.matchAll(regex(p))];
    return `${found.length} matches\n` + found.map((m) => `${m.index}: ${m[0]}${m.length > 1 ? `  groups: ${m.slice(1).join(', ')}` : ''}`).join('\n');
  }, 'asha@example.com and ravi@test.com'),
  web('regex-escape', 'Regex Escape', 'Make text safe to use inside a pattern.', 'price (₹) is 5.00?', (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
  web('diff', 'Diff Checker', 'See which lines changed between two texts.', 'apple\nbanana\ncherry', diff, 'apple\nmango\ncherry'),
  web('url-parse', 'URL Parser', 'Split a web address into its parts.', 'https://example.com:8080/a/b?q=1&lang=en#top', (s) => {
    const u = new URL(s.trim());
    return pretty({ protocol: u.protocol, host: u.hostname, port: u.port, path: u.pathname, query: Object.fromEntries(u.searchParams), hash: u.hash });
  }),
  web('url-clean', 'URL Cleaner', 'Remove tracking codes from a link.', 'https://example.com/p?id=7&utm_source=x&fbclid=abc', (s) => {
    const u = new URL(s.trim());
    [...u.searchParams.keys()].filter((k) => /^(utm_|fbclid$|gclid$)/.test(k)).forEach((k) => u.searchParams.delete(k));
    return u.toString();
  }),
  web('query-build', 'Query String Builder', 'Write one key=value per line.', 'search=red shoes\npage=2', (s) =>
    new URLSearchParams(s.split('\n').filter(Boolean).map((l) => { const [k, ...v] = l.split('='); return [k, v.join('=')]; })).toString()),
  web('curl', 'cURL Generator', 'URL in the first box, JSON body in the second.', 'https://api.example.com/users', (url, body) =>
    body.trim() ? `curl -X POST ${quote(url.trim())} \\\n  -H 'Content-Type: application/json' \\\n  -d ${quote(JSON.stringify(parse(body)))}` : `curl ${quote(url.trim())}`, '{"name":"Asha"}'),
  web('status', 'HTTP Status Codes', 'Search by number or word.', '404', (s) => STATUS.filter((x) => x.toLowerCase().includes(s.trim().toLowerCase())).join('\n') || 'Not in this short list.'),
  web('subnet', 'Subnet Calculator', 'Work out an IPv4 network from CIDR.', '192.168.1.10/24', subnet),
  web('chmod', 'Chmod Calculator', 'Turn a number such as 755 into permissions.', '755', (s) => {
    if (!/^[0-7]{3}$/.test(s.trim())) throw new Error('Enter three digits from 0 to 7.');
    return [...s.trim()].map((d) => ['r', 'w', 'x'].map((c, i) => (d & (4 >> i) ? c : '-')).join('')).join('');
  }),
  web('contrast', 'Contrast Checker', 'Text colour first, background second.', '#17212b', (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    const r = (hi + 0.05) / (lo + 0.05);
    return `Ratio ${(Math.floor(r * 100) / 100).toFixed(2)}:1\nNormal text AA: ${r >= 4.5 ? 'pass' : 'fail'}\nNormal text AAA: ${r >= 7 ? 'pass' : 'fail'}`;
  }, '#ffffff'),
  web('color', 'HEX to RGB', 'Convert a colour code.', '#1f4fd8', (s) => `rgb(${rgb(s).join(', ')})`),
  web('px-rem', 'PX to REM', 'Convert pixels using a 16px root size.', '24', (s) => {
    const n = Number(s);
    if (!s.trim() || Number.isNaN(n)) throw new Error('Enter a number.');
    return `${n / 16}rem`;
  }),

  encode('url-encode', 'URL Encoder', 'Make text safe for a web address.', 'a b&c=d', encodeURIComponent),
  encode('url-decode', 'URL Decoder', 'Read percent-encoded text.', 'a%20b%26c%3Dd', (s) => decodeURIComponent(s)),
  encode('html-encode', 'HTML Encoder', 'Escape HTML characters.', '<a href="#">Hi & bye</a>', (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)),
  encode('html-decode', 'HTML Decoder', 'Turn HTML entities back into symbols.', '&lt;b&gt; &amp; &#169;', (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; }),
  encode('hex-encode', 'Text to Hex', 'Show text as hex bytes.', 'Hello', (s) => bytes(s).map((b) => b.toString(16).padStart(2, '0')).join(' ')),
  encode('hex-decode', 'Hex to Text', 'Read space-separated hex bytes.', '48 65 6c 6c 6f', (s) => fromBase(s, 16)),
  encode('bin-encode', 'Text to Binary', 'Show text as bits.', 'Hi', (s) => bytes(s).map((b) => b.toString(2).padStart(8, '0')).join(' ')),
  encode('bin-decode', 'Binary to Text', 'Read space-separated bytes in binary.', '01001000 01101001', (s) => fromBase(s, 2)),
  encode('base32-encode', 'Base32 Encoder', 'Encode text as Base32.', 'Hello', base32),
  encode('base32-decode', 'Base32 Decoder', 'Read Base32 text.', 'JBSWY3DP', unbase32),
  encode('unicode', 'Unicode Escape', 'Write characters as \\u codes.', 'नमस्ते', (s) => Array.from({ length: s.length }, (_, i) => `\\u${s.charCodeAt(i).toString(16).padStart(4, '0')}`).join('')),
  encode('code-points', 'Code Point Inspector', 'List the code of every character.', 'A€😀', (s) => [...s].map((c) => `${c}  U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join('\n')),
  encode('rot13', 'ROT13', 'Shift letters by 13 places.', 'Hello', (s) => s.replace(/[a-z]/gi, (c) => String.fromCharCode(((c.charCodeAt(0) - (c < 'a' ? 65 : 97) + 13) % 26) + (c < 'a' ? 65 : 97)))),
  encode('morse', 'Text to Morse', 'Letters and numbers to dots and dashes.', 'SOS 42', (s) => [...s.toUpperCase()].map((c) => (c === ' ' ? '/' : codes[letters.indexOf(c)] ?? '?')).join(' ')),
  encode('morse-decode', 'Morse to Text', 'Use / between words.', '... --- ...', (s) => s.trim().split(/\s+/).map((c) => (c === '/' ? ' ' : letters[codes.indexOf(c)] ?? '?')).join('')),
  encode('number-base', 'Number Base Converter', 'See a whole number in four bases.', '255', (s) => {
    if (!/^\d+$/.test(s.trim())) throw new Error('Enter a whole number.');
    const n = BigInt(s.trim());
    return `Binary: ${n.toString(2)}\nOctal: ${n.toString(8)}\nDecimal: ${n}\nHex: ${n.toString(16)}`;
  }),

  json('json-minify', 'JSON Minifier', 'Remove spaces and line breaks.', '{\n  "a": 1\n}', (s) => JSON.stringify(parse(s))),
  json('json-sort', 'JSON Sort Keys', 'Order keys from A to Z.', '{"b":2,"a":{"d":1,"c":0}}', (s) => pretty(sortKeys(parse(s)))),
  json('json-flatten', 'JSON Flatten', 'Turn nesting into dot paths.', '{"a":{"b":1,"c":[2,3]}}', (s) => pretty(flatten(parse(s)))),
  json('json-unflatten', 'JSON Unflatten', 'Rebuild objects from dot paths.', '{"a.b":1,"a.c":2}', (s) => pretty(unflatten(parse(s)))),
  json('json-escape', 'JSON Escape', 'Prepare text for a JSON string.', 'Line "one"\nLine two', (s) => JSON.stringify(s).slice(1, -1)),
  json('json-unescape', 'JSON Unescape', 'Read an escaped JSON string.', 'Line \\"one\\"\\nLine two', (s) => JSON.parse(`"${s}"`)),
  json('json-ts', 'JSON to TypeScript', 'Make a type from sample data.', '{"id":1,"name":"Asha","tags":["a"]}', (s) => `type Root = ${tsType(parse(s))};`),
  json('csv-json', 'CSV to JSON', 'The first row becomes the keys.', 'name,city\nAsha,Pune', (s) => {
    const [head, ...rows] = csv(s);
    return pretty(rows.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? '']))));
  }),
  json('sql-in', 'SQL IN List', 'One value per line becomes IN (...).', '101\n102\n103', (s) => `IN (${s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean).map((x) => `'${x.replace(/'/g, "''")}'`).join(', ')})`),
  json('xml', 'XML Formatter', 'Check and indent XML.', '<a><b id="1">x</b><c/></a>', (s) => xmlLines(xml(s).documentElement)),
  json('timestamp', 'Timestamp Converter', 'Unix seconds or milliseconds to a date.', '1796668200', (s) => {
    const n = Number(s.trim());
    if (!s.trim() || Number.isNaN(n)) throw new Error('Enter a number.');
    const d = new Date(Math.abs(n) < 1e11 ? n * 1000 : n);
    return `UTC: ${d.toISOString()}\nYour time: ${d.toLocaleString()}`;
  }),

  naming('camel', 'camelCase', 'Convert each line.', 'user first name', perLine((w) => w.map((x, i) => (i ? cap(x) : x)).join(''))),
  naming('pascal', 'PascalCase', 'Convert each line.', 'user first name', perLine((w) => w.map(cap).join(''))),
  naming('snake', 'snake_case', 'Convert each line.', 'userFirstName', perLine((w) => w.join('_'))),
  naming('kebab', 'kebab-case', 'Convert each line.', 'userFirstName', perLine((w) => w.join('-'))),
  naming('constant', 'CONSTANT_CASE', 'Convert each line.', 'max retry count', perLine((w) => w.join('_').toUpperCase())),
  naming('dot', 'dot.case', 'Convert each line.', 'app theme color', perLine((w) => w.join('.'))),
  naming('slug', 'Slug Generator', 'Make a clean address from a title.', 'My First Blog Post!', (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')),

  gen('uuid', 'UUID Generator', 'Type how many you need.', '5', (s) => many(s, () => crypto.randomUUID())),
  gen('nanoid', 'NanoID Generator', 'Short random IDs. Type how many.', '5', (s) => many(s, () => randomFrom('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-', 21))),
  gen('secret', 'Secret Generator', 'Type the length you need.', '48', (s) => randomFrom('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', count(s, 48, 512))),
  gen('sha256', 'SHA-256 Hash', 'Fingerprint of your text.', 'Hello', sha('SHA-256')),
  gen('sha512', 'SHA-512 Hash', 'A longer fingerprint.', 'Hello', sha('SHA-512')),
  gen('sha1', 'SHA-1 Hash', 'For old systems only, not for security.', 'Hello', sha('SHA-1')),
];

// These also appear in the Text category.
developerTools.forEach((t) => {
  if (t.group === 'Naming' || ['diff', 'code-points'].includes(t.id)) t.also = 'text';
});

import { marked } from 'marked';
import { textTool } from './TextTool.jsx';

const tool = (group) => (id, name, desc, sample, run, extra = {}) => ({
  id, group, category: 'text', name, desc, component: textTool({ sample, run, ...extra }),
});
const counting = tool('Counting');
const lines = tool('Lines & cleanup');
const extract = tool('Extract');
const letter = tool('Case');
const md = tool('Markdown');
const fancy = tool('Fancy text');
const privacy = tool('Privacy');

const split = (s) => s.split(/\r?\n/);
const join = (a) => a.join('\n');
const wordList = (s) => s.toLowerCase().match(/[\p{L}\p{M}\p{N}'’]+/gu) ?? [];
const sentences = (s) => s.split(/[.!?।]+(?:\s|$)/).filter((x) => x.trim());
const paragraphs = (s) => s.split(/\n\s*\n/).filter((x) => x.trim());
const tally = (items) => {
  const counts = new Map();
  items.forEach((i) => counts.set(i, (counts.get(i) ?? 0) + 1));
  return [...counts].sort((a, b) => b[1] - a[1]);
};
const table = (rows) => rows.map(([k, n]) => `${n} × ${k}`).join('\n');
const matches = (re, clean = (x) => x) => (s) => join([...new Set((s.match(re) ?? []).map(clean))]) || 'Nothing found.';

const parseHtml = (s) => new DOMParser().parseFromString(s, 'text/html');

function toMarkdown(node) {
  if (node.nodeType === 3) return node.textContent.replace(/\s+/g, ' ');
  if (node.nodeType !== 1) return '';
  const tag = node.tagName.toLowerCase();
  if (['script', 'style', 'noscript'].includes(tag)) return '';
  if (tag === 'pre') return `\n\n\`\`\`\n${node.textContent.replace(/\n$/, '')}\n\`\`\`\n\n`;
  const inner = Array.from(node.childNodes, toMarkdown).join('');
  const heading = tag.match(/^h([1-6])$/);
  if (heading) return `\n\n${'#'.repeat(Number(heading[1]))} ${inner.trim()}\n\n`;
  if (tag === 'p' || tag === 'div') return `\n\n${inner.trim()}\n\n`;
  if (tag === 'br') return '\n';
  if (tag === 'strong' || tag === 'b') return `**${inner}**`;
  if (tag === 'em' || tag === 'i') return `*${inner}*`;
  if (tag === 'code') return `\`${inner}\``;
  if (tag === 'a') return `[${inner}](${node.getAttribute('href') ?? ''})`;
  if (tag === 'img') return `![${node.getAttribute('alt') ?? ''}](${node.getAttribute('src') ?? ''})`;
  if (tag === 'li') {
    const list = node.parentElement;
    const mark = list?.tagName === 'OL' ? `${Array.from(list.children).indexOf(node) + 1}.` : '-';
    return `\n${mark} ${inner.trim().replace(/\n/g, '\n  ')}`;
  }
  if (tag === 'ul' || tag === 'ol') return `\n${inner}\n`;
  return inner;
}

// Headings outside code blocks.
function headings(s) {
  let fenced = false;
  return split(s).flatMap((l) => {
    if (/^\s*(```|~~~)/.test(l)) fenced = !fenced;
    const m = !fenced && l.match(/^(#{1,6})\s+(.*)/);
    return m ? [{ level: m[1].length, title: m[2].replace(/[*_`]/g, '').trim() }] : [];
  });
}

// Unicode "mathematical" alphabets: capital A, small a and digit 0 starting points.
function styled(upper, lower, digit, holes = {}) {
  return (s) => Array.from(s, (c) => {
    if (holes[c]) return holes[c];
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(upper + c.charCodeAt(0) - 65);
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(lower + c.charCodeAt(0) - 97);
    if (digit && c >= '0' && c <= '9') return String.fromCodePoint(digit + c.charCodeAt(0) - 48);
    return c;
  }).join('');
}
const SCRIPT_HOLES = { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' };
const bubble = (s) => Array.from(s, (c) => {
  if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x24b6 + c.charCodeAt(0) - 65);
  if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x24d0 + c.charCodeAt(0) - 97);
  if (c >= '1' && c <= '9') return String.fromCodePoint(0x2460 + c.charCodeAt(0) - 49);
  return c === '0' ? '⓪' : c;
}).join('');
const FLIP = Object.fromEntries(Array.from('abcdefghijklmnopqrstuvwxyz.,?!()').map((c, i) => [c, Array.from('ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz˙\'¿¡)(')[i]]));
const SMALL = Array.from('ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘꞯʀꜱᴛᴜᴠᴡxʏᴢ');

const enc = new TextEncoder();
const toB64 = (u8) => btoa(Array.from(u8, (b) => String.fromCharCode(b)).join(''));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function keyFrom(pass, salt) {
  if (!pass) throw new Error('Type a passphrase.');
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encrypt(text, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt), enc.encode(text));
  return toB64([...salt, ...iv, ...new Uint8Array(data)]);
}
async function decrypt(text, pass) {
  if (!pass) throw new Error('Type the passphrase.');
  try {
    const all = fromB64(text.trim());
    const key = await keyFrom(pass, all.slice(0, 16));
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(16, 28) }, key, all.slice(28)));
  } catch {
    throw new Error('Could not decrypt. Check the text and the passphrase.');
  }
}

const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua'.split(' ');
const sampleList = 'banana\napple\n\nbanana\ncherry 10\ncherry 2';
const sampleText = 'The cat sat on the mat. The cat slept!\n\nThen the cat woke up.';
const sampleContact = 'Mail asha@example.com or ravi@test.in, call +91 98765 43210. See https://example.com/page. #news @rohit';
const sampleMd = '# Title\n\nSome **bold** text and a [link](https://example.com).\n\n## Part one\n\n- first\n- second';

export const textTools = [
  counting('chars', 'Character Counter', 'Count characters with and without spaces.', sampleText,
    (s) => `With spaces: ${[...s].length}\nWithout spaces: ${[...s.replace(/\s/g, '')].length}\nUTF-8 bytes: ${enc.encode(s).length}`),
  counting('analyzer', 'Text Analyzer', 'Totals and your most used words.', sampleText, (s) => {
    const w = wordList(s);
    return `Words: ${w.length}\nDifferent words: ${new Set(w).size}\nSentences: ${sentences(s).length}\n\nTop words:\n${table(tally(w).slice(0, 10))}`;
  }),
  counting('reading', 'Reading Time', 'Estimate reading and speaking time.', sampleText, (s) => {
    const n = wordList(s).length;
    return `Reading: about ${Math.ceil(n / 200)} min\nSpeaking: about ${Math.ceil(n / 130)} min`;
  }),
  counting('sentences', 'Sentence Counter', 'Count sentences and their average length.', sampleText,
    (s) => `Sentences: ${sentences(s).length}\nAverage words: ${(wordList(s).length / Math.max(1, sentences(s).length)).toFixed(1)}`),
  counting('paragraphs', 'Paragraph Counter', 'Count blocks separated by empty lines.', sampleText,
    (s) => `Paragraphs: ${paragraphs(s).length}`),
  counting('line-count', 'Line Counter', 'Count filled and blank lines.', sampleList, (s) => {
    const all = s ? split(s) : [];
    const filled = all.filter((l) => l.trim()).length;
    return `Total: ${all.length}\nFilled: ${filled}\nBlank: ${all.length - filled}`;
  }),
  counting('dup-words', 'Repeated Word Finder', 'List words used more than once.', sampleText,
    (s) => table(tally(wordList(s)).filter(([, n]) => n > 1)) || 'No repeated words.'),
  counting('phrases', 'Repeated Phrase Finder', 'Find two and three word repeats.', sampleText, (s) => {
    const w = wordList(s);
    const phrases = [2, 3].flatMap((n) => w.slice(0, Math.max(0, w.length - n + 1)).map((_, i) => w.slice(i, i + n).join(' ')));
    return table(tally(phrases).filter(([, n]) => n > 1)) || 'No repeated phrases.';
  }),

  lines('cleaner', 'Text Cleaner', 'Trim lines, extra spaces and blank lines.', '  Hello    world  \n\n\n  again ',
    (s) => join(split(s).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean))),
  lines('replace', 'Find and Replace', 'Second box: find on line 1, replacement on line 2.', 'I like tea. Tea is good.',
    (s, rule) => {
      const [find, to = ''] = split(rule);
      return find ? s.split(find).join(to) : s;
    }, { second: 'tea\ncoffee' }),
  lines('unique', 'Remove Duplicate Lines', 'Keep the first copy of each line.', sampleList, (s) => join([...new Set(split(s))])),
  lines('sort', 'Sort Lines', 'Order lines from A to Z, numbers included.', sampleList,
    (s) => join(split(s).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })))),
  lines('reverse-lines', 'Reverse Lines', 'Put the last line first.', sampleList, (s) => join(split(s).reverse())),
  lines('shuffle', 'Shuffle Lines', 'Random order. Press Run again to reshuffle.', 'Asha\nRavi\nMeena\nJohn', (s) => {
    const a = split(s);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return join(a);
  }),
  lines('no-empty', 'Remove Empty Lines', 'Delete blank lines.', sampleList, (s) => join(split(s).filter((l) => l.trim()))),
  lines('trim', 'Trim Whitespace', 'Remove spaces at both ends of every line.', '   one   \n\ttwo\t', (s) => join(split(s).map((l) => l.trim()))),
  lines('spaces', 'Remove Extra Spaces', 'Squeeze many spaces into one.', 'too    many      spaces', (s) => s.replace(/[ \t]+/g, ' ')),
  lines('numbering', 'Line Numbers', 'Number every line.', 'first\nsecond\nthird', (s) => join(split(s).map((l, i) => `${i + 1}. ${l}`))),
  lines('strip-html', 'Strip HTML Tags', 'Keep only the readable text.', '<h1>Hello</h1> <p>This is <b>bold</b>.</p>', (s) => {
    const doc = parseHtml(s);
    doc.querySelectorAll('script,style').forEach((n) => n.remove());
    return doc.body.textContent;
  }),
  lines('quotes', 'Smart Quotes', 'Change straight quotes into curly ones.', '"Hello," she said. It\'s fine.',
    (s) => s.replace(/(^|[\s([{])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s([{])'/g, '$1‘').replace(/'/g, '’')),
  lines('whitespace', 'Whitespace Visualizer', 'Show hidden spaces and tabs.', 'a b\tc d\ne ',
    (s) => s.replace(/ /g, '·').replace(/\t/g, '→').replace(/ /g, '⍽').replace(/​/g, '[ZWSP]').replace(/\n/g, '¶\n')),

  extract('urls', 'Extract URLs', 'Pull out every web link.', sampleContact, matches(/https?:\/\/[^\s<>"')\]]+/g, (u) => u.replace(/[.,;:!?]+$/, ''))),
  extract('emails', 'Extract Emails', 'Pull out email addresses.', sampleContact, matches(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g)),
  extract('hashtags', 'Extract Hashtags', 'Collect all #tags.', sampleContact, matches(/(?<![\p{L}\p{N}/])#[\p{L}\p{M}\p{N}_]+/gu)),
  extract('mentions', 'Extract Mentions', 'Collect all @names.', sampleContact, matches(/(?<![\w.])@\w+/g)),
  extract('numbers', 'Extract Numbers', 'Pull out whole and decimal numbers.', 'Order 42 costs 99.50 and 7 more', matches(/-?\d+(\.\d+)?/g)),
  extract('phones', 'Extract Phone Numbers', 'Find likely phone numbers.', sampleContact, matches(/\+?\d[\d ()-]{7,}\d/g)),

  letter('upper', 'UPPERCASE', 'Make every letter capital.', 'hello world', (s) => s.toUpperCase()),
  letter('lower', 'lowercase', 'Make every letter small.', 'HELLO WORLD', (s) => s.toLowerCase()),
  letter('title', 'Title Case', 'Capital first letter on each word.', 'the story of a small cat',
    (s) => s.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase())),
  letter('sentence', 'Sentence case', 'Capital letter at the start of sentences.', 'HELLO THERE. HOW ARE YOU?',
    (s) => s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())),

  md('md-preview', 'Markdown Editor', 'Write Markdown and see it formatted.', sampleMd, (s) => marked.parse(s), { preview: true }),
  md('md-html', 'Markdown to HTML', 'Get HTML code from Markdown.', sampleMd, (s) => marked.parse(s)),
  md('html-md', 'HTML to Markdown', 'Convert simple HTML into Markdown.', '<h2>Hello</h2><ul><li><a href="https://example.com">Link</a></li></ul>',
    (s) => toMarkdown(parseHtml(s).body).replace(/\n{3,}/g, '\n\n').trim()),
  md('md-toc', 'Markdown Contents', 'Build a table of contents from headings.', sampleMd, (s) => {
    const seen = {};
    return join(headings(s).map(({ level, title }) => {
      const base = title.toLowerCase().replace(/[^\p{L}\p{M}\p{N} _-]/gu, '').replace(/ /g, '-');
      const n = seen[base] ?? 0;
      seen[base] = n + 1;
      return `${'  '.repeat(level - 1)}- [${title}](#${base}${n ? `-${n}` : ''})`;
    })) || 'No headings found.';
  }),
  md('md-links', 'Markdown Link Extractor', 'List the links in a document.', sampleMd,
    (s) => join(Array.from(parseHtml(marked.parse(s)).querySelectorAll('a'), (a) => `${a.textContent} → ${a.getAttribute('href')}`)) || 'No links found.'),

  fancy('bold', 'Bold Text', 'Bold letters you can paste anywhere.', 'Hello 123', styled(0x1d5d4, 0x1d5ee, 0x1d7ec)),
  fancy('italic', 'Italic Text', 'Slanted letters for posts and bios.', 'Hello world', styled(0x1d608, 0x1d622)),
  fancy('cursive', 'Cursive Text', 'Handwriting-style letters.', 'Hello world', styled(0x1d49c, 0x1d4b6, 0, SCRIPT_HOLES)),
  fancy('mono', 'Typewriter Text', 'Even-width typewriter letters.', 'Hello 123', styled(0x1d670, 0x1d68a, 0x1d7f6)),
  fancy('bubble', 'Bubble Text', 'Letters inside circles.', 'Hello 123', bubble),
  fancy('small-caps', 'Small Caps', 'Small capital letters.', 'hello world',
    (s) => s.replace(/[a-z]/g, (c) => SMALL[c.charCodeAt(0) - 97])),
  fancy('strike', 'Strikethrough Text', 'Cross out your text.', 'old price', (s) => Array.from(s, (c) => (c === '\n' ? c : `${c}̶`)).join('')),
  fancy('flip-text', 'Upside Down Text', 'Flip your words over.', 'hello world', (s) => Array.from(s.toLowerCase(), (c) => FLIP[c] ?? c).reverse().join('')),
  fancy('plain', 'Fancy to Plain Text', 'Turn styled letters back to normal.', '𝗛𝗲𝗹𝗹𝗼 Ⓦⓞⓡⓛⓓ', (s) => s.normalize('NFKC')),
  fancy('lorem', 'Lorem Ipsum', 'Type how many paragraphs you need.', '3', (s) => {
    const n = Math.min(50, Math.max(1, parseInt(s, 10) || 3));
    return Array.from({ length: n }, (_, p) => {
      const words = Array.from({ length: 40 }, (_, i) => LOREM[(p * 7 + i) % LOREM.length]).join(' ');
      return `${words[0].toUpperCase()}${words.slice(1)}.`;
    }).join('\n\n');
  }),

  privacy('redact', 'Text Redactor', 'Hide emails and phone numbers. Always check the result.', sampleContact,
    (s) => s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]').replace(/\+?\d[\d ()-]{7,}\d/g, '[phone]')),
  privacy('encrypt', 'Encrypt Text', 'Lock text with a passphrase (AES-GCM).', 'My private note', encrypt, { secret: true }),
  privacy('decrypt', 'Decrypt Text', 'Unlock text made with Encrypt Text.', '', decrypt, { secret: true }),
];

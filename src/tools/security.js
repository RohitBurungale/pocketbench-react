import { textTool } from './TextTool.jsx';
import { pdfTool } from './PdfTool.jsx';
import Totp from './Totp.jsx';
import ImageRedact from './ImageRedact.jsx';

const tool = (group, id, name, desc, component) => ({ id, group, category: 'security', name, desc, component });
const text = (group, id, name, desc, sample, run, extra = {}) => tool(group, id, name, desc, textTool({ sample, run, ...extra }));
const file = (group, id, name, desc, spec) => tool(group, id, name, desc, pdfTool({ accept: '', ...spec }));

const enc = new TextEncoder();
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (u8) => btoa(Array.from(u8, (b) => String.fromCharCode(b)).join(''));
const b64url = (u8) => b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
const size = (s, fallback, max) => Math.min(max, Math.max(1, parseInt(s, 10) || fallback));

// Random whole number from 0 to n-1 without bias.
function below(n) {
  const limit = 2 ** 32 - (2 ** 32 % n);
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= limit);
  return a[0] % n;
}
const from = (chars, length) => Array.from({ length }, () => chars[below(chars.length)]).join('');

function passphrase(s) {
  const words = Math.max(4, size(s, 5, 12));
  const c = 'bcdfghjklmnpqrstvwxz';
  const v = 'aeiou';
  const word = () => from(c, 1) + from(v, 1) + from(c, 1) + from(v, 1) + from(c, 1);
  const bits = Math.floor(words * Math.log2(20 ** 3 * 5 ** 2));
  return `${Array.from({ length: words }, word).join('-')}\n\nStrength: about ${bits} bits`;
}

async function jwt(payload, secret) {
  if (!secret) throw new Error('Type a secret.');
  const part = (o) => b64url(enc.encode(JSON.stringify(o)));
  const body = `${part({ alg: 'HS256', typ: 'JWT' })}.${part(JSON.parse(payload))}`;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `${body}.${b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(body))))}`;
}

// Encrypted file layout: "PBF1" + 16 byte salt + 12 byte IV + AES-GCM data.
async function fileKey(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const limit = (f) => { if (f.size > 200 * 1024 * 1024) throw new Error('Please use a file under 200 MB.'); };

async function encryptFile([f], password) {
  if (password.length < 8) throw new Error('Use a password of at least 8 characters.');
  limit(f);
  const salt = random(16);
  const iv = random(12);
  // Keep the original name inside the locked data.
  const name = enc.encode(f.name);
  const plain = new Uint8Array(await new Blob([new Uint16Array([name.length]), name, f]).arrayBuffer());
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await fileKey(password, salt), plain);
  return { files: [{ name: `${f.name}.locked`, data: new Blob(['PBF1', salt, iv, data]), type: 'application/octet-stream' }] };
}

async function decryptFile([f], password) {
  limit(f);
  const all = new Uint8Array(await f.arrayBuffer());
  if (new TextDecoder().decode(all.slice(0, 4)) !== 'PBF1') throw new Error('This file was not locked with PocketBench.');
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(20, 32) }, await fileKey(password, all.slice(4, 20)), all.slice(32));
  } catch {
    throw new Error('Wrong password, or the file is damaged.');
  }
  const length = new Uint16Array(plain.slice(0, 2))[0];
  const name = new TextDecoder().decode(plain.slice(2, 2 + length));
  return { files: [{ name, data: plain.slice(2 + length), type: 'application/octet-stream' }] };
}

async function fileHash([f]) {
  limit(f);
  const data = await f.arrayBuffer();
  const lines = [];
  for (const algo of ['SHA-256', 'SHA-512', 'SHA-1']) lines.push(`${algo}: ${hex(new Uint8Array(await crypto.subtle.digest(algo, data)))}`);
  return { text: lines.join('\n\n') };
}

const MAGIC = [['89504e47', 'PNG image'], ['ffd8ff', 'JPEG image'], ['47494638', 'GIF image'], ['25504446', 'PDF document'],
  ['504b0304', 'ZIP archive (also DOCX, XLSX, APK)'], ['4d5a', 'Windows program (EXE or DLL)'], ['7f454c46', 'Linux program'],
  ['52617221', 'RAR archive'], ['1f8b', 'GZIP archive'], ['377abcaf', '7-Zip archive'], ['494433', 'MP3 audio']];

async function inspect([f]) {
  const head = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  const found = MAGIC.find(([m]) => hex(head).startsWith(m));
  return { text: `Name: ${f.name}\nSize: ${f.size} bytes\nType reported by browser: ${f.type || 'unknown'}\n`
    + `Type from first bytes: ${found ? found[1] : 'not recognised'}\nFirst bytes: ${hex(head).replace(/../g, '$& ').trim()}` };
}

const pem = (label, data) => `-----BEGIN ${label}-----\n${b64(new Uint8Array(data)).match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;
async function keys(params) {
  const pair = await crypto.subtle.generateKey(params, true, ['sign', 'verify']);
  const pub = pem('PUBLIC KEY', await crypto.subtle.exportKey('spki', pair.publicKey));
  const priv = pem('PRIVATE KEY', await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  return {
    text: `${pub}\n${priv}`,
    files: [{ name: 'public.pem', data: pub, type: 'application/x-pem-file' }, { name: 'private.pem', data: priv, type: 'application/x-pem-file' }],
  };
}

export const securityTools = [
  text('Passwords & tokens', 'passphrase', 'Passphrase Generator', 'Pronounceable made-up words. Type how many (4 to 12).', '5', passphrase),
  text('Passwords & tokens', 'pin', 'PIN Generator', 'Type the number of digits.', '6', (s) => from('0123456789', size(s, 6, 32))),
  text('Passwords & tokens', 'random-string', 'Random String', 'Letters and numbers. Type the length.', '24', (s) => from('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', size(s, 24, 1000))),
  text('Passwords & tokens', 'random-hex', 'Random Hex', 'Type how many bytes.', '32', (s) => hex(random(size(s, 32, 1024)))),
  text('Passwords & tokens', 'random-base64', 'Random Base64', 'A URL-safe token. Type how many bytes.', '32', (s) => b64url(random(size(s, 32, 1024)))),
  tool('Passwords & tokens', 'totp', 'TOTP Generator', 'Show your 2FA code from a secret key.', Totp),
  text('Passwords & tokens', 'jwt-sign', 'JWT Generator', 'Sign a payload with HS256.', '{"sub":"123","name":"Asha"}', jwt, { secret: true }),

  file('Files', 'encrypt-file', 'Encrypt File', 'Lock any file with a password (AES-GCM).', { field: { label: 'Password', value: '', type: 'password' }, run: encryptFile }),
  file('Files', 'decrypt-file', 'Decrypt File', 'Unlock a file made with Encrypt File.', { field: { label: 'Password', value: '', type: 'password' }, run: decryptFile }),
  file('Files', 'file-hash', 'File Hash', 'Check a download with SHA checksums.', { run: fileHash }),
  file('Files', 'file-inspector', 'File Inspector', 'Find a file’s real type from its first bytes.', { run: inspect }),

  file('Keys', 'rsa-keys', 'RSA Key Generator', 'Make a signing key pair in PEM format.', { textOnly: true, field: { label: 'Bits (2048 or 4096)', value: '2048' }, run: (_, v) => {
    if (!['2048', '4096'].includes(v.trim())) throw new Error('Enter 2048 or 4096.');
    return keys({ name: 'RSASSA-PKCS1-v1_5', modulusLength: Number(v), publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' });
  } }),
  file('Keys', 'ec-keys', 'ECDSA Key Generator', 'Make a P-256 key pair in PEM format.', { textOnly: true, run: () => keys({ name: 'ECDSA', namedCurve: 'P-256' }) }),

  tool('Privacy', 'image-redact', 'Image Redact', 'Cover private details with black boxes.', ImageRedact),
];

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// Standard 6-digit, 30-second codes (RFC 6238, SHA-1).
export async function totp(secret, seconds) {
  const bits = [...secret.toUpperCase().replace(/[\s=-]/g, '')].map((c) => {
    const n = B32.indexOf(c);
    if (n < 0) throw new Error('The secret may contain only A-Z and 2-7.');
    return n.toString(2).padStart(5, '0');
  }).join('');
  const bytes = Uint8Array.from(bits.match(/.{8}/g) || [], (b) => parseInt(b, 2));
  if (!bytes.length) throw new Error('The secret is too short.');
  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigUint64(0, BigInt(Math.floor(seconds / 30)));
  const key = await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, counter));
  const at = mac[19] & 15;
  const number = new DataView(mac.buffer).getUint32(at) & 0x7fffffff;
  return String(number % 1000000).padStart(6, '0');
}

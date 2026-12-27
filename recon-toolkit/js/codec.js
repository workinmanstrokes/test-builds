// Encoders, hashes and JWT tools. Everything here runs on the phone; nothing is sent anywhere.
const te = new TextEncoder(), td = new TextDecoder('utf-8', { fatal: true });

export const toBytes = s => te.encode(s);
function bytesToB64(b) { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }
function b64ToBytes(s) {
  s = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (s.length % 4) s += '='.repeat(4 - (s.length % 4));
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
function bytesToText(b) {
  try { return { text: td.decode(b), binary: false }; }
  catch { return { text: hex(b).replace(/(..)/g, '$1 ').trim(), binary: true }; }
}

export const codecs = {
  base64: {
    label: 'Base64',
    enc: s => bytesToB64(toBytes(s)),
    dec: s => { try { return bytesToText(b64ToBytes(s)); } catch { throw new Error('Not valid Base64'); } },
  },
  base64url: {
    label: 'Base64URL',
    enc: s => bytesToB64(toBytes(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    dec: s => { try { return bytesToText(b64ToBytes(s)); } catch { throw new Error('Not valid Base64URL'); } },
  },
  hex: {
    label: 'Hex',
    enc: s => hex(toBytes(s)),
    dec: s => {
      const c = s.replace(/^0x/i, '').replace(/[\s:,-]|\\x|0x/gi, '');
      if (!/^[0-9a-f]*$/i.test(c) || c.length % 2) throw new Error('Hex needs pairs of 0-9 and a-f');
      return bytesToText(new Uint8Array(c.match(/../g)?.map(x => parseInt(x, 16)) || []));
    },
  },
  url: {
    label: 'URL',
    enc: s => encodeURIComponent(s),
    dec: s => { try { return { text: decodeURIComponent(s.replace(/\+/g, ' ')), binary: false }; } catch { throw new Error('Broken % escape in that text'); } },
  },
  html: {
    label: 'HTML',
    enc: s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    dec: s => { const d = new DOMParser().parseFromString(`<!doctype html><body>${s}`, 'text/html'); return { text: d.body.textContent, binary: false }; },
  },
};

// ---- MD5 (RFC 1321). WebCrypto has no MD5, so it lives here.
export function md5(bytes) {
  const K = new Uint32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32);
  const len = bytes.length, padLen = ((len + 8) >> 6) + 1 << 6;
  const buf = new Uint8Array(padLen); buf.set(bytes); buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 8, (len * 8) >>> 0, true); dv.setUint32(padLen - 4, Math.floor(len / 2 ** 29), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const M = new Uint32Array(16);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = dv.getUint32(off + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      const s = S[(i >> 4) * 4 + (i % 4)];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16), ov = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((w, i) => ov.setUint32(i * 4, w, true));
  return hex(out);
}

export async function hashAll(bytes) {
  const subtle = globalThis.crypto?.subtle;
  const res = [['MD5', md5(bytes)]];
  for (const alg of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
    res.push([alg, subtle ? hex(new Uint8Array(await subtle.digest(alg, bytes))) : 'needs a secure (https) page']);
  }
  return res;
}

// Rough guess at what a hash string is, from its length and alphabet.
export function identifyHash(s) {
  s = s.trim();
  if (/^\$2[aby]\$\d\d\$/.test(s)) return 'bcrypt';
  if (/^\$argon2(id|i|d)\$/.test(s)) return 'Argon2';
  if (/^\$6\$/.test(s)) return 'SHA-512 crypt';
  if (/^\$5\$/.test(s)) return 'SHA-256 crypt';
  if (/^\$1\$/.test(s)) return 'MD5 crypt';
  if (!/^[0-9a-f]+$/i.test(s)) return null;
  return { 32: 'MD5 or NTLM', 40: 'SHA-1', 56: 'SHA-224', 64: 'SHA-256', 96: 'SHA-384', 128: 'SHA-512' }[s.length] || null;
}

// ---- JWT
export function decodeJWT(token) {
  const parts = token.trim().replace(/^bearer\s+/i, '').split('.');
  if (parts.length < 2) throw new Error('A JWT has three parts separated by dots');
  const part = (p, name) => {
    try { return JSON.parse(td.decode(b64ToBytes(p))); } catch { throw new Error(`The ${name} is not valid Base64URL JSON`); }
  };
  const header = part(parts[0], 'header'), payload = part(parts[1], 'payload');
  const now = Date.now() / 1000;
  const claims = [];
  for (const k of ['iat', 'nbf', 'exp', 'auth_time']) if (typeof payload[k] === 'number') claims.push([k, new Date(payload[k] * 1000)]);
  let state = 'no expiry';
  if (typeof payload.exp === 'number') state = payload.exp < now ? 'expired' : 'valid time';
  if (typeof payload.nbf === 'number' && payload.nbf > now) state = 'not yet valid';
  const warnings = [];
  if (String(header.alg).toLowerCase() === 'none') warnings.push('alg is "none": this token has no signature at all.');
  if (parts.length === 3 && !parts[2]) warnings.push('The signature part is empty.');
  if (typeof payload.exp !== 'number') warnings.push('No exp claim, so this token never expires on its own.');
  return { header, payload, claims, state, warnings, signing: parts.slice(0, 2).join('.'), sig: parts[2] || '' };
}

export async function verifyHMAC(jwt, secret) {
  const alg = String(jwt.header.alg || '');
  const map = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' };
  if (!map[alg]) throw new Error(`Only HS256/384/512 can be checked with a secret here (this one is ${alg || 'unknown'})`);
  const key = await crypto.subtle.importKey('raw', toBytes(secret), { name: 'HMAC', hash: map[alg] }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, b64ToBytes(jwt.sig), toBytes(jwt.signing));
}

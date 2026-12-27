// IPv4 / IPv6 parsing, subnet math and reverse-DNS names. Pure functions, no network.
export function parseV4(s) {
  const m = String(s).trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  if (p.some(x => x > 255)) return null;
  return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3];
}
export const v4str = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');

export function parseV6(s) {
  s = String(s).trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!s.includes(':')) return null;
  let tail = [];
  const v4m = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4m) {
    const n = parseV4(v4m[1]); if (n == null) return null;
    tail = [(n >>> 16).toString(16), (n & 0xffff).toString(16)];
    s = s.slice(0, -v4m[1].length) + 'x';
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const part = x => x ? x.split(':').flatMap(g => g === 'x' ? tail : [g]) : [];
  const a = part(halves[0]), b = halves.length === 2 ? part(halves[1]) : [];
  const fill = 8 - a.length - b.length;
  if (halves.length === 1 ? a.length !== 8 : fill < 1) return null;
  const groups = [...a, ...Array(halves.length === 2 ? fill : 0).fill('0'), ...b];
  if (groups.length !== 8 || groups.some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.reduce((acc, g) => (acc << 16n) + BigInt(parseInt(g, 16)), 0n);
}
export function v6str(n) {
  const g = []; for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn).toString(16));
  // compress the longest run of zero groups
  let best = [-1, 0], cur = [-1, 0];
  g.forEach((x, i) => {
    if (x === '0') { if (cur[0] < 0) cur = [i, 0]; cur[1]++; if (cur[1] > best[1]) best = [...cur]; }
    else cur = [-1, 0];
  });
  if (best[1] < 2) return g.join(':');
  const left = g.slice(0, best[0]).join(':'), right = g.slice(best[0] + best[1]).join(':');
  return `${left}::${right}`;
}
export const v6full = n => { const g = []; for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn).toString(16).padStart(4, '0')); return g.join(':'); };

export function ipKind(s) { if (parseV4(s) != null) return 4; if (parseV6(s) != null) return 6; return 0; }

export function reverseName(ip) {
  const v4 = parseV4(ip);
  if (v4 != null) return v4str(v4).split('.').reverse().join('.') + '.in-addr.arpa';
  const v6 = parseV6(ip);
  if (v6 != null) return v6full(v6).replace(/:/g, '').split('').reverse().join('.') + '.ip6.arpa';
  return null;
}

const V4_RANGES = [
  ['0.0.0.0/8', 'This network'], ['10.0.0.0/8', 'Private (RFC 1918)'], ['100.64.0.0/10', 'Carrier-grade NAT'],
  ['127.0.0.0/8', 'Loopback'], ['169.254.0.0/16', 'Link-local'], ['172.16.0.0/12', 'Private (RFC 1918)'],
  ['192.0.2.0/24', 'Documentation'], ['192.168.0.0/16', 'Private (RFC 1918)'], ['198.18.0.0/15', 'Benchmarking'],
  ['198.51.100.0/24', 'Documentation'], ['203.0.113.0/24', 'Documentation'], ['224.0.0.0/4', 'Multicast'],
  ['240.0.0.0/4', 'Reserved'], ['255.255.255.255/32', 'Broadcast'],
];
export function inV4(n, cidr) {
  const [base, len] = cidr.split('/'); const b = parseV4(base), l = +len;
  const mask = l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
  return ((n & mask) >>> 0) === ((b & mask) >>> 0);
}
export function v4Scope(n) { for (const [c, label] of V4_RANGES) if (inV4(n, c)) return label; return 'Public'; }
export function v6Scope(n) {
  const top = n >> 112n;
  if (n === 1n) return 'Loopback';
  if (n === 0n) return 'Unspecified';
  if ((top & 0xfe00n) === 0xfc00n) return 'Unique local (private)';
  if ((top & 0xffc0n) === 0xfe80n) return 'Link-local';
  if ((top & 0xff00n) === 0xff00n) return 'Multicast';
  if (top === 0x2001n && ((n >> 96n) & 0xffffn) === 0x0db8n) return 'Documentation';
  if ((n >> 32n) === 0xffffn) return 'IPv4-mapped';
  return 'Global unicast';
}
export function isPublicIP(ip) {
  const a = parseV4(ip); if (a != null) return v4Scope(a) === 'Public';
  const b = parseV6(ip); if (b != null) return v6Scope(b) === 'Global unicast';
  return false;
}

// Accepts "10.0.0.5/22", "10.0.0.5 255.255.252.0", "2001:db8::1/48", or a bare IP.
export function cidr(input) {
  const s = String(input).trim();
  let [addr, rest] = s.split(/\s*\/\s*|\s+/);
  const v4 = parseV4(addr);
  if (v4 != null) {
    let len = 32;
    if (rest != null && rest !== '') {
      const asMask = parseV4(rest);
      if (asMask != null) {
        const bits = asMask.toString(2).padStart(32, '0');
        if (!/^1*0*$/.test(bits)) throw new Error('That netmask has gaps in it');
        len = bits.indexOf('0') < 0 ? 32 : bits.indexOf('0');
      } else { len = Number(rest); if (!Number.isInteger(len) || len < 0 || len > 32) throw new Error('Prefix must be 0 to 32'); }
    }
    const mask = len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0;
    const net = (v4 & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
    const total = 2 ** (32 - len);
    const usable = len >= 31 ? total : total - 2;
    const first = len >= 31 ? net : net + 1, last = len >= 31 ? bc : bc - 1;
    const o1 = v4 >>> 24;
    const cls = o1 < 128 ? 'A' : o1 < 192 ? 'B' : o1 < 224 ? 'C' : o1 < 240 ? 'D (multicast)' : 'E (reserved)';
    const bin = x => v4str(x).split('.').map(o => (+o).toString(2).padStart(8, '0')).join('.');
    return {
      family: 4, rows: [
        ['Address', v4str(v4)], ['Network', `${v4str(net)}/${len}`], ['Netmask', v4str(mask)],
        ['Wildcard', v4str(~mask >>> 0)], ['Broadcast', len >= 31 ? 'none' : v4str(bc)],
        ['First host', v4str(first)], ['Last host', v4str(last)],
        ['Total addresses', total.toLocaleString()], ['Usable hosts', usable.toLocaleString()],
        ['Class', cls], ['Scope', v4Scope(v4)], ['Reverse zone', reverseName(v4str(net))],
        ['Address (binary)', bin(v4)], ['Mask (binary)', bin(mask)],
      ],
    };
  }
  const v6 = parseV6(addr);
  if (v6 != null) {
    const len = rest == null || rest === '' ? 128 : Number(rest);
    if (!Number.isInteger(len) || len < 0 || len > 128) throw new Error('Prefix must be 0 to 128');
    const all = (1n << 128n) - 1n;
    const mask = len === 0 ? 0n : (all << BigInt(128 - len)) & all;
    const net = v6 & mask, last = net | (~mask & all);
    const total = 1n << BigInt(128 - len);
    const pretty = total > 10n ** 15n ? `2^${128 - len}` : total.toLocaleString();
    return {
      family: 6, rows: [
        ['Address', v6str(v6)], ['Expanded', v6full(v6)], ['Network', `${v6str(net)}/${len}`],
        ['First address', v6str(net)], ['Last address', v6str(last)],
        ['Total addresses', pretty], ['/64 subnets inside', len <= 64 ? (len === 64 ? '1' : (1n << BigInt(64 - len)) > 10n ** 15n ? `2^${64 - len}` : (1n << BigInt(64 - len)).toLocaleString()) : 'none (smaller than /64)'],
        ['Scope', v6Scope(v6)],
      ],
    };
  }
  throw new Error('Enter an IPv4 or IPv6 address, like 192.168.1.10/24');
}

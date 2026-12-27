// Every network lookup in the app. Each one talks to a free public API that allows
// browser requests (CORS). No backend, no proxy, no API keys.
import { getJSON, firstOf, LookupError } from './util.js';
import { reverseName, parseV4, inV4 } from './ip.js';

export const SOURCES = {
  google: 'Google Public DNS (DNS over HTTPS)',
  cloudflare: 'Cloudflare 1.1.1.1 (DNS over HTTPS)',
  crtsh: 'crt.sh certificate transparency search',
  certspotter: 'SSLMate Cert Spotter',
  rdap: 'RDAP, the registry\'s own data',
  ipwho: 'ipwho.is',
  ripe: 'RIPEstat',
  target: 'the target site itself',
};

// ---------- DNS over HTTPS
const TYPE_NUM = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33, CAA: 257, DS: 43, DNSKEY: 48 };
const NUM_TYPE = Object.fromEntries(Object.entries(TYPE_NUM).map(([k, v]) => [v, k]));
const RCODE = { 0: 'ok', 1: 'format error', 2: 'server failure', 3: 'no such domain', 5: 'refused' };
const dnsCache = new Map();

function normalize(j) {
  return {
    status: j.Status, rcode: RCODE[j.Status] || `code ${j.Status}`, secure: !!j.AD,
    answers: (j.Answer || []).map(a => ({ name: a.name.replace(/\.$/, ''), type: NUM_TYPE[a.type] || String(a.type), ttl: a.TTL, data: cleanData(a.data, a.type) })),
  };
}
function cleanData(d, t) {
  d = String(d);
  if (t === 16) { // TXT: strip quoting and join split strings
    const parts = d.match(/"((?:[^"\\]|\\.)*)"/g);
    return parts ? parts.map(p => p.slice(1, -1).replace(/\\"/g, '"')).join('') : d;
  }
  return d.replace(/\.$/, '');
}

export async function dns(name, type) {
  const key = `${name}|${type}`;
  if (dnsCache.has(key)) return dnsCache.get(key);
  const q = `name=${encodeURIComponent(name)}&type=${type}`;
  const p = firstOf([
    ['google', () => getJSON(`https://dns.google/resolve?${q}`, { timeout: 8000 })],
    ['cloudflare', () => getJSON(`https://cloudflare-dns.com/dns-query?${q}`, { timeout: 8000, headers: { accept: 'application/dns-json' } })],
  ]).then(r => ({ ...normalize(r.data), source: r.source }));
  dnsCache.set(key, p);
  p.catch(() => dnsCache.delete(key));
  return p;
}
// Only the answers of the asked type (DoH also returns the CNAME chain).
export async function dnsData(name, type) {
  const r = await dns(name, type);
  return r.answers.filter(a => a.type === type).map(a => a.data);
}
export async function ptr(ip) {
  const n = reverseName(ip); if (!n) throw new LookupError('Not an IP address');
  return dnsData(n, 'PTR');
}

// ---------- Certificate transparency
async function crtsh(q) {
  return getJSON(`https://crt.sh/?q=${encodeURIComponent(q)}&output=json`, { timeout: 45000 });
}
export async function subdomains(domain) {
  const { data, source } = await firstOf([
    ['crtsh', async () => {
      const rows = await crtsh(`%.${domain}`);
      return rows.flatMap(r => String(r.name_value || '').split('\n'));
    }],
    ['certspotter', async () => {
      const rows = await getJSON(`https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(domain)}&include_subdomains=true&expand=dns_names`, { timeout: 30000 });
      return rows.flatMap(r => r.dns_names || []);
    }],
  ]);
  const set = new Set(); let wildcards = 0;
  for (let n of data) {
    n = n.trim().toLowerCase();
    if (!n || n.includes('@') || n.includes(' ')) continue;
    if (n.startsWith('*.')) { wildcards++; n = n.slice(2); }
    if (n === domain || n.endsWith('.' + domain)) set.add(n);
  }
  const names = [...set].sort((a, b) => a.split('.').length - b.split('.').length || a.localeCompare(b));
  return { names, wildcards, source };
}

function parseDN(dn) {
  const out = {}; String(dn || '').split(/,\s*(?=[A-Za-z]+=)/).forEach(p => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
  return out;
}
// Newest certificates logged for this exact name (CT logs, not a live TLS handshake).
export async function certificates(domain) {
  const { data, source } = await firstOf([
    ['crtsh', async () => {
      const rows = await crtsh(domain);
      return rows.map(r => {
        const iss = parseDN(r.issuer_name);
        return {
          id: r.id, serial: r.serial_number, cn: r.common_name,
          names: String(r.name_value || '').split('\n').map(s => s.trim()).filter(Boolean),
          issuer: iss.O || iss.CN || r.issuer_name, issuerCN: iss.CN || '',
          from: r.not_before + 'Z', to: r.not_after + 'Z', logged: r.entry_timestamp,
          link: `https://crt.sh/?id=${r.id}`,
        };
      });
    }],
    ['certspotter', async () => {
      const rows = await getJSON(`https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(domain)}&expand=dns_names&expand=issuer`, { timeout: 30000 });
      return rows.map(r => ({
        id: r.id, serial: r.cert_sha256?.slice(0, 16), cn: r.dns_names?.[0], names: r.dns_names || [],
        issuer: r.issuer?.friendly_name || parseDN(r.issuer?.name).O || r.issuer?.name || '?', issuerCN: parseDN(r.issuer?.name).CN || '',
        from: r.not_before, to: r.not_after, logged: null, link: r.cert_sha256 ? `https://crt.sh/?q=${r.cert_sha256}` : null,
      }));
    }],
  ]);
  const seen = new Set(), certs = [];
  for (const c of data.sort((a, b) => new Date(b.from) - new Date(a.from))) {
    const k = `${c.serial}|${c.from}`; if (seen.has(k)) continue; seen.add(k); certs.push(c);
  }
  const now = Date.now();
  return { certs, current: certs.filter(c => new Date(c.to) > now && new Date(c.from) <= now), source };
}

// ---------- RDAP (the modern WHOIS)
function vcardName(ent) {
  const v = ent?.vcardArray?.[1] || [];
  const get = k => v.find(x => x[0] === k)?.[3];
  const fn = get('fn'), org = get('org');
  const email = get('email'); const adr = v.find(x => x[0] === 'adr');
  const country = adr?.[1]?.cc || (Array.isArray(adr?.[3]) ? adr[3][6] : '') || '';
  return { name: (Array.isArray(org) ? org.join(' ') : org) || fn || ent?.handle || '', email, country };
}
function flatEntities(list, out = []) { for (const e of list || []) { out.push(e); flatEntities(e.entities, out); } return out; }
function events(j) { const o = {}; for (const e of j.events || []) o[e.eventAction] = e.eventDate; return o; }

// rdap.org redirects to the right registry but can be slow, so fall back to the IANA
// bootstrap list (which registry serves this TLD) and ask that registry directly.
const RDAP_FALLBACK = { com: 'https://rdap.verisign.com/com/v1/', net: 'https://rdap.verisign.com/net/v1/', org: 'https://rdap.publicinterestregistry.org/rdap/' };
let bootstrap;
async function registryFor(tld) {
  try {
    bootstrap = bootstrap || getJSON('https://data.iana.org/rdap/dns.json', { timeout: 10000 });
    const b = await bootstrap;
    const hit = b.services.find(([tlds]) => tlds.includes(tld));
    if (hit) return hit[1].find(u => u.startsWith('https')) || hit[1][0];
  } catch { bootstrap = null; }
  return RDAP_FALLBACK[tld] || null;
}
export async function rdapDomain(domain) {
  const tld = domain.split('.').pop();
  const { data: j } = await firstOf([
    ['rdap', () => getJSON(`https://rdap.org/domain/${encodeURIComponent(domain)}`, { timeout: 12000 })],
    ['registry', async () => {
      const base = await registryFor(tld);
      if (!base) throw new LookupError('No RDAP server for this TLD', 'network');
      return getJSON(`${base.replace(/\/?$/, '/')}domain/${encodeURIComponent(domain)}`, { timeout: 15000 });
    }],
  ]);
  const ents = flatEntities(j.entities);
  const role = r => ents.filter(e => (e.roles || []).includes(r)).map(vcardName).filter(x => x.name);
  const ev = events(j);
  const registrarEnt = ents.find(e => (e.roles || []).includes('registrar'));
  const ianaId = registrarEnt?.publicIds?.find(p => /iana/i.test(p.type))?.identifier;
  const abuse = ents.filter(e => (e.roles || []).includes('abuse')).map(vcardName).find(x => x.email);
  return {
    name: j.ldhName || domain, handle: j.handle, status: j.status || [],
    registrar: role('registrar')[0]?.name || '', ianaId, registrant: role('registrant')[0] || null,
    abuseEmail: abuse?.email || '',
    created: ev.registration, expires: ev.expiration, changed: ev['last changed'], rdapUpdated: ev['last update of RDAP database'],
    nameservers: (j.nameservers || []).map(n => (n.ldhName || '').toLowerCase()).filter(Boolean),
    dnssec: j.secureDNS ? !!j.secureDNS.delegationSigned : null,
    port43: j.port43, source: 'rdap',
  };
}
export async function rdapIP(ip) {
  const { data: j } = await firstOf([
    ['rdap', () => getJSON(`https://rdap.org/ip/${encodeURIComponent(ip)}`, { timeout: 12000 })],
    ['arin', () => getJSON(`https://rdap.arin.net/registry/ip/${encodeURIComponent(ip)}`, { timeout: 15000 })],
  ]);
  const ents = flatEntities(j.entities);
  const pick = r => ents.filter(e => (e.roles || []).includes(r)).map(vcardName).find(x => x.name);
  const ev = events(j);
  const cidrs = (j.cidr0_cidrs || []).map(c => `${c.v4prefix || c.v6prefix}/${c.length}`);
  return {
    name: j.name, handle: j.handle, type: j.type, country: j.country,
    range: j.startAddress && j.endAddress ? `${j.startAddress} – ${j.endAddress}` : '', cidrs,
    org: pick('registrant')?.name || pick('administrative')?.name || '',
    abuse: ents.filter(e => (e.roles || []).includes('abuse')).map(vcardName).find(x => x.email)?.email || '',
    registered: ev.registration, changed: ev['last changed'], port43: j.port43,
  };
}

// ---------- IP geolocation and network owner
export async function ipInfo(ip = '') {
  return firstOf([
    ['ipwho', async () => {
      const j = await getJSON(`https://ipwho.is/${encodeURIComponent(ip)}`, { timeout: 10000 });
      if (j.success === false) throw new LookupError(j.message || 'Lookup failed');
      return {
        ip: j.ip, type: j.type, country: j.country, cc: j.country_code, region: j.region, city: j.city,
        lat: j.latitude, lon: j.longitude, tz: j.timezone?.id,
        asn: j.connection?.asn ? `AS${j.connection.asn}` : '', org: j.connection?.org || '', isp: j.connection?.isp || '', domain: j.connection?.domain || '',
      };
    }],
    ['ripe', async () => {
      let target = ip;
      if (!target) target = (await getJSON('https://stat.ripe.net/data/whats-my-ip/data.json', { timeout: 10000 })).data.ip;
      const [net, geo] = await Promise.all([
        getJSON(`https://stat.ripe.net/data/network-info/data.json?resource=${encodeURIComponent(target)}`, { timeout: 12000 }),
        getJSON(`https://stat.ripe.net/data/maxmind-geo-lite/data.json?resource=${encodeURIComponent(target)}`, { timeout: 12000 }).catch(() => null),
      ]);
      const asn = net.data?.asns?.[0];
      let org = '';
      if (asn) { try { org = (await getJSON(`https://stat.ripe.net/data/as-overview/data.json?resource=AS${asn}`, { timeout: 10000 })).data?.holder || ''; } catch {} }
      const loc = geo?.data?.located_resources?.[0]?.locations?.[0] || {};
      return {
        ip: target, type: target.includes(':') ? 'IPv6' : 'IPv4', country: loc.country || '', cc: loc.country || '', region: '', city: loc.city || '',
        lat: loc.latitude, lon: loc.longitude, tz: '', asn: asn ? `AS${asn}` : '', org, isp: '', domain: '', prefix: net.data?.prefix,
      };
    }],
  ]);
}

// ---------- HTTP headers, straight from the target.
// Browsers only hand headers to a page when the site allows it (CORS), and even then only
// the "safe" ones plus any the site exposes. We say exactly which case happened.
export async function headers(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
  const started = performance.now();
  try {
    const res = await fetch(url, { mode: 'cors', redirect: 'follow', cache: 'no-store', signal: ctl.signal, referrerPolicy: 'no-referrer', credentials: 'omit' });
    const ms = Math.round(performance.now() - started);
    return { mode: 'cors', status: res.status, statusText: res.statusText, finalUrl: res.url, redirected: res.redirected, ms, headers: [...res.headers.entries()] };
  } catch (e) {
    if (e.name === 'AbortError') throw new LookupError('Timed out after 12 seconds', 'timeout');
  } finally { clearTimeout(t); }
  // CORS refused. An opaque no-cors request still tells us whether the server answered at all.
  try {
    const ctl2 = new AbortController(); const t2 = setTimeout(() => ctl2.abort(), 12000);
    const s2 = performance.now();
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctl2.signal, referrerPolicy: 'no-referrer', credentials: 'omit' });
    clearTimeout(t2);
    return { mode: 'opaque', ms: Math.round(performance.now() - s2), headers: [] };
  } catch {
    throw new LookupError('No answer (site down, blocked, or not served over https)', 'network');
  }
}

export { parseV4, inV4 };

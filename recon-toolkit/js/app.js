import { $, $$, h, copy, toast, buzz, store, fmtDate, ago, cleanDomain, isDomain, LookupError } from './util.js';
import * as S from './sources.js';
import { ipKind, isPublicIP, cidr } from './ip.js';
import { fromDNS, fromHeaders, gradeSPF, gradeDMARC, SEC_HEADERS } from './fingerprint.js';
import { codecs, toBytes, hashAll, identifyHash, decodeJWT, verifyHMAC } from './codec.js';

const VERSION = '1.0.0';
$('#ver').textContent = VERSION;

// ---------------------------------------------------------------- icons
const I = {
  sweep: '<path d="M12 12L19 5"/><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  dns: '<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="18" cy="18" r="2"/>',
  sub: '<path d="M6 4v6a3 3 0 003 3h9M6 10v8M15 10l3 3-3 3"/>',
  cert: '<rect x="4" y="4" width="16" height="12" rx="2"/><path d="M9 20l3-2 3 2v-4"/><path d="M8 8h8M8 11h5"/>',
  whois: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
  hdr: '<path d="M4 5h16v14H4zM4 9h16"/><path d="M7 13h6M7 16h4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  tech: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
  geo: '<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  ptr: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  owner: '<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/>',
  me: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
};
const svg = k => `<svg viewBox="0 0 24 24">${I[k]}</svg>`;

// ---------------------------------------------------------------- busy indicator
let busyCount = 0;
function busy(delta) { busyCount = Math.max(0, busyCount + delta); document.body.classList.toggle('busy', busyCount > 0); }

// ---------------------------------------------------------------- cards
function card(title, { sub = '', into } = {}) {
  const body = h('div', { class: 'card-body' }, h('div', { class: 'skel' }), h('div', { class: 'skel' }), h('div', { class: 'skel' }));
  const copyBtn = h('button', { class: 'mini-btn', hidden: true, 'aria-label': `Copy ${title}` }, 'Copy');
  const subEl = h('p', { class: 'sub' }, sub);
  const el = h('article', { class: 'card', 'data-state': 'loading' },
    h('div', { class: 'card-head' },
      h('div', {}, h('h3', {}, h('span', { class: 'dot' }), title), subEl),
      h('div', { class: 'acts' }, copyBtn)),
    body);
  into.append(el);
  const c = {
    el, body, title, text: '',
    set(nodes, { state = 'ok', text = '', source } = {}) {
      body.replaceChildren(...[].concat(nodes).filter(n => n != null && n !== false));
      el.dataset.state = state; c.text = text;
      if (source) subEl.textContent = `via ${S.SOURCES[source] || source}`;
      copyBtn.hidden = !text;
    },
    fail(e, extra) {
      const why = explain(e);
      c.set(h('p', { class: 'err' }, why.title, h('small', {}, extra || why.detail)), { state: 'error', text: `${title}: ${why.title}` });
    },
  };
  copyBtn.onclick = () => copy(c.text, `${title} copied`);
  if (domainResults.contains(el)) domainCards.push(c);
  return c;
}
function explain(e) {
  const kind = e?.kind;
  if (kind === 'network') return { title: navigator.onLine === false ? 'You are offline' : 'The lookup service did not answer', detail: 'It may be down, rate limiting you, or blocked on this network (some ad blockers and work Wi-Fi block these APIs). Try again or switch to mobile data.' };
  if (kind === 'timeout') return { title: 'That took too long', detail: 'The service is slow right now. crt.sh in particular struggles with very large domains.' };
  if (kind === 'rate') return { title: 'Rate limited', detail: 'The free service caps how often you can ask. Wait a minute.' };
  if (kind === 'notfound') return { title: 'Nothing found', detail: 'The registry has no record for that name.' };
  return { title: e?.message || 'Something went wrong', detail: '' };
}
async function run(c, fn) {
  busy(1);
  try { await fn(c); } catch (e) { console.warn(c.title, e); c.fail(e); } finally { busy(-1); }
  return c;
}
const kv = rows => h('dl', { class: 'kv' }, rows.filter(r => r && r[1] != null && r[1] !== '' && !(Array.isArray(r[1]) && !r[1].length))
  .flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v instanceof Node || Array.isArray(v) ? v : String(v))]));
const txtRows = (title, rows) => `${title}\n` + rows.filter(r => r && r[1]).map(([k, v]) => `  ${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n');
const badge = (t, cls = '') => h('span', { class: `badge ${cls}` }, t);

// ---------------------------------------------------------------- DOMAIN TOOLS
const DNS_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SOA', 'CAA'];

async function dnsCard(domain, into) {
  return run(card('DNS records', { sub: domain, into }), async c => {
    const results = await Promise.allSettled(DNS_TYPES.map(t => S.dns(domain, t)));
    const ok = results.filter(r => r.status === 'fulfilled').map(r => r.value);
    if (!ok.length) throw results[0].reason;
    if (ok[0].status === 3) { c.set(h('p', { class: 'err' }, 'No such domain', h('small', {}, 'DNS says this name does not exist (NXDOMAIN).')), { state: 'warn', text: `DNS ${domain}: NXDOMAIN` }); return; }
    const groups = []; const lines = [`DNS records for ${domain}`];
    DNS_TYPES.forEach((t, i) => {
      const r = results[i]; if (r.status !== 'fulfilled') return;
      const recs = r.value.answers.filter(a => a.type === t);
      if (!recs.length) return;
      groups.push(h('div', { class: 'rec-group' }, h('div', { class: 'rec-type' }, badge(t), h('small', { class: 'hint', style: 'margin:0' }, `${recs.length}`)),
        recs.map(a => h('div', { class: 'rec tap', title: 'Tap to copy', onclick: () => copy(a.data) }, h('span', {}, a.data), h('span', { class: 'ttl' }, `${a.ttl}s`)))));
      recs.forEach(a => lines.push(`  ${t.padEnd(5)} ${a.data}`));
    });
    const secure = ok.some(r => r.secure);
    const top = h('div', { class: 'tags', style: 'margin-bottom:12px' },
      secure ? badge('DNSSEC validated', 'mint') : badge('DNSSEC not validated', 'gray'));
    lines.push(`  DNSSEC: ${secure ? 'validated' : 'not validated'}`);
    c.set([top, ...(groups.length ? groups : [h('p', { class: 'empty' }, 'The name exists but has no common records.')])], { text: lines.join('\n'), source: ok[0].source });
  });
}

async function subCard(domain, into) {
  return run(card('Subdomains', { sub: 'from certificate transparency logs', into }), async c => {
    const { names, wildcards, source } = await S.subdomains(domain);
    if (!names.length) { c.set(h('p', { class: 'empty' }, 'No certificates in the public logs name this domain. Either it never used public https, or it only uses wildcard certificates.'), { state: 'warn', text: `Subdomains of ${domain}: none in CT logs`, source }); return; }
    const status = new Map();
    const list = h('div', { class: 'sublist' });
    const filter = h('input', { placeholder: 'Filter', autocapitalize: 'off', spellcheck: 'false' });
    const liveCount = h('b', {}, '–');
    const draw = () => {
      const q = filter.value.trim().toLowerCase();
      const shown = names.filter(n => !q || n.includes(q)).slice(0, 600);
      list.replaceChildren(...shown.map(n => {
        const st = status.get(n);
        return h('div', { class: 'subrow rec tap', style: 'margin:0;border-radius:0;border-width:1px 0 0', onclick: () => copy(n) },
          h('span', {}, n), h('span', { class: `st ${st ? (st.live ? 'live' : 'dead') : ''}` }, st ? (st.live ? st.ip : 'no A record') : ''));
      }));
      if (names.length > 600 && !q) list.append(h('div', { class: 'subrow' }, h('span', { class: 'hint' }, `+${names.length - 600} more. Use the filter or Copy.`)));
    };
    filter.oninput = draw;
    const resolveBtn = h('button', { class: 'btn', style: 'height:48px;white-space:nowrap;padding:0 14px;flex:none' }, 'Check live');
    resolveBtn.onclick = async () => {
      resolveBtn.disabled = true; buzz();
      const todo = names.filter(n => !status.has(n)).slice(0, 200);
      let i = 0, live = [...status.values()].filter(s => s.live).length;
      busy(1);
      const worker = async () => {
        while (i < todo.length) {
          const n = todo[i++];
          try { const a = await S.dnsData(n, 'A'); const aaaa = a.length ? [] : await S.dnsData(n, 'AAAA'); const ip = a[0] || aaaa[0]; status.set(n, { live: !!ip, ip }); if (ip) live++; }
          catch { status.set(n, { live: false }); }
          resolveBtn.textContent = `${status.size}/${Math.min(names.length, 200)}`; liveCount.textContent = live;
          if (status.size % 6 === 0) draw();
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      busy(-1); draw(); resolveBtn.textContent = names.length > 200 ? 'First 200 checked' : 'Checked'; liveCount.textContent = live;
      c.text = `Subdomains of ${domain} (${names.length})\n` + names.map(n => { const s = status.get(n); return `  ${n}${s ? (s.live ? `  ${s.ip}` : '  (no A)') : ''}`; }).join('\n');
    };
    draw();
    c.set([
      h('div', { class: 'stat-row' },
        h('div', { class: 'stat' }, h('b', {}, names.length.toLocaleString()), h('span', {}, 'unique names')),
        h('div', { class: 'stat' }, liveCount, h('span', {}, 'resolve now')),
        h('div', { class: 'stat' }, h('b', {}, wildcards.toLocaleString()), h('span', {}, 'wildcard certs'))),
      h('div', { class: 'sub-tools' }, h('div', { class: 'field small' }, filter), resolveBtn),
      list,
      h('p', { class: 'hint' }, 'Names that once had a certificate. Many are old and no longer exist; Check live resolves them over DNS.'),
    ], { text: `Subdomains of ${domain} (${names.length})\n` + names.map(n => '  ' + n).join('\n'), source });
  });
}

async function certCard(domain, into) {
  return run(card('Certificate', { sub: 'newest certificates in public CT logs', into }), async c => {
    const { certs, current, source } = await S.certificates(domain);
    if (!certs.length) { c.set(h('p', { class: 'empty' }, 'No logged certificate names this exact host. Try the parent domain, or it may use a wildcard (*.domain).'), { state: 'warn', text: `Certificate ${domain}: none logged`, source }); return; }
    const show = (current.length ? current : certs).slice(0, 3);
    const issuers = {}; certs.forEach(x => { issuers[x.issuer] = (issuers[x.issuer] || 0) + 1; });
    const lines = [`Certificates for ${domain}`];
    const blocks = show.map(x => {
      const from = new Date(x.from), to = new Date(x.to), now = Date.now();
      const pct = Math.max(0, Math.min(100, ((to - now) / (to - from)) * 100));
      const daysLeft = Math.ceil((to - now) / 864e5);
      lines.push(`  ${x.issuer}${x.issuerCN ? ` (${x.issuerCN})` : ''}: ${fmtDate(x.from)} to ${fmtDate(x.to)}, names: ${x.names.join(', ')}`);
      return h('div', { class: 'cert' },
        h('div', { class: 'cert-top' }, h('b', {}, x.issuer), daysLeft > 0 ? badge(`${daysLeft} days left`, daysLeft < 15 ? 'amber' : 'mint') : badge('expired', 'rose')),
        x.issuerCN ? h('small', { class: 'hint', style: 'font-family:var(--mono);font-size:11.5px' }, `CA ${x.issuerCN}`) : null,
        h('div', { class: `life ${pct < 15 ? 'low' : ''}` }, h('i', { style: `width:${daysLeft > 0 ? pct : 0}%` })),
        h('div', { class: 'cert-dates' }, h('span', {}, fmtDate(x.from)), h('span', {}, fmtDate(x.to))),
        h('div', { class: 'tags' }, x.names.slice(0, 12).map(n => h('span', { class: 'tag' }, n)), x.names.length > 12 ? h('span', { class: 'tag' }, `+${x.names.length - 12}`) : null),
        x.link ? h('a', { class: 'link', href: x.link, target: '_blank', rel: 'noopener noreferrer', style: 'display:inline-block;margin-top:8px' }, 'Full certificate on crt.sh ↗') : null);
    });
    const issuerTags = Object.entries(issuers).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => h('span', { class: 'tag' }, `${k} · ${v}`));
    c.set([
      ...blocks,
      h('div', { class: 'cert' }, h('small', { class: 'hint', style: 'display:block;margin:0 0 8px' }, `${certs.length} certificates logged in total. Issuers used:`), h('div', { class: 'tags' }, issuerTags)),
    ], { state: current.length ? 'ok' : 'warn', text: lines.join('\n'), source });
  });
}

async function whoisCard(domain, into) {
  return run(card('WHOIS', { sub: 'registration data (RDAP)', into }), async c => {
    let name = domain, r, lastErr;
    // RDAP only knows registered domains, so walk up from www.a.example.co.uk until a registry answers.
    for (let i = 0; i < 4 && name.split('.').length >= 2; i++) {
      try { r = await S.rdapDomain(name); break; } catch (e) { lastErr = e; if (e.kind !== 'notfound') break; name = name.split('.').slice(1).join('.'); }
    }
    if (!r) { if (lastErr?.kind === 'network') return c.fail(lastErr, 'rdap.org could not reach this registry from a browser. Some country-code registries (.de, .uk and others) do not offer RDAP that browsers can read.'); throw lastErr; }
    const exp = r.expires ? `${fmtDate(r.expires)} (${ago(r.expires)})` : '';
    const rows = [
      ['Domain', r.name.toLowerCase()], ['Registrar', r.registrar + (r.ianaId ? ` · IANA ${r.ianaId}` : '')],
      ['Registered', r.created ? `${fmtDate(r.created)} (${ago(r.created)})` : ''], ['Expires', exp], ['Updated', r.changed ? fmtDate(r.changed) : ''],
      ['Registrant', r.registrant ? [r.registrant.name, r.registrant.country].filter(Boolean).join(', ') : 'redacted or not published'],
      ['Status', r.status.map(s => h('span', { class: 'tag' }, s))], ['Name servers', r.nameservers.map(n => h('span', { class: 'tag' }, n))],
      ['DNSSEC', r.dnssec == null ? '' : r.dnssec ? 'signed' : 'not signed'], ['Abuse contact', r.abuseEmail],
    ];
    const soon = r.expires && new Date(r.expires) - Date.now() < 30 * 864e5;
    c.set([name !== domain ? h('p', { class: 'hint', style: 'margin:0 0 10px' }, `Showing the registered domain ${name}.`) : null, kv(rows)].filter(Boolean),
      { state: soon ? 'warn' : 'ok', source: 'rdap',
        text: txtRows(`WHOIS for ${name}`, [['Registrar', r.registrar], ['Registered', fmtDate(r.created)], ['Expires', fmtDate(r.expires)], ['Status', r.status], ['Name servers', r.nameservers], ['DNSSEC', r.dnssec == null ? '' : r.dnssec ? 'signed' : 'not signed']]) });
  });
}

async function headersCard(domain, into) {
  return run(card('HTTP headers', { sub: `GET https://${domain}/`, into }), async c => {
    const r = await S.headers(`https://${domain}/`);
    if (r.mode === 'opaque') {
      c.set([
        h('div', { class: 'tags' }, badge('Server answered', 'mint'), badge(`${r.ms} ms`, 'gray')),
        h('div', { class: 'notice' }, h('b', {}, 'Headers hidden by the browser. '), 'This site does not allow other websites to read its responses (no CORS), so a phone browser cannot see its headers. That is a browser rule, not something the app can get around without a server. The DNS-based Tech stack check still works.'),
      ], { state: 'warn', text: `HTTP ${domain}: server answered in ${r.ms} ms; headers not readable (no CORS)`, source: 'target' });
      return;
    }
    const tech = fromHeaders(r.headers);
    const names = new Set(r.headers.map(([k]) => k));
    const lines = [`HTTP ${r.status} ${r.finalUrl}`, ...r.headers.map(([k, v]) => `  ${k}: ${v}`)];
    c.set([
      h('div', { class: 'tags' }, badge(`HTTP ${r.status}`, r.status < 400 ? 'mint' : 'amber'), badge(`${r.ms} ms`, 'gray'), r.redirected ? badge('redirected', 'amber') : null),
      r.redirected ? h('p', { class: 'hint' }, `Ended at ${r.finalUrl}`) : null,
      tech.length ? h('div', { style: 'margin-top:12px' }, tech.map(f => h('div', { class: 'find' }, badge(f.cat), h('div', {}, h('b', {}, f.label), h('small', {}, f.why))))) : null,
      h('div', { class: 'hdrs' }, r.headers.map(([k, v]) => h('div', { class: 'hdr' }, h('b', {}, k), ': ', v))),
      h('div', { style: 'margin-top:12px' }, SEC_HEADERS.map(([k, label, why]) => h('div', { class: 'grade' },
        h('span', { class: `lamp ${names.has(k) ? 'good' : 'na'}` }),
        h('div', {}, h('b', {}, label), h('p', {}, names.has(k) ? `Present. ${why}.` : 'Not visible here. Browsers only show headers the site chooses to expose, so it may still be sent.'))))),
    ], { text: lines.join('\n'), source: 'target' });
  });
}

const DKIM_SELECTORS = ['google', 'selector1', 'selector2', 'default', 'k1', 's1', 's2', 'mail', 'dkim', 'zoho', 'mandrill', 'smtp'];
async function mailCard(domain, into) {
  return run(card('Mail security', { sub: 'SPF, DMARC, DKIM and friends', into }), async c => {
    const [txt, dmarc, mx, sts, tlsrpt, bimi, caa] = await Promise.all([
      S.dnsData(domain, 'TXT'), S.dnsData(`_dmarc.${domain}`, 'TXT').catch(() => []), S.dnsData(domain, 'MX').catch(() => []),
      S.dnsData(`_mta-sts.${domain}`, 'TXT').catch(() => []), S.dnsData(`_smtp._tls.${domain}`, 'TXT').catch(() => []),
      S.dnsData(`default._bimi.${domain}`, 'TXT').catch(() => []), S.dnsData(domain, 'CAA').catch(() => []),
    ]);
    const dkim = (await Promise.all(DKIM_SELECTORS.map(async s => {
      const r = await S.dnsData(`${s}._domainkey.${domain}`, 'TXT').catch(() => []);
      const cn = r.length ? [] : await S.dnsData(`${s}._domainkey.${domain}`, 'CNAME').catch(() => []);
      return r.some(t => /p=/.test(t)) || cn.length ? s : null;
    }))).filter(Boolean);
    const spf = gradeSPF(txt), dm = gradeDMARC(dmarc);
    const items = [
      ['MX', mx.length ? 'good' : 'na', mx.length ? `${mx.length} mail server${mx.length > 1 ? 's' : ''}: ${mx.map(m => m.split(' ').pop()).slice(0, 3).join(', ')}` : 'No MX record, so this domain does not receive mail directly.'],
      ['SPF', spf.level, spf.text, spf.raw], ['DMARC', dm.level, dm.text, dm.raw],
      ['DKIM', dkim.length ? 'good' : 'na', dkim.length ? `Found keys for selector${dkim.length > 1 ? 's' : ''}: ${dkim.join(', ')}` : `None of ${DKIM_SELECTORS.length} common selectors answered. DKIM may still exist under a custom selector name.`],
      ['MTA-STS', sts.some(t => /v=STSv1/i.test(t)) ? 'good' : 'na', sts.length ? 'Published. Senders must use encrypted delivery.' : 'Not set up (optional, protects mail in transit).'],
      ['TLS reporting', tlsrpt.length ? 'good' : 'na', tlsrpt.length ? 'Published.' : 'Not set up (optional).'],
      ['BIMI', bimi.length ? 'good' : 'na', bimi.length ? 'Brand logo published for inboxes.' : 'Not set up (optional).'],
      ['CAA', caa.length ? 'good' : 'na', caa.length ? `Only these CAs may issue certificates: ${[...new Set(caa.map(x => x.split(' ').pop().replace(/"/g, '')))].join(', ')}` : 'No CAA record, so any certificate authority may issue for this domain.'],
    ];
    const worst = items.some(i => i[1] === 'bad') ? 'error' : items.some(i => i[1] === 'warn') ? 'warn' : 'ok';
    c.set(items.map(([k, lvl, text, raw]) => h('div', { class: 'grade' }, h('span', { class: `lamp ${lvl}` }), h('div', {}, h('b', {}, k), h('p', {}, text), raw ? h('code', {}, raw) : null))),
      { state: worst, source: 'google', text: `Mail security for ${domain}\n` + items.map(([k, l, t]) => `  ${k} [${l}]: ${t}`).join('\n') });
  });
}

async function techCard(domain, into) {
  return run(card('Tech stack', { sub: 'clues from public DNS records', into }), async c => {
    const safe = p => p.catch(() => []);
    const [ns, mx, txt, cname, wwwc, a, wwwa] = await Promise.all([
      safe(S.dnsData(domain, 'NS')), safe(S.dnsData(domain, 'MX')), safe(S.dnsData(domain, 'TXT')), safe(S.dnsData(domain, 'CNAME')),
      safe(S.dnsData(`www.${domain}`, 'CNAME')), safe(S.dnsData(domain, 'A')), safe(S.dnsData(`www.${domain}`, 'A')),
    ]);
    const finds = fromDNS({ ns, mx, txt, cname: [...cname, ...wwwc], a: [...a, ...wwwa] });
    if (!finds.length) { c.set(h('p', { class: 'empty' }, 'No known providers matched. The domain may run its own DNS, mail and servers.'), { state: 'warn', text: `Tech stack ${domain}: no matches`, source: 'google' }); return; }
    const order = ['Hosting', 'DNS', 'Email', 'Services'];
    finds.sort((x, y) => order.indexOf(x.cat) - order.indexOf(y.cat));
    c.set([...finds.map(f => h('div', { class: 'find' }, badge(f.cat, f.cat === 'Hosting' ? 'mint' : ''), h('div', {}, h('b', {}, f.label), h('small', {}, f.why)))),
      h('p', { class: 'hint' }, 'These are strong clues, not proof. A verification TXT record can outlive the service it was for.')],
    { text: `Tech stack for ${domain}\n` + finds.map(f => `  ${f.cat}: ${f.label} (${f.why})`).join('\n'), source: 'google' });
  });
}

async function ipInfoCard(ip, into, title = 'Location & network') {
  return run(card(title, { sub: ip || 'your connection', into }), async c => {
    const { data: d, source } = await S.ipInfo(ip);
    const place = [d.city, d.region, d.country].filter(Boolean).join(', ');
    const map = d.lat != null && d.lon != null ? h('a', { class: 'link', target: '_blank', rel: 'noopener noreferrer', href: `https://www.openstreetmap.org/?mlat=${d.lat}&mlon=${d.lon}#map=10/${d.lat}/${d.lon}` }, `${(+d.lat).toFixed(3)}, ${(+d.lon).toFixed(3)} ↗`) : '';
    const rows = [['IP', d.ip], ['Location', place], ['Coordinates', map], ['Time zone', d.tz], ['ASN', d.asn], ['Network', d.org], ['ISP', d.isp !== d.org ? d.isp : ''], ['Prefix', d.prefix], ['Domain', d.domain]];
    c.set([kv(rows), h('p', { class: 'hint' }, 'IP location is a database guess. City is often wrong; country and network are usually right.')],
      { text: txtRows(`IP ${d.ip}`, rows.map(([k, v]) => [k, v instanceof Node ? v.textContent : v])), source });
    c.ip = d.ip;
  });
}
async function ptrCard(ip, into) {
  return run(card('Reverse DNS', { sub: ip, into }), async c => {
    const names = await S.ptr(ip);
    c.set(names.length ? names.map(n => h('div', { class: 'rec tap', onclick: () => copy(n) }, h('span', {}, n))) : h('p', { class: 'empty' }, 'No PTR record. Normal for many cloud and home IPs.'),
      { state: names.length ? 'ok' : 'warn', text: `PTR ${ip}: ${names.join(', ') || 'none'}`, source: 'google' });
  });
}
async function ownerCard(ip, into) {
  return run(card('Network owner', { sub: 'regional registry (RDAP)', into }), async c => {
    const r = await S.rdapIP(ip);
    const rows = [['Organization', r.org], ['Net name', r.name], ['Handle', r.handle], ['Range', r.range], ['CIDR', r.cidrs.join(', ')], ['Type', r.type], ['Country', r.country], ['Registered', r.registered ? fmtDate(r.registered) : ''], ['Updated', r.changed ? fmtDate(r.changed) : ''], ['Abuse contact', r.abuse]];
    c.set(kv(rows), { text: txtRows(`Owner of ${ip}`, rows), source: 'rdap' });
  });
}

// ---------------------------------------------------------------- DOMAIN view wiring
const D_TOOLS = [
  ['sweep', 'Full sweep', 'Every check below at once', 'hero'],
  ['dns', 'DNS', 'A, AAAA, MX, NS, TXT, CAA'], ['sub', 'Subdomains', 'From certificate logs'],
  ['cert', 'Certificate', 'Issuer, dates, names'], ['whois', 'WHOIS', 'Registrar and dates'],
  ['tech', 'Tech stack', 'Hosting, mail, services'], ['mail', 'Mail security', 'SPF, DMARC, DKIM'],
  ['hdr', 'Headers', 'Server response', 'wide'],
];
const domainInput = $('#domainInput'), domainResults = $('#domainResults');
let domainCards = [];
$('#domainTools').append(...D_TOOLS.map(([k, name, desc, cls]) => h('button', { class: `tool ${cls || ''}`, 'data-tool': k, onclick: () => runDomain(k) },
  h('span', { class: 'ico', html: svg(k) }), cls === 'hero' ? h('span', { class: 't' }, h('b', {}, name), h('small', {}, desc)) : [h('b', {}, name), h('small', {}, desc)])));

function readDomain() {
  let d = cleanDomain(domainInput.value);
  try { if (d) d = new URL('http://' + d).hostname; } catch {}
  return d;
}
async function runDomain(tool, value) {
  if (value != null) domainInput.value = value;
  const d = readDomain();
  if (!d) { domainInput.focus(); toast('Type a domain first'); return; }
  if (ipKind(d)) { $('#ipInput').value = d; showTab('ip'); runIP(tool === 'whois' ? 'owner' : 'geo'); return; }
  if (!isDomain(d)) { toast('That does not look like a domain'); return; }
  domainInput.value = d; domainInput.blur(); buzz(12);
  logPush('domain', tool, d);
  domainResults.replaceChildren(); domainCards = [];
  $('#domainBar').classList.remove('hidden');
  $('#domainBarLabel').textContent = `${D_TOOLS.find(t => t[0] === tool)[1]} · ${d}`;
  const into = domainResults;
  requestAnimationFrame(() => $('#domainBar').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  const map = { dns: dnsCard, sub: subCard, cert: certCard, whois: whoisCard, tech: techCard, mail: mailCard, hdr: headersCard };
  let jobs;
  if (tool === 'sweep') {
    // Order: fast DNS-based cards first, slow certificate log searches last.
    const ipC = h('div', { style: 'display:contents' });
    jobs = [dnsCard(d, into), techCard(d, into), whoisCard(d, into), mailCard(d, into)];
    into.append(ipC);
    jobs.push(certCard(d, into), subCard(d, into), headersCard(d, into));
    jobs.push(S.dnsData(d, 'A').then(a => a[0] && ipInfoCard(a[0], ipC, `Server location (${a[0]})`)).catch(() => null));
  } else jobs = [map[tool](d, into)];
  await Promise.all(jobs);
}
$('#domainForm').onsubmit = e => { e.preventDefault(); runDomain('sweep'); };

function report() {
  const order = $$('#domainResults .card');
  const cards = domainCards.filter(c => c.text).sort((a, b) => order.indexOf(a.el) - order.indexOf(b.el));
  const pending = domainCards.length - cards.length;
  return [`Recon Kit report · ${readDomain()} · ${new Date().toLocaleString()}`, ...cards.map(c => c.text), pending ? `(${pending} check${pending > 1 ? 's' : ''} still running)` : ''].filter(Boolean).join('\n\n');
}
$('#reportCopy').onclick = () => copy(report(), 'Report copied');
$('#reportShare').onclick = async () => {
  const text = report();
  if (navigator.share) { try { await navigator.share({ title: `Recon ${readDomain()}`, text }); } catch {} }
  else copy(text, 'Report copied');
};

// ---------------------------------------------------------------- IP view
const IP_TOOLS = [['geo', 'Location', ''], ['ptr', 'Reverse DNS', ''], ['owner', 'Owner', ''], ['me', 'My IP', 'Your own public address', 'wide']];
const ipInput = $('#ipInput'), ipResults = $('#ipResults');
$('#ipTools').append(...IP_TOOLS.map(([k, name, desc, cls]) => h('button', { class: `tool ${cls || ''}`, onclick: () => runIP(k) },
  h('span', { class: 'ico', html: svg(k) }), cls === 'wide' ? h('span', { class: 't' }, h('b', {}, name), h('small', { style: 'display:block' }, desc)) : h('b', {}, name))));

async function runIP(tool, value) {
  if (value != null) ipInput.value = value;
  ipResults.replaceChildren(); buzz(12);
  if (tool === 'me') {
    const c = await ipInfoCard('', ipResults, 'Your public IP');
    if (c.ip) { ipInput.value = c.ip; setHas(ipInput); }
    return;
  }
  let ip = ipInput.value.trim().replace(/^\[|\]$/g, '');
  if (!ip) { ipInput.focus(); toast('Type an IP first'); return; }
  if (!ipKind(ip)) {
    const d = cleanDomain(ip);
    if (!isDomain(d)) { toast('Enter an IPv4 or IPv6 address'); return; }
    try { const a = await S.dnsData(d, 'A'); const b = a.length ? a : await S.dnsData(d, 'AAAA'); if (!b.length) { toast(`${d} has no A or AAAA record`); return; } ip = b[0]; ipInput.value = ip; toast(`${d} → ${ip}`); }
    catch (e) { card('Resolve', { into: ipResults }).fail(e); return; }
  }
  ipInput.blur();
  logPush('ip', tool, ip);
  if (!isPublicIP(ip)) {
    const c = card('Private address', { sub: ip, into: ipResults });
    c.set(h('p', { class: 'empty' }, `${ip} is not a public internet address (${cidr(ip).rows.find(r => r[0] === 'Scope')[1]}). Public lookups can't say anything about it. The subnet calculator below still works.`), { state: 'warn' });
    $('#cidrInput').value = ipKind(ip) === 4 ? `${ip}/24` : `${ip}/64`; calc(); return;
  }
  ({ geo: ipInfoCard, ptr: ptrCard, owner: ownerCard })[tool](ip, ipResults);
  requestAnimationFrame(() => ipResults.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}
$('#ipForm').onsubmit = e => { e.preventDefault(); runIP('geo'); };

// subnet calculator
const cidrInput = $('#cidrInput');
function calc() {
  const out = $('#cidrOut');
  try {
    const r = cidr(cidrInput.value);
    out.replaceChildren(h('div', { style: 'margin-top:12px' }, kv(r.rows.map(([k, v]) => [k, h('span', { class: 'tap', onclick: () => copy(String(v)) }, v)]))));
  } catch (e) { out.replaceChildren(h('p', { class: 'hint' }, e.message)); }
}
cidrInput.oninput = calc;
$('#cidrPresets').append(...['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '/24', '/27', '/30', '2001:db8::/32'].map(p => h('button', { class: 'tag', style: 'cursor:pointer', onclick: () => {
  cidrInput.value = p.startsWith('/') ? (cidrInput.value.split('/')[0].trim() || '192.168.1.10') + p : p; calc(); buzz(6);
} }, p)));
$('#cidrPresets').style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:10px';
calc();

// ---------------------------------------------------------------- DECODE view
$$('#decodeSeg button').forEach(b => b.onclick = () => {
  $$('#decodeSeg button').forEach(x => x.classList.toggle('on', x === b));
  $$('.pane').forEach(p => p.classList.toggle('on', p.id === `pane-${b.dataset.pane}`)); buzz(6);
});
let codec = store.get('codec', 'base64');
const encIn = $('#encIn'), encOut = $('#encOut');
$('#codecs').append(...Object.entries(codecs).map(([k, v]) => h('button', { 'data-k': k, class: k === codec ? 'on' : '', onclick: e => {
  codec = k; store.set('codec', k); $$('#codecs button').forEach(b => b.classList.toggle('on', b.dataset.k === k)); buzz(6);
} }, v.label)));
let lastOut = '';
function doCodec(dir) {
  const v = encIn.value; if (!v) { toast('Paste something first'); return; }
  encOut.hidden = false;
  try {
    const r = dir === 'enc' ? { text: codecs[codec].enc(v), binary: false } : codecs[codec].dec(v);
    lastOut = r.text; encOut.className = 'out';
    encOut.replaceChildren(h('div', { class: 'out-meta' }, h('span', {}, `${codecs[codec].label} ${dir === 'enc' ? 'encoded' : 'decoded'}${r.binary ? ' · binary shown as hex' : ''} · ${r.text.length} chars`), h('button', { class: 'mini-btn', onclick: () => copy(lastOut) }, 'Copy')), r.text);
  } catch (e) { encOut.className = 'out bad'; encOut.replaceChildren(e.message); }
  buzz(8);
}
$('#encBtn').onclick = () => doCodec('enc');
$('#decBtn').onclick = () => doCodec('dec');
$('#swapBtn').onclick = () => { if (lastOut) { encIn.value = lastOut; encOut.hidden = true; lastOut = ''; buzz(6); } };

const hashIn = $('#hashIn'), hashOut = $('#hashOut');
async function showHashes(bytes, label) {
  const list = await hashAll(bytes);
  hashOut.replaceChildren(h('p', { class: 'hint', style: 'margin:0 0 2px' }, label), ...list.map(([alg, v]) => h('button', { class: 'hash', onclick: () => copy(v, `${alg} copied`) }, h('b', {}, alg), h('span', {}, v))));
}
let hashT;
hashIn.oninput = () => { clearTimeout(hashT); $('#hashFileName').textContent = ''; hashT = setTimeout(() => hashIn.value ? showHashes(toBytes(hashIn.value), `${toBytes(hashIn.value).length} bytes of text · tap a hash to copy`) : hashOut.replaceChildren(), 150); };
$('#hashFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  if (f.size > 200 * 1024 * 1024) { toast('Files over 200 MB are too big for a phone browser'); return; }
  $('#hashFileName').textContent = 'Hashing…'; busy(1);
  try { const buf = new Uint8Array(await f.arrayBuffer()); await showHashes(buf, `${f.name} · ${(f.size / 1024).toFixed(1)} KB`); $('#hashFileName').textContent = f.name; }
  catch { toast('Could not read that file'); $('#hashFileName').textContent = ''; }
  finally { busy(-1); e.target.value = ''; }
};
$('#hashId').oninput = e => {
  const v = e.target.value.trim(); const g = v && identifyHash(v);
  $('#hashIdOut').textContent = !v ? 'Paste a hash to guess its type from length and format.' : g ? `Most likely ${g} (${v.length} characters).` : 'No common hash matches that length and format.';
};

function jsonHTML(o) {
  const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  return esc(JSON.stringify(o, null, 2))
    .replace(/("(?:\\.|[^"\\])*")(\s*:)/g, '<span class="k">$1</span>$2')
    .replace(/:\s*("(?:\\.|[^"\\])*")/g, ': <span class="s">$1</span>')
    .replace(/:\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gi, ': <span class="n">$1</span>')
    .replace(/:\s*(true|false|null)/g, ': <span class="b">$1</span>');
}
const jwtIn = $('#jwtIn'), jwtOut = $('#jwtOut');
jwtIn.oninput = () => {
  const v = jwtIn.value.trim(); if (!v) { jwtOut.replaceChildren(); return; }
  let j; try { j = decodeJWT(v); } catch (e) { jwtOut.replaceChildren(h('div', { class: 'out bad', style: 'margin-top:12px' }, e.message)); return; }
  const stateBadge = { expired: badge('Expired', 'rose'), 'valid time': badge('Not expired', 'mint'), 'not yet valid': badge('Not valid yet', 'amber'), 'no expiry': badge('No expiry', 'amber') }[j.state];
  const secret = h('input', { placeholder: 'Secret to check signature', autocapitalize: 'off', spellcheck: 'false', type: 'password' });
  const vres = h('p', { class: 'hint' }, 'Decoding does not prove the token is genuine. Only a signature check does.');
  const vbtn = h('button', { class: 'btn', onclick: async () => {
    try { const ok = await verifyHMAC(j, secret.value); vres.replaceChildren(ok ? badge('Signature valid', 'mint') : badge('Signature does not match', 'rose')); buzz(ok ? 10 : [20, 40, 20]); }
    catch (e) { vres.textContent = e.message; }
  } }, 'Verify');
  const sect = (t, o) => h('div', { class: 'card mini' }, h('div', { class: 'card-head' }, h('div', {}, h('h3', {}, t)), h('div', { class: 'acts' }, h('button', { class: 'mini-btn', onclick: () => copy(JSON.stringify(o, null, 2)) }, 'Copy'))), h('div', { class: 'card-body' }, h('pre', { class: 'json', html: jsonHTML(o) })));
  jwtOut.replaceChildren(
    h('div', { class: 'jwt-state' }, stateBadge, badge(String(j.header.alg || 'no alg'), 'gray'), j.header.kid ? badge(`kid ${String(j.header.kid).slice(0, 12)}`, 'gray') : null),
    j.claims.length ? kv(j.claims.map(([k, d]) => [k, `${d.toLocaleString()} (${ago(d)})`])) : null,
    ...j.warnings.map(w => h('div', { class: 'notice' }, w)),
    sect('Header', j.header), sect('Payload', j.payload),
    /^HS/.test(j.header.alg || '') ? h('div', { class: 'card mini' }, h('div', { class: 'card-body' }, h('div', { class: 'verify' }, h('div', { class: 'field small' }, secret), vbtn), vres)) : h('p', { class: 'hint' }, `Signed with ${j.header.alg || 'nothing'}. Checking that needs the issuer's public key, which this app does not fetch.`),
  );
};

// ---------------------------------------------------------------- LOG + settings
function logPush(kind, tool, target) {
  if (!store.get('history', true)) return;
  const list = store.get('log', []).filter(x => !(x.kind === kind && x.target === target && x.tool === tool));
  list.unshift({ kind, tool, target, at: Date.now() }); store.set('log', list.slice(0, 60));
}
const TOOL_NAMES = Object.fromEntries([...D_TOOLS, ...IP_TOOLS].map(t => [t[0], t[1]]));
function drawLog() {
  const list = store.get('log', []);
  $('#logList').replaceChildren(...(list.length ? list.map(x => h('button', { class: 'log-item', onclick: () => { showTab(x.kind); x.kind === 'domain' ? runDomain(x.tool, x.target) : runIP(x.tool, x.target); setHas(x.kind === 'domain' ? domainInput : ipInput); } },
    badge(x.kind === 'domain' ? 'DOM' : 'IP', x.kind === 'domain' ? 'mint' : ''), h('span', { class: 't' }, h('b', {}, x.target), h('small', {}, `${TOOL_NAMES[x.tool] || x.tool} · ${ago(x.at)}`)), h('span', { class: 'hint', style: 'margin:0' }, '↻')))
    : [h('p', { class: 'empty', style: 'padding:4px 2px 8px' }, 'Lookups you run show up here, so you can run them again with one tap.')]));
}
$('#logClear').onclick = () => { store.set('log', []); drawLog(); toast('History cleared'); };
const hap = $('#setHaptics'), hist = $('#setHistory');
hap.checked = store.get('haptics', true); hist.checked = store.get('history', true);
hap.onchange = () => { store.set('haptics', hap.checked); buzz(10); };
hist.onchange = () => { store.set('history', hist.checked); if (!hist.checked) { store.set('log', []); drawLog(); } };

// ---------------------------------------------------------------- tabs, inputs, about
function showTab(t) {
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.view').forEach(v => v.classList.toggle('active', v.id === `view-${t}`));
  $('#main').scrollTop = 0; store.set('tab', t);
  if (t === 'log') drawLog();
}
$$('#tabs button').forEach(b => b.onclick = () => { showTab(b.dataset.tab); buzz(6); });

function setHas(inp) { inp.closest('.field').classList.toggle('has', !!inp.value); }
for (const [inp, btn] of [[domainInput, '#domainClear'], [ipInput, '#ipClear']]) {
  inp.addEventListener('input', () => setHas(inp));
  $(btn).onclick = () => { inp.value = ''; setHas(inp); inp.focus(); };
}

const about = $('#about');
const openAbout = () => { about.hidden = false; };
const closeAbout = () => { about.hidden = true; store.set('ackd', true); };
$('#aboutBtn').onclick = openAbout;
$('#aboutOk').onclick = closeAbout;
about.onclick = e => { if (e.target === about && store.get('ackd', false)) closeAbout(); };
if (!store.get('ackd', false)) openAbout();

const updateNet = () => { $('#netState').textContent = navigator.onLine ? 'passive · read-only' : 'offline · decoders still work'; };
addEventListener('online', updateNet); addEventListener('offline', updateNet); updateNet();

// open straight to a target: ?d=example.com or ?ip=1.1.1.1 (also used by the home-screen shortcuts)
const qs = new URLSearchParams(location.search);
if (qs.get('d')) { showTab('domain'); runDomain('sweep', qs.get('d')); setHas(domainInput); }
else if (qs.get('ip')) { showTab('ip'); runIP('geo', qs.get('ip')); setHas(ipInput); }
else if (qs.get('tab')) showTab(qs.get('tab'));
else showTab(store.get('tab', 'domain'));

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Update ready. It loads next time you open the app.'); });
    });
  }).catch(() => {});
}

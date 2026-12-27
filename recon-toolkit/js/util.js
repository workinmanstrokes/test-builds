// Small shared helpers: DOM, fetch with timeout, storage, clipboard, toast.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) {
    if (k == null || k === false) continue;
    n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return n;
}

export class LookupError extends Error {
  constructor(msg, kind = 'fail') { super(msg); this.kind = kind; }
}

// fetch JSON with a timeout. Network/CORS failures surface as TypeError in browsers;
// we turn them into a readable LookupError.
export async function getJSON(url, { timeout = 15000, headers } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  let res;
  try {
    res = await fetch(url, { signal: ctl.signal, headers, referrerPolicy: 'no-referrer' });
  } catch (e) {
    if (e.name === 'AbortError') throw new LookupError('Timed out', 'timeout');
    throw new LookupError(navigator.onLine === false ? 'You are offline' : 'Blocked or unreachable', 'network');
  } finally { clearTimeout(t); }
  if (res.status === 404) throw new LookupError('Not found', 'notfound');
  if (res.status === 429) throw new LookupError('Rate limited, try again in a minute', 'rate');
  if (!res.ok) throw new LookupError(`HTTP ${res.status}`, 'http');
  const txt = await res.text();
  try { return JSON.parse(txt); } catch { throw new LookupError('Bad response', 'parse'); }
}

// Try sources in order, return {data, source} from the first that works.
export async function firstOf(attempts) {
  let last;
  for (const [source, fn] of attempts) {
    try { return { data: await fn(), source }; } catch (e) { last = e; if (e.kind === 'notfound') throw e; }
  }
  throw last || new LookupError('No source answered');
}

export const store = {
  get(k, d) { try { const v = localStorage.getItem('rk.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('rk.' + k, JSON.stringify(v)); } catch {} },
};

let toastTimer;
export function toast(msg) {
  let t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

export async function copy(text, label = 'Copied') {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text;
    document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove();
  }
  buzz(8); toast(label);
}

export function buzz(ms = 10) { try { if (store.get('haptics', true)) navigator.vibrate?.(ms); } catch {} }

export function fmtDate(s) {
  if (!s) return '—';
  const d = new Date(s); if (isNaN(d)) return String(s);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
export function ago(s) {
  const d = new Date(s); if (isNaN(d)) return '';
  const days = Math.round((Date.now() - d) / 864e5);
  if (Math.abs(days) < 1) return 'today';
  if (days < 0) { const f = -days; return f < 60 ? `in ${f} d` : f < 730 ? `in ${Math.round(f / 30)} mo` : `in ${(f / 365).toFixed(1)} yr`; }
  return days < 60 ? `${days} d ago` : days < 730 ? `${Math.round(days / 30)} mo ago` : `${(days / 365).toFixed(1)} yr ago`;
}

export function cleanDomain(input) {
  let s = String(input || '').trim().toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^[^@/]*@/, '');
  s = s.split(/[/?#]/)[0].replace(/:\d+$/, '').replace(/\.$/, '');
  if (s.startsWith('*.')) s = s.slice(2);
  return s;
}
export const isDomain = s => /^(?=.{1,253}$)(?!-)([a-z0-9_-]{1,63}\.)+[a-z0-9-]{2,63}$/i.test(s) || /^xn--/.test(s);

// Progress and settings in localStorage, wrapped so blocked storage never breaks the game.
import { CONTRACTS, LOOKS, UPGRADES } from './data.js';
const KEY = 'deep-charge.v1';
function fresh() {
  return {
    v: 1, stars: {}, best: {}, progress: [0, 0, 0, 0], cleared: [false, false, false, false],
    spent: 0, upgrades: { brake: 0, charge: 0, grace: 0, spare: 0 },
    shiftBest: 0, shiftDepth: 0, clockBest: 0,
    looks: { lamp: 'amber', crate: 'steel' },
    settings: { music: 0.55, sfx: 0.85, haptics: true, muted: false },
    seenTips: false,
  };
}
export let S = fresh();
export function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) { const d = JSON.parse(raw), f = fresh();
    S = { ...f, ...d, upgrades: { ...f.upgrades, ...d.upgrades }, looks: { ...f.looks, ...d.looks }, settings: { ...f.settings, ...d.settings } }; } } catch (e) { S = fresh(); }
  return S;
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } }
export function resetAll() { S = fresh(); save(); }
export const key = (m, c) => `${m}-${c}`;
export const totalStars = () => Object.values(S.stars).reduce((a, b) => a + b, 0);
export const mineStars = m => { let t = 0; for (let i = 0; i < 6; i++) t += S.stars[key(m, i)] || 0; return t; };
export const wallet = () => totalStars() - S.spent;
export const mineUnlocked = m => m === 0 || S.cleared[m - 1];
export const contractUnlocked = (m, c) => mineUnlocked(m) && c <= S.progress[m];
export function record(m, c, stars, score) {
  const k = key(m, c), had = S.stars[k] || 0, gained = Math.max(0, stars - had);
  if (stars > had) S.stars[k] = stars;
  if (score > (S.best[k] || 0)) S.best[k] = score;
  if (S.progress[m] === c) S.progress[m] = Math.min(6, c + 1);
  let firstClear = false;
  if (c === CONTRACTS[m].length - 1 && !S.cleared[m]) { S.cleared[m] = true; firstClear = true; }
  save(); return { gained, firstClear };
}
export const level = id => S.upgrades[id] || 0;
export function nextCost(id) { const u = UPGRADES.find(x => x.id === id), l = level(id); return l < u.costs.length ? u.costs[l] : null; }
export function buy(id) { const c = nextCost(id); if (c === null || wallet() < c) return false; S.upgrades[id]++; S.spent += c; save(); return true; }
export function lookUnlocked(item) { const r = item.req; if (!r) return true; if (r.stars) return totalStars() >= r.stars; if (r.mine !== undefined) return S.cleared[r.mine]; return false; }
export function lookReq(item) { const r = item.req; if (!r) return ''; if (r.stars) return `${r.stars} stars`; if (r.mine !== undefined) return `Clear mine ${r.mine + 1}`; return ''; }
export function currentLook(cat) { const id = S.looks[cat]; return LOOKS[cat].find(x => x.id === id) || LOOKS[cat][0]; }

// Progress and settings live in localStorage, wrapped so a full or blocked storage never breaks the game.
import { BOUNTIES, COSMETICS, UPGRADES, rankFor } from './data.js';

const KEY = 'dust-and-lead.v1';

function fresh() {
  return {
    v: 1,
    stars: {},           // best stars per showdown, key "b-s"
    best: {},            // best score per showdown
    progress: [0, 0, 0, 0, 0], // showdowns cleared in order per bounty
    cleared: [false, false, false, false, false],
    spent: 0, bonus: 0,
    upgrades: { sights: 0, hands: 0, steady: 0, dual: 0, duster: 0 },
    flags: { legend: 0, combo4: 0 },
    standoffBest: 0,
    daily: { seed: 0, best: 0, awarded: 0 },
    equip: { grip: 'bone', trail: 'none', outfit: 'trail' },
    settings: { music: 0.6, sfx: 0.85, haptics: true, muted: false },
    outlawMode: false,
    weapon: 'revolver',
    seenTips: {},
  };
}

export let S = fresh();

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw), f = fresh();
      S = { ...f, ...d, upgrades: { ...f.upgrades, ...d.upgrades }, flags: { ...f.flags, ...d.flags },
        equip: { ...f.equip, ...d.equip }, settings: { ...f.settings, ...d.settings }, daily: { ...f.daily, ...d.daily } };
    }
  } catch (e) { S = fresh(); }
  return S;
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ }
}

export function resetAll() { S = fresh(); save(); }

export const key = (b, s) => `${b}-${s}`;

export function totalStars() { return Object.values(S.stars).reduce((a, b) => a + b, 0); }
export function bountyStars(b) { let t = 0; for (let i = 0; i < 8; i++) t += S.stars[key(b, i)] || 0; return t; }
export function wallet() { return totalStars() + S.bonus - S.spent; }

export function recordShowdown(b, s, stars, score) {
  const k = key(b, s);
  const gained = Math.max(0, stars - (S.stars[k] || 0));
  if (stars > (S.stars[k] || 0)) S.stars[k] = stars;
  if (score > (S.best[k] || 0)) S.best[k] = score;
  if (stars > 0 && S.progress[b] === s) S.progress[b] = s + 1;
  save();
  return gained;
}

export function clearBounty(b) {
  const first = !S.cleared[b];
  S.cleared[b] = true;
  if (first) S.bonus += 5;
  if (rankFor(bountyStars(b)).name === 'Legend') S.flags.legend = 1;
  save();
  return first;
}

export function bountyUnlocked(b) { return b === 0 || S.cleared[b - 1]; }

export function upgradeLevel(id) { return S.upgrades[id] || 0; }
export function nextCost(id) { const u = UPGRADES.find(x => x.id === id); const l = upgradeLevel(id); return l < u.costs.length ? u.costs[l] : null; }
export function buy(id) {
  const c = nextCost(id); if (c === null || wallet() < c) return false;
  S.upgrades[id]++; S.spent += c; save(); return true;
}

export function cosmeticUnlocked(item) {
  const r = item.req; if (!r) return true;
  if (r.clear !== undefined) return S.cleared[r.clear];
  if (r.legend) return !!S.flags.legend;
  if (r.stars) return totalStars() >= r.stars;
  if (r.combo4) return !!S.flags.combo4;
  return false;
}

export function weaponsUnlocked() {
  const w = ['revolver'];
  if (S.cleared[1]) w.push('rifle');
  if (S.cleared[2]) w.push('scatter');
  return w;
}

export function modesUnlocked() {
  return { standoff: S.cleared[1], daily: S.cleared[2], outlaw: S.cleared[4] };
}

export function newlyUnlockedAfter(b) {
  // describe what clearing bounty b unlocks, for the bounty payout screen
  const out = [];
  if (b === 1) out.push('Lever rifle', 'Standoff mode');
  if (b === 2) out.push('Scattergun', 'Daily Bounty');
  if (b === 4) out.push('Outlaw difficulty');
  for (const cat of Object.keys(COSMETICS)) for (const it of COSMETICS[cat]) if (it.req && it.req.clear === b) out.push(it.name);
  return out;
}

export { BOUNTIES };

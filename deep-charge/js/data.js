// Mines, contracts, rig upgrades and looks.
export const ORE = [
  { name: 'Ember', hue: '#FF7A1A', lite: '#FFC27A', dark: '#8A2A00', shape: 'tri' },
  { name: 'Cobalt', hue: '#2E8BFF', lite: '#9CCBFF', dark: '#0B2E7A', shape: 'dia' },
  { name: 'Gold', hue: '#FFC928', lite: '#FFF0A0', dark: '#8A5A00', shape: 'nug' },
  { name: 'Jade', hue: '#2BD67B', lite: '#A6FFC9', dark: '#0A5A2E', shape: 'sq' },
  { name: 'Amethyst', hue: '#B05CFF', lite: '#E2BCFF', dark: '#4A0F8A', shape: 'star' },
  { name: 'Chrome', hue: '#C9D3DE', lite: '#FFFFFF', dark: '#4A5563', shape: 'hex' },
];

export const MINES = [
  { id: 'ironvein', name: 'Ironvein Shaft', tag: 'Where every blaster starts.', rock: ['#2A221D', '#3B2F27', '#18130F'], lamp: '#FFB347', accent: '#FFB347', fx: 'dust' },
  { id: 'cinder', name: 'Cinder Pit', tag: 'Hot rock. Falling slabs.', rock: ['#2B1412', '#45201A', '#140807'], lamp: '#FF6A3D', accent: '#FF6A3D', fx: 'embers' },
  { id: 'frost', name: 'Frost Seam', tag: 'Cold, fast and unforgiving.', rock: ['#16222E', '#243747', '#0A1119'], lamp: '#8FE3FF', accent: '#8FE3FF', fx: 'snow' },
  { id: 'abyss', name: 'The Abyss', tag: 'Six ores. No bottom.', rock: ['#151020', '#251B36', '#08060E'], lamp: '#C58CFF', accent: '#C58CFF', fx: 'spores' },
];

// goal kinds: ore, chain (reach xN, count times), combo (4+ blasts), depth (rows), slabs, score, survive (seconds)
// stars: metric 'time' means finish at or under [2-star, 3-star] seconds; 'score' means score at least [2-star, 3-star]
export const CONTRACTS = [
  [
    { name: 'First Shift', goal: { k: 'ore', n: 30 }, speed: 0.05, types: 5, tips: true, stars: { m: 'time', v: [80, 45] } },
    { name: 'Chain Gang', goal: { k: 'chain', n: 2, count: 1 }, speed: 0.06, types: 5, stars: { m: 'time', v: [90, 50] } },
    { name: 'Breaking Ground', goal: { k: 'depth', n: 15 }, speed: 0.08, types: 5, stars: { m: 'time', v: [100, 60] } },
    { name: 'Quota', goal: { k: 'ore', n: 60 }, speed: 0.09, types: 5, stars: { m: 'time', v: [90, 55] } },
    { name: 'Double Down', goal: { k: 'combo', n: 3 }, speed: 0.09, types: 5, stars: { m: 'time', v: [120, 70] } },
    { name: 'Long Haul', goal: { k: 'survive', n: 90 }, speed: 0.1, ramp: 0.12, types: 5, finale: true, stars: { m: 'score', v: [3500, 5500] } },
  ],
  [
    { name: 'Hot Rock', goal: { k: 'slabs', n: 3 }, speed: 0.1, types: 5, slabEvery: 10, slabW: [3, 4], stars: { m: 'time', v: [150, 90] } },
    { name: 'Sparks Fly', goal: { k: 'score', n: 2000 }, speed: 0.11, types: 5, slabEvery: 16, slabW: [3, 4], stars: { m: 'time', v: [170, 110] } },
    { name: 'Pressure', goal: { k: 'ore', n: 80 }, speed: 0.12, types: 5, slabEvery: 14, slabW: [3, 5], stars: { m: 'time', v: [110, 70] } },
    { name: 'Chain Reaction', goal: { k: 'chain', n: 2, count: 3 }, speed: 0.11, types: 5, slabEvery: 16, slabW: [3, 4], stars: { m: 'time', v: [180, 110] } },
    { name: 'Burn Down', goal: { k: 'depth', n: 22 }, speed: 0.13, types: 5, slabEvery: 13, slabW: [3, 5], stars: { m: 'time', v: [170, 120] } },
    { name: 'Firefall', goal: { k: 'survive', n: 100 }, speed: 0.12, ramp: 0.09, types: 5, slabEvery: 8, slabW: [3, 6], finale: true, stars: { m: 'score', v: [3000, 4500] } },
  ],
  [
    { name: 'Cold Start', goal: { k: 'ore', n: 100 }, speed: 0.15, types: 5, slabEvery: 14, slabW: [3, 5], stars: { m: 'time', v: [150, 100] } },
    { name: 'Black Ice', goal: { k: 'chain', n: 3, count: 1 }, speed: 0.1, types: 5, slabEvery: 20, slabW: [3, 5], stars: { m: 'time', v: [240, 150] } },
    { name: 'Deep Freeze', goal: { k: 'depth', n: 30 }, speed: 0.17, types: 5, slabEvery: 12, slabW: [3, 5], stars: { m: 'time', v: [240, 160] } },
    { name: 'Avalanche', goal: { k: 'slabs', n: 6 }, speed: 0.14, types: 5, slabEvery: 8, slabMax: 2, slabW: [3, 5], stars: { m: 'time', v: [200, 130] } },
    { name: 'Glacier Run', goal: { k: 'score', n: 4000 }, speed: 0.15, types: 5, slabEvery: 12, slabW: [3, 5], stars: { m: 'time', v: [300, 200] } },
    { name: 'Whiteout', goal: { k: 'survive', n: 120 }, speed: 0.15, ramp: 0.08, types: 5, slabEvery: 9, slabW: [3, 6], finale: true, stars: { m: 'score', v: [3500, 5500] } },
  ],
  [
    { name: 'Into the Dark', goal: { k: 'ore', n: 100 }, speed: 0.15, types: 6, slabEvery: 14, slabW: [3, 5], stars: { m: 'time', v: [140, 90] } },
    { name: 'Core Sample', goal: { k: 'depth', n: 30 }, speed: 0.16, types: 6, slabEvery: 13, slabW: [3, 5], stars: { m: 'time', v: [220, 150] } },
    { name: 'Mother Lode', goal: { k: 'score', n: 4000 }, speed: 0.15, types: 6, slabEvery: 12, slabW: [3, 5], stars: { m: 'time', v: [320, 220] } },
    { name: 'Fault Line', goal: { k: 'slabs', n: 6 }, speed: 0.12, types: 6, slabEvery: 8, slabMax: 2, slabW: [3, 5], stars: { m: 'time', v: [220, 150] } },
    { name: 'Chain Master', goal: { k: 'chain', n: 3, count: 2 }, speed: 0.11, types: 6, slabEvery: 20, slabW: [3, 5], stars: { m: 'time', v: [360, 240] } },
    { name: 'The Bottom', goal: { k: 'survive', n: 150 }, speed: 0.15, ramp: 0.08, types: 6, slabEvery: 9, slabW: [3, 6], finale: true, stars: { m: 'score', v: [4500, 7000] } },
  ],
];

export function goalText(g) {
  switch (g.k) {
    case 'ore': return `Blast ${g.n} ore`;
    case 'chain': return g.count > 1 ? `Land ${g.count} chains of x${g.n} or more` : `Land a x${g.n} chain`;
    case 'combo': return `Blast 4 or more at once, ${g.n} times`;
    case 'depth': return `Dig ${g.n} m deeper`;
    case 'slabs': return `Break ${g.n} cave-in slabs`;
    case 'score': return `Score ${g.n.toLocaleString('en-US')} points`;
    case 'survive': return `Hold the shaft for ${fmtTime(g.n)}`;
  }
  return '';
}

export function goalProgress(g, st) {
  switch (g.k) {
    case 'ore': return [st.ore, g.n];
    case 'chain': { let k = 0; for (const [lv, n] of Object.entries(st.bigChains)) if (+lv >= g.n) k += n; return [k, g.count || 1]; }
    case 'combo': return [st.combos, g.n];
    case 'depth': return [st.depth, g.n];
    case 'slabs': return [st.slabs, g.n];
    case 'score': return [st.score, g.n];
    case 'survive': return [Math.floor(st.time), g.n];
  }
  return [0, 1];
}

export function starsFor(ct, st) {
  const s = ct.stars;
  if (s.m === 'time') return st.time <= s.v[1] ? 3 : st.time <= s.v[0] ? 2 : 1;
  return st.score >= s.v[1] ? 3 : st.score >= s.v[0] ? 2 : 1;
}

export function starText(ct) {
  const s = ct.stars;
  if (s.m === 'time') return [`Finish`, `Under ${fmtTime(s.v[0])}`, `Under ${fmtTime(s.v[1])}`];
  return [`Survive`, `${s.v[0].toLocaleString('en-US')} pts`, `${s.v[1].toLocaleString('en-US')} pts`];
}

export function fmtTime(s) { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

export const UPGRADES = [
  { id: 'brake', name: 'Brake Shoes', desc: 'The stack holds still longer after each chain or combo.', costs: [3, 6, 10] },
  { id: 'charge', name: 'Hot Wiring', desc: 'The charge meter fills faster.', costs: [3, 7, 12] },
  { id: 'grace', name: 'Shoring Beams', desc: 'More time at the hazard line before a cave-in.', costs: [4, 8] },
  { id: 'spare', name: 'Spare Detonator', desc: 'Start every job with the charge already full.', costs: [12] },
];

export const LOOKS = {
  lamp: [
    { id: 'amber', name: 'Sodium', color: '#FFB347' },
    { id: 'ice', name: 'Arc White', color: '#BFEFFF', req: { stars: 12 } },
    { id: 'red', name: 'Red Alert', color: '#FF4B3A', req: { mine: 1 } },
    { id: 'toxic', name: 'Toxic', color: '#9CFF3A', req: { stars: 40 } },
  ],
  crate: [
    { id: 'steel', name: 'Steel', frame: ['#7C8794', '#3C444E'] },
    { id: 'brass', name: 'Brass', frame: ['#D9A54A', '#6E4A14'], req: { mine: 0 } },
    { id: 'carbon', name: 'Carbon', frame: ['#3C3F45', '#121316'], req: { stars: 30 } },
    { id: 'gold', name: 'Bullion', frame: ['#FFE27A', '#9A6A0A'], req: { mine: 3 } },
  ],
};

export function rankFor(stars) {
  const ranks = [[0, 'Powder Monkey'], [10, 'Shot Firer'], [25, 'Blaster'], [45, 'Pit Boss'], [65, 'Legend of the Deep']];
  let r = ranks[0][1]; for (const [n, name] of ranks) if (stars >= n) r = name; return r;
}

// The fishing RPG: data and rules. Pure (no Three, no DOM) so the game shell, the port screens
// and the headless tests in tests/ all run the same numbers.

// ---------------------------------------------------------------- fish
// price in doubloons, kg range, difficulty 0..1 (how hard it fights on the line), rarity weight.
export const FISH = {
  sardine:   { name: 'Sardine',        region: 'shallows',  price: 4,   kg: [0.1, 0.2],  diff: 0.05, w: 34, hue: '#b9c8d4' },
  herring:   { name: 'Herring',        region: 'shallows',  price: 6,   kg: [0.2, 0.5],  diff: 0.12, w: 28, hue: '#c7d3c0' },
  mackerel:  { name: 'Mackerel',       region: 'shallows',  price: 9,   kg: [0.4, 1.1],  diff: 0.22, w: 24, hue: '#6fa7b8' },
  seabass:   { name: 'Sea Bass',       region: 'shallows',  price: 20,  kg: [1.5, 4.5],  diff: 0.38, w: 11, hue: '#8aa0a8' },
  whiskers:  { name: 'Old Whiskers',   region: 'shallows',  price: 160, kg: [18, 26],    diff: 0.62, w: 0, legend: true, hue: '#e8c37a',
    lore: 'A conger eel as long as a rowing boat. Fishwives swear it has stolen a hundred hooks.' },

  parrot:    { name: 'Parrotfish',     region: 'reach',     price: 14,  kg: [1, 3],      diff: 0.2,  w: 30, hue: '#4fd0b4' },
  snapper:   { name: 'Red Snapper',    region: 'reach',     price: 19,  kg: [1.5, 5],    diff: 0.3,  w: 28, hue: '#e0584f' },
  grouper:   { name: 'Grouper',        region: 'reach',     price: 27,  kg: [4, 14],     diff: 0.42, w: 20, hue: '#a58a62' },
  mahi:      { name: 'Mahi-mahi',      region: 'reach',     price: 36,  kg: [5, 14],     diff: 0.55, w: 10, hue: '#8fdc5a' },
  tarpon:    { name: 'Sunfin Tarpon',  region: 'reach',     price: 240, kg: [40, 70],    diff: 0.7,  w: 0, legend: true, hue: '#ffd36a',
    lore: 'Its scales flash like new-minted coin. Esperanza sailors say catching one pays a man\u2019s debts.' },

  haddock:   { name: 'Haddock',        region: 'northgale', price: 22,  kg: [1, 3],      diff: 0.3,  w: 30, hue: '#b4b8bc' },
  cod:       { name: 'Cod',            region: 'northgale', price: 29,  kg: [3, 12],     diff: 0.4,  w: 28, hue: '#a6a07a' },
  halibut:   { name: 'Halibut',        region: 'northgale', price: 46,  kg: [8, 30],     diff: 0.55, w: 18, hue: '#8d7f6d' },
  swordfish: { name: 'Swordfish',      region: 'northgale', price: 82,  kg: [40, 110],   diff: 0.68, w: 9, hue: '#6f8fb8' },
  ghost:     { name: 'The Grey Ghost', region: 'northgale', price: 480, kg: [150, 210],  diff: 0.8,  w: 0, legend: true, hue: '#dfe6ee',
    lore: 'A halibut the size of a barn door, pale as fog. It has been seen on the Banks for sixty winters.' },

  barracuda: { name: 'Barracuda',      region: 'deep',      price: 44,  kg: [5, 15],     diff: 0.5,  w: 30, hue: '#9fb4c8' },
  moonfish:  { name: 'Moonfish',       region: 'deep',      price: 62,  kg: [20, 45],    diff: 0.55, w: 26, hue: '#f0a0a8' },
  tuna:      { name: 'Bluefin Tuna',   region: 'deep',      price: 96,  kg: [60, 180],   diff: 0.66, w: 20, hue: '#3f6fb0' },
  marlin:    { name: 'Blue Marlin',    region: 'deep',      price: 150, kg: [90, 260],   diff: 0.76, w: 10, hue: '#3d8fd8' },
  leviathan: { name: 'Leviathan Marlin', region: 'deep',    price: 950, kg: [420, 600],  diff: 0.9,  w: 0, legend: true, hue: '#b98bff',
    lore: 'The Cove smugglers drink to it and will not say its name at sea. It has towed sloops under.' },
};
export const fishIn = (region) => Object.keys(FISH).filter((k) => FISH[k].region === region && !FISH[k].legend);
export const legendOf = (region) => Object.keys(FISH).find((k) => FISH[k].region === region && FISH[k].legend);

// ---------------------------------------------------------------- regions
// Each sea is its own 600 m chart with a harbour. Colours set the mood of the water and sky.
export const REGIONS = {
  shallows: {
    name: 'Saltmarsh Shallows', port: 'Saltmarsh', portBlurb: 'A grey-stone fishing town. Your father\u2019s harbour.',
    danger: 1, swell: 0.75, wind: 3.1,
    pirates: ['sloop'], maxPirates: 1, spawnEvery: 75, firstPirate: 55,
    shoals: 6, tint: { deep: 0x0d3550, shallow: 0x2a97a4, sky: 0x3f86c8, hor: 0xf6e0bc, fog: 0xc9d2cf, fogNear: 140, fogFar: 560, sun: 0xffdcae },
    isles: [[120, 60, 34, 'green'], [-150, 140, 26, 'green'], [-90, -40, 16, 'rock'], [190, -150, 22, 'green'], [30, 210, 18, 'rock']],
  },
  reach: {
    name: 'Coral Reach', port: 'Port Esperanza', portBlurb: 'White walls and palm shade. Traders from three crowns drink here.',
    danger: 2, swell: 0.85, wind: 3.4,
    pirates: ['sloop', 'sloop', 'brig'], maxPirates: 2, spawnEvery: 48, firstPirate: 25,
    shoals: 6, tint: { deep: 0x0a4a66, shallow: 0x2fc4c0, sky: 0x2f8fd8, hor: 0xfbe9c4, fog: 0xcfe0dc, fogNear: 150, fogFar: 600, sun: 0xfff0c8 },
    isles: [[-140, 20, 30, 'palm'], [150, 130, 24, 'palm'], [60, -60, 9, 'reef'], [-40, 160, 8, 'reef'], [-190, -140, 20, 'palm'], [200, -90, 10, 'reef'], [10, 60, 7, 'reef']],
  },
  northgale: {
    name: 'Northgale Banks', port: 'Fort Aldous', portBlurb: 'A navy fort on a cold headland. The gunsmiths here are the best in the isles.',
    danger: 3, swell: 1.3, wind: 3.9,
    pirates: ['brig', 'privateer', 'sloop'], maxPirates: 3, spawnEvery: 42, firstPirate: 20,
    shoals: 7, tint: { deep: 0x17313f, shallow: 0x3f7a82, sky: 0x6b8798, hor: 0xcfd6d4, fog: 0xa9b6b8, fogNear: 70, fogFar: 330, sun: 0xe6e9f0 },
    isles: [[-120, 90, 30, 'pine'], [140, -40, 26, 'pine'], [40, 190, 16, 'rock'], [-200, -120, 20, 'rock'], [180, 170, 14, 'rock']],
  },
  deep: {
    name: 'The Serpent\u2019s Deep', port: 'Black Cove', portBlurb: 'A smugglers\u2019 haven under black cliffs. No questions, good prices.',
    danger: 4, swell: 1.1, wind: 3.6,
    pirates: ['brig', 'corsair', 'privateer'], maxPirates: 3, spawnEvery: 36, firstPirate: 15,
    shoals: 7, tint: { deep: 0x101c3a, shallow: 0x2a5e8a, sky: 0x2c3566, hor: 0xf0a878, fog: 0x7f6f88, fogNear: 110, fogFar: 480, sun: 0xffb08a },
    isles: [[-160, 60, 32, 'black'], [120, 150, 20, 'black'], [170, -100, 26, 'black'], [-60, -150, 12, 'black'], [20, 40, 9, 'black']],
  },
};
export const REGION_ORDER = ['shallows', 'reach', 'northgale', 'deep'];
export const PORT_AT = { x: 0, z: -252 };            // every chart's harbour sits on its south edge
export const DOCK_AT = { x: 0, z: -160 };            // sail here slowly to tie up
export const DOCK_RADIUS = 20;
export const HARBOUR_SAFE = 95;                     // pirates won't follow you under the harbour guns

// ---------------------------------------------------------------- enemies of the age
// Buccaneers, privateers carrying letters of marque, and the pirate lords of the Deep.
export const FOES = {
  sloop:     { name: 'Buccaneer sloop',     hp: 30,  speed: 1.2,  scale: 0.85, reload: 2.8, volley: 2, dmg: 4, range: 55, bounty: 40,  xp: 20,
    hull: 0x2a2220, sail: 0x3a3634, flag: 'jolly', masts: 1, aggro: 80 },
  brig:      { name: 'Pirate brigantine',   hp: 60,  speed: 1.05, scale: 1.0,  reload: 3.0, volley: 4, dmg: 5, range: 60, bounty: 95,  xp: 45,
    hull: 0x3a1f1a, sail: 0xd9cfb8, flag: 'jolly', masts: 2, aggro: 95 },
  privateer: { name: 'Privateer frigate',   hp: 100, speed: 0.95, scale: 1.15, reload: 3.2, volley: 6, dmg: 6, range: 62, bounty: 170, xp: 80,
    hull: 0x5a3a22, sail: 0xf1e7d0, flag: 'burgundy', masts: 3, aggro: 100 },
  corsair:   { name: 'Corsair frigate',     hp: 130, speed: 1.05, scale: 1.2,  reload: 3.0, volley: 6, dmg: 7, range: 62, bounty: 230, xp: 110,
    hull: 0x1e1a22, sail: 0x8c2f2a, flag: 'jolly', masts: 3, aggro: 110 },
  harrow:    { name: 'Widow\u2019s Wail', captain: 'Mad Jack Harrow', boss: true, hp: 240, speed: 1.1, scale: 1.15, reload: 2.6, volley: 5, dmg: 6, range: 62, bounty: 400, xp: 250,
    hull: 0x2a1418, sail: 0x5a1e22, flag: 'jolly', masts: 2, aggro: 160 },
  rook:      { name: 'The Black Gull', captain: 'Captain Silas Rook', boss: true, hp: 460, speed: 1.0, scale: 1.45, reload: 2.6, volley: 8, dmg: 7, range: 66, bounty: 900, xp: 600,
    hull: 0x141414, sail: 0x222222, flag: 'jolly', masts: 3, aggro: 200 },
};
// Enemies get tougher the further from home you sail.
export const foeScale = (region) => 0.8 + 0.2 * REGION_ORDER.indexOf(region);

// ---------------------------------------------------------------- the boat
// The Kestrel: a tanbark-sailed fishing smack that grows into a fighting ship as you refit it.
export const UPGRADES = {
  hull:   { name: 'Oak planking', what: 'More hull to soak up shot.', lv: ['Patched', 'Caulked', 'Oak-sheathed', 'Copper-bottomed'],
    cost: [0, 160, 450, 1100], hp: [60, 90, 130, 180] },
  sails:  { name: 'Canvas & rigging', what: 'Faster on every point of sail.', lv: ['Old tanbark', 'New canvas', 'Second mast', 'Racing rig'],
    cost: [0, 140, 400, 950], speed: [1.0, 1.12, 1.25, 1.38] },
  hold:   { name: 'Fish hold', what: 'Carry more catch home.', lv: ['Salt barrels', 'Extra racks', 'Deep hold', 'Iced hold'],
    cost: [0, 110, 340, 820], cap: [10, 18, 28, 42] },
  tackle: { name: 'Nets & tackle', what: 'A wider net zone and better odds of rare fish.', lv: ['Hemp line', 'Linen net', 'Silk line', 'Whaler\u2019s gear'],
    cost: [0, 130, 380, 880], zone: [0.24, 0.28, 0.32, 0.36], rare: [0, 0.2, 0.4, 0.65] },
  guns:   { name: 'Guns', what: 'More cannon a side, faster crews, heavier shot.', lv: ['Swivel guns', 'Four-pounders', 'Six-pounders', 'Long nines'],
    cost: [0, 190, 520, 1250], volley: [2, 3, 4, 6], dmg: [6, 7, 8, 10], reload: [3.0, 2.7, 2.4, 2.0] },
};
export const UP_ORDER = ['hull', 'sails', 'hold', 'tackle', 'guns'];
// Better gear is sold further from home.
export const UP_PORT_MAX = { shallows: 1, reach: 2, northgale: 3, deep: 3 };

export const SKILLS = {
  sea:    { name: 'Seamanship', what: '+4% speed and +6% turning per rank.' },
  angler: { name: 'Angler', what: 'A wider net zone, and fish tire faster.' },
  gun:    { name: 'Gunnery', what: 'Reload 6% faster and hit 8% harder per rank.' },
  trade:  { name: 'Haggler', what: 'Sell for 5% more per rank.' },
};
export const SKILL_MAX = 5;

// ---------------------------------------------------------------- the story
export const STORY = [
  { id: 'debt', title: 'The Kestrel\u2019s Debt', who: 'Harbourmaster Wren',
    text: 'Your father\u2019s boat is yours now, and so is his debt: 200 doubloons in harbour dues. Fish the Shallows, sell at the market, and pay me before the quarter ends.',
    goal: 'Pay the harbourmaster 200 doubloons', pay: 200, region: 'shallows', reward: { gold: 0, xp: 60, chart: 'reach' },
    done: 'Paid in full. Wren hands you a chart of the Coral Reach: \u201cBetter fish, worse company. Mind the black sails.\u201d' },
  { id: 'reach', title: 'Black Sails in the Reach', who: 'Governor Ibarra',
    text: 'Captain Rook\u2019s buccaneers are raiding the Reach fishers. Sink three of his pirate ships there and the governor will pay a bounty.',
    goal: 'Sink 3 pirate ships in the Coral Reach', sink: 3, region: 'reach', reward: { gold: 250, xp: 150, chart: 'northgale' },
    done: 'Ibarra pays the bounty and warns you: Rook\u2019s lieutenant, Mad Jack Harrow, now hunts the Northgale Banks.' },
  { id: 'harrow', title: 'Mad Jack Harrow', who: 'Commodore Aldous',
    text: 'Harrow\u2019s brigantine, the Widow\u2019s Wail, has burned four of our fishing boats on the Banks. Find her and send her to the bottom.',
    goal: 'Sink the Widow\u2019s Wail on the Northgale Banks', boss: 'harrow', region: 'northgale', reward: { gold: 400, xp: 300, chart: 'deep' },
    done: 'Harrow\u2019s logbook names Rook\u2019s lair: the Serpent\u2019s Deep, past Black Cove. The Commodore gives you the chart.' },
  { id: 'rook', title: 'The Black Gull', who: 'Your father\u2019s old mate, Tobias',
    text: 'Rook sank your father\u2019s first boat. He sails the Black Gull in the Serpent\u2019s Deep. End it, and the isles are free.',
    goal: 'Sink Captain Rook\u2019s Black Gull in the Serpent\u2019s Deep', boss: 'rook', region: 'deep', reward: { gold: 900, xp: 800 },
    done: 'The Black Gull goes down burning. Across the isles, fishing boats put to sea without fear. Your legend is only beginning.' },
];

// ---------------------------------------------------------------- levels
export const xpFor = (level) => Math.round(70 * Math.pow(level, 1.55));       // xp needed to go from level to level+1
export function addXp(save, amount) {
  save.xp += amount; let ups = 0;
  while (save.xp >= xpFor(save.level)) { save.xp -= xpFor(save.level); save.level++; save.sp++; ups++; }
  return ups;
}

// ---------------------------------------------------------------- the save
export function newSave() {
  return {
    v: 1, gold: 25, xp: 0, level: 1, sp: 0,
    skills: { sea: 0, angler: 0, gun: 0, trade: 0 },
    up: { hull: 0, sails: 0, hold: 0, tackle: 0, guns: 0 },
    hp: 60, hold: [], port: 'shallows', chapter: 0, charts: ['shallows'], prog: 0,
    contracts: [], demand: {}, wanted: {}, log: {},
    stats: { fish: 0, sunk: 0, earned: 0, voyages: 0, legends: 0 }, seq: 1, won: false,
  };
}
export function migrate(s) {
  if (!s || s.v !== 1) return null;
  const base = newSave();
  for (const k of Object.keys(base)) if (s[k] === undefined) s[k] = base[k];
  for (const k of Object.keys(base.skills)) if (s.skills[k] === undefined) s.skills[k] = 0;
  for (const k of Object.keys(base.up)) if (s.up[k] === undefined) s.up[k] = 0;
  for (const k of Object.keys(base.stats)) if (s.stats[k] === undefined) s.stats[k] = 0;
  return s;
}

// What the boat can do with this save's refits and skills.
export function boatStats(save) {
  const u = save.up, sk = save.skills;
  return {
    hp: UPGRADES.hull.hp[u.hull],
    speed: UPGRADES.sails.speed[u.sails] * (1 + 0.04 * sk.sea),
    turn: 1 + 0.06 * sk.sea,
    cap: UPGRADES.hold.cap[u.hold],
    zone: UPGRADES.tackle.zone[u.tackle] * (1 + 0.05 * sk.angler),
    rare: UPGRADES.tackle.rare[u.tackle],
    tire: 1 + 0.07 * sk.angler,
    volley: UPGRADES.guns.volley[u.guns],
    dmg: UPGRADES.guns.dmg[u.guns] * (1 + 0.08 * sk.gun),
    reload: UPGRADES.guns.reload[u.guns] * (1 - 0.06 * sk.gun),
    range: 55 + 5 * u.guns,
    trade: 1 + 0.05 * sk.trade,
    masts: u.sails >= 2 ? 2 : 1,
    scale: 0.82 + 0.05 * u.hull,
  };
}

// ---------------------------------------------------------------- catching
export function rollFish(region, rare, rng = Math.random) {
  const pool = fishIn(region);
  // Better tackle tilts the odds toward the rarer (lower-weight) species.
  const ws = pool.map((k) => Math.pow(FISH[k].w, 1 - 0.7 * rare));
  let r = rng() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { if ((r -= ws[i]) <= 0) return pool[i]; }
  return pool[pool.length - 1];
}
export function rollWeight(id, rng = Math.random) {
  const [a, b] = FISH[id].kg; const t = rng();
  return Math.round((a + (b - a) * t * t) * 10) / 10;            // big ones are rarer
}
// A heavier fish of its kind is worth a little more.
export function fishValue(id, kg) {
  const f = FISH[id], [a, b] = f.kg;
  return Math.round(f.price * (0.85 + 0.35 * (b > a ? (kg - a) / (b - a) : 0.5)));
}

// ---------------------------------------------------------------- the market
export const DEMAND_FLOOR = 0.55;
export const demandOf = (save, port, id) => (save.demand[port] && save.demand[port][id]) ?? 1;
export function wantedBonus(save, port, id) { return save.wanted[port] === id ? 1.5 : 1; }
// Fish from another sea fetch a premium (they're a novelty), except at home where they're cheap.
export function sellPrice(save, port, item) {
  const travel = FISH[item.id].region !== port ? 1.15 : 1;
  return Math.max(1, Math.round(fishValue(item.id, item.kg) * demandOf(save, port, item.id) * wantedBonus(save, port, item.id) * travel * boatStats(save).trade));
}
export function sell(save, port, idx) {
  const item = save.hold[idx]; if (!item) return 0;
  const p = sellPrice(save, port, item);
  save.hold.splice(idx, 1); save.gold += p; save.stats.earned += p;
  save.demand[port] = save.demand[port] || {};
  save.demand[port][item.id] = Math.max(DEMAND_FLOOR, demandOf(save, port, item.id) - 0.04);
  return p;
}
// Prices recover while you're away, and each port posts a species it is short of.
export function refreshMarket(save, port, rng = Math.random) {
  for (const p of Object.keys(save.demand)) for (const id of Object.keys(save.demand[p])) save.demand[p][id] = Math.min(1, save.demand[p][id] + 0.15);
  const pool = save.charts.flatMap((r) => fishIn(r)).filter((id) => FISH[id].price >= 6);
  save.wanted[port] = pool[Math.floor(rng() * pool.length)];
}

// ---------------------------------------------------------------- refits
export function upgradeCost(save, key) { const l = save.up[key]; return l >= 3 ? null : UPGRADES[key].cost[l + 1]; }
export function canUpgrade(save, key, port) {
  const c = upgradeCost(save, key);
  if (c == null) return 'max';
  if (save.up[key] + 1 > UP_PORT_MAX[port]) return 'port';
  return save.gold >= c ? 'ok' : 'gold';
}
export function buyUpgrade(save, key, port) {
  if (canUpgrade(save, key, port) !== 'ok') return false;
  const before = boatStats(save).hp;
  save.gold -= upgradeCost(save, key); save.up[key]++;
  if (key === 'hull') save.hp += boatStats(save).hp - before;       // new planks come sound
  return true;
}
export const REPAIR_PER_HP = 1.2;
export function repairCost(save) { return Math.ceil((boatStats(save).hp - save.hp) * REPAIR_PER_HP); }
export function repair(save) {
  const need = boatStats(save).hp - save.hp; if (need <= 0) return 0;
  const afford = Math.min(need, Math.floor(save.gold / REPAIR_PER_HP));
  save.gold -= Math.ceil(afford * REPAIR_PER_HP); save.hp += afford;
  return afford;
}

// ---------------------------------------------------------------- contracts (the tavern board)
export function makeContract(save, rng = Math.random) {
  const regions = save.charts;
  const region = regions[Math.min(regions.length - 1, Math.floor(rng() * regions.length * 1.2))];
  const id = save.seq++;
  if (rng() < 0.62) {
    const pool = fishIn(region), fish = pool[Math.floor(rng() * pool.length)];
    const n = 2 + Math.floor(rng() * 3) + (FISH[fish].w > 20 ? 2 : 0);
    const gold = Math.round(FISH[fish].price * n * 1.6 + 15);
    return { id, kind: 'deliver', fish, n, gold, xp: Math.round(gold * 0.5) };
  }
  const n = 1 + Math.floor(rng() * 2) + (REGION_ORDER.indexOf(region) > 1 ? 1 : 0);
  const gold = Math.round((FOES[REGIONS[region].pirates[0]].bounty * 0.9 + 20) * n * foeScale(region));
  return { id, kind: 'sink', region, n, got: 0, gold, xp: Math.round(gold * 0.6) };
}
export function fillContracts(save, rng = Math.random) {
  while (save.contracts.length < 3) save.contracts.push(makeContract(save, rng));
}
export const inHold = (save, fish) => save.hold.filter((h) => h.id === fish).length;
export function contractReady(save, c) { return c.kind === 'deliver' ? inHold(save, c.fish) >= c.n : c.got >= c.n; }
export function turnIn(save, c) {
  if (!contractReady(save, c)) return false;
  if (c.kind === 'deliver') {
    // Hand over the lightest fish of the kind; keep the trophies.
    const idx = save.hold.map((h, i) => [h, i]).filter(([h]) => h.id === c.fish).sort((a, b) => a[0].kg - b[0].kg).slice(0, c.n).map(([, i]) => i).sort((a, b) => b - a);
    for (const i of idx) save.hold.splice(i, 1);
  }
  save.gold += c.gold; save.stats.earned += c.gold;
  save.contracts = save.contracts.filter((x) => x !== c);
  return addXp(save, c.xp);
}

// ---------------------------------------------------------------- recording what happens at sea
export function recordCatch(save, id, kg) {
  const l = save.log[id] || (save.log[id] = { n: 0, best: 0 });
  const first = l.n === 0;
  l.n++; if (kg > l.best) l.best = kg;
  save.stats.fish++; if (FISH[id].legend) save.stats.legends++;
  return first;
}
export function recordSink(save, region, type) {
  save.stats.sunk++;
  for (const c of save.contracts) if (c.kind === 'sink' && c.region === region) c.got = Math.min(c.n, c.got + 1);
  const ch = STORY[save.chapter];
  if (ch && ch.sink && region === ch.region) save.prog = Math.min(ch.sink, save.prog + 1);
  if (ch && ch.boss === type) save.prog = 1;
}
export function chapterReady(save) {
  const ch = STORY[save.chapter]; if (!ch) return false;
  if (ch.pay) return save.gold >= ch.pay;
  if (ch.sink) return save.prog >= ch.sink;
  if (ch.boss) return save.prog >= 1;
  return false;
}
export function completeChapter(save) {
  const ch = STORY[save.chapter]; if (!ch || !chapterReady(save)) return null;
  if (ch.pay) save.gold -= ch.pay;
  save.gold += ch.reward.gold; save.stats.earned += ch.reward.gold;
  if (ch.reward.chart && !save.charts.includes(ch.reward.chart)) save.charts.push(ch.reward.chart);
  const ups = addXp(save, ch.reward.xp);
  save.chapter++; save.prog = 0;
  if (save.chapter >= STORY.length) save.won = true;
  return { ch, ups };
}
// Bosses are handed in the moment they sink; the rest wait for the port.
export const bossFor = (save, region) => { const ch = STORY[save.chapter]; return ch && ch.boss && ch.region === region && save.prog < 1 ? ch.boss : null; };

// What the captain should do next, in a few words, for the HUD.
export function objectiveLine(save) {
  const ch = STORY[save.chapter];
  if (!ch) return 'Fill the logbook: every fish, every sea';
  if (ch.pay) return `${ch.goal} (${Math.min(save.gold, ch.pay)}/${ch.pay})`;
  if (ch.sink) return `${ch.goal} (${save.prog}/${ch.sink})`;
  return save.prog >= 1 ? 'Return to port with the news' : ch.goal;
}

// Losing the boat: the crew rows her home, the catch is lost, and the salvage men take a cut.
export function shipwreck(save) {
  const lost = save.hold.length, fee = Math.floor(save.gold * 0.1);
  save.hold = []; save.gold -= fee; save.hp = Math.ceil(boatStats(save).hp * 0.5);
  return { lost, fee };
}

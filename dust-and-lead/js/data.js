// Dust & Lead: all game content as data. Adding showdowns or bounties means adding entries here.

export const W = 360;   // logical play field (9:19.5)
export const H = 780;

export const PALETTE = {
  sundown: '#E8743B', canyon: '#8C2F1B', indigo: '#1E1B3A', teal: '#5FF2D0',
  gold: '#F2C14E', parchment: '#F1E3C6', ink: '#1A0F0A', blood: '#B3261E',
};

export const BANDANAS = {
  red:   { hex: '#C8322A', name: 'red' },
  blue:  { hex: '#3B5BA8', name: 'blue' },
  gold:  { hex: '#E3A92B', name: 'yellow' },
  green: { hex: '#3F8A4A', name: 'green' },
  black: { hex: '#24201E', name: 'black' },
};

// Showdown type descriptions shown on the wanted poster.
export const TYPES = {
  clean:     { title: 'Clean Out',      icon: 'outlaw' },
  wanted:    { title: 'Wanted Only',    icon: 'bandana' },
  bottles:   { title: 'Bottle Range',   icon: 'bottle' },
  escort:    { title: 'Escort',         icon: 'townsfolk' },
  quickdraw: { title: 'Quick Draw',     icon: 'draw' },
  lastsix:   { title: 'Last Six',       icon: 'bullets' },
  trick:     { title: 'Trick Shot',     icon: 'can' },
  dynamite:  { title: 'Dynamite',       icon: 'dynamite' },
  lantern:   { title: 'Lantern Light',  icon: 'lantern' },
  boss:      { title: 'Boss',           icon: 'skull' },
};

// Each bounty: a place, a sky, its spawn layout id, a boss and 8 showdowns.
// Showdown fields: type, goal, plus tuning (spawn = seconds between spawns, stay = seconds visible,
// folk = chance a townsperson appears, fly = chance of a vulture, peek = peekers, train = passing trains).
export const BOUNTIES = [
  {
    id: 'main', name: 'Main Street', sub: 'Saloon, bank and general store', time: 'Sundown',
    boss: 'Deacon Bones', bossLine: 'A giant skeleton preacher. Break his bones to bare the glowing skull.',
    music: { root: 57, tempo: 104, scale: [0, 2, 3, 5, 7, 8, 10] },
    showdowns: [
      { type: 'clean', goal: 8, spawn: 1.15, stay: 2.4, tip: 'Tap an outlaw to fire. Tap the revolver or swipe down to reload.' },
      { type: 'clean', goal: 10, spawn: 1.0, stay: 2.1, folk: 0.12, tip: 'White shirts are townsfolk. Hold your fire.' },
      { type: 'bottles', goal: 10, speed: 0, tip: 'Shoot the bottles 1 to 10, in order.' },
      { type: 'wanted', goal: 8, color: 'red', spawn: 0.85, stay: 2.1, tip: 'Only red bandanas count. Anyone else costs you.' },
      { type: 'quickdraw', goal: 4, duels: 5, window: 1.05, tip: 'Wait for DRAW. Fire early and it is a foul.' },
      { type: 'lastsix', goal: 6, stay: 2.6, tip: 'Six bullets. No reload. Make them count.' },
      { type: 'clean', goal: 14, spawn: 0.75, stay: 1.8, folk: 0.18, tip: 'Hold the revolver for Steady Hand: time slows for a moment.' },
      { type: 'boss', boss: 'deacon', time: 45, tip: 'Shoot the glowing teal spots.' },
    ],
  },
  {
    id: 'rail', name: 'Rail Yard', sub: 'Boxcars and a water tower', time: 'Dusk',
    boss: 'The Viper Twins', bossLine: 'Two quick-draw brothers who split up the moment one is hit.',
    music: { root: 55, tempo: 112, scale: [0, 2, 3, 5, 7, 9, 10] },
    showdowns: [
      { type: 'clean', goal: 12, spawn: 0.85, stay: 1.9, peek: 0.5, tip: 'Peekers duck behind cover. Catch them when they show.' },
      { type: 'wanted', goal: 8, color: 'blue', spawn: 0.8, stay: 1.9, peek: 0.4, train: 1, tip: 'A train is coming through. It blocks your shots.' },
      { type: 'trick', goal: 15, cans: 3, tip: 'Keep the cans in the air. Every hit kicks them up.' },
      { type: 'escort', goal: 5, folk: 7, tip: 'Cover the townsfolk running to the church.' },
      { type: 'clean', goal: 15, spawn: 0.7, stay: 1.7, peek: 0.5, train: 2, folk: 0.12 },
      { type: 'quickdraw', goal: 5, duels: 6, window: 0.9, pair: 0.35 },
      { type: 'lastsix', goal: 6, stay: 1.9, peek: 0.6 },
      { type: 'boss', boss: 'twins', time: 45 },
    ],
  },
  {
    id: 'canyon', name: 'Buzzard Canyon', sub: 'Red rock cliffs at moonrise', time: 'Moonrise',
    boss: 'Carrion Sal', bossLine: 'She rides the thermals with her vulture flock. Shoot when she spreads her arms.',
    music: { root: 52, tempo: 118, scale: [0, 1, 4, 5, 7, 8, 10] },
    showdowns: [
      { type: 'clean', goal: 12, spawn: 0.8, stay: 1.9, fly: 0.35, tip: 'Vultures are fast. Lead your shot.' },
      { type: 'dynamite', goal: 12, maxLand: 2, rate: 1.25, tip: 'Shoot lit dynamite in midair. Three landings and you are out.' },
      { type: 'wanted', goal: 10, color: 'gold', spawn: 0.75, stay: 1.8, fly: 0.2 },
      { type: 'bottles', goal: 10, speed: 22 },
      { type: 'trick', goal: 20, cans: 4 },
      { type: 'dynamite', goal: 16, maxLand: 2, rate: 0.95, outlaws: true },
      { type: 'clean', goal: 16, spawn: 0.62, stay: 1.6, fly: 0.45, folk: 0.1 },
      { type: 'boss', boss: 'sal', time: 50 },
    ],
  },
  {
    id: 'mine', name: 'Silver Mine', sub: 'Dark tunnels and mine carts', time: 'Midnight',
    boss: 'Old Rattler', bossLine: 'A giant bone rattlesnake. Shatter the vertebrae, then the glowing rattle.',
    music: { root: 50, tempo: 96, scale: [0, 1, 3, 5, 6, 8, 10] },
    showdowns: [
      { type: 'lantern', goal: 10, spawn: 0.95, stay: 2.3, tip: 'Targets only show inside the lantern glow.' },
      { type: 'lantern', goal: 12, spawn: 0.85, stay: 2.1, folk: 0.25, tip: 'Miners in the line of fire. Watch the helmets.' },
      { type: 'escort', goal: 6, folk: 8, dark: true },
      { type: 'bottles', goal: 10, speed: 14, dark: true },
      { type: 'quickdraw', goal: 5, duels: 6, window: 0.85, pair: 0.4 },
      { type: 'dynamite', goal: 14, maxLand: 2, rate: 1.05 },
      { type: 'lastsix', goal: 6, stay: 2.0, dark: true },
      { type: 'boss', boss: 'rattler', time: 55 },
    ],
  },
  {
    id: 'hill', name: 'Boot Hill', sub: 'The graveyard and church at sunrise', time: 'Sunrise',
    boss: 'The Pale Rider', bossLine: 'He rides a horse of bone. Three phases stand between you and sunrise.',
    music: { root: 53, tempo: 126, scale: [0, 2, 3, 5, 7, 8, 11] },
    showdowns: [
      { type: 'wanted', goal: 12, color: 'mixed', spawn: 0.6, stay: 1.6, fly: 0.15, tip: 'The poster changes. So does your target.' },
      { type: 'dynamite', goal: 18, maxLand: 2, rate: 0.8, outlaws: true },
      { type: 'trick', goal: 24, cans: 4 },
      { type: 'escort', goal: 6, folk: 8 },
      { type: 'clean', goal: 20, spawn: 0.55, stay: 1.45, folk: 0.16, fly: 0.2, peek: 0.3 },
      { type: 'quickdraw', goal: 6, duels: 7, window: 0.75, pair: 0.5 },
      { type: 'lastsix', goal: 6, stay: 1.5, peek: 0.5, fly: 0.3 },
      { type: 'boss', boss: 'rider', time: 70 },
    ],
  },
];

export const WEAPONS = {
  revolver: { name: 'Revolver', shots: 6, reload: 0.4, radius: 0, clean: 1, spread: false, desc: 'Six shots, fast spin' },
  rifle:    { name: 'Lever Rifle', shots: 9, reload: 0.9, radius: -7, clean: 2, spread: false, desc: '9 shots, tight aim, clean shots pay double' },
  scatter:  { name: 'Scattergun', shots: 2, reload: 0.8, radius: 26, clean: 1, spread: true, desc: '2 shells, wide blast hits everything near' },
};

export const UPGRADES = [
  { id: 'sights', name: 'Filed Sights', desc: 'Hit radius +4 px per level', costs: [6, 12, 20] },
  { id: 'hands', name: 'Quick Hands', desc: 'Reload 0.4 s, then 0.3 s, then 0.2 s', costs: [10, 18] },
  { id: 'steady', name: 'Steady Hand', desc: 'Slow-time 2 s, then 3 s, then 4 s', costs: [10, 18] },
  { id: 'dual', name: 'Second Revolver', desc: 'Dual pistols: 12 shots before reloading', costs: [30] },
  { id: 'duster', name: 'Leather Duster', desc: 'Start each bounty with 4 hats', costs: [25] },
];

export const COSMETICS = {
  grip: [
    { id: 'bone', name: 'Bone', color: '#E9DFC6', req: null },
    { id: 'pearl', name: 'Pearl', color: '#F4F1F8', req: { clear: 0 }, hint: 'Clear Main Street' },
    { id: 'silver', name: 'Engraved Silver', color: '#C9CED6', req: { legend: 1 }, hint: 'Earn a Legend rank' },
    { id: 'snake', name: 'Rattlesnake Skin', color: '#8E7A3C', req: { clear: 3 }, hint: 'Beat Old Rattler' },
  ],
  trail: [
    { id: 'none', name: 'Plain', req: null },
    { id: 'sparks', name: 'Sparks', req: { stars: 40 }, hint: 'Earn 40 stars' },
    { id: 'gold', name: 'Gold Dust', req: { combo4: 1 }, hint: 'Reach a x4 combo' },
    { id: 'ghost', name: 'Ghost Smoke', req: { clear: 4 }, hint: 'Beat the Pale Rider' },
  ],
  outfit: [
    { id: 'trail', name: 'Trail Coat', coat: '#6B4A2E', req: null },
    { id: 'poncho', name: 'Poncho', coat: '#9A4A2A', req: { clear: 1 }, hint: 'Clear the Rail Yard' },
    { id: 'black', name: 'Black Duster', coat: '#262021', req: { clear: 2 }, hint: 'Clear Buzzard Canyon' },
    { id: 'vest', name: "Sheriff's Vest", coat: '#4A3B2A', req: { clear: 4 }, hint: 'Clear Boot Hill' },
  ],
};

export const RANKS = [
  { name: 'Greenhorn', min: 0 },
  { name: 'Deputy', min: 12 },
  { name: 'Marshal', min: 18 },
  { name: 'Legend', min: 22 },
];

export function rankFor(stars) {
  let r = RANKS[0];
  for (const k of RANKS) if (stars >= k.min) r = k;
  return r;
}

export const SCORE = {
  hit: 100, clean: 50, hat: 75, fast: 50, bad: -300, weak: 500, perSecond: 20,
};

export function comboMult(c) {
  return c >= 20 ? 4 : c >= 10 ? 3 : c >= 5 ? 2 : 1;
}

// Seeded random for the Daily Bounty.
export function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return (s % 100000) / 100000; };
}

export function dailySeed(d = new Date()) {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

export function dailyShowdowns(seed) {
  const r = seeded(seed * 7919);
  const pool = [];
  BOUNTIES.forEach((b, bi) => b.showdowns.forEach((s, si) => { if (s.type !== 'boss' && bi >= 1) pool.push({ bi, si }); }));
  const out = [];
  while (out.length < 5) {
    const p = pool[Math.floor(r() * pool.length)];
    if (!out.find(o => o.bi === p.bi && o.si === p.si) && !out.find(o => BOUNTIES[o.bi].showdowns[o.si].type === BOUNTIES[p.bi].showdowns[p.si].type)) out.push(p);
  }
  return out;
}

export function goalText(s) {
  switch (s.type) {
    case 'clean': return `Drop ${s.goal} outlaws`;
    case 'wanted': return s.color === 'mixed' ? `Drop ${s.goal} wanted outlaws` : `Drop ${s.goal} in ${BANDANAS[s.color].name} bandanas`;
    case 'bottles': return 'Break bottles 1 to 10 in order';
    case 'escort': return `Get ${s.goal} of ${s.folk} townsfolk to safety`;
    case 'quickdraw': return `Win ${s.goal} of ${s.duels} duels`;
    case 'lastsix': return 'Six bullets. Six outlaws.';
    case 'trick': return `Keep the cans up: ${s.goal} hits`;
    case 'dynamite': return `Shoot ${s.goal} sticks. ${s.maxLand + 1} landings ends it`;
    case 'lantern': return `Drop ${s.goal} outlaws in the dark`;
    case 'boss': return 'Put the boss in the ground';
    default: return '';
  }
}

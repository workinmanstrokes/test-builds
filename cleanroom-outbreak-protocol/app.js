(function () {

  'use strict';

// Clean-room deterministic Survivor bullet-heaven engine (zero DOM dependencies)

const CHAPTER_DURATION_SEC = 360;
const BOSS_SCHEDULE_SEC = [120, 240, 360];
const HORDE_RUSH_SCHEDULE_SEC = [40, 95, 175, 295];
const MAX_ENEMIES = 420;
const MAX_GROUND_GEMS = 260;
const SPATIAL_CELL_SIZE = 1.25;
const MAX_FX_EVENTS_PER_STEP = 48;

// Reusable spatial hash grid buffers to eliminate O(n^2) loops and per-tick GC churn
const _gridBuckets = new Map();
const _gridActiveCells = [];
const _gridPool = [];

function gridKey(cx, cy) {
  return (cx + 4096) * 8192 + (cy + 4096);
}

function clearEnemyGrid() {
  for (let i = 0; i < _gridActiveCells.length; i++) {
    const arr = _gridActiveCells[i];
    arr.length = 0;
    _gridPool.push(arr);
  }
  _gridActiveCells.length = 0;
  _gridBuckets.clear();
}

function buildEnemyGrid(enemies) {
  clearEnemyGrid();
  const inv = 1 / SPATIAL_CELL_SIZE;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.hp <= 0) continue;
    const cx = Math.floor(e.x * inv);
    const cy = Math.floor(e.y * inv);
    const key = gridKey(cx, cy);
    let bucket = _gridBuckets.get(key);
    if (!bucket) {
      bucket = _gridPool.length > 0 ? _gridPool.pop() : [];
      _gridBuckets.set(key, bucket);
      _gridActiveCells.push(bucket);
    }
    bucket.push(e);
  }
}

function forEachEnemyInRadius(x, y, radius, fn) {
  const inv = 1 / SPATIAL_CELL_SIZE;
  const minCx = Math.floor((x - radius) * inv);
  const maxCx = Math.floor((x + radius) * inv);
  const minCy = Math.floor((y - radius) * inv);
  const maxCy = Math.floor((y + radius) * inv);
  for (let cx = minCx; cx <= maxCx; cx++) {
    const rowOff = (cx + 4096) * 8192;
    for (let cy = minCy; cy <= maxCy; cy++) {
      const bucket = _gridBuckets.get(rowOff + cy + 4096);
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        fn(bucket[i]);
      }
    }
  }
}


const PRIMARY_WEAPONS = {
  shotgun: {
    id: 'shotgun',
    name: 'Combat Shotgun',
    shortName: 'Shotgun',
    archetype: 'Cone + Knockback',
    evoId: 'gatling',
    evoName: 'Vulcan Minigun',
    evoPassiveId: 'hi_power_bullet',
    evoPassiveName: 'Hi-Power Rounds',
    baseDamage: 24,
    cooldown: 1.05,
    desc: 'Fires heavy buckshot cones along your facing heading with strong knockback. EVO: nonstop Vulcan tracer stream.'
  },
  revolver: {
    id: 'revolver',
    name: 'Heavy Revolver',
    shortName: 'Revolver',
    archetype: '6-Shot Reload',
    evoId: 'reaper',
    evoName: 'Dual Reaper',
    evoPassiveId: 'hi_power_bullet',
    evoPassiveName: 'Hi-Power Rounds',
    baseDamage: 62,
    cooldown: 0.42,
    desc: 'Precision 6-round cylinder firing high-impact slugs along facing direction, then fast reload. EVO: explosive dual barrels.'
  },
  kunai: {
    id: 'kunai',
    name: 'Shadow Kunai',
    shortName: 'Kunai',
    archetype: 'Auto-Aim Homing',
    evoId: 'shuriken',
    evoName: 'Spirit Shuriken',
    evoPassiveId: 'kineti_scroll',
    evoPassiveName: 'Tactical Scroll',
    baseDamage: 30,
    cooldown: 0.68,
    desc: 'Auto-targets nearest enemy independent of movement facing. EVO: continuous piercing shuriken barrage.'
  },
  void_gun: {
    id: 'void_gun',
    name: 'Singularity Rifle',
    shortName: 'Void Rifle',
    archetype: 'Gravity Vortex',
    evoId: 'gloom_nova',
    evoName: 'Gloom Nova',
    evoPassiveId: 'exo_bracer',
    evoPassiveName: 'Exo-Bracer',
    baseDamage: 36,
    cooldown: 1.65,
    desc: 'Launches gravity black holes that pull swarms inward and crush them. EVO: deploys protective energy domes.'
  }
};

const ACTIVE_SKILLS = {
  drone_a: {
    id: 'drone_a',
    name: 'Type-A Striker Pod',
    evoId: 'destroyer',
    evoName: 'Destroyer',
    evoPassiveId: 'drone_b',
    evoHint: 'Type-B Cover Pod',
    baseDamage: 22,
    cooldown: 1.4,
    desc: 'Autonomous white-amber pod launching arcing micro-missiles. Fuses with Type-B Pod into Destroyer, freeing 1 slot.'
  },
  drone_b: {
    id: 'drone_b',
    name: 'Type-B Cover Pod',
    evoId: 'destroyer',
    evoName: 'Destroyer',
    evoPassiveId: 'drone_a',
    evoHint: 'Type-A Striker Pod',
    baseDamage: 22,
    cooldown: 1.4,
    desc: 'Autonomous cyan-black pod firing rapid seeker rockets. Fuses with Type-A Pod into Destroyer, freeing 1 slot.'
  },
  guardian: {
    id: 'guardian',
    name: 'Kinetic Spinners',
    evoId: 'defender',
    evoName: 'Sentinel Defender',
    evoPassiveId: 'exo_bracer',
    evoHint: 'Exo-Bracer',
    baseDamage: 26,
    cooldown: 4.0,
    desc: 'Spinning armored blades orbit you, knocking back hordes and slicing enemy bullets.'
  },
  soccer_ball: {
    id: 'soccer_ball',
    name: 'Ricochet Sphere',
    evoId: 'quantum_ball',
    evoName: 'Quantum Core',
    evoPassiveId: 'sports_boots',
    evoHint: 'Kinetic Boots',
    baseDamage: 34,
    cooldown: 2.3,
    desc: 'High-velocity kinetic spheres ricochet repeatedly off screen boundaries.'
  },
  lightning: {
    id: 'lightning',
    name: 'Arc Emitter',
    evoId: 'supercell',
    evoName: 'Supercell Storm',
    evoPassiveId: 'energy_cube',
    evoHint: 'Energy Cube',
    baseDamage: 52,
    cooldown: 2.1,
    desc: 'Calls vertical sky-lightning bolts down onto priority elites and dense packs.'
  },
  rpg: {
    id: 'rpg',
    name: 'Heavy Bazooka',
    evoId: 'sharkmaw',
    evoName: 'Hellfire Salvo',
    evoPassiveId: 'he_fuel',
    evoHint: 'HE Fuel',
    baseDamage: 68,
    cooldown: 2.7,
    desc: 'Fires bunker-buster rockets that detonate in wide shrapnel shockwaves.'
  },
  molotov: {
    id: 'molotov',
    name: 'Thermite Flask',
    evoId: 'fuel_barrel',
    evoName: 'Inferno Barrel',
    evoPassiveId: 'oil_bond',
    evoHint: 'Fuel Bond',
    baseDamage: 18,
    cooldown: 2.5,
    desc: 'Hurls incendiary flasks that leave scorching napalm pools over enemy approach lanes.'
  }
};

const PASSIVE_SUPPLIES = {
  hi_power_bullet: {
    id: 'hi_power_bullet',
    name: 'Hi-Power Rounds',
    statDesc: '+12% All Attack Damage per rank',
    evoFor: 'Shotgun, Revolver'
  },
  energy_cube: {
    id: 'energy_cube',
    name: 'Energy Cube',
    statDesc: '-8% Skill Cooldown & Reload time per rank',
    evoFor: 'Arc Emitter'
  },
  he_fuel: {
    id: 'he_fuel',
    name: 'HE Fuel',
    statDesc: '+10% Attack Radius & Range per rank',
    evoFor: 'Heavy Bazooka'
  },
  exo_bracer: {
    id: 'exo_bracer',
    name: 'Exo-Bracer',
    statDesc: '+12% Skill Effect Duration per rank',
    evoFor: 'Singularity Rifle, Spinners'
  },
  sports_boots: {
    id: 'sports_boots',
    name: 'Kinetic Boots',
    statDesc: '+8% Move Speed per rank',
    evoFor: 'Ricochet Sphere'
  },
  kineti_scroll: {
    id: 'kineti_scroll',
    name: 'Tactical Scroll',
    statDesc: '+10% Biofuel XP Gain & Proj Speed per rank',
    evoFor: 'Shadow Kunai'
  },
  oil_bond: {
    id: 'oil_bond',
    name: 'Fuel Bond',
    statDesc: '+12% Gold Gain & +6% Damage per rank',
    evoFor: 'Thermite Flask'
  }
};

const ARMORY_UPGRADES = {
  atk: { id: 'atk', name: 'Ballistic Core', maxRank: 10, baseCost: 120, costStep: 90, bonusDesc: '+10% Base ATK per rank' },
  hp: { id: 'hp', name: 'Kevlar Plating', maxRank: 10, baseCost: 100, costStep: 80, bonusDesc: '+18% Max HP per rank' },
  speed: { id: 'speed', name: 'Servo Striders', maxRank: 8, baseCost: 140, costStep: 110, bonusDesc: '+6% Move Speed per rank' },
  magnet: { id: 'magnet', name: 'Biofuel Coil', maxRank: 8, baseCost: 110, costStep: 85, bonusDesc: '+20% Pickup Magnet per rank' }
};

const CHAPTER_TITLES = [
  'District 9 Lockdown',
  'Metro Rail Yard',
  'Harbor Oil Terminal',
  'Downtown Spire Grid'
];

function survClamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function survDist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function createSurvivorRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function survNextId(state, prefix) {
  state._seq = (state._seq || 100) + 1;
  return `${prefix}-${state._seq}`;
}

const TALENT_UPGRADES = {
  vitality: { id: 'vitality', name: 'Iron Vitality', maxRank: 5, baseCost: 150, costStep: 120, bonusDesc: '+12% Max HP per rank' },
  greed: { id: 'greed', name: 'Scavenger Instinct', maxRank: 5, baseCost: 180, costStep: 140, bonusDesc: '+15% Gold Gain per rank' },
  crit: { id: 'crit', name: 'Precision Optics', maxRank: 5, baseCost: 200, costStep: 160, bonusDesc: '+4% Crit Chance per rank' },
  magnetism: { id: 'magnetism', name: 'Vacuum Core', maxRank: 5, baseCost: 160, costStep: 130, bonusDesc: '+15% XP Magnet per rank' }
};

function createInitialSurvivorMeta() {
  return {
    gold: 400,
    blueprints: 5,
    selectedWeaponId: 'shotgun',
    highestChapterUnlocked: 1,
    armoryRanks: { atk: 0, hp: 0, speed: 0, magnet: 0 },
    talentRanks: { vitality: 0, greed: 0, crit: 0, magnetism: 0 },
    victories: 0,
    runsPlayed: 0,
    totalKills: 0,
    bestSurvivalSec: 0
  };
}

function selectPrimaryWeapon(meta, weaponId) {
  if (!PRIMARY_WEAPONS[weaponId]) {
    return { ok: false, reason: 'Unknown primary weapon', meta };
  }
  return {
    ok: true,
    meta: { ...meta, selectedWeaponId: weaponId }
  };
}

function purchaseArmoryUpgrade(meta, key) {
  const spec = ARMORY_UPGRADES[key];
  if (!spec) {
    return { ok: false, reason: 'Unknown armory upgrade', meta };
  }
  const rank = meta.armoryRanks?.[key] || 0;
  if (rank >= spec.maxRank) {
    return { ok: false, reason: 'Already at max rank', meta };
  }
  const cost = spec.baseCost + rank * spec.costStep;
  const bpCost = Math.floor(rank / 2);
  if ((meta.gold || 0) < cost) {
    return { ok: false, reason: `Need ${cost} Gold`, meta };
  }
  if ((meta.blueprints || 0) < bpCost) {
    return { ok: false, reason: `Need ${bpCost} Blueprints`, meta };
  }
  return {
    ok: true,
    meta: {
      ...meta,
      gold: meta.gold - cost,
      blueprints: meta.blueprints - bpCost,
      armoryRanks: { ...meta.armoryRanks, [key]: rank + 1 }
    }
  };
}

function purchaseTalentRank(meta, key) {
  const spec = TALENT_UPGRADES[key];
  if (!spec) {
    return { ok: false, reason: 'Unknown talent upgrade', meta };
  }
  const talentRanks = meta.talentRanks || {};
  const rank = talentRanks[key] || 0;
  if (rank >= spec.maxRank) {
    return { ok: false, reason: 'Already at max rank', meta };
  }
  const cost = spec.baseCost + rank * spec.costStep;
  if ((meta.gold || 0) < cost) {
    return { ok: false, reason: `Need ${cost} Gold`, meta };
  }
  return {
    ok: true,
    meta: {
      ...meta,
      gold: meta.gold - cost,
      talentRanks: { ...talentRanks, [key]: rank + 1 }
    }
  };
}

function rollLuckyChestCount(rng = Math.random) {
  const r = rng();
  if (r >= 0.92) return 5;
  if (r >= 0.65) return 3;
  return 1;
}

function recordRunSummary(meta, runState) {
  const won = runState?.runStatus === 'victory';
  const ch = Math.max(1, Number(runState?.chapter) || 1);
  const survSec = Math.round(runState?.chapterTime || 0);
  const kills = Math.max(0, Math.round(runState?.kills || 0));
  const goldEarned = Math.max(0, Math.round(runState?.goldEarned || 0)) + (won ? 280 * ch : 40);
  const bpEarned = Math.max(0, Math.round(runState?.blueprintsEarned || 0)) + (won ? 3 + ch : 1);

  return {
    ...meta,
    gold: (meta.gold || 0) + goldEarned,
    blueprints: (meta.blueprints || 0) + bpEarned,
    victories: (meta.victories || 0) + (won ? 1 : 0),
    runsPlayed: (meta.runsPlayed || 0) + 1,
    totalKills: (meta.totalKills || 0) + kills,
    bestSurvivalSec: Math.max(meta.bestSurvivalSec || 0, survSec),
    highestChapterUnlocked: won
      ? Math.max(meta.highestChapterUnlocked || 1, Math.min(CHAPTER_TITLES.length, ch + 1))
      : (meta.highestChapterUnlocked || 1)
  };
}

function recalcPlayerMultipliers(state) {
  const ranks = state.armoryRanks || { atk: 0, hp: 0, speed: 0, magnet: 0 };
  const tr = state.talentRanks || { vitality: 0, greed: 0, crit: 0, magnetism: 0 };
  const ps = state.passiveSupplies || {};
  const rBullet = ps.hi_power_bullet?.stars || 0;
  const rCube = ps.energy_cube?.stars || 0;
  const rFuel = ps.he_fuel?.stars || 0;
  const rBracer = ps.exo_bracer?.stars || 0;
  const rBoots = ps.sports_boots?.stars || 0;
  const rScroll = ps.kineti_scroll?.stars || 0;
  const rOil = ps.oil_bond?.stars || 0;

  const p = state.player;
  const prevMaxHp = p.maxHp || 240;
  p.maxHp = Math.round(240 * (1 + (ranks.hp || 0) * 0.18 + (tr.vitality || 0) * 0.12));
  if (p.maxHp > prevMaxHp) {
    p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - prevMaxHp));
  }
  p.atkMult = Number(((1 + (ranks.atk || 0) * 0.10) * (1 + rBullet * 0.12 + rOil * 0.06)).toFixed(3));
  p.cdMult = Number(Math.max(0.45, 1 - rCube * 0.08).toFixed(3));
  p.areaMult = Number((1 + rFuel * 0.10).toFixed(3));
  p.durMult = Number((1 + rBracer * 0.12).toFixed(3));
  p.baseSpeed = Number((4.8 * (1 + (ranks.speed || 0) * 0.06) * (1 + rBoots * 0.08)).toFixed(3));
  p.projSpeedMult = Number((1 + rScroll * 0.10).toFixed(3));
  p.xpMult = Number((1 + rScroll * 0.10).toFixed(3));
  p.goldMult = Number((1 + rOil * 0.12 + (tr.greed || 0) * 0.15).toFixed(3));
  p.critChance = Number(((tr.crit || 0) * 0.04).toFixed(3));
  p.magnetRadius = Number((2.4 * (1 + (ranks.magnet || 0) * 0.20 + (tr.magnetism || 0) * 0.15)).toFixed(3));
}

function createSurvivorRunState({ meta = createInitialSurvivorMeta(), chapter = 1, seed = 101 } = {}) {
  const safeWeapon = PRIMARY_WEAPONS[meta?.selectedWeaponId] ? meta.selectedWeaponId : 'shotgun';
  const wSpec = PRIMARY_WEAPONS[safeWeapon];
  const ch = survClamp(Math.round(Number(chapter) || 1), 1, CHAPTER_TITLES.length);
  const rng = createSurvivorRng(seed + ch * 97);

  const state = {
    _seq: 100,
    _rng: rng,
    seed,
    chapter: ch,
    chapterTitle: CHAPTER_TITLES[ch - 1] || `Sector ${ch}`,
    chapterTime: 0,
    realTime: 0,
    runStatus: 'playing',
    armoryRanks: { ...(meta?.armoryRanks || { atk: 0, hp: 0, speed: 0, magnet: 0 }) },
    talentRanks: { vitality: 0, greed: 0, crit: 0, magnetism: 0, ...(meta?.talentRanks || {}) },
    kills: 0,
    goldEarned: 0,
    blueprintsEarned: 0,
    nextBossIndex: 0,
    nextHordeRushIndex: 0,
    defeatedBosses: [],
    comboCount: 0,
    comboTimer: 0,
    bestCombo: 0,
    overdriveTimer: 0,
    overdriveThresholdNext: 50,
    _fxEventCount: 0,
    spawnTimer: 0.25,
    eliteTimer: 28,
    crateTimer: 9,
    player: {
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      facingX: 1,
      facingY: 0,
      radius: 0.48,
      hp: 260,
      maxHp: 260,
      baseSpeed: 4.8,
      atkMult: 1,
      cdMult: 1,
      areaMult: 1,
      durMult: 1,
      projSpeedMult: 1,
      xpMult: 1,
      goldMult: 1,
      critChance: 0,
      magnetRadius: 2.4,
      level: 1,
      xp: 0,
      xpToNext: 15,
      hitInvuln: 0,
      primaryWeaponId: safeWeapon,
      clipAmmo: 6,
      maxClip: 6,
      reloadTimer: 0,
      reloadDuration: 1.35,
      shieldDome: false,
      orbiterAngle: 0
    },
    activeSkills: {
      [safeWeapon]: {
        id: safeWeapon,
        name: wSpec.name,
        stars: 1,
        isEvo: false,
        isPrimary: true,
        evoId: wSpec.evoId,
        evoName: wSpec.evoName,
        evoPassiveId: wSpec.evoPassiveId,
        timer: 0.15
      }
    },
    passiveSupplies: {},
    enemies: [],
    boss: null,
    bossCage: null,
    projectiles: [],
    enemyProjectiles: [],
    zones: [],
    orbiters: [],
    pickups: [],
    crates: [],
    damageDealt: { [safeWeapon]: 0 },
    pendingDraft: null,
    pendingChest: null,
    events: []
  };

  recalcPlayerMultipliers(state);
  state.player.hp = state.player.maxHp;

  // Seed initial crates & lively opening encirclement so second 1 already feels like a horde survivor
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2 + 0.4;
    state.crates.push({
      id: survNextId(state, 'crt'),
      x: Math.cos(ang) * 8.2,
      y: Math.sin(ang) * 8.2,
      hp: 35,
      maxHp: 35
    });
  }
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.18;
    const dist = 7.4 + (i % 3) * 1.4;
    const kind = i % 5 === 0 ? 'runner' : 'walker';
    state.enemies.push(makeEnemy(state, kind, Math.cos(ang) * dist, Math.sin(ang) * dist));
  }

  return state;
}

function makeEnemy(state, kind, x, y, waveScale = 1) {
  const chScale = 1 + (state.chapter - 1) * 0.45;
  const scale = chScale * waveScale;
  if (kind === 'runner') {
    return {
      id: survNextId(state, 'rn'),
      kind: 'runner',
      x,
      y,
      prevX: x,
      prevY: y,
      vx: 0,
      vy: 0,
      kbVx: 0,
      kbVy: 0,
      radius: 0.36,
      hp: Math.round(24 * scale),
      maxHp: Math.round(24 * scale),
      speed: 2.95 + Math.min(1.0, state.chapterTime / 260),
      damage: Math.round(9 * chScale),
      hitFlash: 0
    };
  }
  if (kind === 'spitter') {
    return {
      id: survNextId(state, 'sp'),
      kind: 'spitter',
      x,
      y,
      prevX: x,
      prevY: y,
      vx: 0,
      vy: 0,
      kbVx: 0,
      kbVy: 0,
      radius: 0.44,
      hp: Math.round(46 * scale),
      maxHp: Math.round(46 * scale),
      speed: 2.35,
      damage: Math.round(14 * chScale),
      hitFlash: 0,
      shootTimer: 2.2
    };
  }
  if (kind === 'elite') {
    return {
      id: survNextId(state, 'el'),
      kind: 'elite',
      name: 'Armored Ravager',
      x,
      y,
      prevX: x,
      prevY: y,
      vx: 0,
      vy: 0,
      kbVx: 0,
      kbVy: 0,
      radius: 0.68,
      hp: Math.round(280 * scale),
      maxHp: Math.round(280 * scale),
      speed: 2.25,
      damage: Math.round(22 * chScale),
      hitFlash: 0
    };
  }
  return {
    id: survNextId(state, 'wk'),
    kind: 'walker',
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    kbVx: 0,
    kbVy: 0,
    radius: 0.44,
    hp: Math.round(36 * scale),
    maxHp: Math.round(36 * scale),
    speed: 1.95 + Math.min(0.95, state.chapterTime / 300),
    damage: Math.round(10 * chScale),
    hitFlash: 0
  };
}

function makeBoss(state, idx) {
  const chScale = 1 + (state.chapter - 1) * 0.5;
  const defs = [
    { name: 'Ironclad Juggernaut', hp: 1650, speed: 2.5, damage: 28, pattern: 'charge' },
    { name: 'Plague Broodmother', hp: 2900, speed: 2.65, damage: 34, pattern: 'barrage' },
    { name: 'Omega Mech-Titan', hp: 4600, speed: 2.75, damage: 42, pattern: 'hybrid' }
  ];
  const d = defs[survClamp(idx, 0, defs.length - 1)];
  const bx = state.player.x;
  const by = state.player.y - 6.8;
  return {
    id: survNextId(state, 'boss'),
    kind: 'boss',
    name: d.name,
    pattern: d.pattern,
    x: bx,
    y: by,
    prevX: bx,
    prevY: by,
    vx: 0,
    vy: 0,
    kbVx: 0,
    kbVy: 0,
    radius: 0.96,
    hp: Math.round(d.hp * chScale),
    maxHp: Math.round(d.hp * chScale),
    speed: d.speed,
    damage: Math.round(d.damage * chScale),
    hitFlash: 0,
    actionTimer: 2.4,
    telegraph: null,
    dashVx: 0,
    dashVy: 0,
    dashTimer: 0
  };
}

function getQualifiedEvoOptions(state) {
  const evos = [];
  for (const [id, sk] of Object.entries(state.activeSkills)) {
    if (sk.isEvo || sk.stars < 5) continue;
    if (id === 'drone_a' || id === 'drone_b') continue;
    const spec = sk.isPrimary ? PRIMARY_WEAPONS[id] : ACTIVE_SKILLS[id];
    if (!spec) continue;
    const needPassive = spec.evoPassiveId;
    if ((state.passiveSupplies[needPassive]?.stars || 0) >= 1) {
      evos.push({
        id,
        slotType: 'evo',
        name: spec.evoName,
        desc: `EVO Breakthrough! Upgrades ${spec.name} into ${spec.evoName}.`,
        stars: 6,
        maxStars: 6,
        isEvo: true,
        evoHint: PASSIVE_SUPPLIES[needPassive]?.name || ''
      });
    }
  }
  const da = state.activeSkills.drone_a;
  const db = state.activeSkills.drone_b;
  if (da && db && !da.isEvo && !db.isEvo && da.stars >= 5 && db.stars >= 5) {
    evos.push({
      id: 'destroyer',
      slotType: 'evo',
      name: 'Destroyer',
      desc: 'Fuses Type-A & Type-B Pods into Destroyer, freeing 1 active weapon slot!',
      stars: 6,
      maxStars: 6,
      isEvo: true,
      consumesSkills: ['drone_a', 'drone_b'],
      evoHint: 'Fuses Pod A + Pod B'
    });
  }
  return evos;
}

function buildDraftOptions(state) {
  const pool = [];
  const evos = getQualifiedEvoOptions(state);
  const activeCount = Object.keys(state.activeSkills).length;
  const passiveCount = Object.keys(state.passiveSupplies).length;

  for (const [id, sk] of Object.entries(state.activeSkills)) {
    if (!sk.isEvo && sk.stars < 5) {
      const spec = sk.isPrimary ? PRIMARY_WEAPONS[id] : ACTIVE_SKILLS[id];
      pool.push({
        id,
        slotType: 'active',
        name: spec.name,
        desc: `Star ${sk.stars + 1}: +25% output & multi-shot scaling.`,
        stars: sk.stars + 1,
        maxStars: 5,
        isEvo: false,
        evoHint: spec.evoHint || spec.evoPassiveName || ''
      });
    }
  }

  if (activeCount < 6) {
    for (const [id, spec] of Object.entries(ACTIVE_SKILLS)) {
      if (state.activeSkills[id]) continue;
      if ((id === 'drone_a' || id === 'drone_b') && state.activeSkills.destroyer) continue;
      pool.push({
        id,
        slotType: 'active',
        name: spec.name,
        desc: spec.desc,
        stars: 1,
        maxStars: 5,
        isEvo: false,
        evoHint: spec.evoHint
      });
    }
  }

  for (const [id, sup] of Object.entries(state.passiveSupplies)) {
    if (sup.stars < 5) {
      const spec = PASSIVE_SUPPLIES[id];
      pool.push({
        id,
        slotType: 'passive',
        name: spec.name,
        desc: spec.statDesc,
        stars: sup.stars + 1,
        maxStars: 5,
        isEvo: false,
        evoHint: spec.evoFor
      });
    }
  }

  if (passiveCount < 6) {
    for (const [id, spec] of Object.entries(PASSIVE_SUPPLIES)) {
      if (state.passiveSupplies[id]) continue;
      pool.push({
        id,
        slotType: 'passive',
        name: spec.name,
        desc: spec.statDesc,
        stars: 1,
        maxStars: 5,
        isEvo: false,
        evoHint: spec.evoFor
      });
    }
  }

  // Shuffle remaining candidates deterministically
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(state._rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const picked = [];
  for (const e of evos) {
    if (picked.length < 3) picked.push(e);
  }
  for (const item of shuffled) {
    if (picked.length >= 3) break;
    if (!picked.some((p) => p.id === item.id && p.slotType === item.slotType)) {
      picked.push(item);
    }
  }
  while (picked.length < 3) {
    if (!picked.some((p) => p.id === 'bonus_heal')) {
      picked.push({
        id: 'bonus_heal',
        slotType: 'bonus',
        name: 'Emergency Medkit',
        desc: 'Restore 40% Max HP immediately.',
        stars: 1,
        maxStars: 1,
        isEvo: false
      });
    } else {
      picked.push({
        id: 'bonus_gold',
        slotType: 'bonus',
        name: 'Supply Cache (+120 Gold)',
        desc: 'Receive +120 Gold for Armory upgrades.',
        stars: 1,
        maxStars: 1,
        isEvo: false
      });
    }
  }
  return picked;
}

function applyUpgradeOption(state, option) {
  if (!option) return;
  if (option.slotType === 'evo') {
    if (option.id === 'destroyer') {
      delete state.activeSkills.drone_a;
      delete state.activeSkills.drone_b;
      state.activeSkills.destroyer = {
        id: 'destroyer',
        name: 'Destroyer',
        stars: 6,
        isEvo: true,
        isPrimary: false,
        timer: 0.1
      };
      state.damageDealt.destroyer = state.damageDealt.destroyer || 0;
    } else if (state.activeSkills[option.id]) {
      const sk = state.activeSkills[option.id];
      sk.stars = 6;
      sk.isEvo = true;
      sk.name = option.name;
      sk.timer = Math.min(sk.timer || 0, 0.1);
    }
    state.events.push({ type: 'evoUnlocked', name: option.name });
  } else if (option.slotType === 'active') {
    const existing = state.activeSkills[option.id];
    if (existing) {
      existing.stars = Math.min(5, existing.stars + 1);
    } else if (Object.keys(state.activeSkills).length < 6) {
      const spec = ACTIVE_SKILLS[option.id];
      if (spec) {
        state.activeSkills[option.id] = {
          id: option.id,
          name: spec.name,
          stars: 1,
          isEvo: false,
          isPrimary: false,
          evoId: spec.evoId,
          evoName: spec.evoName,
          evoPassiveId: spec.evoPassiveId,
          timer: 0.25
        };
        state.damageDealt[option.id] = state.damageDealt[option.id] || 0;
      }
    }
  } else if (option.slotType === 'passive') {
    const existing = state.passiveSupplies[option.id];
    if (existing) {
      existing.stars = Math.min(5, existing.stars + 1);
    } else if (Object.keys(state.passiveSupplies).length < 6) {
      const spec = PASSIVE_SUPPLIES[option.id];
      if (spec) {
        state.passiveSupplies[option.id] = { id: option.id, name: spec.name, stars: 1 };
      }
    }
  } else if (option.id === 'bonus_heal') {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + Math.round(state.player.maxHp * 0.4));
  } else if (option.id === 'bonus_gold') {
    state.goldEarned += 120;
  }
  recalcPlayerMultipliers(state);
}

function chooseDraftOption(state, optionId) {
  if (!state.pendingDraft) {
    return { ok: false, reason: 'No active draft' };
  }
  const opt = state.pendingDraft.options.find((o) => o.id === optionId) || state.pendingDraft.options[0];
  applyUpgradeOption(state, opt);
  state.pendingDraft = null;
  return { ok: true, chosen: opt };
}

function buildChestDrop(state) {
  const rolls = rollLuckyChestCount(state._rng);
  const rewards = [];
  for (let i = 0; i < rolls; i++) {
    const evos = getQualifiedEvoOptions(state).filter(
      (e) => !rewards.some((rw) => rw.id === e.id)
    );
    if (evos.length > 0) {
      rewards.push(evos[0]);
      applyUpgradeOption(state, evos[0]);
      continue;
    }
    const ownedPool = [];
    for (const [id, sk] of Object.entries(state.activeSkills)) {
      if (!sk.isEvo && sk.stars < 5) {
        const spec = sk.isPrimary ? PRIMARY_WEAPONS[id] : ACTIVE_SKILLS[id];
        ownedPool.push({
          id,
          slotType: 'active',
          name: spec.name,
          desc: `Star ${sk.stars + 1}`,
          stars: sk.stars + 1,
          maxStars: 5,
          isEvo: false
        });
      }
    }
    for (const [id, sup] of Object.entries(state.passiveSupplies)) {
      if (sup.stars < 5) {
        const spec = PASSIVE_SUPPLIES[id];
        ownedPool.push({
          id,
          slotType: 'passive',
          name: spec.name,
          desc: `Star ${sup.stars + 1}`,
          stars: sup.stars + 1,
          maxStars: 5,
          isEvo: false
        });
      }
    }
    if (ownedPool.length > 0) {
      const pick = ownedPool[Math.floor(state._rng() * ownedPool.length)];
      rewards.push(pick);
      applyUpgradeOption(state, pick);
    } else {
      const bonus = {
        id: 'bonus_gold',
        slotType: 'bonus',
        name: 'Gold Reserve (+150)',
        desc: '+150 Gold',
        stars: 1,
        maxStars: 1,
        isEvo: false
      };
      rewards.push(bonus);
      state.goldEarned += 150;
    }
  }
  return { rolls, rewards };
}

function claimSupplyChest(state) {
  if (!state.pendingChest) {
    return { ok: false, reason: 'No active supply chest' };
  }
  const chest = state.pendingChest;
  state.pendingChest = null;
  return { ok: true, chest };
}

function findNearestEnemy(state, maxDist = 18) {
  let best = null;
  let bestD = maxDist;
  for (const e of state.enemies) {
    const d = survDist(state.player.x, state.player.y, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

function pushFxEvent(state, ev) {
  if ((state._fxEventCount || 0) >= MAX_FX_EVENTS_PER_STEP) return;
  state._fxEventCount = (state._fxEventCount || 0) + 1;
  state.events.push(ev);
}

function damageEnemy(state, e, dmg, skillId, kbX = 0, kbY = 0) {
  if (!e || e.hp <= 0) return;
  const critRoll = (state.player?.critChance || 0) > 0 && state._rng() < state.player.critChance;
  const amount = Math.max(1, Math.round(critRoll ? dmg * 1.65 : dmg));
  e.hp -= amount;
  e.hitFlash = 0.11;
  state.damageDealt[skillId] = (state.damageDealt[skillId] || 0) + amount;
  if (e.kind !== 'boss') {
    e.kbVx += kbX;
    e.kbVy += kbY;
  } else {
    e.kbVx += kbX * 0.12;
    e.kbVy += kbY * 0.12;
  }
  pushFxEvent(state, {
    type: 'fxHit',
    x: e.x,
    y: e.y,
    amount,
    crit: critRoll || amount >= 75 || e.kind === 'boss' || e.kind === 'elite'
  });
}

function fireWeaponOrSkill(state, id, sk, viewHalfW, viewHalfH) {
  const p = state.player;
  const atk = p.atkMult;
  const pspeed = p.projSpeedMult;
  const stars = sk.stars || 1;
  const starScale = 1 + (stars - 1) * 0.24;

  if (id === 'shotgun') {
    if (sk.isEvo) {
      // Vulcan Minigun: continuous piercing stream along facingDir
      const spread = (state._rng() - 0.5) * 0.16;
      const baseAng = Math.atan2(p.facingY, p.facingX) + spread;
      state.projectiles.push({
        id: survNextId(state, 'pr'),
        skillId: 'shotgun',
        kind: 'gatling',
        x: p.x + Math.cos(baseAng) * 0.55,
        y: p.y + Math.sin(baseAng) * 0.55,
        vx: Math.cos(baseAng) * 20 * pspeed,
        vy: Math.sin(baseAng) * 20 * pspeed,
        radius: 0.26 * p.areaMult,
        damage: 24 * atk,
        pierce: 4,
        knockback: 2.2,
        ttl: 0.72
      });
      pushFxEvent(state, { type: 'fxShot', x: p.x + Math.cos(baseAng) * 0.65, y: p.y + Math.sin(baseAng) * 0.65, ang: baseAng, heavy: false });
      return 0.11 * p.cdMult;
    }
    const count = 3 + stars;
    const baseAng = Math.atan2(p.facingY, p.facingX);
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0 : (i / (count - 1) - 0.5);
      const ang = baseAng + frac * 0.56;
      state.projectiles.push({
        id: survNextId(state, 'pr'),
        skillId: 'shotgun',
        kind: 'pellet',
        x: p.x + Math.cos(ang) * 0.5,
        y: p.y + Math.sin(ang) * 0.5,
        vx: Math.cos(ang) * 14.5 * pspeed,
        vy: Math.sin(ang) * 14.5 * pspeed,
        radius: 0.24 * p.areaMult,
        damage: 20 * starScale * atk,
        pierce: 2,
        knockback: 5.5,
        ttl: 0.62
      });
    }
    pushFxEvent(state, { type: 'fxShot', x: p.x + Math.cos(baseAng) * 0.6, y: p.y + Math.sin(baseAng) * 0.6, ang: baseAng, heavy: true });
    return 1.0 * p.cdMult;
  }

  if (id === 'revolver') {
    if (p.reloadTimer > 0) return 0.05;
    if (p.clipAmmo <= 0) {
      p.reloadTimer = p.reloadDuration * p.cdMult;
      return 0.05;
    }
    p.clipAmmo -= 1;
    const baseAng = Math.atan2(p.facingY, p.facingX);
    const barrels = sk.isEvo ? 2 : 1;
    for (let b = 0; b < barrels; b++) {
      const ang = baseAng + (barrels === 2 ? (b === 0 ? -0.07 : 0.07) : 0);
      state.projectiles.push({
        id: survNextId(state, 'pr'),
        skillId: 'revolver',
        kind: sk.isEvo ? 'reaper_slug' : 'slug',
        x: p.x + Math.cos(ang) * 0.55,
        y: p.y + Math.sin(ang) * 0.55,
        vx: Math.cos(ang) * 21 * pspeed,
        vy: Math.sin(ang) * 21 * pspeed,
        radius: 0.30 * p.areaMult,
        damage: (sk.isEvo ? 95 : 58 * starScale) * atk,
        pierce: sk.isEvo ? 5 : 3,
        knockback: 4.0,
        explosive: sk.isEvo,
        ttl: 0.85
      });
    }
    pushFxEvent(state, { type: 'fxShot', x: p.x + Math.cos(baseAng) * 0.65, y: p.y + Math.sin(baseAng) * 0.65, ang: baseAng, heavy: true });
    if (p.clipAmmo <= 0) {
      p.reloadTimer = p.reloadDuration * p.cdMult;
    }
    return (sk.isEvo ? 0.20 : 0.36) * p.cdMult;
  }

  if (id === 'kunai') {
    const target = findNearestEnemy(state, 16);
    const baseAng = target
      ? Math.atan2(target.y - p.y, target.x - p.x)
      : Math.atan2(p.facingY, p.facingX);
    const count = sk.isEvo ? 2 : (stars >= 4 ? 3 : stars >= 2 ? 2 : 1);
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (i - (count - 1) / 2) * 0.14;
      state.projectiles.push({
        id: survNextId(state, 'pr'),
        skillId: 'kunai',
        kind: sk.isEvo ? 'shuriken' : 'kunai',
        x: p.x + Math.cos(ang) * 0.4,
        y: p.y + Math.sin(ang) * 0.4,
        vx: Math.cos(ang) * 16.5 * pspeed,
        vy: Math.sin(ang) * 16.5 * pspeed,
        radius: 0.24 * p.areaMult,
        damage: (sk.isEvo ? 42 : 28 * starScale) * atk,
        pierce: sk.isEvo ? 4 : 1,
        knockback: 1.5,
        homing: true,
        ttl: 1.15
      });
    }
    return (sk.isEvo ? 0.13 : Math.max(0.28, 0.68 - stars * 0.06)) * p.cdMult;
  }

  if (id === 'void_gun') {
    const target = findNearestEnemy(state, 12);
    const baseAng = target
      ? Math.atan2(target.y - p.y, target.x - p.x)
      : Math.atan2(p.facingY, p.facingX);
    const vxDist = target ? Math.min(3.6, survDist(p.x, p.y, target.x, target.y) * 0.8) : 3.6;
    const zx = p.x + Math.cos(baseAng) * vxDist;
    const zy = p.y + Math.sin(baseAng) * vxDist;
    const rad = (sk.isEvo ? 3.1 : 2.35 + stars * 0.12) * p.areaMult;
    state.zones.push({
      id: survNextId(state, 'zn'),
      kind: sk.isEvo ? 'gloom_nova' : 'vortex',
      skillId: 'void_gun',
      x: zx,
      y: zy,
      radius: rad,
      tickTimer: 0.05,
      ttl: (sk.isEvo ? 3.4 : 2.6) * p.durMult,
      damage: (sk.isEvo ? 38 : 22 * starScale) * atk,
      pullStrength: sk.isEvo ? 4.4 : 3.2,
      shieldDome: Boolean(sk.isEvo)
    });
    return (sk.isEvo ? 1.45 : 1.75) * p.cdMult;
  }

  if (id === 'drone_a' || id === 'drone_b' || id === 'destroyer') {
    const count = id === 'destroyer' ? 5 : (1 + Math.ceil(stars / 2));
    const eLen = state.enemies.length;
    const stride = eLen > count ? Math.max(1, Math.floor(eLen / count)) : 1;
    for (let i = 0; i < count; i++) {
      let target = null;
      if (eLen > 0) {
        // Pick closest enemy in a tiny sampled window without allocating/sorting the horde array
        const startIdx = (i * stride) % eLen;
        let bestD = Infinity;
        const checks = Math.min(8, eLen);
        for (let c = 0; c < checks; c++) {
          const cand = state.enemies[(startIdx + c) % eLen];
          const d = (cand.x - p.x) * (cand.x - p.x) + (cand.y - p.y) * (cand.y - p.y);
          if (d < bestD) { bestD = d; target = cand; }
        }
      }
      const ang = target
        ? Math.atan2(target.y - p.y, target.x - p.x) + (state._rng() - 0.5) * 0.3
        : state._rng() * Math.PI * 2;
      state.projectiles.push({
        id: survNextId(state, 'ms'),
        skillId: id,
        kind: id === 'destroyer' ? 'destroyer_missile' : (id === 'drone_a' ? 'missile_a' : 'missile_b'),
        x: p.x + (id === 'drone_a' ? -0.7 : 0.7),
        y: p.y - 0.6,
        vx: Math.cos(ang) * 12.5 * pspeed,
        vy: Math.sin(ang) * 12.5 * pspeed,
        radius: 0.35 * p.areaMult,
        damage: (id === 'destroyer' ? 58 : 24 * starScale) * atk,
        pierce: 1,
        knockback: 2.0,
        homing: true,
        explosive: id === 'destroyer',
        ttl: 1.5
      });
    }
    return (id === 'destroyer' ? 0.32 : Math.max(0.55, 1.35 - stars * 0.12)) * p.cdMult;
  }

  if (id === 'guardian') {
    // Guardian orbiters are maintained continuously in stepSurvivorWorld; this timer manages pulse burst/cd
    return 1.0;
  }

  if (id === 'soccer_ball') {
    const count = sk.isEvo ? 4 : (1 + Math.floor(stars / 2));
    for (let i = 0; i < count; i++) {
      const ang = state._rng() * Math.PI * 2;
      state.projectiles.push({
        id: survNextId(state, 'sb'),
        skillId: 'soccer_ball',
        kind: sk.isEvo ? 'quantum_ball' : 'soccer_ball',
        x: p.x,
        y: p.y,
        vx: Math.cos(ang) * (sk.isEvo ? 13 : 9.5) * pspeed,
        vy: Math.sin(ang) * (sk.isEvo ? 13 : 9.5) * pspeed,
        radius: (sk.isEvo ? 0.42 : 0.34) * p.areaMult,
        damage: (sk.isEvo ? 66 : 32 * starScale) * atk,
        pierce: 99,
        knockback: 2.6,
        bounceViewport: true,
        ttl: 3.4 * p.durMult,
        bouncesLeft: sk.isEvo ? 10 : 6
      });
    }
    return (sk.isEvo ? 1.5 : 2.3) * p.cdMult;
  }

  if (id === 'lightning') {
    const strikes = sk.isEvo ? 6 : (1 + stars);
    const eLen = state.enemies.length;
    for (let i = 0; i < strikes; i++) {
      let target = null;
      if (eLen > 0) {
        for (let tries = 0; tries < 6; tries++) {
          const cand = state.enemies[Math.floor(state._rng() * eLen)];
          if (Math.abs(cand.x - p.x) <= viewHalfW + 1 && Math.abs(cand.y - p.y) <= viewHalfH + 1) {
            target = cand;
            break;
          }
        }
      }
      const sx = target ? target.x : p.x + (state._rng() - 0.5) * 10;
      const sy = target ? target.y : p.y + (state._rng() - 0.5) * 12;
      const rad = (sk.isEvo ? 2.1 : 1.5) * p.areaMult;
      const hitDmg = (sk.isEvo ? 96 : 52 * starScale) * atk;
      forEachEnemyInRadius(sx, sy, rad + 1.0, (e) => {
        if (survDist(sx, sy, e.x, e.y) <= rad + e.radius) {
          damageEnemy(state, e, hitDmg, 'lightning', 0, 0);
        }
      });
      state.zones.push({
        id: survNextId(state, 'lt'),
        kind: 'lightning',
        skillId: 'lightning',
        x: sx,
        y: sy,
        radius: rad,
        tickTimer: 99,
        ttl: 0.32,
        damage: 0,
        pullStrength: 0,
        shieldDome: false
      });
      pushFxEvent(state, { type: 'fxBlast', x: sx, y: sy, radius: rad, kind: 'lightning' });
    }
    return (sk.isEvo ? 1.15 : 2.0) * p.cdMult;
  }

  if (id === 'rpg') {
    const count = sk.isEvo ? 3 : (stars >= 4 ? 2 : 1);
    const target = findNearestEnemy(state, 15);
    const baseAng = target
      ? Math.atan2(target.y - p.y, target.x - p.x)
      : Math.atan2(p.facingY, p.facingX);
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (i - (count - 1) / 2) * 0.25;
      state.projectiles.push({
        id: survNextId(state, 'rk'),
        skillId: 'rpg',
        kind: sk.isEvo ? 'sharkmaw' : 'rpg',
        x: p.x + Math.cos(ang) * 0.5,
        y: p.y + Math.sin(ang) * 0.5,
        vx: Math.cos(ang) * 11 * pspeed,
        vy: Math.sin(ang) * 11 * pspeed,
        radius: 0.36 * p.areaMult,
        damage: (sk.isEvo ? 125 : 68 * starScale) * atk,
        pierce: 1,
        knockback: 4.0,
        explosive: true,
        blastRadius: (sk.isEvo ? 3.2 : 2.3) * p.areaMult,
        ttl: 1.6
      });
    }
    return (sk.isEvo ? 1.6 : 2.6) * p.cdMult;
  }

  if (id === 'molotov') {
    const count = sk.isEvo ? 5 : (1 + Math.ceil(stars / 2));
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + state._rng() * 0.4;
      const dist = 2.6 + state._rng() * 2.2;
      state.zones.push({
        id: survNextId(state, 'ml'),
        kind: sk.isEvo ? 'fuel_barrel' : 'molotov',
        skillId: 'molotov',
        x: p.x + Math.cos(ang) * dist,
        y: p.y + Math.sin(ang) * dist,
        radius: (sk.isEvo ? 2.5 : 1.75) * p.areaMult,
        tickTimer: 0.1,
        ttl: (sk.isEvo ? 4.2 : 3.2) * p.durMult,
        damage: (sk.isEvo ? 32 : 18 * starScale) * atk,
        pullStrength: 0,
        shieldDome: false
      });
    }
    return (sk.isEvo ? 2.0 : 2.6) * p.cdMult;
  }

  return 1.2;
}

function handleEnemyDeath(state, e) {
  state.kills += 1;
  state.comboCount = (state.comboCount || 0) + 1;
  state.comboTimer = 3.4;
  if (state.comboCount > (state.bestCombo || 0)) {
    state.bestCombo = state.comboCount;
  }
  const nextThr = state.overdriveThresholdNext || 50;
  if (state.comboCount >= nextThr) {
    state.overdriveTimer = 7.0;
    state.overdriveThresholdNext = nextThr < 150 ? 150 : nextThr < 300 ? 300 : nextThr + 200;
    state.events.push({ type: 'overdrive', streak: state.comboCount });
  }

  pushFxEvent(state, {
    type: 'fxDeath',
    x: e.x,
    y: e.y,
    kind: e.kind
  });

  if (e.kind === 'boss') {
    state.defeatedBosses.push(e.name || `Boss ${state.nextBossIndex + 1}`);
    state.goldEarned += Math.round(180 * state.chapter * (state.player.goldMult || 1));
    state.blueprintsEarned += 1;
    state.boss = null;
    state.bossCage = null;
    state.nextBossIndex += 1;
    state.events.push({ type: 'bossDefeated', name: e.name });
    if (state.nextBossIndex >= BOSS_SCHEDULE_SEC.length) {
      state.runStatus = 'victory';
      state.events.push({ type: 'victory' });
    } else {
      state.pendingChest = buildChestDrop(state);
      state.events.push({ type: 'chestDrop', rolls: state.pendingChest.rolls });
    }
    return;
  }

  if (e.kind === 'elite') {
    state.pickups.push({
      id: survNextId(state, 'pk'),
      kind: 'gem_gold',
      x: e.x,
      y: e.y,
      value: 45,
      magnetized: false
    });
    state.pickups.push({
      id: survNextId(state, 'pk'),
      kind: 'gold',
      x: e.x + 0.35,
      y: e.y,
      value: 35,
      magnetized: false
    });
  } else {
    const kind = e.kind === 'spitter' ? 'gem_blue' : (e.kind === 'runner' ? 'gem_green' : (state._rng() < 0.28 ? 'gem_blue' : 'gem_green'));
    state.pickups.push({
      id: survNextId(state, 'pk'),
      kind,
      x: e.x,
      y: e.y,
      value: kind === 'gem_blue' ? 12 : 4,
      magnetized: false
    });
  }
}

function consolidatePickups(state) {
  if (state.pickups.length <= MAX_GROUND_GEMS) return;
  const keep = [];
  const mergeable = [];
  const px = state.player.x;
  const py = state.player.y;

  for (let i = 0; i < state.pickups.length; i++) {
    const pk = state.pickups[i];
    if (pk.kind === 'gem_green' || pk.kind === 'gem_blue' || pk.kind === 'gem_gold') {
      if (pk.magnetized) {
        keep.push(pk);
      } else {
        mergeable.push(pk);
      }
    } else {
      keep.push(pk);
    }
  }

  const maxGemsAllowed = Math.max(20, MAX_GROUND_GEMS - keep.length);
  if (mergeable.length <= maxGemsAllowed) return;

  // Merge farthest gems first into higher-value gold/blue gems while preserving EXACT total XP
  mergeable.sort((a, b) => {
    const da = (a.x - px) * (a.x - px) + (a.y - py) * (a.y - py);
    const db = (b.x - px) * (b.x - px) + (b.y - py) * (b.y - py);
    return da - db;
  });

  while (mergeable.length > maxGemsAllowed && mergeable.length >= 2) {
    const a = mergeable.pop();
    const b = mergeable.pop();
    const combinedVal = (a.value || 0) + (b.value || 0);
    const nextKind = combinedVal >= 24 ? 'gem_gold' : combinedVal >= 8 ? 'gem_blue' : 'gem_green';
    keep.push({
      id: a.id,
      kind: nextKind,
      x: (a.x + b.x) * 0.5,
      y: (a.y + b.y) * 0.5,
      value: combinedVal,
      magnetized: false
    });
    if (keep.length + mergeable.length <= MAX_GROUND_GEMS) break;
  }

  for (let i = 0; i < mergeable.length; i++) keep.push(mergeable[i]);

  // If still above cap (e.g. huge single flood), fold remaining tail pairs into keep
  while (keep.length > MAX_GROUND_GEMS) {
    let idxA = -1;
    let idxB = -1;
    for (let i = keep.length - 1; i >= 0; i--) {
      if (keep[i].kind.startsWith('gem_')) {
        if (idxA === -1) idxA = i;
        else { idxB = i; break; }
      }
    }
    if (idxA === -1 || idxB === -1) break;
    const gA = keep[idxA];
    const gB = keep[idxB];
    gB.value = (gB.value || 0) + (gA.value || 0);
    gB.kind = gB.value >= 24 ? 'gem_gold' : gB.value >= 8 ? 'gem_blue' : 'gem_green';
    keep.splice(idxA, 1);
  }

  state.pickups = keep;
}

function stepSurvivorWorld(state, dt, input = {}) {
  if (!state || state.runStatus !== 'playing' || state.pendingDraft || state.pendingChest) {
    return state;
  }
  const stepDt = Math.max(0.001, Math.min(0.1, Number(dt) || 0.016));
  const viewHalfW = Number(input.viewHalfW) || 10.5;
  const viewHalfH = Number(input.viewHalfH) || 18.0;
  state.events = [];
  state._fxEventCount = 0;
  state.realTime += stepDt;

  const p = state.player;
  p.prevX = p.x;
  p.prevY = p.y;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    e.prevX = e.x;
    e.prevY = e.y;
  }
  for (let i = 0; i < state.projectiles.length; i++) {
    const pr = state.projectiles[i];
    pr.prevX = pr.x;
    pr.prevY = pr.y;
  }

  // Combo & Overdrive timers
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - stepDt);
    if (state.comboTimer === 0) {
      state.comboCount = 0;
      state.overdriveThresholdNext = 50;
    }
  }
  if (state.overdriveTimer > 0) {
    state.overdriveTimer = Math.max(0, state.overdriveTimer - stepDt);
  }
  const inOverdrive = state.overdriveTimer > 0;
  const overdriveCdScale = inOverdrive ? 0.72 : 1.0;
  const overdriveSpdScale = inOverdrive ? 1.18 : 1.0;

  p.hitInvuln = Math.max(0, p.hitInvuln - stepDt);
  if (p.reloadTimer > 0) {
    p.reloadTimer = Math.max(0, p.reloadTimer - stepDt);
    if (p.reloadTimer === 0) {
      p.clipAmmo = p.maxClip;
    }
  }

  // 1. Floating 1-Thumb Analog Movement & Decoupled Facing (crisp stop-on-release for tight dodging)
  let mx = Number(input.moveX) || 0;
  let my = Number(input.moveY) || 0;
  const mag = Math.hypot(mx, my);
  if (mag > 1) {
    mx /= mag;
    my /= mag;
  }
  if (mag > 0.05) {
    p.facingX = mx / Math.min(1, mag);
    p.facingY = my / Math.min(1, mag);
    const fLen = Math.hypot(p.facingX, p.facingY) || 1;
    p.facingX /= fLen;
    p.facingY /= fLen;
    p.vx = mx * p.baseSpeed * overdriveSpdScale;
    p.vy = my * p.baseSpeed * overdriveSpdScale;
    p.x += p.vx * stepDt;
    p.y += p.vy * stepDt;
  } else {
    p.vx = 0;
    p.vy = 0;
  }

  if (state.bossCage) {
    const cg = state.bossCage;
    p.x = survClamp(p.x, cg.cx - cg.halfW + p.radius, cg.cx + cg.halfW - p.radius);
    p.y = survClamp(p.y, cg.cy - cg.halfH + p.radius, cg.cy + cg.halfH - p.radius);
  }

  // 2. Chapter Timeline & Scheduled Boss Cages
  if (!state.boss) {
    state.chapterTime += stepDt;
    const nextBossAt = BOSS_SCHEDULE_SEC[state.nextBossIndex];
    if (nextBossAt !== undefined && state.chapterTime >= nextBossAt) {
      state.chapterTime = nextBossAt;
      state.enemies = [];
      state.enemyProjectiles = [];
      const b = makeBoss(state, state.nextBossIndex);
      state.boss = b;
      state.enemies.push(b);
      state.bossCage = { cx: p.x, cy: p.y, halfW: 7.2, halfH: 9.2 };
      state.events.push({ type: 'bossSpawn', name: b.name, bossIndex: state.nextBossIndex + 1 });
    }
  }

  // 3. Massive Wave Director, Horde Rush Surges & Crates (when not fighting a boss)
  if (!state.boss) {
    const waveProg = state.chapterTime / CHAPTER_DURATION_SEC;
    const waveScale = 1 + waveProg * 2.1;

    // Periodic Horde Rush encirclement waves
    const nextRushIdx = state.nextHordeRushIndex || 0;
    const nextRushAt = HORDE_RUSH_SCHEDULE_SEC[nextRushIdx];
    if (nextRushAt !== undefined && state.chapterTime >= nextRushAt) {
      state.nextHordeRushIndex = nextRushIdx + 1;
      const rushCount = Math.min(MAX_ENEMIES - state.enemies.length, 40 + nextRushIdx * 8);
      if (rushCount > 0) {
        const ringR = Math.max(viewHalfW, viewHalfH) + 1.6;
        for (let i = 0; i < rushCount; i++) {
          const ang = (i / rushCount) * Math.PI * 2 + (state._rng() - 0.5) * 0.08;
          const r = ringR + (i % 3) * 0.9;
          const sx = p.x + Math.cos(ang) * r;
          const sy = p.y + Math.sin(ang) * r;
          const roll = state._rng();
          const kind = roll < 0.34 ? 'runner' : (state.chapterTime > 55 && roll > 0.84 ? 'spitter' : 'walker');
          state.enemies.push(makeEnemy(state, kind, sx, sy, waveScale));
        }
        state.events.push({
          type: 'hordeRush',
          count: rushCount,
          label: nextRushIdx >= 2 ? 'MASSACRE TIDE!' : 'HORDE RUSH!'
        });
      }
    }

    state.spawnTimer -= stepDt;
    if (state.spawnTimer <= 0 && state.enemies.length < MAX_ENEMIES) {
      const batch = Math.min(
        MAX_ENEMIES - state.enemies.length,
        5 + Math.floor(waveProg * 14)
      );
      const rBase = Math.max(viewHalfW, viewHalfH) + 1.4;
      // Cluster some spawns in packs for dramatic flowing streams of enemies
      const packCount = Math.max(2, Math.ceil(batch / 5));
      for (let pk = 0; pk < packCount; pk++) {
        const centerAng = state._rng() * Math.PI * 2;
        const perPack = Math.ceil(batch / packCount);
        for (let i = 0; i < perPack && state.enemies.length < MAX_ENEMIES; i++) {
          const ang = centerAng + (state._rng() - 0.5) * 0.55;
          const r = rBase + state._rng() * 2.2;
          const sx = p.x + Math.cos(ang) * r;
          const sy = p.y + Math.sin(ang) * r;
          const roll = state._rng();
          const kind = state.chapterTime > 45 && roll < 0.16
            ? 'spitter'
            : (roll > 0.70 ? 'runner' : 'walker');
          state.enemies.push(makeEnemy(state, kind, sx, sy, waveScale));
        }
      }
      state.spawnTimer = Math.max(0.42, 0.92 - waveProg * 0.45);
    }

    state.eliteTimer -= stepDt;
    if (state.eliteTimer <= 0 && state.enemies.length < MAX_ENEMIES) {
      const ang = state._rng() * Math.PI * 2;
      state.enemies.push(makeEnemy(state, 'elite', p.x + Math.cos(ang) * 12, p.y + Math.sin(ang) * 12, 1 + waveProg * 2.0));
      state.eliteTimer = 30;
    }

    state.crateTimer -= stepDt;
    if (state.crateTimer <= 0 && state.crates.length < 10) {
      const ang = state._rng() * Math.PI * 2;
      state.crates.push({
        id: survNextId(state, 'crt'),
        x: p.x + Math.cos(ang) * 11.5,
        y: p.y + Math.sin(ang) * 11.5,
        hp: 35,
        maxHp: 35
      });
      state.crateTimer = 10;
    }
  }

  // Build spatial hash grid ONCE per tick for fast separation, projectiles, AoE & orbiters
  buildEnemyGrid(state.enemies);

  // 4. Fire Primary Weapon + Active Skills (accelerated during Overdrive)
  for (const [id, sk] of Object.entries(state.activeSkills)) {
    sk.timer -= stepDt;
    if (sk.timer <= 0) {
      sk.timer = fireWeaponOrSkill(state, id, sk, viewHalfW, viewHalfH) * overdriveCdScale;
    }
  }

  // 5. Guardian Spinning Orbiters (grid-accelerated)
  const gSkill = state.activeSkills.guardian;
  state.orbiters = [];
  if (gSkill) {
    const blades = gSkill.isEvo ? 6 : 1 + gSkill.stars;
    const rad = (gSkill.isEvo ? 2.8 : 2.2) * p.areaMult;
    p.orbiterAngle = (p.orbiterAngle + stepDt * (gSkill.isEvo ? 4.4 : 3.2)) % (Math.PI * 2);
    const dmg = (gSkill.isEvo ? 48 : 22 * (1 + (gSkill.stars - 1) * 0.25)) * p.atkMult;
    for (let i = 0; i < blades; i++) {
      const ang = p.orbiterAngle + (i / blades) * Math.PI * 2;
      const ox = p.x + Math.cos(ang) * rad;
      const oy = p.y + Math.sin(ang) * rad;
      state.orbiters.push({ x: ox, y: oy, radius: 0.45, evo: gSkill.isEvo });
      forEachEnemyInRadius(ox, oy, 1.25, (e) => {
        if (survDist(ox, oy, e.x, e.y) <= e.radius + 0.5) {
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          damageEnemy(state, e, dmg * stepDt * 6, 'guardian', (dx / d) * 4.0, (dy / d) * 4.0);
        }
      });
    }
    if (state.enemyProjectiles.length > 0) {
      const keptEp = [];
      for (let j = 0; j < state.enemyProjectiles.length; j++) {
        const ep = state.enemyProjectiles[j];
        let blocked = false;
        for (let i = 0; i < state.orbiters.length; i++) {
          const ob = state.orbiters[i];
          if (survDist(ob.x, ob.y, ep.x, ep.y) <= 0.65) { blocked = true; break; }
        }
        if (!blocked) keptEp.push(ep);
      }
      state.enemyProjectiles = keptEp;
    }
  }

  // 6. Update Player Projectiles (grid-accelerated collision & AoE)
  const keptProj = [];
  for (let pi = 0; pi < state.projectiles.length; pi++) {
    const pr = state.projectiles[pi];
    pr.ttl -= stepDt;
    if (pr.ttl <= 0) continue;

    if (pr.homing && state.enemies.length > 0) {
      const tgt = findNearestEnemy(state, 18);
      if (tgt) {
        const sp = Math.hypot(pr.vx, pr.vy) || 12;
        const tx = tgt.x - pr.x;
        const ty = tgt.y - pr.y;
        const td = Math.hypot(tx, ty) || 1;
        const steer = 1 - Math.pow(0.85, stepDt * 60);
        pr.vx = pr.vx * (1 - steer) + (tx / td) * sp * steer;
        pr.vy = pr.vy * (1 - steer) + (ty / td) * sp * steer;
      }
    }

    pr.x += pr.vx * stepDt;
    pr.y += pr.vy * stepDt;

    if (pr.bounceViewport && (pr.bouncesLeft || 0) > 0) {
      if (pr.x < p.x - viewHalfW || pr.x > p.x + viewHalfW) {
        pr.vx *= -1;
        pr.x = survClamp(pr.x, p.x - viewHalfW, p.x + viewHalfW);
        pr.bouncesLeft -= 1;
      }
      if (pr.y < p.y - viewHalfH || pr.y > p.y + viewHalfH) {
        pr.vy *= -1;
        pr.y = survClamp(pr.y, p.y - viewHalfH, p.y + viewHalfH);
        pr.bouncesLeft -= 1;
      }
    }

    let consumed = false;
    const hitSet = pr._hitIds;
    forEachEnemyInRadius(pr.x, pr.y, pr.radius + 1.0, (e) => {
      if (consumed || e.hp <= 0) return;
      if (hitSet && hitSet.has(e.id)) return;
      if (survDist(pr.x, pr.y, e.x, e.y) <= pr.radius + e.radius) {
        if (pr.pierce > 1) {
          if (!pr._hitIds) pr._hitIds = new Set();
          pr._hitIds.add(e.id);
        }
        const speed = Math.hypot(pr.vx, pr.vy) || 1;
        const kb = pr.knockback || 0;
        damageEnemy(state, e, pr.damage, pr.skillId, (pr.vx / speed) * kb, (pr.vy / speed) * kb);
        if (pr.explosive) {
          const bRad = pr.blastRadius || 2.2;
          const bDmg = pr.damage * 0.75;
          forEachEnemyInRadius(pr.x, pr.y, bRad + 1.0, (ae) => {
            if (ae.id !== e.id && ae.hp > 0 && survDist(pr.x, pr.y, ae.x, ae.y) <= bRad + ae.radius) {
              damageEnemy(state, ae, bDmg, pr.skillId, 0, 0);
            }
          });
          state.zones.push({
            id: survNextId(state, 'bl'),
            kind: 'rpg_blast',
            skillId: pr.skillId,
            x: pr.x,
            y: pr.y,
            radius: bRad,
            tickTimer: 99,
            ttl: 0.28,
            damage: 0,
            pullStrength: 0,
            shieldDome: false
          });
          pushFxEvent(state, { type: 'fxBlast', x: pr.x, y: pr.y, radius: bRad, kind: 'explosion' });
        }
        pr.pierce -= 1;
        if (pr.pierce <= 0) {
          consumed = true;
        }
      }
    });

    if (!consumed) {
      for (let ci = 0; ci < state.crates.length; ci++) {
        const c = state.crates[ci];
        if (survDist(pr.x, pr.y, c.x, c.y) <= pr.radius + 0.55) {
          c.hp -= pr.damage;
          pr.pierce -= 1;
          if (pr.pierce <= 0) { consumed = true; break; }
        }
      }
    }

    if (!consumed) keptProj.push(pr);
  }
  state.projectiles = keptProj;

  // 7. Update Zones (grid-accelerated Vortex pull, Shield Dome, Molotov, Lightning visuals)
  p.shieldDome = false;
  const keptZones = [];
  const shieldDomes = [];
  for (let zi = 0; zi < state.zones.length; zi++) {
    const z = state.zones[zi];
    z.ttl -= stepDt;
    if (z.ttl <= 0) continue;

    if (z.pullStrength > 0) {
      const pullR = z.radius + 1.4;
      forEachEnemyInRadius(z.x, z.y, pullR, (e) => {
        if (e.kind === 'boss') return;
        const d = survDist(z.x, z.y, e.x, e.y);
        if (d > 0.2 && d <= pullR) {
          e.x += ((z.x - e.x) / d) * z.pullStrength * stepDt;
          e.y += ((z.y - e.y) / d) * z.pullStrength * stepDt;
        }
      });
    }

    if (z.shieldDome) {
      if (survDist(p.x, p.y, z.x, z.y) <= z.radius) {
        p.shieldDome = true;
      }
      shieldDomes.push(z);
    }

    if (z.damage > 0) {
      z.tickTimer -= stepDt;
      if (z.tickTimer <= 0) {
        z.tickTimer = 0.35;
        forEachEnemyInRadius(z.x, z.y, z.radius + 1.0, (e) => {
          if (survDist(z.x, z.y, e.x, e.y) <= z.radius + e.radius) {
            damageEnemy(state, e, z.damage, z.skillId, 0, 0);
          }
        });
      }
    }
    keptZones.push(z);
  }
  state.zones = keptZones;

  if (shieldDomes.length > 0 && state.enemyProjectiles.length > 0) {
    const keptEp = [];
    for (let j = 0; j < state.enemyProjectiles.length; j++) {
      const ep = state.enemyProjectiles[j];
      let blocked = false;
      for (let d = 0; d < shieldDomes.length; d++) {
        const dome = shieldDomes[d];
        if (survDist(dome.x, dome.y, ep.x, ep.y) <= dome.radius) { blocked = true; break; }
      }
      if (!blocked) keptEp.push(ep);
    }
    state.enemyProjectiles = keptEp;
  }

  // 8. Break Crates -> Utility Pickups
  const keptCrates = [];
  for (let i = 0; i < state.crates.length; i++) {
    const c = state.crates[i];
    if (c.hp <= 0) {
      const r = state._rng();
      const kind = r < 0.28 ? 'magnet' : r < 0.56 ? 'meat' : r < 0.80 ? 'bomb' : 'gold';
      state.pickups.push({
        id: survNextId(state, 'pk'),
        kind,
        x: c.x,
        y: c.y,
        value: kind === 'meat' ? 80 : kind === 'gold' ? 40 : 1,
        magnetized: false
      });
    } else {
      keptCrates.push(c);
    }
  }
  state.crates = keptCrates;

  // 9. Purge Dead Enemies -> Rebuild Grid -> O(n) Spatial Hash Crowd Separation
  const aliveEnemies = [];
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e.hp <= 0) {
      handleEnemyDeath(state, e);
      continue;
    }
    aliveEnemies.push(e);
  }
  state.enemies = aliveEnemies;
  buildEnemyGrid(state.enemies);

  const invCell = 1 / SPATIAL_CELL_SIZE;
  const enLen = state.enemies.length;
  for (let i = 0; i < enLen; i++) {
    const a = state.enemies[i];
    const cx = Math.floor(a.x * invCell);
    const cy = Math.floor(a.y * invCell);
    for (let ox = -1; ox <= 1; ox++) {
      const rowOff = (cx + ox + 4096) * 8192;
      for (let oy = -1; oy <= 1; oy++) {
        const bucket = _gridBuckets.get(rowOff + cy + oy + 4096);
        if (!bucket) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          const b = bucket[bi];
          if (a === b || b.id <= a.id) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.radius + b.radius;
          const dSq = dx * dx + dy * dy;
          if (dSq > 0.0001 && dSq < minDist * minDist) {
            const d = Math.sqrt(dSq);
            const push = (minDist - d) * 0.42;
            const nx = dx / d;
            const ny = dy / d;
            if (a.kind !== 'boss') { a.x -= nx * push; a.y -= ny * push; }
            if (b.kind !== 'boss') { b.x += nx * push; b.y += ny * push; }
          }
        }
      }
    }
  }

  // Frame-rate independent knockback decay (matches 0.8 per 60Hz tick)
  const kbDamp = Math.pow(0.8, stepDt * 60);

  for (let i = 0; i < enLen; i++) {
    const e = state.enemies[i];
    e.hitFlash = Math.max(0, (e.hitFlash || 0) - stepDt);
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;

    if (e.kind === 'boss') {
      if (e.dashTimer > 0) {
        e.dashTimer -= stepDt;
        e.x += e.dashVx * stepDt;
        e.y += e.dashVy * stepDt;
      } else if (e.telegraph) {
        e.telegraph.timer -= stepDt;
        if (e.telegraph.timer <= 0) {
          if (e.telegraph.kind === 'charge') {
            const tx = e.telegraph.tx - e.x;
            const ty = e.telegraph.ty - e.y;
            const td = Math.hypot(tx, ty) || 1;
            e.dashVx = (tx / td) * 10.5;
            e.dashVy = (ty / td) * 10.5;
            e.dashTimer = 0.55;
          } else {
            const count = e.pattern === 'hybrid' ? 12 : 8;
            for (let k = 0; k < count; k++) {
              const ang = (k / count) * Math.PI * 2;
              state.enemyProjectiles.push({
                id: survNextId(state, 'ep'),
                x: e.x,
                y: e.y,
                vx: Math.cos(ang) * 5.2,
                vy: Math.sin(ang) * 5.2,
                radius: 0.28,
                damage: Math.round(e.damage * 0.7),
                ttl: 3.0
              });
            }
          }
          e.telegraph = null;
          e.actionTimer = 2.6;
        }
      } else {
        e.actionTimer -= stepDt;
        if (e.actionTimer <= 0) {
          const useCharge = e.pattern === 'charge' || (e.pattern === 'hybrid' && state._rng() < 0.5);
          e.telegraph = {
            kind: useCharge ? 'charge' : 'ring',
            tx: p.x,
            ty: p.y,
            timer: 0.75
          };
        } else {
          e.x += (dx / d) * e.speed * stepDt;
          e.y += (dy / d) * e.speed * stepDt;
        }
      }
      if (state.bossCage) {
        const cg = state.bossCage;
        e.x = survClamp(e.x, cg.cx - cg.halfW + e.radius, cg.cx + cg.halfW - e.radius);
        e.y = survClamp(e.y, cg.cy - cg.halfH + e.radius, cg.cy + cg.halfH - e.radius);
      }
    } else {
      if (e.kind === 'spitter' && d <= 9.5) {
        e.shootTimer -= stepDt;
        if (e.shootTimer <= 0) {
          e.shootTimer = 2.8;
          state.enemyProjectiles.push({
            id: survNextId(state, 'ep'),
            x: e.x,
            y: e.y,
            vx: (dx / d) * 4.8,
            vy: (dy / d) * 4.8,
            radius: 0.22,
            damage: e.damage,
            ttl: 2.6
          });
        }
      }
      if (e.kind !== 'spitter' || d > 5.5) {
        e.x += (dx / d) * e.speed * stepDt;
        e.y += (dy / d) * e.speed * stepDt;
      }
    }

    if (e.kbVx || e.kbVy) {
      e.x += e.kbVx * stepDt;
      e.y += e.kbVy * stepDt;
      e.kbVx *= kbDamp;
      e.kbVy *= kbDamp;
      if (Math.abs(e.kbVx) < 0.01) e.kbVx = 0;
      if (Math.abs(e.kbVy) < 0.01) e.kbVy = 0;
    }

    if (survDist(p.x, p.y, e.x, e.y) <= p.radius + e.radius && p.hitInvuln <= 0 && !p.shieldDome) {
      p.hp = Math.max(0, p.hp - e.damage);
      p.hitInvuln = 0.48;
      state.events.push({ type: 'playerHit', damage: e.damage });
      if (p.hp <= 0) {
        state.runStatus = 'defeat';
      }
    }
  }

  // 10. Enemy Projectiles
  const keptEp = [];
  for (let i = 0; i < state.enemyProjectiles.length; i++) {
    const ep = state.enemyProjectiles[i];
    ep.ttl -= stepDt;
    if (ep.ttl <= 0) continue;
    ep.x += ep.vx * stepDt;
    ep.y += ep.vy * stepDt;
    if (survDist(p.x, p.y, ep.x, ep.y) <= p.radius + ep.radius) {
      if (p.hitInvuln <= 0 && !p.shieldDome) {
        p.hp = Math.max(0, p.hp - ep.damage);
        p.hitInvuln = 0.42;
        state.events.push({ type: 'playerHit', damage: ep.damage });
        if (p.hp <= 0) state.runStatus = 'defeat';
      }
      continue;
    }
    keptEp.push(ep);
  }
  state.enemyProjectiles = keptEp;

  // 11. Pickups, Magnet Pulse, Bomb Blast & Gem Consolidation
  let magnetTriggered = false;
  let bombTriggered = false;
  const keptPickups = [];

  for (let i = 0; i < state.pickups.length; i++) {
    const pk = state.pickups[i];
    const d = survDist(p.x, p.y, pk.x, pk.y);
    if (d <= p.magnetRadius || pk.magnetized) {
      if (d > 0.05) {
        const pullSpeed = pk.magnetized ? 21 : 12.5;
        pk.x += ((p.x - pk.x) / d) * pullSpeed * stepDt;
        pk.y += ((p.y - pk.y) / d) * pullSpeed * stepDt;
      }
    }

    if (survDist(p.x, p.y, pk.x, pk.y) <= p.radius + 0.55) {
      if (pk.kind === 'gem_green' || pk.kind === 'gem_blue' || pk.kind === 'gem_gold') {
        p.xp += Math.round(pk.value * (p.xpMult || 1));
      } else if (pk.kind === 'magnet') {
        magnetTriggered = true;
      } else if (pk.kind === 'meat') {
        p.hp = Math.min(p.maxHp, p.hp + pk.value);
      } else if (pk.kind === 'bomb') {
        bombTriggered = true;
      } else if (pk.kind === 'gold') {
        state.goldEarned += Math.round(pk.value * (p.goldMult || 1));
      }
      continue;
    }
    keptPickups.push(pk);
  }
  state.pickups = keptPickups;

  if (magnetTriggered) {
    for (let i = 0; i < state.pickups.length; i++) {
      const pk = state.pickups[i];
      if (pk.kind === 'gem_green' || pk.kind === 'gem_blue' || pk.kind === 'gem_gold') {
        pk.magnetized = true;
      }
    }
    state.events.push({ type: 'magnetPulse' });
  }

  if (bombTriggered) {
    const survivors = [];
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (e.kind === 'boss') {
        damageEnemy(state, e, 220 * p.atkMult, 'bomb', 0, 0);
        survivors.push(e);
      } else {
        handleEnemyDeath(state, e);
      }
    }
    state.enemies = survivors;
    state.enemyProjectiles = [];
    state.events.push({ type: 'bombBlast' });
  }

  consolidatePickups(state);

  // 12. XP Level-Up Draft Check
  if (p.xp >= p.xpToNext && state.runStatus === 'playing') {
    p.xp -= p.xpToNext;
    p.level += 1;
    p.xpToNext = Math.round(p.xpToNext * 1.28 + 12);
    state.pendingDraft = {
      level: p.level,
      options: buildDraftOptions(state)
    };
    state.events.push({ type: 'levelUp', level: p.level });
  }

  return state;
}

function createStorageRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function serializeGarageSave(garageState) {
  return JSON.stringify({
    version: 1,
    garage: {
      cash: garageState.cash,
      selectedCarId: garageState.selectedCarId,
      wins: garageState.wins || 0,
      losses: garageState.losses || 0,
      defeatedBosses: Array.isArray(garageState.defeatedBosses) ? garageState.defeatedBosses : [],
      ownedCars: garageState.ownedCars
    }
  });
}

function hydrateGarageSave(jsonString) {
  const fallback = createInitialGarageState();
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(jsonString);
    const raw = parsed && typeof parsed === 'object' ? (parsed.garage || parsed) : null;
    if (!raw || typeof raw.cash !== 'number' || !Number.isFinite(raw.cash) || raw.cash < 0) {
      return fallback;
    }
    if (!raw.ownedCars || typeof raw.ownedCars !== 'object') {
      return fallback;
    }

    const validIds = new Set(CAR_ROSTER.map((c) => c.id));
    const ownedCars = {};
    for (const [carId, carProg] of Object.entries(raw.ownedCars)) {
      if (!validIds.has(carId) || !carProg || typeof carProg !== 'object') continue;
      const spec = CAR_ROSTER.find((c) => c.id === carId);
      const upgrades = {};
      for (const sub of UPGRADE_SUBSYSTEMS) {
        const val = Number(carProg.upgrades?.[sub] ?? 0);
        upgrades[sub] = Number.isFinite(val) ? Math.max(0, Math.min(5, Math.round(val))) : 0;
      }
      const rawTune = carProg.tuning || {};
      const tuning = {
        n2oRatio: Number.isFinite(Number(rawTune.n2oRatio)) ? Math.max(0, Math.min(1, Number(rawTune.n2oRatio))) : spec.defaultTuning.n2oRatio,
        finalDrive: Number.isFinite(Number(rawTune.finalDrive)) ? Math.max(2.2, Math.min(5.0, Number(rawTune.finalDrive))) : spec.defaultTuning.finalDrive,
        tirePsi: Number.isFinite(Number(rawTune.tirePsi)) ? Math.max(14, Math.min(52, Math.round(Number(rawTune.tirePsi)))) : spec.defaultTuning.tirePsi
      };
      ownedCars[carId] = {
        upgrades,
        tuning,
        paint: typeof carProg.paint === 'string' ? carProg.paint : spec.style.paint,
        rim: typeof carProg.rim === 'string' ? carProg.rim : spec.style.rim,
        caliper: typeof carProg.caliper === 'string' ? carProg.caliper : spec.style.caliper
      };
    }

    const ownedKeys = Object.keys(ownedCars);
    if (ownedKeys.length === 0) {
      return fallback;
    }

    const selectedCarId = ownedCars[raw.selectedCarId] ? raw.selectedCarId : ownedKeys[0];
    return {
      cash: Math.round(raw.cash),
      selectedCarId,
      wins: Number.isFinite(Number(raw.wins)) ? Math.max(0, Math.round(Number(raw.wins))) : 0,
      losses: Number.isFinite(Number(raw.losses)) ? Math.max(0, Math.round(Number(raw.losses))) : 0,
      defeatedBosses: Array.isArray(raw.defeatedBosses) ? raw.defeatedBosses.filter((x) => typeof x === 'string') : [],
      ownedCars
    };
  } catch {
    return fallback;
  }
}

function serializeArpgSave(profiles, activeClassId) {
  const savedProfiles = {};
  for (const clsId of Object.keys(ARPG_CLASSES)) {
    const st = profiles?.[clsId];
    if (!st || !st.player) continue;
    savedProfiles[clsId] = {
      _seq: st._seq || 100,
      riftTier: st.riftTier || 1,
      bossDefeatedCount: st.bossDefeatedCount || 0,
      kills: st.kills || 0,
      player: {
        classId: clsId,
        level: st.player.level,
        xp: st.player.xp,
        xpToNext: st.player.xpToNext,
        paragonLevel: Math.max(0, Math.round(Number(st.player.paragonLevel) || 0)),
        paragonXp: Math.max(0, Math.round(Number(st.player.paragonXp) || 0)),
        gear: st.player.gear,
        slotRanks: st.player.slotRanks,
        gems: st.player.gems,
        bag: st.player.bag,
        gold: st.player.gold,
        scrap: st.player.scrap,
        essenceDust: st.player.essenceDust,
        gemFragments: st.player.gemFragments
      }
    };
  }
  return JSON.stringify({
    version: 1,
    activeClassId: ARPG_CLASSES[activeClassId] ? activeClassId : 'vanguard',
    profiles: savedProfiles
  });
}

function hydrateArpgSave(jsonString) {
  const defaultProfiles = {
    vanguard: createArpgGameState({ classId: 'vanguard', seed: 101 }),
    arcanist: createArpgGameState({ classId: 'arcanist', seed: 202 }),
    gravewarden: createArpgGameState({ classId: 'gravewarden', seed: 303 })
  };

  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return { activeClassId: 'vanguard', profiles: defaultProfiles };
  }

  try {
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object' || !parsed.profiles || typeof parsed.profiles !== 'object') {
      return { activeClassId: 'vanguard', profiles: defaultProfiles };
    }

    const activeClassId = ARPG_CLASSES[parsed.activeClassId] ? parsed.activeClassId : 'vanguard';
    const profiles = {};

    for (const clsId of Object.keys(ARPG_CLASSES)) {
      const saved = parsed.profiles[clsId];
      const base = defaultProfiles[clsId];
      if (!saved || !saved.player || typeof saved.player !== 'object') {
        profiles[clsId] = base;
        continue;
      }

      const sp = saved.player;
      base._seq = Math.max(base._seq, Number(saved._seq) || 100);
      base._rng = createStorageRng((Number(saved.riftTier) || 1) * 7919 + (Number(sp.level) || 1) * 131 + (Number(saved.kills) || 0) + 17);
      base.riftTier = Math.max(1, Number(saved.riftTier) || 1);
      base.bossDefeatedCount = Math.max(0, Number(saved.bossDefeatedCount) || 0);
      base.kills = Math.max(0, Number(saved.kills) || 0);

      base.player.level = Math.max(1, Number(sp.level) || 1);
      base.player.xp = Math.max(0, Number(sp.xp) || 0);
      base.player.xpToNext = Math.max(100, Number(sp.xpToNext) || 120);
      base.player.paragonLevel = Math.max(0, Math.round(Number(sp.paragonLevel) || 0));
      base.player.paragonXp = Math.max(0, Math.round(Number(sp.paragonXp) || 0));
      base.player.gold = Math.max(0, Number(sp.gold) || 0);
      base.player.scrap = Math.max(0, Number(sp.scrap) || 0);
      base.player.essenceDust = Math.max(0, Number(sp.essenceDust) || 0);
      base.player.gemFragments = Math.max(0, Number(sp.gemFragments) || 0);

      if (sp.gear && typeof sp.gear === 'object') {
        for (const slot of GEAR_SLOTS) {
          if (sp.gear[slot] && typeof sp.gear[slot] === 'object' && typeof sp.gear[slot].combatRating === 'number') {
            base.player.gear[slot] = sp.gear[slot];
          }
        }
      }
      if (sp.slotRanks && typeof sp.slotRanks === 'object') {
        for (const slot of GEAR_SLOTS) {
          base.player.slotRanks[slot] = Math.max(0, Number(sp.slotRanks[slot]) || 0);
        }
      }
      if (Array.isArray(sp.gems) && sp.gems.length === 3) {
        for (let i = 0; i < 3; i++) {
          if (sp.gems[i] && typeof sp.gems[i].rank === 'number') {
            base.player.gems[i].rank = Math.max(1, Math.min(5, Math.round(sp.gems[i].rank)));
          }
        }
      }
      if (Array.isArray(sp.bag)) {
        base.player.bag = sp.bag.filter((item) => item && typeof item === 'object' && GEAR_SLOTS.includes(item.slot));
      }

      recalculatePlayerStats(base);
      base.player.hp = base.player.maxHp;
      profiles[clsId] = base;
    }

    return { activeClassId, profiles };
  } catch {
    return { activeClassId: 'vanguard', profiles: defaultProfiles };
  }
}

function serializeSurvivorSave(meta) {
  const m = meta && typeof meta === 'object' ? meta : {};
  return JSON.stringify({
    version: 1,
    survivor: {
      gold: Math.max(0, Math.round(Number(m.gold) || 0)),
      blueprints: Math.max(0, Math.round(Number(m.blueprints) || 0)),
      selectedWeaponId: typeof m.selectedWeaponId === 'string' ? m.selectedWeaponId : 'shotgun',
      highestChapterUnlocked: Math.max(1, Math.round(Number(m.highestChapterUnlocked) || 1)),
      armoryRanks: m.armoryRanks && typeof m.armoryRanks === 'object' ? m.armoryRanks : { atk: 0, hp: 0, speed: 0, magnet: 0 },
      talentRanks: m.talentRanks && typeof m.talentRanks === 'object' ? m.talentRanks : { vitality: 0, greed: 0, crit: 0, magnetism: 0 },
      victories: Math.max(0, Math.round(Number(m.victories) || 0)),
      runsPlayed: Math.max(0, Math.round(Number(m.runsPlayed) || 0)),
      totalKills: Math.max(0, Math.round(Number(m.totalKills) || 0)),
      bestSurvivalSec: Math.max(0, Math.round(Number(m.bestSurvivalSec) || 0))
    }
  });
}

function hydrateSurvivorSave(jsonString) {
  const fallback = {
    gold: 400,
    blueprints: 5,
    selectedWeaponId: 'shotgun',
    highestChapterUnlocked: 1,
    armoryRanks: { atk: 0, hp: 0, speed: 0, magnet: 0 },
    talentRanks: { vitality: 0, greed: 0, crit: 0, magnetism: 0 },
    victories: 0,
    runsPlayed: 0,
    totalKills: 0,
    bestSurvivalSec: 0
  };
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(jsonString);
    const raw = parsed && typeof parsed === 'object' ? (parsed.survivor || parsed) : null;
    if (!raw || typeof raw.gold !== 'number' || !Number.isFinite(raw.gold) || raw.gold < 0) {
      return fallback;
    }
    const validWeapons = new Set(['shotgun', 'revolver', 'kunai', 'void_gun']);
    const armoryCaps = { atk: 10, hp: 10, speed: 8, magnet: 8 };
    const armoryRanks = {};
    for (const [k, maxR] of Object.entries(armoryCaps)) {
      const val = Number(raw.armoryRanks?.[k] ?? 0);
      armoryRanks[k] = Number.isFinite(val) ? Math.max(0, Math.min(maxR, Math.round(val))) : 0;
    }
    const talentKeys = ['vitality', 'greed', 'crit', 'magnetism'];
    const talentRanks = {};
    for (const k of talentKeys) {
      const val = Number(raw.talentRanks?.[k] ?? 0);
      talentRanks[k] = Number.isFinite(val) ? Math.max(0, Math.min(5, Math.round(val))) : 0;
    }
    return {
      gold: Math.round(raw.gold),
      blueprints: Number.isFinite(Number(raw.blueprints)) ? Math.max(0, Math.round(Number(raw.blueprints))) : 5,
      selectedWeaponId: validWeapons.has(raw.selectedWeaponId) ? raw.selectedWeaponId : 'shotgun',
      highestChapterUnlocked: Number.isFinite(Number(raw.highestChapterUnlocked))
        ? Math.max(1, Math.min(4, Math.round(Number(raw.highestChapterUnlocked))))
        : 1,
      armoryRanks,
      talentRanks,
      victories: Number.isFinite(Number(raw.victories)) ? Math.max(0, Math.round(Number(raw.victories))) : 0,
      runsPlayed: Number.isFinite(Number(raw.runsPlayed)) ? Math.max(0, Math.round(Number(raw.runsPlayed))) : 0,
      totalKills: Number.isFinite(Number(raw.totalKills)) ? Math.max(0, Math.round(Number(raw.totalKills))) : 0,
      bestSurvivalSec: Number.isFinite(Number(raw.bestSurvivalSec)) ? Math.max(0, Math.round(Number(raw.bestSurvivalSec))) : 0
    };
  } catch {
    return fallback;
  }
}

function parseSurvivorSaveImport(jsonString) {
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return { ok: false, error: 'Paste a valid JSON save payload first.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Save payload must be a JSON object.' };
  }
  if (parsed.version !== undefined && parsed.version !== 1) {
    return { ok: false, error: `Unsupported save version: ${String(parsed.version)}.` };
  }
  const raw = parsed.survivor !== undefined ? parsed.survivor : parsed;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Missing survivor save object.' };
  }
  if (typeof raw.gold !== 'number' || !Number.isFinite(raw.gold) || raw.gold < 0) {
    return { ok: false, error: 'Save field "gold" must be a non-negative number.' };
  }
  const meta = hydrateSurvivorSave(JSON.stringify({ version: 1, survivor: raw }));
  return { ok: true, meta };
}

function serializeBlokemonsSave(state) {
  const s = state && typeof state === 'object' ? state : {};
  const m = s.meta && typeof s.meta === 'object' ? s.meta : {};
  return JSON.stringify({
    version: 1,
    blokemons: {
      meta: {
        xp: Math.max(0, Math.round(Number(m.xp) || 0)),
        flux: Math.max(0, Math.round(Number(m.flux) || 0)),
        distanceMeters: Math.max(0, Math.round(Number(m.distanceMeters) || 0)),
        buddyMeters: Math.max(0, Math.round(Number(m.buddyMeters) || 0)),
        caughtCount: Math.max(0, Math.round(Number(m.caughtCount) || 0)),
        catchStreak: Math.max(0, Math.round(Number(m.catchStreak) || 0)),
        beaconsSpun: Math.max(0, Math.round(Number(m.beaconsSpun) || 0)),
        raidsWon: Math.max(0, Math.round(Number(m.raidsWon) || 0)),
        raidTier: Math.max(1, Math.min(12, Math.round(Number(m.raidTier) || 1))),
        leagueTrophies: Math.max(0, Math.round(Number(m.leagueTrophies) || 0)),
        leagueUnlockedTier: Math.max(1, Math.min(4, Math.round(Number(m.leagueUnlockedTier) || 1))),
        dailyStreak: Math.max(0, Math.min(7, Math.round(Number(m.dailyStreak) || 0))),
        lastCheckinDate: typeof m.lastCheckinDate === 'string' ? m.lastCheckinDate.slice(0, 10) : '',
        orbs: {
          basic: Math.max(0, Math.round(Number(m.orbs?.basic) || 0)),
          ultra: Math.max(0, Math.round(Number(m.orbs?.ultra) || 0)),
          apex: Math.max(0, Math.round(Number(m.orbs?.apex) || 0))
        },
        berries: {
          sweet: Math.max(0, Math.round(Number(m.berries?.sweet) || 0)),
          gold: Math.max(0, Math.round(Number(m.berries?.gold) || 0))
        },
        shards: m.shards && typeof m.shards === 'object' ? m.shards : {},
        dexSeen: m.dexSeen && typeof m.dexSeen === 'object' ? m.dexSeen : {},
        dexCaught: m.dexCaught && typeof m.dexCaught === 'object' ? m.dexCaught : {},
        dexGilded: m.dexGilded && typeof m.dexGilded === 'object' ? m.dexGilded : {},
        dexEvolved: m.dexEvolved && typeof m.dexEvolved === 'object' ? m.dexEvolved : {},
        quests: Array.isArray(m.quests) ? m.quests.slice(0, 3) : []
      },
      activeCreatureUid: typeof s.activeCreatureUid === 'string' ? s.activeCreatureUid : null,
      incubatorEggId: typeof s.incubatorEggId === 'string' ? s.incubatorEggId : null,
      roster: Array.isArray(s.roster) ? s.roster.slice(0, 120) : [],
      eggs: Array.isArray(s.eggs) ? s.eggs.slice(0, 6) : []
    }
  });
}

const BLK_SPECIES_FALLBACK = {
  voltbox: { baseCp: 320, baseHp: 82, baseAtk: 18 },
  mossbrick: { baseCp: 360, baseHp: 108, baseAtk: 15 },
  hydromutt: { baseCp: 345, baseHp: 94, baseAtk: 17 },
  kilnowl: { baseCp: 410, baseHp: 88, baseAtk: 21 },
  signalfin: { baseCp: 390, baseHp: 92, baseAtk: 19 },
  pigeonbolt: { baseCp: 375, baseHp: 84, baseAtk: 20 },
  subwaymole: { baseCp: 445, baseHp: 118, baseAtk: 22 },
  ironcrane: { baseCp: 690, baseHp: 148, baseAtk: 28 }
};

function blkSanitizeCreature(item, idx) {
  if (!item || typeof item !== 'object') return null;
  const speciesId = BLK_SPECIES_FALLBACK[item.speciesId] ? item.speciesId : null;
  if (!speciesId) return null;
  const spec = BLK_SPECIES_FALLBACK[speciesId];
  const level = Math.max(1, Math.min(40, Math.round(Number(item.level) || 1)));
  const iv = Math.max(1, Math.min(15, Math.round(Number(item.iv) || 10)));
  const evolved = Boolean(item.evolved);
  const shiny = Boolean(item.shiny);
  const evoMult = evolved ? 1.48 : 1.0;
  const scale = 1 + (level - 1) * 0.11 + iv * 0.018;
  return {
    uid: typeof item.uid === 'string' && item.uid ? item.uid : `blk_restored_${idx}`,
    speciesId,
    level,
    iv,
    evolved,
    shiny,
    cp: Math.round(spec.baseCp * scale * evoMult),
    maxHp: Math.round(spec.baseHp * (1 + (level - 1) * 0.08 + iv * 0.012) * (evolved ? 1.28 : 1.0)),
    atk: Math.round(spec.baseAtk * (1 + (level - 1) * 0.09 + iv * 0.015) * (evolved ? 1.32 : 1.0)),
    caughtAt: Math.max(0, Math.round(Number(item.caughtAt) || 0))
  };
}

function hydrateBlokemonsSave(jsonString) {
  const validSpecies = Object.keys(BLK_SPECIES_FALLBACK);
  const makeZeros = () => Object.fromEntries(validSpecies.map((k) => [k, 0]));
  const defaultMeta = {
    xp: 0,
    flux: 600,
    distanceMeters: 0,
    buddyMeters: 0,
    caughtCount: 1,
    beaconsSpun: 0,
    raidsWon: 0,
    raidTier: 1,
    orbs: { basic: 18, ultra: 5, apex: 2 },
    berries: { sweet: 4, gold: 2 },
    shards: { ...makeZeros(), voltbox: 6, mossbrick: 4, hydromutt: 4, kilnowl: 2, signalfin: 3, pigeonbolt: 3, subwaymole: 2 },
    dexSeen: { ...makeZeros(), voltbox: 1 },
    dexCaught: { ...makeZeros(), voltbox: 1 },
    dexGilded: makeZeros(),
    dexEvolved: makeZeros(),
    quests: []
  };
  const fallback = {
    meta: defaultMeta,
    activeCreatureUid: null,
    incubatorEggId: null,
    roster: [],
    eggs: []
  };
  if (typeof jsonString !== 'string' || !jsonString.trim()) return fallback;
  try {
    const parsed = JSON.parse(jsonString);
    const raw = parsed && typeof parsed === 'object' ? (parsed.blokemons || parsed) : null;
    const m = raw && raw.meta && typeof raw.meta === 'object' ? raw.meta : null;
    if (!m || typeof m.flux !== 'number' || !Number.isFinite(m.flux) || m.flux < 0) {
      return fallback;
    }
    const shards = {};
    const dexSeen = {};
    const dexCaught = {};
    const dexGilded = {};
    const dexEvolved = {};
    for (const sp of validSpecies) {
      shards[sp] = Math.max(0, Math.round(Number(m.shards?.[sp]) || 0));
      dexSeen[sp] = Math.max(0, Math.round(Number(m.dexSeen?.[sp]) || 0));
      dexCaught[sp] = Math.max(0, Math.round(Number(m.dexCaught?.[sp]) || 0));
      dexGilded[sp] = Math.max(0, Math.round(Number(m.dexGilded?.[sp]) || 0));
      dexEvolved[sp] = Math.max(0, Math.round(Number(m.dexEvolved?.[sp]) || 0));
    }
    const roster = Array.isArray(raw.roster)
      ? raw.roster.map((c, i) => blkSanitizeCreature(c, i)).filter(Boolean).slice(0, 120)
      : [];
    const eggs = Array.isArray(raw.eggs)
      ? raw.eggs
          .filter((e) => e && typeof e === 'object' && typeof e.id === 'string')
          .slice(0, 6)
          .map((e) => ({
            id: e.id,
            targetMeters: e.tier === 'gold' ? 500 : 250,
            progressMeters: Math.max(0, Math.min(500, Number(e.progressMeters) || 0)),
            tier: e.tier === 'gold' ? 'gold' : 'block'
          }))
      : [];
    const validKinds = new Set(['catch', 'beacon', 'walk', 'curve', 'power', 'raid']);
    const quests = Array.isArray(m.quests)
      ? m.quests
          .filter((q) => q && typeof q === 'object' && typeof q.id === 'string' && validKinds.has(q.kind))
          .slice(0, 3)
          .map((q) => ({
            id: q.id,
            kind: q.kind,
            label: typeof q.label === 'string' ? q.label : 'Field Contract',
            target: Math.max(1, Math.round(Number(q.target) || 1)),
            progress: Math.max(0, Number(q.progress) || 0),
            rewardFlux: Math.max(0, Math.round(Number(q.rewardFlux) || 100)),
            rewardOrbs: q.rewardOrbs && typeof q.rewardOrbs === 'object' ? q.rewardOrbs : {},
            rewardBerries: q.rewardBerries && typeof q.rewardBerries === 'object' ? q.rewardBerries : {},
            rewardXp: Math.max(0, Math.round(Number(q.rewardXp) || 100))
          }))
      : [];
    return {
      meta: {
        xp: Math.max(0, Math.round(Number(m.xp) || 0)),
        flux: Math.round(m.flux),
        distanceMeters: Math.max(0, Math.round(Number(m.distanceMeters) || 0)),
        buddyMeters: Math.max(0, Math.round(Number(m.buddyMeters) || 0)),
        caughtCount: Math.max(0, Math.round(Number(m.caughtCount) || 0)),
        catchStreak: Math.max(0, Math.round(Number(m.catchStreak) || 0)),
        beaconsSpun: Math.max(0, Math.round(Number(m.beaconsSpun) || 0)),
        raidsWon: Math.max(0, Math.round(Number(m.raidsWon) || 0)),
        raidTier: Math.max(1, Math.min(12, Math.round(Number(m.raidTier) || 1))),
        leagueTrophies: Math.max(0, Math.round(Number(m.leagueTrophies) || 0)),
        leagueUnlockedTier: Math.max(1, Math.min(4, Math.round(Number(m.leagueUnlockedTier) || 1))),
        dailyStreak: Math.max(0, Math.min(7, Math.round(Number(m.dailyStreak) || 0))),
        lastCheckinDate: typeof m.lastCheckinDate === 'string' ? m.lastCheckinDate.slice(0, 10) : '',
        orbs: {
          basic: Math.max(0, Math.round(Number(m.orbs?.basic) || 0)),
          ultra: Math.max(0, Math.round(Number(m.orbs?.ultra) || 0)),
          apex: Math.max(0, Math.round(Number(m.orbs?.apex) || 0))
        },
        berries: {
          sweet: Math.max(0, Math.round(Number(m.berries?.sweet) || 0)),
          gold: Math.max(0, Math.round(Number(m.berries?.gold) || 0))
        },
        shards,
        dexSeen,
        dexCaught,
        dexGilded,
        dexEvolved,
        quests
      },
      activeCreatureUid: typeof raw.activeCreatureUid === 'string' ? raw.activeCreatureUid : null,
      incubatorEggId: typeof raw.incubatorEggId === 'string' ? raw.incubatorEggId : null,
      roster,
      eggs
    };
  } catch {
    return fallback;
  }
}

function parseBlokemonsSaveImport(jsonString) {
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return { ok: false, error: 'Paste a valid JSON save payload first.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Save payload must be a JSON object.' };
  }
  if (parsed.version !== undefined && parsed.version !== 1) {
    return { ok: false, error: `Unsupported save version: ${String(parsed.version)}.` };
  }
  const raw = parsed.blokemons !== undefined ? parsed.blokemons : parsed;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Missing blokemons save object.' };
  }
  const m = raw.meta;
  if (!m || typeof m !== 'object' || Array.isArray(m)) {
    return { ok: false, error: 'Missing blokemons meta object.' };
  }
  if (typeof m.flux !== 'number' || !Number.isFinite(m.flux) || m.flux < 0) {
    return { ok: false, error: 'Save field "meta.flux" must be a non-negative number.' };
  }
  const hydrated = hydrateBlokemonsSave(JSON.stringify({ version: 1, blokemons: raw }));
  return { ok: true, ...hydrated };
}

// Mobile APK UI & Canvas Controller for Outbreak Protocol (bundled into assets/app.js)

const SURV_SAVE_KEY = 'outbreakprotocol_save_v1';
const PX_PER_UNIT = 18;
const FIXED_DT = 1 / 60;
const MAX_SUBSTEPS = 4;

let survHapticsEnabled = true;
function survHaptic(style) {
  if (!survHapticsEnabled) return;
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.haptic === 'function') {
      window.AndroidBridge.haptic(style);
    }
  } catch {}
}

function loadSavedSurvivorMeta() {
  let raw = '';
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.loadState === 'function') {
      raw = window.AndroidBridge.loadState() || '';
    }
  } catch {}
  if (!raw) {
    try { raw = localStorage.getItem(SURV_SAVE_KEY) || ''; } catch {}
  }
  return hydrateSurvivorSave(raw);
}

function persistSurvivorMeta(metaObj) {
  const json = serializeSurvivorSave(metaObj);
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveState === 'function') {
      window.AndroidBridge.saveState(json);
    }
  } catch {}
  try { localStorage.setItem(SURV_SAVE_KEY, json); } catch {}
}

const survAudio = {
  enabled: true,
  pausedByLifecycle: false,
  ctx: null,
  ensure() {
    if (!this.enabled || this.pausedByLifecycle) return false;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  },
  playTone(freq = 320, endFreq = 120, dur = 0.06, type = 'triangle', vol = 0.04) {
    if (!this.ensure()) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(now);
    o.stop(now + dur);
  },
  playChime() {
    if (!this.ensure()) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, f * 1.02, 0.14, 'triangle', 0.045), idx * 45);
    });
  }
};

// Load illustrated assets (relative paths work offline inside WebView & dist inline script replaces/preloads)
const SURV_IMGS = {};
if (typeof Image !== 'undefined') {
  const imgNames = {
    street: 'img/street_tile.jpg',
    survivor: 'img/survivor.png',
    walker: 'img/walker.png',
    spitter: 'img/spitter.png',
    boss: 'img/boss.png'
  };
  for (const [k, src] of Object.entries(imgNames)) {
    const im = new Image();
    im.src = (window.__SURV_IMG_OVERRIDES && window.__SURV_IMG_OVERRIDES[k]) || src;
    SURV_IMGS[k] = im;
  }
}

function getReadyImg(key) {
  const im = SURV_IMGS[key];
  return im && im.complete && im.naturalWidth > 0 ? im : null;
}

let meta = loadSavedSurvivorMeta();
let currentChapter = meta.highestChapterUnlocked || 1;
let run = createSurvivorRunState({ meta, chapter: currentChapter, seed: Date.now() & 0xffff });
let summaryRecordedForRun = false;
let toastText = '';
let toastTimer = 0;

window.__OUTBREAK_STATE__ = () => ({ meta, run, currentChapter });

// Floating 1-thumb stick & keyboard fallback
let floatingStick = null;
const keysDown = new Set();

const canvas = document.getElementById('survivor-canvas');
const touchHint = document.getElementById('touch-hint');
const canvasCtx = canvas ? canvas.getContext('2d', { alpha: false }) : null;

let canvasMetrics = { left: 0, top: 0, width: 390, height: 680, dpr: 1 };
let vignetteCanvas = null;
let vignetteKey = '';

function refreshCanvasMetrics() {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(260, Math.round(rect.width));
  const h = Math.max(260, Math.round(rect.height));
  canvasMetrics = { left: rect.left, top: rect.top, width: w, height: h, dpr };
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
}

if (canvas) {
  refreshCanvasMetrics();
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => refreshCanvasMetrics());
    ro.observe(canvas);
  }
  window.addEventListener('resize', refreshCanvasMetrics);
  window.addEventListener('orientationchange', () => setTimeout(refreshCanvasMetrics, 120));

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    survAudio.ensure();
    if (touchHint) touchHint.classList.add('is-faded');
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    refreshCanvasMetrics();
    const lx = e.clientX - canvasMetrics.left;
    const ly = e.clientY - canvasMetrics.top;
    floatingStick = { id: e.pointerId, originX: lx, originY: ly, curX: lx, curY: ly, maxR: 52 };
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!floatingStick || e.pointerId !== floatingStick.id) return;
    const lx = e.clientX - canvasMetrics.left;
    const ly = e.clientY - canvasMetrics.top;
    const dx = lx - floatingStick.originX;
    const dy = ly - floatingStick.originY;
    const dist = Math.hypot(dx, dy);
    if (dist > floatingStick.maxR) {
      const pull = dist - floatingStick.maxR;
      floatingStick.originX += (dx / dist) * pull;
      floatingStick.originY += (dy / dist) * pull;
    }
    floatingStick.curX = lx;
    floatingStick.curY = ly;
  });

  const endPointer = (e) => {
    if (floatingStick && e.pointerId === floatingStick.id) {
      floatingStick = null;
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
}

window.addEventListener('keydown', (e) => keysDown.add(e.code));
window.addEventListener('keyup', (e) => keysDown.delete(e.code));

function computeInputVector() {
  if (floatingStick) {
    const dx = floatingStick.curX - floatingStick.originX;
    const dy = floatingStick.curY - floatingStick.originY;
    const d = Math.hypot(dx, dy);
    if (d < 4) return { moveX: 0, moveY: 0 };
    const ratio = Math.min(1, d / floatingStick.maxR);
    return { moveX: (dx / d) * ratio, moveY: (dy / d) * ratio };
  }
  let kx = 0;
  let ky = 0;
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) kx -= 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) kx += 1;
  if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) ky -= 1;
  if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) ky += 1;
  const km = Math.hypot(kx, ky);
  return km > 0 ? { moveX: kx / km, moveY: ky / km } : { moveX: 0, moveY: 0 };
}

function showEventToast(text, duration = 2.2) {
  toastText = text;
  toastTimer = duration;
  const el = document.getElementById('event-toast');
  if (el) {
    el.textContent = text;
    el.classList.remove('is-hidden');
  }
}

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function shortCode(id) {
  const map = {
    shotgun: 'SG',
    revolver: 'RV',
    kunai: 'KN',
    void_gun: 'VG',
    drone_a: 'DA',
    drone_b: 'DB',
    destroyer: 'DY',
    guardian: 'GD',
    soccer_ball: 'SB',
    lightning: 'LT',
    rpg: 'RP',
    molotov: 'ML',
    hi_power_bullet: 'ATK',
    energy_cube: 'CD',
    he_fuel: 'AREA',
    exo_bracer: 'DUR',
    sports_boots: 'SPD',
    kineti_scroll: 'XP',
    oil_bond: 'GOLD'
  };
  return map[id] || id.slice(0, 3).toUpperCase();
}

// Cached DOM refs to eliminate per-frame getElementById churn
const DOM = {
  xpFill: document.getElementById('xp-fill'),
  lv: document.getElementById('hud-lv'),
  clock: document.getElementById('hud-clock'),
  kills: document.getElementById('hud-kills'),
  gold: document.getElementById('hud-gold'),
  hpFill: document.getElementById('hp-fill'),
  hpText: document.getElementById('hp-text'),
  bossBanner: document.getElementById('boss-banner'),
  bossName: document.getElementById('boss-name'),
  bossHpText: document.getElementById('boss-hp-text'),
  bossHpFill: document.getElementById('boss-hp-fill'),
  activeSlots: document.getElementById('active-slots'),
  passiveSlots: document.getElementById('passive-slots'),
  hordePill: document.getElementById('horde-pill'),
  comboHud: document.getElementById('combo-hud'),
  comboCount: document.getElementById('combo-count'),
  comboLabel: document.getElementById('combo-label'),
  comboBarFill: document.getElementById('combo-bar-fill'),
  rushVignette: document.getElementById('rush-vignette'),
  eventToast: document.getElementById('event-toast'),
  draftModal: document.getElementById('draft-modal'),
  draftLvChip: document.getElementById('draft-lv-chip'),
  draftCards: document.getElementById('draft-cards'),
  chestModal: document.getElementById('chest-modal'),
  chestRollsChip: document.getElementById('chest-rolls-chip'),
  chestRewards: document.getElementById('chest-rewards'),
  armoryModal: document.getElementById('armory-modal'),
  summaryModal: document.getElementById('summary-modal'),
  resetModal: document.getElementById('reset-modal')
};

const hudCache = {
  xpPct: '',
  lv: -1,
  clock: '',
  isBoss: false,
  kills: -1,
  gold: -1,
  hpPct: '',
  hpLow: false,
  hpText: '',
  bossHpText: '',
  bossHpPct: '',
  bossName: '',
  actHtml: '',
  pasHtml: '',
  swarmText: '',
  comboVisible: false,
  comboVal: -1,
  comboOverdrive: false,
  comboBarScale: '',
  rushMode: ''
};

let lastDraftRef = null;
let lastChestRef = null;
let lastSummaryKey = '';
let rushEdgeTimer = 0;

function resetHudAndModalCaches() {
  hudCache.xpPct = '';
  hudCache.lv = -1;
  hudCache.clock = '';
  hudCache.kills = -1;
  hudCache.gold = -1;
  hudCache.hpPct = '';
  hudCache.hpText = '';
  hudCache.bossName = '';
  hudCache.actHtml = '';
  hudCache.pasHtml = '';
  hudCache.swarmText = '';
  hudCache.comboVal = -1;
  hudCache.comboBarScale = '';
  hudCache.rushMode = '';
  lastDraftRef = null;
  lastChestRef = null;
  lastSummaryKey = '';
}

function updateHudDom() {
  const p = run.player;
  const xpPct = `${Math.max(0, Math.min(100, (p.xp / Math.max(1, p.xpToNext)) * 100)).toFixed(1)}%`;
  if (xpPct !== hudCache.xpPct) {
    hudCache.xpPct = xpPct;
    DOM.xpFill.style.width = xpPct;
  }
  if (p.level !== hudCache.lv) {
    hudCache.lv = p.level;
    DOM.lv.textContent = `LV ${p.level}`;
  }

  const isBoss = Boolean(run.boss);
  const clockText = isBoss ? 'BOSS' : formatClock(run.chapterTime);
  if (clockText !== hudCache.clock) {
    hudCache.clock = clockText;
    DOM.clock.textContent = clockText;
  }
  if (isBoss !== hudCache.isBoss) {
    hudCache.isBoss = isBoss;
    DOM.clock.classList.toggle('is-boss', isBoss);
    DOM.bossBanner.classList.toggle('is-hidden', !isBoss);
    if (DOM.hordePill) DOM.hordePill.classList.toggle('is-hidden', isBoss);
    if (DOM.comboHud) DOM.comboHud.style.top = isBoss ? '62px' : '10px';
  }

  if (run.kills !== hudCache.kills) {
    hudCache.kills = run.kills;
    DOM.kills.textContent = `${run.kills} KO`;
  }
  const totalGold = (meta.gold || 0) + (run.goldEarned || 0);
  if (totalGold !== hudCache.gold) {
    hudCache.gold = totalGold;
    DOM.gold.textContent = `${totalGold} G`;
  }

  const hpPctNum = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
  const hpPctStr = `${hpPctNum.toFixed(1)}%`;
  if (hpPctStr !== hudCache.hpPct) {
    hudCache.hpPct = hpPctStr;
    DOM.hpFill.style.width = hpPctStr;
  }
  const hpLow = hpPctNum < 35;
  if (hpLow !== hudCache.hpLow) {
    hudCache.hpLow = hpLow;
    DOM.hpFill.classList.toggle('is-low', hpLow);
  }
  const hpText = `${Math.ceil(p.hp)} / ${p.maxHp}`;
  if (hpText !== hudCache.hpText) {
    hudCache.hpText = hpText;
    DOM.hpText.textContent = hpText;
  }

  if (isBoss) {
    const bName = (run.boss.name || 'SECTOR BOSS').toUpperCase();
    if (bName !== hudCache.bossName) {
      hudCache.bossName = bName;
      DOM.bossName.textContent = bName;
    }
    const bHpText = `${Math.max(0, Math.ceil(run.boss.hp))} / ${run.boss.maxHp}`;
    if (bHpText !== hudCache.bossHpText) {
      hudCache.bossHpText = bHpText;
      DOM.bossHpText.textContent = bHpText;
    }
    const bHpPct = `${Math.max(0, Math.min(100, (run.boss.hp / Math.max(1, run.boss.maxHp)) * 100)).toFixed(1)}%`;
    if (bHpPct !== hudCache.bossHpPct) {
      hudCache.bossHpPct = bHpPct;
      DOM.bossHpFill.style.width = bHpPct;
    }
  } else if (DOM.hordePill) {
    const swarmCount = run.enemies.length;
    const swarmText = `${swarmCount} SWARM`;
    if (swarmText !== hudCache.swarmText) {
      hudCache.swarmText = swarmText;
      DOM.hordePill.textContent = swarmText;
    }
  }

  // Combo & Overdrive indicator
  if (DOM.comboHud) {
    const combo = run.comboCount || 0;
    const showCombo = combo >= 3;
    if (showCombo !== hudCache.comboVisible) {
      hudCache.comboVisible = showCombo;
      DOM.comboHud.classList.toggle('is-hidden', !showCombo);
    }
    if (showCombo) {
      const over = (run.overdriveTimer || 0) > 0;
      if (combo !== hudCache.comboVal) {
        hudCache.comboVal = combo;
        DOM.comboCount.textContent = `${combo}x`;
      }
      if (over !== hudCache.comboOverdrive) {
        hudCache.comboOverdrive = over;
        DOM.comboHud.classList.toggle('is-overdrive', over);
        DOM.comboLabel.textContent = over ? 'OVERDRIVE' : 'COMBO';
      }
      const ratio = over
        ? Math.max(0, Math.min(1, run.overdriveTimer / 7.0))
        : Math.max(0, Math.min(1, (run.comboTimer || 0) / 3.4));
      const scaleStr = `scaleX(${ratio.toFixed(2)})`;
      if (scaleStr !== hudCache.comboBarScale) {
        hudCache.comboBarScale = scaleStr;
        DOM.comboBarFill.style.transform = scaleStr;
      }
    }
  }

  // Edge pulse during Overdrive or Horde Rush
  if (DOM.rushVignette) {
    const rushMode = (run.overdriveTimer || 0) > 0 ? 'overdrive' : (rushEdgeTimer > 0 ? 'rush' : '');
    if (rushMode !== hudCache.rushMode) {
      hudCache.rushMode = rushMode;
      DOM.rushVignette.classList.toggle('is-overdrive', rushMode === 'overdrive');
      DOM.rushVignette.classList.toggle('is-rush', rushMode === 'rush');
    }
  }

  // Dirty-checked slot strip (6 active + 6 passive pips)
  const actEntries = Object.values(run.activeSkills || {});
  let actHtml = '';
  for (let i = 0; i < 6; i++) {
    const sk = actEntries[i];
    if (sk) {
      const starText = sk.isEvo ? 'EVO' : `${sk.stars}★`;
      actHtml += `<div class="slot-pip is-filled ${sk.isEvo ? 'is-evo' : ''}"><span>${shortCode(sk.id)}</span><span class="slot-stars">${starText}</span></div>`;
    } else {
      actHtml += '<div class="slot-pip"><span>-</span></div>';
    }
  }
  if (actHtml !== hudCache.actHtml) {
    hudCache.actHtml = actHtml;
    DOM.activeSlots.innerHTML = actHtml;
  }

  const pasEntries = Object.values(run.passiveSupplies || {});
  let pasHtml = '';
  for (let i = 0; i < 6; i++) {
    const ps = pasEntries[i];
    if (ps) {
      pasHtml += `<div class="slot-pip is-passive"><span>${shortCode(ps.id)}</span><span class="slot-stars">${ps.stars}★</span></div>`;
    } else {
      pasHtml += '<div class="slot-pip"><span>-</span></div>';
    }
  }
  if (pasHtml !== hudCache.pasHtml) {
    hudCache.pasHtml = pasHtml;
    DOM.passiveSlots.innerHTML = pasHtml;
  }
}

function renderDraftModal() {
  const draft = run.pendingDraft;
  if (!draft) {
    if (lastDraftRef !== null) {
      lastDraftRef = null;
      DOM.draftModal.classList.add('is-hidden');
    }
    return;
  }
  if (draft === lastDraftRef) return;
  lastDraftRef = draft;
  DOM.draftModal.classList.remove('is-hidden');
  DOM.draftLvChip.textContent = `LV ${draft.level}`;
  DOM.draftCards.innerHTML = draft.options.map((opt) => {
    const cls = opt.isEvo ? 'is-evo' : opt.slotType === 'passive' ? 'is-passive' : '';
    const tag = opt.isEvo ? '6-STAR EVO' : opt.slotType === 'passive' ? 'SUPPLY' : opt.slotType === 'bonus' ? 'BONUS' : 'WEAPON';
    const stars = opt.isEvo ? '★★★★★★ EVO' : `${'★'.repeat(opt.stars)}${'☆'.repeat(Math.max(0, (opt.maxStars || 5) - opt.stars))}`;
    const hint = opt.evoHint ? `<div class="draft-card-hint">EVO Pair: ${opt.evoHint}</div>` : '';
    return `
      <button type="button" class="draft-card ${cls}" data-draft-id="${opt.id}">
        <div class="draft-card-top">
          <span class="draft-card-title">${opt.name}</span>
          <span class="draft-card-tag">${tag}</span>
        </div>
        <div class="draft-card-stars tabular">${stars}</div>
        <div class="draft-card-desc">${opt.desc}</div>
        ${hint}
      </button>
    `;
  }).join('');

  DOM.draftCards.querySelectorAll('[data-draft-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-draft-id');
      chooseDraftOption(run, id);
      survHaptic('light');
      survAudio.playTone(640, 880, 0.08, 'triangle', 0.05);
      renderDraftModal();
      updateHudDom();
    });
  });
}

function renderChestModal() {
  const chest = run.pendingChest;
  if (!chest) {
    if (lastChestRef !== null) {
      lastChestRef = null;
      DOM.chestModal.classList.add('is-hidden');
    }
    return;
  }
  if (chest === lastChestRef) return;
  lastChestRef = chest;
  DOM.chestModal.classList.remove('is-hidden');
  DOM.chestRollsChip.textContent = `x${chest.rolls}`;
  DOM.chestRewards.innerHTML = chest.rewards.map((rw) => {
    const cls = rw.isEvo ? 'is-evo' : rw.slotType === 'passive' ? 'is-passive' : '';
    const tag = rw.isEvo ? 'EVO UNLOCKED' : rw.slotType.toUpperCase();
    return `
      <div class="draft-card ${cls}">
        <div class="draft-card-top">
          <span class="draft-card-title">${rw.name}</span>
          <span class="draft-card-tag">${tag}</span>
        </div>
        <div class="draft-card-desc">${rw.desc}</div>
      </div>
    `;
  }).join('');
}

function renderArmoryModal() {
  const modal = document.getElementById('armory-modal');
  if (modal.classList.contains('is-hidden')) return;

  document.getElementById('armory-meta-sub').textContent =
    `Gold: ${meta.gold} · Blueprints: ${meta.blueprints} · Wins: ${meta.victories}`;

  const wg = document.getElementById('weapon-grid');
  wg.innerHTML = Object.values(PRIMARY_WEAPONS).map((w) => {
    const sel = meta.selectedWeaponId === w.id ? 'is-selected' : '';
    return `
      <button type="button" class="weapon-card ${sel}" data-weapon-id="${w.id}">
        <div class="weapon-name">${w.name}</div>
        <div class="weapon-arch">${w.archetype}</div>
        <div class="weapon-evo">EVO: ${w.evoName}</div>
      </button>
    `;
  }).join('');
  wg.querySelectorAll('[data-weapon-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = selectPrimaryWeapon(meta, btn.getAttribute('data-weapon-id'));
      if (res.ok) {
        meta = res.meta;
        persistSurvivorMeta(meta);
        survHaptic('light');
        renderArmoryModal();
      }
    });
  });

  const cr = document.getElementById('chapter-row');
  cr.innerHTML = CHAPTER_TITLES.map((title, idx) => {
    const chNum = idx + 1;
    const unlocked = chNum <= (meta.highestChapterUnlocked || 1);
    const sel = currentChapter === chNum ? 'is-selected' : '';
    return `<button type="button" class="chapter-btn ${sel}" data-ch="${chNum}" ${unlocked ? '' : 'disabled'}>Ch.${chNum}</button>`;
  }).join('');
  cr.querySelectorAll('[data-ch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentChapter = Number(btn.getAttribute('data-ch')) || 1;
      survHaptic('light');
      renderArmoryModal();
    });
  });

  const ul = document.getElementById('armory-upgrades');
  ul.innerHTML = Object.values(ARMORY_UPGRADES).map((up) => {
    const rank = meta.armoryRanks?.[up.id] || 0;
    const maxed = rank >= up.maxRank;
    const goldCost = up.baseCost + rank * up.costStep;
    const bpCost = Math.floor(rank / 2);
    const afford = !maxed && meta.gold >= goldCost && meta.blueprints >= bpCost;
    const btnText = maxed ? 'MAX' : `${goldCost}G${bpCost > 0 ? ` + ${bpCost}BP` : ''}`;
    return `
      <div class="upgrade-row">
        <div class="upgrade-info">
          <div class="upgrade-name">${up.name} (${rank}/${up.maxRank})</div>
          <div class="upgrade-desc">${up.bonusDesc}</div>
        </div>
        <button type="button" class="btn-buy tabular" data-up-key="${up.id}" ${afford ? '' : 'disabled'}>${btnText}</button>
      </div>
    `;
  }).join('');
  ul.querySelectorAll('[data-up-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = purchaseArmoryUpgrade(meta, btn.getAttribute('data-up-key'));
      if (res.ok) {
        meta = res.meta;
        persistSurvivorMeta(meta);
        survHaptic('medium');
        survAudio.playTone(540, 760, 0.08, 'triangle', 0.05);
        renderArmoryModal();
        updateHudDom();
      }
    });
  });

  const tl = document.getElementById('talent-upgrades');
  if (tl) {
    tl.innerHTML = Object.values(TALENT_UPGRADES).map((up) => {
      const rank = meta.talentRanks?.[up.id] || 0;
      const maxed = rank >= up.maxRank;
      const goldCost = up.baseCost + rank * up.costStep;
      const afford = !maxed && meta.gold >= goldCost;
      const btnText = maxed ? 'MAX' : `${goldCost}G`;
      return `
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-name">${up.name} (${rank}/${up.maxRank})</div>
            <div class="upgrade-desc">${up.bonusDesc}</div>
          </div>
          <button type="button" class="btn-buy tabular" data-talent-key="${up.id}" ${afford ? '' : 'disabled'}>${btnText}</button>
        </div>
      `;
    }).join('');
    tl.querySelectorAll('[data-talent-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = purchaseTalentRank(meta, btn.getAttribute('data-talent-key'));
        if (res.ok) {
          meta = res.meta;
          persistSurvivorMeta(meta);
          survHaptic('medium');
          survAudio.playTone(580, 820, 0.08, 'triangle', 0.05);
          renderArmoryModal();
          updateHudDom();
        }
      });
    });
  }
}

function renderSummaryModal() {
  const modal = DOM.summaryModal;
  if (run.runStatus === 'playing') {
    if (lastSummaryKey !== '') {
      lastSummaryKey = '';
      modal.classList.add('is-hidden');
    }
    return;
  }
  if (!summaryRecordedForRun) {
    meta = recordRunSummary(meta, run);
    persistSurvivorMeta(meta);
    summaryRecordedForRun = true;
  }
  if (!DOM.armoryModal.classList.contains('is-hidden') ||
      !DOM.resetModal.classList.contains('is-hidden')) {
    if (lastSummaryKey !== 'hidden_overlay') {
      lastSummaryKey = 'hidden_overlay';
      modal.classList.add('is-hidden');
    }
    return;
  }
  const key = `${run.runStatus}:${run.kills}:${run.chapter}`;
  if (key === lastSummaryKey) return;
  lastSummaryKey = key;
  modal.classList.remove('is-hidden');
  const won = run.runStatus === 'victory';
  document.getElementById('summary-title').textContent = won ? 'SECTOR CLEARED!' : 'SURVIVOR DOWN';
  document.getElementById('summary-sub').textContent = `${run.chapterTitle} (Ch.${run.chapter})`;
  const badge = document.getElementById('summary-badge');
  badge.textContent = won ? 'VICTORY' : 'DEFEAT';
  badge.classList.toggle('is-defeat', !won);

  const goldBonus = (run.goldEarned || 0) + (won ? 280 * run.chapter : 40);
  const bpBonus = (run.blueprintsEarned || 0) + (won ? 3 + run.chapter : 1);
  document.getElementById('summary-stats').innerHTML = `
    <div class="summary-stat"><div class="summary-stat-label">Survived</div><div class="summary-stat-val tabular">${formatClock(run.chapterTime)}</div></div>
    <div class="summary-stat"><div class="summary-stat-label">Kills</div><div class="summary-stat-val tabular">${run.kills}</div></div>
    <div class="summary-stat"><div class="summary-stat-label">Best Streak</div><div class="summary-stat-val amber-text tabular">${run.bestCombo || 0}x</div></div>
    <div class="summary-stat"><div class="summary-stat-label">Loot</div><div class="summary-stat-val tabular">+${goldBonus}G / +${bpBonus}BP</div></div>
  `;

  const entries = Object.entries(run.damageDealt || {}).sort((a, b) => b[1] - a[1]);
  const topDmg = Math.max(1, entries[0]?.[1] || 1);
  document.getElementById('summary-dmg-bars').innerHTML = entries.slice(0, 6).map(([id, dmg]) => {
    const label = PRIMARY_WEAPONS[id]?.name || ACTIVE_SKILLS[id]?.name || (id === 'destroyer' ? 'Destroyer EVO' : id);
    const pct = Math.min(100, Math.round((dmg / topDmg) * 100));
    return `
      <div class="dmg-row">
        <div class="dmg-row-head"><span>${label}</span><span class="tabular">${dmg.toLocaleString()}</span></div>
        <div class="dmg-bar-track"><div class="dmg-bar-fill" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('');
}

function startFreshRun() {
  summaryRecordedForRun = false;
  floatingStick = null;
  run = createSurvivorRunState({ meta, chapter: currentChapter, seed: Date.now() & 0xffff });
  DOM.armoryModal.classList.add('is-hidden');
  DOM.summaryModal.classList.add('is-hidden');
  DOM.draftModal.classList.add('is-hidden');
  DOM.chestModal.classList.add('is-hidden');
  resetHudAndModalCaches();
  if (typeof resetVfxAndCamera === 'function') resetVfxAndCamera();
  updateHudDom();
}

// Button handlers
document.getElementById('btn-armory').addEventListener('click', () => {
  document.getElementById('armory-modal').classList.remove('is-hidden');
  renderArmoryModal();
});
document.getElementById('btn-close-armory').addEventListener('click', () => {
  document.getElementById('armory-modal').classList.add('is-hidden');
});
document.getElementById('btn-deploy-run').addEventListener('click', () => {
  survHaptic('medium');
  startFreshRun();
});
document.getElementById('btn-claim-chest').addEventListener('click', () => {
  claimSupplyChest(run);
  survHaptic('light');
  renderChestModal();
  updateHudDom();
});
document.getElementById('btn-summary-replay').addEventListener('click', () => {
  survHaptic('medium');
  startFreshRun();
});
document.getElementById('btn-summary-armory').addEventListener('click', () => {
  document.getElementById('summary-modal').classList.add('is-hidden');
  document.getElementById('armory-modal').classList.remove('is-hidden');
  renderArmoryModal();
});

const audioBtn = document.getElementById('btn-audio');
audioBtn.addEventListener('click', () => {
  survAudio.enabled = !survAudio.enabled;
  audioBtn.classList.toggle('is-off', !survAudio.enabled);
  audioBtn.textContent = survAudio.enabled ? 'SFX' : 'MUTE';
});

const hapBtn = document.getElementById('btn-haptics');
hapBtn.addEventListener('click', () => {
  survHapticsEnabled = !survHapticsEnabled;
  hapBtn.classList.toggle('is-off', !survHapticsEnabled);
});

document.getElementById('btn-reset-save').addEventListener('click', () => {
  document.getElementById('reset-modal').classList.remove('is-hidden');
});
document.getElementById('btn-reset-cancel').addEventListener('click', () => {
  document.getElementById('reset-modal').classList.add('is-hidden');
});
document.getElementById('btn-reset-confirm').addEventListener('click', () => {
  meta = createInitialSurvivorMeta();
  currentChapter = 1;
  persistSurvivorMeta(meta);
  document.getElementById('reset-modal').classList.add('is-hidden');
  startFreshRun();
});

// Save Backup (Export / Import JSON)
const backupModal = document.getElementById('backup-modal');
const backupTitle = document.getElementById('backup-title');
const backupSub = document.getElementById('backup-sub');
const backupTextarea = document.getElementById('backup-textarea');
const backupStatus = document.getElementById('backup-status');
const backupExportActions = document.getElementById('backup-export-actions');
const backupImportActions = document.getElementById('backup-import-actions');
const backupFileInput = document.getElementById('backup-file-input');

function setBackupStatus(msg, isError = false) {
  if (!backupStatus) return;
  if (!msg) {
    backupStatus.classList.add('is-hidden');
    backupStatus.textContent = '';
    return;
  }
  backupStatus.textContent = msg;
  backupStatus.classList.toggle('is-error', isError);
  backupStatus.classList.remove('is-hidden');
}

function openBackupModal(mode) {
  if (!backupModal) return;
  setBackupStatus('');
  const isExport = mode === 'export';
  backupTitle.textContent = isExport ? 'EXPORT SAVE' : 'IMPORT SAVE';
  backupSub.textContent = isExport
    ? 'Copy, share, or download your offline JSON progress.'
    : 'Paste exported JSON or load a .json backup file.';
  backupExportActions.classList.toggle('is-hidden', !isExport);
  backupImportActions.classList.toggle('is-hidden', isExport);
  backupTextarea.readOnly = isExport;
  if (isExport) {
    try {
      backupTextarea.value = JSON.stringify(JSON.parse(serializeSurvivorSave(meta)), null, 2);
    } catch {
      backupTextarea.value = serializeSurvivorSave(meta);
    }
  } else {
    backupTextarea.value = '';
  }
  backupModal.classList.remove('is-hidden');
}

document.getElementById('btn-export-save').addEventListener('click', () => {
  survHaptic('light');
  openBackupModal('export');
});

document.getElementById('btn-import-save').addEventListener('click', () => {
  survHaptic('light');
  openBackupModal('import');
});

document.getElementById('btn-close-backup').addEventListener('click', () => {
  backupModal.classList.add('is-hidden');
});

document.getElementById('btn-backup-copy').addEventListener('click', async () => {
  const payload = backupTextarea.value;
  let copied = false;
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.copyText === 'function') {
      copied = Boolean(window.AndroidBridge.copyText(payload));
    }
  } catch {}
  if (!copied && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(payload);
      copied = true;
    } catch {}
  }
  if (!copied) {
    try {
      backupTextarea.focus();
      backupTextarea.select();
      copied = document.execCommand('copy');
    } catch {}
  }
  if (copied) {
    survHaptic('light');
    setBackupStatus('Save JSON copied to clipboard.');
  } else {
    setBackupStatus('Select all and copy manually from the box above.', true);
  }
});

document.getElementById('btn-backup-share').addEventListener('click', () => {
  const payload = backupTextarea.value;
  let shared = false;
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.shareText === 'function') {
      shared = Boolean(window.AndroidBridge.shareText('Outbreak Protocol Save Backup', payload));
    }
  } catch {}
  if (shared) {
    survHaptic('light');
    setBackupStatus('Opened Android share sheet.');
    return;
  }
  try {
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'outbreak-protocol-save.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupStatus('Downloaded outbreak-protocol-save.json.');
  } catch {
    setBackupStatus('Share/download unavailable; use Copy JSON instead.', true);
  }
});

document.getElementById('btn-backup-file').addEventListener('click', () => {
  backupFileInput.value = '';
  backupFileInput.click();
});

backupFileInput.addEventListener('change', () => {
  const file = backupFileInput.files && backupFileInput.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    backupTextarea.value = String(reader.result || '');
    setBackupStatus(`Loaded ${file.name}. Tap Import Save to apply.`);
  };
  reader.onerror = () => {
    setBackupStatus('Could not read the selected file.', true);
  };
  reader.readAsText(file);
});

document.getElementById('btn-backup-apply').addEventListener('click', () => {
  const res = parseSurvivorSaveImport(backupTextarea.value);
  if (!res.ok) {
    survHaptic('light');
    setBackupStatus(res.error, true);
    return;
  }
  meta = res.meta;
  currentChapter = Math.min(currentChapter, meta.highestChapterUnlocked || 1);
  persistSurvivorMeta(meta);
  survHaptic('medium');
  survAudio.playChime();
  renderArmoryModal();
  updateHudDom();
  setBackupStatus(`Imported! Gold: ${meta.gold} · BP: ${meta.blueprints} · Wins: ${meta.victories}`);
});

window.addEventListener('apk-lifecycle', (e) => {
  if (e.detail === 'pause') {
    survAudio.pausedByLifecycle = true;
    keysDown.clear();
    floatingStick = null;
    persistSurvivorMeta(meta);
  } else if (e.detail === 'resume') {
    survAudio.pausedByLifecycle = false;
  }
});

window.__handleAndroidBack = () => {
  for (const id of ['backup-modal', 'reset-modal', 'armory-modal']) {
    const el = document.getElementById(id);
    if (el && !el.classList.contains('is-hidden')) {
      el.classList.add('is-hidden');
      return 'handled';
    }
  }
  return 'exit';
};

const hitScratch = typeof document !== 'undefined' ? document.createElement('canvas') : null;
const hitScratchCtx = hitScratch ? hitScratch.getContext('2d') : null;

// Pre-baked offscreen radial glow stamps (eliminates createRadialGradient during gameplay)
function makeGlowStamp(size, stops) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  const half = size / 2;
  const grad = gctx.createRadialGradient(half, half, size * 0.04, half, half, half);
  for (let i = 0; i < stops.length; i++) {
    grad.addColorStop(stops[i][0], stops[i][1]);
  }
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

const STAMP_VORTEX = makeGlowStamp(128, [
  [0, 'rgba(2, 6, 23, 0.94)'],
  [0.55, 'rgba(56, 189, 248, 0.28)'],
  [1, 'rgba(14, 165, 233, 0)']
]);
const STAMP_DOME = makeGlowStamp(128, [
  [0, 'rgba(2, 6, 23, 0.88)'],
  [0.55, 'rgba(14, 165, 233, 0.45)'],
  [1, 'rgba(14, 165, 233, 0)']
]);
const STAMP_MOLOTOV = makeGlowStamp(128, [
  [0, 'rgba(245, 158, 11, 0.52)'],
  [0.65, 'rgba(234, 88, 12, 0.22)'],
  [1, 'rgba(220, 38, 38, 0)']
]);
const STAMP_FUEL = makeGlowStamp(128, [
  [0, 'rgba(56, 189, 248, 0.54)'],
  [0.65, 'rgba(14, 165, 233, 0.24)'],
  [1, 'rgba(2, 132, 199, 0)']
]);
const STAMP_ELITE_HALO = makeGlowStamp(96, [
  [0, 'rgba(251, 191, 36, 0.55)'],
  [0.55, 'rgba(245, 158, 11, 0.20)'],
  [1, 'rgba(245, 158, 11, 0)']
]);
const STAMP_OVERDRIVE_AURA = makeGlowStamp(128, [
  [0, 'rgba(253, 224, 71, 0.48)'],
  [0.55, 'rgba(245, 158, 11, 0.22)'],
  [1, 'rgba(245, 158, 11, 0)']
]);
const STAMP_BLAST = makeGlowStamp(128, [
  [0, 'rgba(254, 249, 195, 0.78)'],
  [0.45, 'rgba(249, 115, 22, 0.48)'],
  [1, 'rgba(220, 38, 38, 0)']
]);

let streetPattern = null;
let streetTileReady = false;
function ensureStreetPattern(ctx) {
  if (streetTileReady) return streetPattern;
  const img = getReadyImg('street');
  if (!img) return null;
  const tilePx = 280;
  const off = document.createElement('canvas');
  off.width = tilePx;
  off.height = tilePx;
  const octx = off.getContext('2d');
  octx.drawImage(img, 0, 0, tilePx, tilePx);
  // Bake subtle night street tint directly into tile so we skip a full-screen fillRect every frame
  octx.fillStyle = 'rgba(7, 11, 18, 0.38)';
  octx.fillRect(0, 0, tilePx, tilePx);
  streetPattern = ctx.createPattern(off, 'repeat');
  streetTileReady = Boolean(streetPattern);
  return streetPattern;
}

function ensureVignetteCanvas(w, h) {
  const key = `${w}x${h}`;
  if (vignetteCanvas && vignetteKey === key) return vignetteCanvas;
  vignetteKey = key;
  vignetteCanvas = document.createElement('canvas');
  vignetteCanvas.width = w;
  vignetteCanvas.height = h;
  const vctx = vignetteCanvas.getContext('2d');
  const vg = vctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.74);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(5,8,14,0.56)');
  vctx.fillStyle = vg;
  vctx.fillRect(0, 0, w, h);
  return vignetteCanvas;
}

// Zero-GC ring buffers for massive-massacre VFX
const DECAL_MAX = 150;
const decals = new Array(DECAL_MAX);
let decalCursor = 0;
let decalActive = 0;
for (let i = 0; i < DECAL_MAX; i++) {
  decals[i] = { active: false, x: 0, y: 0, r: 0, life: 0, maxLife: 1, kind: 0 };
}

function spawnDecal(x, y, r, maxLife, kind) {
  const d = decals[decalCursor];
  decalCursor = (decalCursor + 1) % DECAL_MAX;
  if (!d.active) decalActive++;
  d.active = true;
  d.x = x;
  d.y = y;
  d.r = r;
  d.life = maxLife;
  d.maxLife = maxLife;
  d.kind = kind; // 0=splatter, 1=scorch, 2=acid
}

const PARTICLE_MAX = 420;
const particles = new Array(PARTICLE_MAX);
let particleCursor = 0;
let particleActive = 0;
for (let i = 0; i < PARTICLE_MAX; i++) {
  particles[i] = { active: false, x: 0, y: 0, vx: 0, vy: 0, size: 2, life: 0, maxLife: 0.3, color: '#fde047', kind: 0 };
}

function spawnParticle(x, y, vx, vy, size, maxLife, color, kind = 0) {
  const pt = particles[particleCursor];
  particleCursor = (particleCursor + 1) % PARTICLE_MAX;
  if (!pt.active) particleActive++;
  pt.active = true;
  pt.x = x;
  pt.y = y;
  pt.vx = vx;
  pt.vy = vy;
  pt.size = size;
  pt.life = maxLife;
  pt.maxLife = maxLife;
  pt.color = color;
  pt.kind = kind; // 0=dot, 1=spark, 2=ring
}

const DMG_MAX = 85;
const dmgNums = new Array(DMG_MAX);
let dmgCursor = 0;
let dmgActive = 0;
for (let i = 0; i < DMG_MAX; i++) {
  dmgNums[i] = { active: false, x: 0, y: 0, vy: -1.6, text: '', life: 0, maxLife: 0.55, crit: false };
}

function spawnDmgNum(x, y, amount, crit) {
  const dn = dmgNums[dmgCursor];
  dmgCursor = (dmgCursor + 1) % DMG_MAX;
  if (!dn.active) dmgActive++;
  dn.active = true;
  dn.x = x + (Math.random() - 0.5) * 0.45;
  dn.y = y - 0.9;
  dn.vy = crit ? -2.4 : -1.7;
  dn.text = String(amount);
  dn.life = crit ? 0.62 : 0.46;
  dn.maxLife = dn.life;
  dn.crit = crit;
}

// Smoothed camera, shake trauma, eased sprite facing/lean & fixed-timestep accumulator
let camX = run.player.x;
let camY = run.player.y;
let camInit = false;
let shakeTrauma = 0;
let shakeOffsetX = 0;
let shakeOffsetY = 0;
let heroFlipScale = 1;
let heroLean = 0;
let dustTimer = 0;
let muzzleFlash = null;
let physAccumulator = 0;
let lastFrameTs = 0;
let fpsEma = 60;
const sortedActors = [];
const HERO_SENTINEL = { __isHero: true };

function resetVfxAndCamera() {
  for (let i = 0; i < DECAL_MAX; i++) decals[i].active = false;
  for (let i = 0; i < PARTICLE_MAX; i++) particles[i].active = false;
  for (let i = 0; i < DMG_MAX; i++) dmgNums[i].active = false;
  decalActive = 0;
  particleActive = 0;
  dmgActive = 0;
  camX = run.player.x;
  camY = run.player.y;
  camInit = true;
  shakeTrauma = 0;
  rushEdgeTimer = 0;
  heroFlipScale = 1;
  heroLean = 0;
  muzzleFlash = null;
  physAccumulator = 0;
}

window.__OUTBREAK_FX__ = () => ({
  decals: decalActive,
  particles: particleActive,
  dmgNums: dmgActive,
  enemies: run.enemies.length,
  camX: Number(camX.toFixed(2)),
  camY: Number(camY.toFixed(2)),
  fps: Math.round(fpsEma)
});

function addShake(amount) {
  shakeTrauma = Math.min(1, shakeTrauma + amount);
}

function updateVfx(dt) {
  if (rushEdgeTimer > 0) rushEdgeTimer = Math.max(0, rushEdgeTimer - dt);

  if (muzzleFlash) {
    muzzleFlash.life -= dt;
    if (muzzleFlash.life <= 0) muzzleFlash = null;
  }

  for (let i = 0; i < DECAL_MAX; i++) {
    const d = decals[i];
    if (!d.active) continue;
    d.life -= dt;
    if (d.life <= 0) { d.active = false; decalActive--; }
  }

  const damp = Math.pow(0.88, dt * 60);
  for (let i = 0; i < PARTICLE_MAX; i++) {
    const pt = particles[i];
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) { pt.active = false; particleActive--; continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= damp;
    pt.vy *= damp;
  }

  for (let i = 0; i < DMG_MAX; i++) {
    const dn = dmgNums[i];
    if (!dn.active) continue;
    dn.life -= dt;
    if (dn.life <= 0) { dn.active = false; dmgActive--; continue; }
    dn.y += dn.vy * dt;
    dn.vy *= Math.pow(0.92, dt * 60);
  }

  // Smooth footstep dust & Overdrive golden embers
  const p = run.player;
  const speedSq = p.vx * p.vx + p.vy * p.vy;
  if (speedSq > 0.2 || (run.overdriveTimer || 0) > 0) {
    dustTimer -= dt;
    if (dustTimer <= 0) {
      if ((run.overdriveTimer || 0) > 0) {
        const ang = Math.random() * Math.PI * 2;
        spawnParticle(
          p.x + Math.cos(ang) * 0.45,
          p.y + Math.sin(ang) * 0.25,
          Math.cos(ang) * 0.9,
          -1.8 - Math.random() * 1.4,
          2.6 + Math.random() * 1.8,
          0.38,
          Math.random() < 0.5 ? '#fde047' : '#f59e0b',
          0
        );
        dustTimer = 0.045;
      } else {
        spawnParticle(
          p.x + (Math.random() - 0.5) * 0.35,
          p.y + 0.1,
          -p.vx * 0.16 + (Math.random() - 0.5) * 0.7,
          -p.vy * 0.16 - 0.4,
          2.4 + Math.random() * 1.8,
          0.28,
          'rgba(148, 163, 184, 0.55)',
          0
        );
        dustTimer = 0.09;
      }
    }
  }

  // Eased horizontal facing flip & subtle velocity banking tilt
  const targetFlip = p.facingX < -0.1 ? -1 : 1;
  heroFlipScale += (targetFlip - heroFlipScale) * (1 - Math.exp(-16 * dt));
  const targetLean = Math.max(-0.14, Math.min(0.14, p.vx * 0.024));
  heroLean += (targetLean - heroLean) * (1 - Math.exp(-14 * dt));

  // Smooth critically-damped camera with subtle velocity look-ahead
  if (!camInit) {
    camX = p.x;
    camY = p.y;
    camInit = true;
  }
  const leadX = p.vx * 0.18;
  const leadY = p.vy * 0.18;
  const follow = 1 - Math.exp(-9.5 * dt);
  camX += (p.x + leadX - camX) * follow;
  camY += (p.y + leadY - camY) * follow;

  // Decaying screen-shake trauma
  if (shakeTrauma > 0) {
    const mag = shakeTrauma * shakeTrauma * 9.5;
    shakeOffsetX = (Math.random() * 2 - 1) * mag;
    shakeOffsetY = (Math.random() * 2 - 1) * mag;
    shakeTrauma = Math.max(0, shakeTrauma - dt * 2.8);
  } else {
    shakeOffsetX = 0;
    shakeOffsetY = 0;
  }
}

function consumeEngineEvents() {
  const evs = run.events;
  if (!evs || evs.length === 0) return;
  let dmgSpawnedThisTick = 0;
  for (let i = 0; i < evs.length; i++) {
    const ev = evs[i];
    if (ev.type === 'fxHit') {
      if (dmgSpawnedThisTick < 5 && (ev.crit || Math.random() < 0.45)) {
        spawnDmgNum(ev.x, ev.y, ev.amount, ev.crit);
        dmgSpawnedThisTick++;
      }
      if (Math.random() < 0.45) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.0 + Math.random() * 3.8;
        spawnParticle(ev.x, ev.y - 0.35, Math.cos(ang) * spd, Math.sin(ang) * spd, ev.crit ? 3.2 : 2.1, 0.22, ev.crit ? '#fde047' : '#fb923c', 1);
      }
    } else if (ev.type === 'fxDeath') {
      const isSpit = ev.kind === 'spitter';
      const isBig = ev.kind === 'boss' || ev.kind === 'elite';
      spawnDecal(ev.x, ev.y, isBig ? 0.95 : 0.48 + Math.random() * 0.2, 6.5, isSpit ? 2 : 0);
      const count = isBig ? 14 : 4;
      const col = isSpit ? '#4ade80' : (isBig ? '#fbbf24' : '#ef4444');
      for (let k = 0; k < count; k++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isBig ? 2.5 : 1.5) + Math.random() * (isBig ? 6.5 : 4.2);
        spawnParticle(ev.x, ev.y - 0.25, Math.cos(ang) * spd, Math.sin(ang) * spd, isBig ? 4.2 : 2.6 + Math.random() * 1.4, isBig ? 0.48 : 0.3, k % 2 === 0 ? col : '#991b1b', 0);
      }
      if (isBig) addShake(0.45);
    } else if (ev.type === 'fxShot') {
      muzzleFlash = { x: ev.x, y: ev.y, ang: ev.ang, heavy: ev.heavy, life: 0.065 };
      if (ev.heavy) addShake(0.14);
      // Tiny brass shell casing spark
      const backAng = ev.ang + Math.PI * 0.65 + (Math.random() - 0.5) * 0.4;
      spawnParticle(ev.x, ev.y - 0.2, Math.cos(backAng) * 3.4, Math.sin(backAng) * 3.4, 2.1, 0.26, '#fde047', 1);
    } else if (ev.type === 'fxBlast') {
      spawnDecal(ev.x, ev.y, ev.radius * 0.72, 7.5, 1);
      spawnParticle(ev.x, ev.y, 0, 0, ev.radius * PX_PER_UNIT, 0.26, ev.kind === 'lightning' ? '#7dd3fc' : '#fb923c', 2);
      const count = ev.kind === 'lightning' ? 7 : 11;
      for (let k = 0; k < count; k++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * 6.5;
        spawnParticle(ev.x, ev.y, Math.cos(ang) * spd, Math.sin(ang) * spd, 3.2 + Math.random() * 2.2, 0.36, ev.kind === 'lightning' ? '#bae6fd' : '#f97316', 1);
      }
      addShake(ev.kind === 'lightning' ? 0.22 : 0.38);
    } else if (ev.type === 'hordeRush') {
      rushEdgeTimer = 4.2;
      addShake(0.42);
      survAudio.playTone(170, 82, 0.32, 'sawtooth', 0.06);
      survHaptic('double');
      showEventToast(`${ev.label} (${ev.count}+)`, 2.5);
    } else if (ev.type === 'overdrive') {
      addShake(0.35);
      survAudio.playChime();
      survHaptic('double');
      showEventToast(`OVERDRIVE! ${ev.streak}x STREAK`, 2.2);
    } else if (ev.type === 'levelUp') {
      survAudio.playChime();
      survHaptic('light');
    } else if (ev.type === 'bossSpawn') {
      addShake(0.65);
      survAudio.playTone(140, 65, 0.35, 'sawtooth', 0.06);
      survHaptic('double');
      showEventToast(`BOSS LOCKDOWN: ${ev.name}`, 2.6);
    } else if (ev.type === 'bossDefeated') {
      addShake(0.8);
      survAudio.playChime();
      survHaptic('double');
    } else if (ev.type === 'magnetPulse') {
      showEventToast('MAGNET SURGE!', 1.5);
    } else if (ev.type === 'bombBlast') {
      addShake(0.95);
      spawnParticle(run.player.x, run.player.y, 0, 0, 260, 0.38, '#fde047', 2);
      survAudio.playTone(120, 40, 0.25, 'sawtooth', 0.07);
      survHaptic('heavy');
      showEventToast('AIRSTRIKE CLEARED!', 1.5);
    } else if (ev.type === 'playerHit') {
      addShake(0.45);
      survHaptic('light');
    }
  }
}

// Pre-baked flipped & white hit-flash sprite caches (zero per-enemy hitScratch copies or scale transforms!)
const spriteVariantCache = new Map();
function getSpriteVariant(key, img, heightPx, flip, flash) {
  const hBucket = Math.round(heightPx);
  const ck = `${key}:${hBucket}`;
  let entry = spriteVariantCache.get(ck);
  if (!entry) {
    const wPx = Math.max(1, Math.round(hBucket * (img.naturalWidth / img.naturalHeight)));
    const makeCanvas = (doFlip, doFlash) => {
      const c = document.createElement('canvas');
      c.width = wPx;
      c.height = hBucket;
      const g = c.getContext('2d');
      if (doFlip) {
        g.translate(wPx, 0);
        g.scale(-1, 1);
      }
      g.drawImage(img, 0, 0, wPx, hBucket);
      if (doFlash) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = 'rgba(255, 255, 255, 0.72)';
        g.fillRect(0, 0, wPx, hBucket);
      }
      return c;
    };
    entry = {
      wPx,
      hPx: hBucket,
      normal: makeCanvas(false, false),
      flipped: makeCanvas(true, false),
      flash: makeCanvas(false, true),
      flippedFlash: makeCanvas(true, true)
    };
    spriteVariantCache.set(ck, entry);
  }
  const c = flash > 0 ? (flip ? entry.flippedFlash : entry.flash) : (flip ? entry.flipped : entry.normal);
  return { c, wPx: entry.wPx, hPx: entry.hPx };
}

function drawWorldSprite(ctx, img, sx, sy, heightPx, flipScaleX, flash, leanRad) {
  const wPx = heightPx * (img.naturalWidth / img.naturalHeight);
  ctx.save();
  ctx.translate(sx, sy);
  if (leanRad) ctx.rotate(leanRad);
  if (flipScaleX !== 1) ctx.scale(flipScaleX, 1);
  ctx.drawImage(img, -wPx / 2, -heightPx * 0.85, wPx, heightPx);
  ctx.restore();
}

function renderCanvasWorld(alpha) {
  if (!canvas || !canvasCtx) return;
  const ctx = canvasCtx;
  const w = canvasMetrics.width;
  const h = canvasMetrics.height;
  const dpr = canvasMetrics.dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const p = run.player;
  const pIx = p.prevX !== undefined ? p.prevX + (p.x - p.prevX) * alpha : p.x;
  const pIy = p.prevY !== undefined ? p.prevY + (p.y - p.prevY) * alpha : p.y;

  const viewCamX = camX + shakeOffsetX / PX_PER_UNIT;
  const viewCamY = camY + shakeOffsetY / PX_PER_UNIT;
  const halfW = w * 0.5;
  const halfH = h * 0.5;
  const cullMarginX = halfW / PX_PER_UNIT + 2.4;
  const cullMarginY = halfH / PX_PER_UNIT + 3.2;

  // 1. Pre-baked night street tile pattern (single fillRect instead of many drawImage calls!)
  const pat = ensureStreetPattern(ctx);
  if (pat) {
    const tilePx = 280;
    const offX = ((-viewCamX * PX_PER_UNIT) % tilePx + tilePx) % tilePx;
    const offY = ((-viewCamY * PX_PER_UNIT) % tilePx + tilePx) % tilePx;
    ctx.save();
    ctx.translate(offX - tilePx, offY - tilePx);
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w + tilePx * 2, h + tilePx * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = '#0e1420';
    ctx.fillRect(0, 0, w, h);
  }

  // 1b. Ground decals (fading splatters & blast craters)
  if (decalActive > 0) {
    for (let i = 0; i < DECAL_MAX; i++) {
      const d = decals[i];
      if (!d.active) continue;
      if (Math.abs(d.x - viewCamX) > cullMarginX || Math.abs(d.y - viewCamY) > cullMarginY) continue;
      const sx = halfW + (d.x - viewCamX) * PX_PER_UNIT;
      const sy = halfH + (d.y - viewCamY) * PX_PER_UNIT;
      const rPx = d.r * PX_PER_UNIT;
      const fade = Math.min(1, d.life / Math.max(0.01, d.maxLife * 0.35));
      ctx.globalAlpha = fade * (d.kind === 1 ? 0.55 : 0.42);
      ctx.fillStyle = d.kind === 1 ? '#090d14' : (d.kind === 2 ? '#166534' : '#7f1d1d');
      ctx.beginPath();
      ctx.ellipse(sx, sy, rPx, rPx * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 2. Boss Cage Electrified Fence & Ground Telegraphs
  if (run.bossCage) {
    const cg = run.bossCage;
    const tlx = halfW + (cg.cx - cg.halfW - viewCamX) * PX_PER_UNIT;
    const tly = halfH + (cg.cy - cg.halfH - viewCamY) * PX_PER_UNIT;
    const brx = halfW + (cg.cx + cg.halfW - viewCamX) * PX_PER_UNIT;
    const bry = halfH + (cg.cy + cg.halfH - viewCamY) * PX_PER_UNIT;
    ctx.save();
    ctx.fillStyle = 'rgba(185, 28, 28, 0.14)';
    ctx.fillRect(0, 0, w, Math.max(0, tly));
    ctx.fillRect(0, bry, w, Math.max(0, h - bry));
    ctx.fillRect(0, Math.max(0, tly), Math.max(0, tlx), Math.max(0, bry - tly));
    ctx.fillRect(brx, Math.max(0, tly), Math.max(0, w - brx), Math.max(0, bry - tly));
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([12, 6]);
    ctx.strokeRect(tlx, tly, brx - tlx, bry - tly);
    ctx.setLineDash([]);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(tlx - 5, tly - 5, 10, 10);
    ctx.fillRect(brx - 5, tly - 5, 10, 10);
    ctx.fillRect(tlx - 5, bry - 5, 10, 10);
    ctx.fillRect(brx - 5, bry - 5, 10, 10);
    ctx.restore();
  }

  if (run.boss && run.boss.telegraph) {
    const b = run.boss;
    const bx = halfW + (b.x - viewCamX) * PX_PER_UNIT;
    const by = halfH + (b.y - viewCamY) * PX_PER_UNIT;
    const tx = halfW + (b.telegraph.tx - viewCamX) * PX_PER_UNIT;
    const ty = halfH + (b.telegraph.ty - viewCamY) * PX_PER_UNIT;
    ctx.save();
    if (b.telegraph.kind === 'charge') {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(bx, by, 58, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Persistent Zones (using pre-baked radial glow stamps — zero per-frame gradients!)
  for (let i = 0; i < run.zones.length; i++) {
    const z = run.zones[i];
    if (Math.abs(z.x - viewCamX) > cullMarginX + z.radius || Math.abs(z.y - viewCamY) > cullMarginY + z.radius) continue;
    const sx = halfW + (z.x - viewCamX) * PX_PER_UNIT;
    const sy = halfH + (z.y - viewCamY) * PX_PER_UNIT;
    const rPx = z.radius * PX_PER_UNIT;
    const dPx = rPx * 2;
    if (z.kind === 'vortex' || z.kind === 'gloom_nova') {
      const stamp = z.shieldDome ? STAMP_DOME : STAMP_VORTEX;
      if (stamp) ctx.drawImage(stamp, sx - rPx, sy - rPx, dPx, dPx);
      if (z.shieldDome) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(sx, sy, rPx, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (z.kind === 'molotov' || z.kind === 'fuel_barrel') {
      const stamp = z.kind === 'fuel_barrel' ? STAMP_FUEL : STAMP_MOLOTOV;
      if (stamp) ctx.drawImage(stamp, sx - rPx, sy - rPx, dPx, dPx);
    } else if (z.kind === 'lightning') {
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(sx + 5, sy - 125);
      ctx.lineTo(sx - 7, sy - 60);
      ctx.lineTo(sx + 4, sy - 26);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.fillStyle = 'rgba(125, 211, 252, 0.25)';
      ctx.beginPath(); ctx.arc(sx, sy, rPx, 0, Math.PI * 2); ctx.fill();
    } else if (z.kind === 'rpg_blast') {
      if (STAMP_BLAST) ctx.drawImage(STAMP_BLAST, sx - rPx, sy - rPx, dPx, dPx);
    }
  }

  // 4. Field Crates & Pickups (culled)
  for (let i = 0; i < run.crates.length; i++) {
    const c = run.crates[i];
    if (Math.abs(c.x - viewCamX) > cullMarginX || Math.abs(c.y - viewCamY) > cullMarginY) continue;
    const sx = halfW + (c.x - viewCamX) * PX_PER_UNIT;
    const sy = halfH + (c.y - viewCamY) * PX_PER_UNIT;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(sx - 8, sy - 6, 18, 18);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(sx - 9, sy - 9, 18, 18);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sx - 9, sy - 9, 18, 18);
    ctx.beginPath();
    ctx.moveTo(sx - 8, sy - 8); ctx.lineTo(sx + 8, sy + 8);
    ctx.moveTo(sx + 8, sy - 8); ctx.lineTo(sx - 8, sy + 8);
    ctx.stroke();
  }

  // Batch XP gems by color for super low Canvas state switches
  const gemBuckets = { green: [], blue: [], gold: [] };
  for (let i = 0; i < run.pickups.length; i++) {
    const pk = run.pickups[i];
    if (Math.abs(pk.x - viewCamX) > cullMarginX || Math.abs(pk.y - viewCamY) > cullMarginY) continue;
    const sx = halfW + (pk.x - viewCamX) * PX_PER_UNIT;
    const sy = halfH + (pk.y - viewCamY) * PX_PER_UNIT;
    if (pk.kind === 'gem_green') gemBuckets.green.push(sx, sy);
    else if (pk.kind === 'gem_blue') gemBuckets.blue.push(sx, sy);
    else if (pk.kind === 'gem_gold') gemBuckets.gold.push(sx, sy);
    else if (pk.kind === 'magnet') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(sx, sy, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 8px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('M', sx, sy + 3);
    } else if (pk.kind === 'meat') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(sx, sy, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef2f2';
      ctx.font = '900 9px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('+', sx, sy + 3.2);
    } else if (pk.kind === 'bomb') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.arc(sx, sy, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.font = '900 8px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('B', sx, sy + 3);
    } else if (pk.kind === 'gold') {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  const drawGemBatch = (coords, color, sz) => {
    if (coords.length === 0) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < coords.length; i += 2) {
      const gx = coords[i];
      const gy = coords[i + 1];
      ctx.moveTo(gx, gy - sz);
      ctx.lineTo(gx + sz * 0.8, gy);
      ctx.lineTo(gx, gy + sz);
      ctx.lineTo(gx - sz * 0.8, gy);
      ctx.closePath();
    }
    ctx.fill();
  };
  drawGemBatch(gemBuckets.green, '#10b981', 4.6);
  drawGemBatch(gemBuckets.blue, '#38bdf8', 5.2);
  drawGemBatch(gemBuckets.gold, '#fbbf24', 6.4);

  // 5. Depth-Sorted Enemies & Player Survivor (zero closure allocation!)
  const tNow = performance.now();
  sortedActors.length = 0;
  for (let i = 0; i < run.enemies.length; i++) {
    const e = run.enemies[i];
    if (Math.abs(e.x - viewCamX) > cullMarginX || Math.abs(e.y - viewCamY) > cullMarginY) continue;
    sortedActors.push(e);
  }
  HERO_SENTINEL.y = pIy;
  sortedActors.push(HERO_SENTINEL);
  sortedActors.sort((a, b) => a.y - b.y);

  const imgWalker = getReadyImg('walker');
  const imgSpitter = getReadyImg('spitter');
  const imgBoss = getReadyImg('boss');
  const imgHero = getReadyImg('survivor');
  const heroIsMoving = (Math.abs(p.vx) + Math.abs(p.vy)) > 0.2;

  for (let i = 0; i < sortedActors.length; i++) {
    const a = sortedActors[i];
    if (a === HERO_SENTINEL) {
      const sx = halfW + (pIx - viewCamX) * PX_PER_UNIT;
      const sy = halfH + (pIy - viewCamY) * PX_PER_UNIT;

      // Overdrive blazing golden aura beneath feet
      if ((run.overdriveTimer || 0) > 0 && STAMP_OVERDRIVE_AURA) {
        const pulse = 54 + Math.sin(tNow / 90) * 6;
        ctx.drawImage(STAMP_OVERDRIVE_AURA, sx - pulse, sy - pulse * 0.52, pulse * 2, pulse);
      }

      // Directional aim reticle under feet (decoupled facingDir)
      const ang = Math.atan2(p.facingY, p.facingX);
      ctx.save();
      ctx.translate(sx, sy + 3);
      ctx.rotate(ang);
      ctx.fillStyle = (run.overdriveTimer || 0) > 0 ? '#fde047' : 'rgba(245, 158, 11, 0.9)';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(12, -6);
      ctx.lineTo(15, 0);
      ctx.lineTo(12, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.ellipse(sx, sy + 3, 14, 6.5, 0, 0, Math.PI * 2); ctx.fill();

      if (imgHero) {
        const moveBob = heroIsMoving ? Math.sin(tNow / 95) * 2.2 : 0;
        if (p.hitInvuln > 0) ctx.globalAlpha = 0.62;
        drawWorldSprite(ctx, imgHero, sx, sy + moveBob, 46, heroFlipScale, 0, heroLean);
        if (p.hitInvuln > 0) ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(sx, sy - 14, 12, 0, Math.PI * 2); ctx.fill();
      }

      // Hovering autonomous Drones
      if (run.activeSkills.drone_a || run.activeSkills.destroyer) {
        const dx = sx - 20;
        const dy = sy - 36 + Math.sin(tNow / 180) * 2.5;
        ctx.fillStyle = run.activeSkills.destroyer ? '#991b1b' : '#cbd5e1';
        ctx.beginPath(); ctx.arc(dx, dy, 4.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(dx, dy, 2, 0, Math.PI * 2); ctx.fill();
      }
      if (run.activeSkills.drone_b || run.activeSkills.destroyer) {
        const dx = sx + 20;
        const dy = sy - 36 + Math.cos(tNow / 180) * 2.5;
        ctx.fillStyle = run.activeSkills.destroyer ? '#991b1b' : '#1e293b';
        ctx.beginPath(); ctx.arc(dx, dy, 4.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(dx, dy, 2, 0, Math.PI * 2); ctx.fill();
      }

      // Revolver cylinder / reload HUD bar right above survivor
      if (p.primaryWeaponId === 'revolver') {
        const barY = sy - 50;
        if (p.reloadTimer > 0) {
          const prog = 1 - p.reloadTimer / p.reloadDuration;
          ctx.fillStyle = 'rgba(15,23,42,0.9)'; ctx.fillRect(sx - 16, barY, 32, 4);
          ctx.fillStyle = '#38bdf8'; ctx.fillRect(sx - 16, barY, 32 * Math.max(0, prog), 4);
        } else {
          for (let ci = 0; ci < p.maxClip; ci++) {
            ctx.fillStyle = ci < p.clipAmmo ? '#fbbf24' : '#334155';
            ctx.fillRect(sx - 14 + ci * 5, barY, 3.5, 3.5);
          }
        }
      }
      continue;
    }

    // Enemy sprite rendering with smooth interpolation & zero shadowBlur
    const ex = a.prevX !== undefined ? a.prevX + (a.x - a.prevX) * alpha : a.x;
    const ey = a.prevY !== undefined ? a.prevY + (a.y - a.prevY) * alpha : a.y;
    const sx = halfW + (ex - viewCamX) * PX_PER_UNIT;
    const sy = halfH + (ey - viewCamY) * PX_PER_UNIT;

    const kind = a.kind;
    const baseH = kind === 'boss' ? 92 : kind === 'elite' ? 54 : kind === 'runner' ? 32 : 38;
    const img = kind === 'boss' ? imgBoss : kind === 'spitter' ? imgSpitter : imgWalker;

    // Ground contact shadow
    ctx.fillStyle = kind === 'runner' ? 'rgba(127, 29, 29, 0.42)' : 'rgba(0,0,0,0.42)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 1.5, baseH * 0.30, baseH * 0.13, 0, 0, Math.PI * 2); ctx.fill();

    // Elite golden aura stamp (10x faster than ctx.shadowBlur!)
    if (kind === 'elite' && STAMP_ELITE_HALO) {
      ctx.drawImage(STAMP_ELITE_HALO, sx - 36, sy - 44, 72, 62);
    }

    if (img) {
      const freq = kind === 'runner' ? 105 : 155;
      const bob = Math.sin(tNow / freq + ex * 2.1) * (kind === 'runner' ? 2.2 : 1.4);
      const vKey = kind === 'boss' ? 'boss' : kind === 'spitter' ? 'spitter' : 'walker';
      const spr = getSpriteVariant(vKey, img, baseH, pIx > ex, a.hitFlash);
      ctx.drawImage(spr.c, sx - spr.wPx * 0.5, sy + bob - spr.hPx * 0.85, spr.wPx, spr.hPx);
    } else {
      ctx.fillStyle = kind === 'boss' ? '#dc2626' : kind === 'runner' ? '#fb7185' : '#f97316';
      ctx.beginPath(); ctx.arc(sx, sy - baseH * 0.3, baseH * 0.3, 0, Math.PI * 2); ctx.fill();
    }

    if (kind === 'elite' && a.hp < a.maxHp) {
      const bw = 38;
      const by = sy - baseH * 0.94;
      ctx.fillStyle = '#0f172a'; ctx.fillRect(sx - bw / 2, by, bw, 4);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(sx - bw / 2, by, bw * Math.max(0, a.hp / a.maxHp), 4);
    }
  }

  // 6. Spinning Orbiters (Guardian Sawblades)
  for (let i = 0; i < run.orbiters.length; i++) {
    const ob = run.orbiters[i];
    const sx = halfW + (ob.x - viewCamX) * PX_PER_UNIT;
    const sy = halfH + (ob.y - viewCamY) * PX_PER_UNIT;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(tNow * 0.02);
    ctx.fillStyle = ob.evo ? '#f59e0b' : '#38bdf8';
    ctx.beginPath();
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const rad = k % 2 === 0 ? 11 : 6.8;
      if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 7. Muzzle Flash Cone
  if (muzzleFlash) {
    const mx = halfW + (muzzleFlash.x - viewCamX) * PX_PER_UNIT;
    const my = halfH + (muzzleFlash.y - viewCamY) * PX_PER_UNIT;
    ctx.save();
    ctx.translate(mx, my - 10);
    ctx.rotate(muzzleFlash.ang);
    ctx.globalAlpha = Math.max(0, muzzleFlash.life / 0.065);
    ctx.fillStyle = muzzleFlash.heavy ? '#fef08a' : '#fde047';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(muzzleFlash.heavy ? 24 : 15, muzzleFlash.heavy ? -10 : -5);
    ctx.lineTo(muzzleFlash.heavy ? 24 : 15, muzzleFlash.heavy ? 10 : 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 8. Player Projectiles (interpolated) & Enemy Bullets
  for (let i = 0; i < run.projectiles.length; i++) {
    const pr = run.projectiles[i];
    const px = pr.prevX !== undefined ? pr.prevX + (pr.x - pr.prevX) * alpha : pr.x;
    const py = pr.prevY !== undefined ? pr.prevY + (pr.y - pr.prevY) * alpha : pr.y;
    if (Math.abs(px - viewCamX) > cullMarginX || Math.abs(py - viewCamY) > cullMarginY) continue;
    const sx = halfW + (px - viewCamX) * PX_PER_UNIT;
    const sy = halfH + (py - viewCamY) * PX_PER_UNIT;
    if (pr.kind === 'soccer_ball' || pr.kind === 'quantum_ball') {
      ctx.fillStyle = pr.kind === 'quantum_ball' ? '#22d3ee' : '#f8fafc';
      ctx.beginPath(); ctx.arc(sx, sy, pr.radius * PX_PER_UNIT, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6; ctx.stroke();
    } else {
      const ang = Math.atan2(pr.vy, pr.vx);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      if (pr.kind === 'gatling' || pr.kind === 'slug' || pr.kind === 'reaper_slug') {
        ctx.fillStyle = pr.kind === 'reaper_slug' ? '#ef4444' : '#fde047';
        ctx.fillRect(-11, -1.8, 22, 3.6);
      } else if (pr.kind === 'kunai' || pr.kind === 'shuriken') {
        ctx.fillStyle = pr.kind === 'shuriken' ? '#38bdf8' : '#e2e8f0';
        ctx.beginPath(); ctx.moveTo(7.5, 0); ctx.lineTo(-5.5, -3.5); ctx.lineTo(-5.5, 3.5); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = pr.kind === 'destroyer_missile' ? '#ef4444' : '#fbbf24';
        ctx.fillRect(-5.5, -2, 11, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(1.5, -1.1, 3.5, 2.2);
      }
      ctx.restore();
    }
  }

  for (let i = 0; i < run.enemyProjectiles.length; i++) {
    const ep = run.enemyProjectiles[i];
    if (Math.abs(ep.x - viewCamX) > cullMarginX || Math.abs(ep.y - viewCamY) > cullMarginY) continue;
    const sx = halfW + (ep.x - viewCamX) * PX_PER_UNIT;
    const sy = halfH + (ep.y - viewCamY) * PX_PER_UNIT;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fecaca';
    ctx.beginPath(); ctx.arc(sx, sy, 2, 0, Math.PI * 2); ctx.fill();
  }

  // 9. Pooled Particles (sparks, death bursts, shockwave rings)
  if (particleActive > 0) {
    for (let i = 0; i < PARTICLE_MAX; i++) {
      const pt = particles[i];
      if (!pt.active) continue;
      if (Math.abs(pt.x - viewCamX) > cullMarginX + 4 || Math.abs(pt.y - viewCamY) > cullMarginY + 4) continue;
      const sx = halfW + (pt.x - viewCamX) * PX_PER_UNIT;
      const sy = halfH + (pt.y - viewCamY) * PX_PER_UNIT;
      const t = pt.life / pt.maxLife;
      ctx.globalAlpha = Math.max(0, t);
      if (pt.kind === 2) {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 3.5 * t + 1;
        ctx.beginPath();
        ctx.arc(sx, sy, pt.size * (1.25 - t * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        const r = Math.max(1, pt.size * (pt.kind === 1 ? 1 : t));
        ctx.fillRect(sx - r * 0.5, sy - r * 0.5, r, r);
      }
    }
    ctx.globalAlpha = 1;
  }

  // 10. Pooled Floating Damage Numbers
  if (dmgActive > 0) {
    ctx.textAlign = 'center';
    for (let i = 0; i < DMG_MAX; i++) {
      const dn = dmgNums[i];
      if (!dn.active) continue;
      if (Math.abs(dn.x - viewCamX) > cullMarginX || Math.abs(dn.y - viewCamY) > cullMarginY) continue;
      const sx = halfW + (dn.x - viewCamX) * PX_PER_UNIT;
      const sy = halfH + (dn.y - viewCamY) * PX_PER_UNIT;
      const t = dn.life / dn.maxLife;
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.font = dn.crit ? '900 13px system-ui, sans-serif' : '800 10px system-ui, sans-serif';
      ctx.fillStyle = '#090d14';
      ctx.fillText(dn.text, sx + 1, sy + 1);
      ctx.fillStyle = dn.crit ? '#fde047' : '#f8fafc';
      ctx.fillText(dn.text, sx, sy);
    }
    ctx.globalAlpha = 1;
  }

  // 11. Cached Ambient Vignette (single drawImage!)
  const vig = ensureVignetteCanvas(w, h);
  if (vig) ctx.drawImage(vig, 0, 0, w, h);

  // 12. Floating 1-Thumb Virtual Stick Overlay
  if (floatingStick) {
    const { originX, originY, curX, curY, maxR } = floatingStick;
    const dx = curX - originX;
    const dy = curY - originY;
    const d = Math.hypot(dx, dy);
    const cd = Math.min(maxR, d);
    const kx = d > 1 ? originX + (dx / d) * cd : originX;
    const ky = d > 1 ? originY + (dy / d) * cd : originY;
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(originX, originY, maxR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.88)';
    ctx.beginPath(); ctx.arc(kx, ky, 18, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function tickFrame(ts) {
  const rawDt = lastFrameTs ? (ts - lastFrameTs) / 1000 : FIXED_DT;
  const dt = Math.min(0.06, Math.max(0.001, rawDt));
  lastFrameTs = ts;
  fpsEma = fpsEma * 0.92 + (1 / Math.max(0.004, rawDt)) * 0.08;

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0 && DOM.eventToast) {
      DOM.eventToast.classList.add('is-hidden');
    }
  }

  const armoryOpen = !DOM.armoryModal.classList.contains('is-hidden');
  const resetOpen = !DOM.resetModal.classList.contains('is-hidden');
  const playing = !armoryOpen && !resetOpen && run.runStatus === 'playing' && !run.pendingDraft && !run.pendingChest;

  let alpha = 1;
  if (playing) {
    physAccumulator += dt;
    const input = computeInputVector();
    const viewHalfW = Math.max(7.5, canvasMetrics.width / (2 * PX_PER_UNIT));
    const viewHalfH = Math.max(12.0, canvasMetrics.height / (2 * PX_PER_UNIT));
    const stepArg = { moveX: input.moveX, moveY: input.moveY, viewHalfW, viewHalfH };

    let substeps = 0;
    while (physAccumulator >= FIXED_DT && substeps < MAX_SUBSTEPS) {
      stepSurvivorWorld(run, FIXED_DT, stepArg);
      consumeEngineEvents();
      physAccumulator -= FIXED_DT;
      substeps++;
    }
    if (substeps === MAX_SUBSTEPS) physAccumulator = 0;
    alpha = physAccumulator / FIXED_DT;
    updateVfx(dt);
  } else {
    physAccumulator = 0;
  }

  renderCanvasWorld(alpha);
  updateHudDom();
  renderDraftModal();
  renderChestModal();
  renderSummaryModal();

  requestAnimationFrame(tickFrame);
}

// Dismiss splash smoothly on first paint
setTimeout(() => {
  const sp = document.getElementById('boot-splash');
  if (sp) {
    sp.classList.add('is-fading');
    setTimeout(() => { sp.style.display = 'none'; }, 380);
  }
}, 820);

updateHudDom();
requestAnimationFrame(tickFrame);

})();


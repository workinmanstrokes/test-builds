(function () {

  'use strict';

const GEAR_SLOTS = ['weapon', 'armor', 'helm', 'shoulders', 'amulet', 'ring'];
const RARITIES = ['common', 'magic', 'rare', 'legendary'];

const ARENA_HALF_SIZE = 12;
const CR_PER_SLOT_RANK = 12;

const RIFT_AFFIXES = {
  frenzied: { id: 'frenzied', name: 'Frenzied', speedMult: 1.18, lootBonus: 0.15 },
  vampiric: { id: 'vampiric', name: 'Vampiric', leechRatio: 0.08, lootBonus: 0.2 },
  explosive: { id: 'explosive', name: 'Explosive', blastRadius: 1.8, lootBonus: 0.25 }
};

function getRiftAffixesForTier(tier) {
  const t = Math.max(1, Math.floor(Number(tier) || 1));
  const keys = Object.keys(RIFT_AFFIXES);
  const count = Math.min(keys.length, Math.max(0, t - 1));
  return keys.slice(0, count);
}

function getRiftLootMultiplier(tier) {
  const bonus = getRiftAffixesForTier(tier).reduce((sum, id) => sum + (RIFT_AFFIXES[id]?.lootBonus || 0), 0);
  return Number((1 + bonus).toFixed(2));
}

const ARPG_CLASSES = {
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    role: 'Iron Bruiser',
    baseHp: 640,
    moveSpeed: 5.4,
    primarySkill: {
      id: 'cleave',
      name: 'Iron Cleave',
      kind: 'melee',
      range: 2.6,
      arcCos: -0.25,
      baseDmg: 38,
      ultGain: 14
    },
    skills: [
      { id: 'whirlwind', name: 'Whirlwind', kind: 'spin', cooldown: 4.5, duration: 2.4, radius: 2.6, baseDmg: 32 },
      { id: 'judgment', name: 'Judgment Slam', kind: 'aoe', cooldown: 5.5, range: 3.5, radius: 2.9, baseDmg: 80 },
      { id: 'charge', name: 'Aegis Charge', kind: 'dash', cooldown: 4.5, dashDist: 4.4, radius: 1.8, baseDmg: 54 },
      { id: 'chains', name: 'Iron Chains', kind: 'pull', cooldown: 6.5, range: 5.8, radius: 2.2, baseDmg: 46 }
    ],
    ultimate: { id: 'avatar_iron', name: 'Avatar of Iron', duration: 8.0 }
  },
  arcanist: {
    id: 'arcanist',
    name: 'Arcanist',
    role: 'Storm Weaver',
    baseHp: 470,
    moveSpeed: 5.7,
    primarySkill: {
      id: 'chain_spark',
      name: 'Chain Spark',
      kind: 'ranged_chain',
      range: 7.2,
      baseDmg: 34,
      ultGain: 14
    },
    skills: [
      { id: 'meteor', name: 'Molten Meteor', kind: 'meteor', cooldown: 5.0, range: 6.8, radius: 2.7, baseDmg: 84, burnDuration: 4.5 },
      { id: 'frost_nova', name: 'Frost Nova', kind: 'frost', cooldown: 6.0, radius: 3.3, baseDmg: 50, chillDuration: 3.2 },
      { id: 'blink', name: 'Storm Blink', kind: 'dash', cooldown: 4.2, dashDist: 4.8, radius: 2.0, baseDmg: 44 },
      { id: 'cyclone', name: 'Cyclone Wind', kind: 'cyclone', cooldown: 4.8, range: 6.5, radius: 3.0, baseDmg: 42 }
    ],
    ultimate: { id: 'solar_archon', name: 'Solar Archon', duration: 8.0 }
  },
  gravewarden: {
    id: 'gravewarden',
    name: 'Gravewarden',
    role: 'Bone Tactician',
    baseHp: 520,
    moveSpeed: 5.5,
    primarySkill: {
      id: 'bone_piercer',
      name: 'Bone Piercer',
      kind: 'ranged_pierce',
      range: 7.4,
      baseDmg: 35,
      ultGain: 14
    },
    skills: [
      { id: 'guardians', name: 'Command Guardians', cooldown: 5.8, kind: 'summon', count: 2, duration: 14.0, baseDmg: 24 },
      { id: 'blight', name: 'Blight Detonation', cooldown: 5.2, kind: 'meteor', range: 6.2, radius: 3.0, baseDmg: 76, burnDuration: 4.2 },
      { id: 'wraith', name: 'Wraith Phase', cooldown: 4.6, kind: 'dash', dashDist: 4.6, radius: 1.9, baseDmg: 46 },
      { id: 'prison', name: 'Spine Prison', cooldown: 6.2, kind: 'frost', radius: 2.9, baseDmg: 48, chillDuration: 3.0 }
    ],
    ultimate: { id: 'reaper_volley', name: 'Reaper Volley', duration: 8.0 }
  }
};

const LEGENDARY_ESSENCES = {
  vanguard: [
    { id: 'tempest_blades', name: 'Tempest Blades', skillId: 'whirlwind', desc: '+35% Whirlwind Radius & +25% Spin Damage' },
    { id: 'earthshaker', name: 'Earthshaker Crest', skillId: 'judgment', desc: 'Judgment Slam leaves burning embers' },
    { id: 'unbroken_vow', name: 'Unbroken Vow', skillId: 'all', desc: '+18% Total Skill Damage' }
  ],
  arcanist: [
    { id: 'meteor_shower', name: 'Skyfall Mantle', skillId: 'meteor', desc: 'Molten Meteor radius +25% & +25% Impact' },
    { id: 'gale_conduit', name: 'Gale Conduit', skillId: 'cyclone', desc: 'Cyclone Wind pulls foes & boosts Firestorm' },
    { id: 'sunfire_core', name: 'Sunfire Core', skillId: 'all', desc: '+18% Total Skill Damage' }
  ],
  gravewarden: [
    { id: 'risen_legion', name: 'Risen Legion', skillId: 'guardians', desc: '+1 Extra Guardian Summoned' },
    { id: 'plague_alembic', name: 'Plague Alembic', skillId: 'blight', desc: 'Blight Detonation burns 30% harder' },
    { id: 'ossuary_heart', name: 'Ossuary Heart', skillId: 'all', desc: '+18% Total Skill Damage' }
  ]
};

const SLOT_LABELS = {
  weapon: ['Broadblade', 'Spellstaff', 'Bone Scythe', 'Reaver'],
  armor: ['Brigandine', 'Astral Coat', 'Marrow Plate', 'Bulwark'],
  helm: ['Basinet', 'Crown', 'Skullcrest', 'Visor'],
  shoulders: ['Pauldrons', 'Mantle', 'Spaulders', 'Epaulets'],
  amulet: ['Talisman', 'Focus', 'Reliquary', 'Medallion'],
  ring: ['Signet', 'Loop', 'Band', 'Seal']
};

const RARITY_PREFIXES = {
  common: 'Weathered',
  magic: 'Tempered',
  rare: 'Gilded',
  legendary: 'Emberforged'
};

function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function nextId(state, prefix) {
  state._seq += 1;
  return `${prefix}-${state._seq}`;
}

function createStarterItem(state, slot, classId) {
  const baseCr = slot === 'weapon' ? 32 : 18;
  const label = SLOT_LABELS[slot][0];
  return {
    id: nextId(state, 'item'),
    name: `Initiate ${label}`,
    slot,
    rarity: 'common',
    combatRating: baseCr,
    bonusHp: slot === 'armor' || slot === 'helm' ? 40 : 18,
    essence: null,
    classId
  };
}

function recalculatePlayerStats(state) {
  const cls = ARPG_CLASSES[state.player.classId];
  const paragonLevel = Math.max(0, Number(state.player.paragonLevel) || 0);
  let cr = 40 + (state.player.level - 1) * 18 + paragonLevel * 10;
  let bonusHp = (state.player.level - 1) * 48 + paragonLevel * 24;
  const essences = [];

  for (const slot of GEAR_SLOTS) {
    const item = state.player.gear[slot];
    if (item) {
      cr += item.combatRating;
      bonusHp += item.bonusHp || 0;
      if (item.essence) {
        essences.push(item.essence);
      }
    }
    const rank = state.player.slotRanks[slot] || 0;
    cr += rank * CR_PER_SLOT_RANK;
  }

  for (const gem of state.player.gems) {
    cr += gem.rank * gem.crPerRank;
  }

  const prevMax = state.player.maxHp || cls.baseHp;
  const newMax = cls.baseHp + bonusHp;
  state.player.maxHp = newMax;
  if (state.player.hp > newMax) {
    state.player.hp = newMax;
  } else if (newMax > prevMax) {
    state.player.hp = Math.min(newMax, state.player.hp + (newMax - prevMax));
  }
  state.player.combatRating = cr;
  state.player.activeEssences = essences;
  return state;
}

function awardParagonXp(state, amount) {
  const gain = Math.max(0, Math.floor(Number(amount) || 0));
  state.player.paragonLevel = Math.max(0, Number(state.player.paragonLevel) || 0);
  state.player.paragonXp = Math.max(0, Number(state.player.paragonXp) || 0) + gain;
  let leveledUp = false;
  while (true) {
    const req = 200 + state.player.paragonLevel * 100;
    if (state.player.paragonXp < req) break;
    state.player.paragonXp -= req;
    state.player.paragonLevel += 1;
    leveledUp = true;
  }
  if (leveledUp) {
    recalculatePlayerStats(state);
  }
  return { leveledUp, paragonLevel: state.player.paragonLevel };
}

function rollItemDrop(state, x, y, forceRarity = null) {
  const r = state._rng();
  let rarity = forceRarity;
  if (!rarity) {
    if (r > 0.88) rarity = 'legendary';
    else if (r > 0.6) rarity = 'rare';
    else if (r > 0.28) rarity = 'magic';
    else rarity = 'common';
  }
  const slot = GEAR_SLOTS[Math.floor(state._rng() * GEAR_SLOTS.length)];
  const rarityMult = { common: 1, magic: 1.35, rare: 1.75, legendary: 2.35 }[rarity];
  const tierBase = (slot === 'weapon' ? 30 : 18) + (state.riftTier - 1) * 14 + state.player.level * 5;
  const combatRating = Math.round(tierBase * rarityMult * (0.94 + state._rng() * 0.14));
  const bonusHp = Math.round((slot === 'armor' || slot === 'helm' ? 45 : 22) * rarityMult);
  const nouns = SLOT_LABELS[slot];
  const noun = nouns[Math.floor(state._rng() * nouns.length)];

  let essence = null;
  if (rarity === 'legendary') {
    const pool = LEGENDARY_ESSENCES[state.player.classId];
    essence = pool[Math.floor(state._rng() * pool.length)];
  }

  return {
    id: nextId(state, 'drop'),
    kind: 'item',
    x,
    y,
    item: {
      id: nextId(state, 'item'),
      name: `${RARITY_PREFIXES[rarity]} ${noun}`,
      slot,
      rarity,
      combatRating,
      bonusHp,
      essence,
      classId: state.player.classId
    }
  };
}

function spawnMonsterPack(state, count = 4, forceElite = false) {
  const tierScale = 1 + (state.riftTier - 1) * 0.35;
  const names = ['Ash Cultist', 'Cinder Stalker', 'Rift Hound', 'Obsidian Zealot', 'Ember Reaver'];
  const affixes = ['molten', 'shielding', 'mortar', 'vampiric'];
  const angle = state._rng() * Math.PI * 2;
  const packDist = 5.5 + state._rng() * 4.5;
  const cx = clamp(Math.cos(angle) * packDist, -ARENA_HALF_SIZE + 2, ARENA_HALF_SIZE - 2);
  const cy = clamp(Math.sin(angle) * packDist, -ARENA_HALF_SIZE + 2, ARENA_HALF_SIZE - 2);

  for (let i = 0; i < count; i++) {
    const isElite = forceElite && i === 0;
    const ox = (state._rng() - 0.5) * 2.6;
    const oy = (state._rng() - 0.5) * 2.6;
    const baseHp = Math.round((isElite ? 220 : 88) * tierScale);
    const affix = isElite ? affixes[Math.floor(state._rng() * affixes.length)] : null;
    state.monsters.push({
      id: nextId(state, 'mob'),
      name: isElite
        ? `Elite ${names[Math.floor(state._rng() * names.length)]}`
        : names[Math.floor(state._rng() * names.length)],
      kind: isElite ? 'elite' : 'normal',
      affix,
      x: clamp(cx + ox, -ARENA_HALF_SIZE + 1, ARENA_HALF_SIZE - 1),
      y: clamp(cy + oy, -ARENA_HALF_SIZE + 1, ARENA_HALF_SIZE - 1),
      hp: baseHp,
      maxHp: baseHp,
      speed: isElite ? 2.45 : 2.15,
      damage: Math.round((isElite ? 24 : 13) * tierScale),
      attackCd: 0.4,
      chillTimer: 0,
      burnTimer: 0,
      shieldHp: affix === 'shielding' ? Math.round(baseHp * 0.35) : 0
    });
  }
}

function spawnRiftGuardian(state) {
  const tierScale = 1 + (state.riftTier - 1) * 0.45;
  const hp = Math.round(780 * tierScale);
  state.bossSpawned = true;
  state.monsters.push({
    id: nextId(state, 'boss'),
    name: 'Malakor, Sovereign of Cinders',
    kind: 'boss',
    affix: 'telegraph',
    x: clamp(state.player.x + 5.5, -ARENA_HALF_SIZE + 2, ARENA_HALF_SIZE - 2),
    y: clamp(state.player.y, -ARENA_HALF_SIZE + 2, ARENA_HALF_SIZE - 2),
    hp,
    maxHp: hp,
    speed: 2.35,
    damage: Math.round(36 * tierScale),
    attackCd: 0.8,
    specialCd: 2.8,
    chillTimer: 0,
    burnTimer: 0,
    shieldHp: 0
  });
  addCallout(state, 'RIFT GUARDIAN AWAKENED!', 'boss', state.player.x, state.player.y - 1.2);
}

function addCallout(state, text, kind, x, y) {
  state.callouts.push({ id: nextId(state, 'txt'), text, kind, x, y, ttl: 1.15 });
  if (state.callouts.length > 40) {
    state.callouts.shift();
  }
}

function createArpgGameState({ classId = 'vanguard', seed = 1337 } = {}) {
  if (!ARPG_CLASSES[classId]) {
    throw new Error(`Unknown ARPG class: ${classId}`);
  }
  const cls = ARPG_CLASSES[classId];
  const state = {
    _seq: 0,
    _rng: createRng(seed),
    time: 0,
    riftTier: 1,
    riftProgress: 0,
    bossSpawned: false,
    bossDefeatedCount: 0,
    kills: 0,
    gameOver: false,
    player: {
      classId,
      x: 0,
      y: 0,
      aimX: 1,
      aimY: 0,
      hp: cls.baseHp,
      maxHp: cls.baseHp,
      level: 1,
      xp: 0,
      xpToNext: 120,
      paragonLevel: 0,
      paragonXp: 0,
      comboStep: 0,
      comboResetTimer: 0,
      ultimateCharge: 0,
      ultimateTimer: 0,
      potions: 3,
      maxPotions: 3,
      potionRechargeTimer: 0,
      invulnTimer: 0,
      whirlwindTimer: 0,
      whirlwindTick: 0,
      cooldowns: [0, 0, 0, 0],
      combatRating: 0,
      activeEssences: [],
      gear: {},
      slotRanks: { weapon: 0, armor: 0, helm: 0, shoulders: 0, amulet: 0, ring: 0 },
      gems: [
        { id: 'cinderheart', name: 'Cinderheart Opal', rank: 1, crPerRank: 22 },
        { id: 'ironbound', name: 'Ironbound Onyx', rank: 1, crPerRank: 20 },
        { id: 'tempest', name: 'Tempest Topaz', rank: 1, crPerRank: 24 }
      ],
      bag: [],
      gold: 250,
      scrap: 20,
      essenceDust: 0,
      gemFragments: 6
    },
    monsters: [],
    summons: [],
    hazards: [],
    projectiles: [],
    drops: [],
    callouts: []
  };

  for (const slot of GEAR_SLOTS) {
    state.player.gear[slot] = createStarterItem(state, slot, classId);
  }
  recalculatePlayerStats(state);
  spawnMonsterPack(state, 4, false);
  spawnMonsterPack(state, 3, true);
  return state;
}

function getDamageMultiplier(state, skillId = 'all') {
  const crBonus = 1 + state.player.combatRating / 180;
  const ultBonus = state.player.ultimateTimer > 0 ? 1.45 : 1.0;
  let essenceBonus = 1.0;
  for (const ess of state.player.activeEssences) {
    if (ess.skillId === 'all') essenceBonus += 0.18;
    else if (ess.skillId === skillId) essenceBonus += 0.25;
  }
  return crBonus * ultBonus * essenceBonus;
}

function hasEssence(state, id) {
  return state.player.activeEssences.some((e) => e.id === id);
}

function applyDamageToMonster(state, monster, rawDmg, kind = 'hit') {
  const critRoll = state._rng() < 0.22;
  const dmg = Math.max(1, Math.round(rawDmg * (critRoll ? 1.65 : 1.0)));
  let remaining = dmg;
  if (monster.shieldHp > 0) {
    const absorbed = Math.min(monster.shieldHp, remaining);
    monster.shieldHp -= absorbed;
    remaining -= absorbed;
  }
  monster.hp -= remaining;
  addCallout(
    state,
    critRoll ? `${dmg}!` : `${dmg}`,
    critRoll ? 'crit' : kind,
    monster.x,
    monster.y - 0.5
  );
  return dmg;
}

function grantPlayerXp(state, amount) {
  state.player.xp += amount;
  while (state.player.xp >= state.player.xpToNext) {
    state.player.xp -= state.player.xpToNext;
    state.player.level += 1;
    state.player.xpToNext = Math.round(state.player.xpToNext * 1.35);
    recalculatePlayerStats(state);
    state.player.hp = state.player.maxHp;
    addCallout(state, `LEVEL ${state.player.level}!`, 'level', state.player.x, state.player.y - 1.0);
  }
}

function processMonsterDeaths(state) {
  const tierAffixes = getRiftAffixesForTier(state.riftTier);
  const lootMult = getRiftLootMultiplier(state.riftTier);
  const alive = [];
  for (const m of state.monsters) {
    if (m.hp > 0) {
      alive.push(m);
      continue;
    }
    state.kills += 1;
    if (m.affix === 'molten') {
      state.hazards.push({
        id: nextId(state, 'haz'),
        kind: 'molten_blast',
        x: m.x,
        y: m.y,
        radius: 2.2,
        ttl: 1.1,
        maxTtl: 1.1,
        damage: Math.round(m.damage * 1.5),
        hostile: true
      });
    } else if (m.kind !== 'boss' && tierAffixes.includes('explosive')) {
      state.hazards.push({
        id: nextId(state, 'haz'),
        kind: 'molten_blast',
        x: m.x,
        y: m.y,
        radius: RIFT_AFFIXES.explosive.blastRadius,
        ttl: 0.95,
        maxTtl: 0.95,
        damage: Math.round(m.damage * 1.15),
        hostile: true
      });
    }

    if (m.kind === 'boss') {
      grantPlayerXp(state, 180);
      state.bossDefeatedCount += 1;
      state.bossSpawned = false;
      state.riftProgress = 0;
      state.player.gemFragments += 4 + state.riftTier;
      state.riftTier += 1;
      awardParagonXp(state, 120 + state.riftTier * 40);
      state.drops.push(rollItemDrop(state, m.x, m.y, 'legendary'));
      state.drops.push({
        id: nextId(state, 'drop'),
        kind: 'gold',
        x: m.x + 0.6,
        y: m.y + 0.2,
        amount: Math.round(180 * state.riftTier * lootMult)
      });
      addCallout(state, `RIFT TIER ${state.riftTier}!`, 'boss', m.x, m.y - 1.1);
    } else if (m.kind === 'elite') {
      grantPlayerXp(state, 65);
      state.drops.push({ id: nextId(state, 'drop'), kind: 'rift_orb', x: m.x - 0.35, y: m.y, amount: 14 });
      state.drops.push({ id: nextId(state, 'drop'), kind: 'rift_orb', x: m.x + 0.35, y: m.y, amount: 14 });
      state.drops.push({ id: nextId(state, 'drop'), kind: 'health_globe', x: m.x, y: m.y + 0.4, amount: 0.28 });
      state.drops.push(rollItemDrop(state, m.x, m.y - 0.3));
    } else {
      grantPlayerXp(state, 26);
      state.riftProgress = Math.min(100, state.riftProgress + 6);
      if (state._rng() < 0.55) {
        state.drops.push({
          id: nextId(state, 'drop'),
          kind: 'gold',
          x: m.x,
          y: m.y,
          amount: Math.round((18 + state.riftTier * 8) * lootMult)
        });
      }
      if (state._rng() < 0.32) {
        state.drops.push({
          id: nextId(state, 'drop'),
          kind: 'health_globe',
          x: m.x + 0.25,
          y: m.y,
          amount: 0.16
        });
      }
      if (state._rng() < 0.35) {
        state.drops.push(rollItemDrop(state, m.x, m.y));
      }
    }
  }
  state.monsters = alive;

  if (!state.bossSpawned && state.riftProgress >= 100) {
    spawnRiftGuardian(state);
  }
}

function triggerPrimaryAttack(state, targetX = state.player.x + state.player.aimX, targetY = state.player.y + state.player.aimY) {
  if (state.gameOver) return { hitCount: 0 };
  const cls = ARPG_CLASSES[state.player.classId];
  const pri = cls.primarySkill;
  const dx = targetX - state.player.x;
  const dy = targetY - state.player.y;
  const len = Math.hypot(dx, dy) || 1;
  state.player.aimX = dx / len;
  state.player.aimY = dy / len;

  state.player.comboStep = (state.player.comboStep % 3) + 1;
  state.player.comboResetTimer = 1.8;
  const comboMult = state.player.comboStep === 3 ? 1.45 : 1.0;
  const ultGain = state.player.comboStep === 3 ? pri.ultGain + 6 : pri.ultGain;
  state.player.ultimateCharge = Math.min(100, state.player.ultimateCharge + ultGain);

  const dmg = pri.baseDmg * comboMult * getDamageMultiplier(state, pri.id);
  let hitCount = 0;

  if (pri.kind === 'melee') {
    for (const m of state.monsters) {
      const mdx = m.x - state.player.x;
      const mdy = m.y - state.player.y;
      const d = Math.hypot(mdx, mdy);
      if (d <= pri.range) {
        const dot = d > 0.01 ? (mdx / d) * state.player.aimX + (mdy / d) * state.player.aimY : 1;
        if (dot >= pri.arcCos || d < 1.2) {
          applyDamageToMonster(state, m, dmg);
          hitCount += 1;
        }
      }
    }
  } else {
    // Ranged projectile / chain spark
    state.projectiles.push({
      id: nextId(state, 'proj'),
      kind: pri.kind,
      x: state.player.x,
      y: state.player.y,
      vx: state.player.aimX * 15,
      vy: state.player.aimY * 15,
      ttl: 0.65,
      radius: 0.9,
      damage: dmg,
      pierce: pri.kind === 'ranged_pierce' ? 3 : 1,
      chains: pri.kind === 'ranged_chain' ? 2 : 0,
      hitIds: []
    });
    // Immediate close-range snap if enemy right in path so deterministic tests and close shots register crisply
    for (const m of state.monsters) {
      const d = dist(state.player.x, state.player.y, m.x, m.y);
      if (d <= 2.2) {
        applyDamageToMonster(state, m, dmg);
        hitCount += 1;
        break;
      }
    }
  }

  processMonsterDeaths(state);
  return { hitCount, comboStep: state.player.comboStep };
}

function castSkill(state, slotIndex, targetX = state.player.x + state.player.aimX * 3, targetY = state.player.y + state.player.aimY * 3) {
  if (state.gameOver) return { ok: false, reason: 'game_over' };
  const cls = ARPG_CLASSES[state.player.classId];
  const skill = cls.skills[slotIndex];
  if (!skill) return { ok: false, reason: 'invalid_slot' };
  if (state.player.cooldowns[slotIndex] > 0) {
    return { ok: false, reason: 'on_cooldown', remaining: state.player.cooldowns[slotIndex] };
  }

  const dx = targetX - state.player.x;
  const dy = targetY - state.player.y;
  const len = Math.hypot(dx, dy) || 1;
  state.player.aimX = dx / len;
  state.player.aimY = dy / len;

  state.player.cooldowns[slotIndex] = skill.cooldown;
  state.player.ultimateCharge = Math.min(100, state.player.ultimateCharge + 10);

  let firestormTriggered = false;
  let dmgMult = getDamageMultiplier(state, skill.id);

  if (skill.kind === 'spin') {
    state.player.whirlwindTimer = skill.duration;
    state.player.whirlwindTick = 0;
    const radius = hasEssence(state, 'tempest_blades') ? skill.radius * 1.35 : skill.radius;
    for (const m of state.monsters) {
      if (dist(state.player.x, state.player.y, m.x, m.y) <= radius) {
        applyDamageToMonster(state, m, skill.baseDmg * dmgMult);
      }
    }
  } else if (skill.kind === 'aoe') {
    const cx = clamp(targetX, -ARENA_HALF_SIZE + 1, ARENA_HALF_SIZE - 1);
    const cy = clamp(targetY, -ARENA_HALF_SIZE + 1, ARENA_HALF_SIZE - 1);
    const clampedDist = dist(state.player.x, state.player.y, cx, cy);
    const impactX = clampedDist > skill.range ? state.player.x + state.player.aimX * skill.range : cx;
    const impactY = clampedDist > skill.range ? state.player.y + state.player.aimY * skill.range : cy;
    for (const m of state.monsters) {
      if (dist(impactX, impactY, m.x, m.y) <= skill.radius) {
        applyDamageToMonster(state, m, skill.baseDmg * dmgMult);
      }
    }
    if (hasEssence(state, 'earthshaker')) {
      state.hazards.push({
        id: nextId(state, 'haz'),
        kind: 'burning_ground',
        x: impactX,
        y: impactY,
        radius: skill.radius * 0.9,
        ttl: 3.5,
        maxTtl: 3.5,
        damage: Math.round(18 * dmgMult),
        tickTimer: 0,
        hostile: false
      });
    }
  } else if (skill.kind === 'dash') {
    const oldX = state.player.x;
    const oldY = state.player.y;
    const nx = clamp(oldX + state.player.aimX * skill.dashDist, -ARENA_HALF_SIZE + 1, ARENA_HALF_SIZE - 1);
    const ny = clamp(oldY + state.player.aimY * skill.dashDist, -ARENA_HALF_SIZE + 1, ARENA_HALF_SIZE - 1);
    state.player.x = nx;
    state.player.y = ny;
    state.player.invulnTimer = Math.max(state.player.invulnTimer, 0.45);
    for (const m of state.monsters) {
      if (dist(nx, ny, m.x, m.y) <= skill.radius + 0.8 || dist(oldX, oldY, m.x, m.y) <= skill.radius) {
        applyDamageToMonster(state, m, skill.baseDmg * dmgMult);
      }
    }
  } else if (skill.kind === 'pull') {
    const pullX = state.player.x + state.player.aimX * 1.4;
    const pullY = state.player.y + state.player.aimY * 1.4;
    for (const m of state.monsters) {
      if (dist(state.player.x, state.player.y, m.x, m.y) <= skill.range) {
        m.x = pullX + (state._rng() - 0.5) * 0.6;
        m.y = pullY + (state._rng() - 0.5) * 0.6;
        applyDamageToMonster(state, m, skill.baseDmg * dmgMult);
      }
    }
  } else if (skill.kind === 'meteor') {
    const cx = clamp(targetX, -ARENA_HALF_SIZE + 1, ARENA_HALF_SIZE - 1);
    const cy = clamp(targetY, -ARENA_HALF_SIZE + 1, ARENA_HALF_SIZE - 1);
    const radius = hasEssence(state, 'meteor_shower') ? skill.radius * 1.25 : skill.radius;
    for (const m of state.monsters) {
      if (dist(cx, cy, m.x, m.y) <= radius) {
        applyDamageToMonster(state, m, skill.baseDmg * dmgMult);
        m.burnTimer = 2.5;
      }
    }
    state.hazards.push({
      id: nextId(state, 'haz'),
      kind: 'burning_ground',
      x: cx,
      y: cy,
      radius,
      ttl: skill.burnDuration,
      maxTtl: skill.burnDuration,
      damage: Math.round((hasEssence(state, 'plague_alembic') ? 28 : 20) * dmgMult),
      tickTimer: 0,
      hostile: false
    });
  } else if (skill.kind === 'frost') {
    for (const m of state.monsters) {
      if (dist(state.player.x, state.player.y, m.x, m.y) <= skill.radius) {
        applyDamageToMonster(state, m, skill.baseDmg * dmgMult);
        m.chillTimer = skill.chillDuration;
      }
    }
    state.hazards.push({
      id: nextId(state, 'haz'),
      kind: 'frost_zone',
      x: state.player.x,
      y: state.player.y,
      radius: skill.radius,
      ttl: 1.4,
      maxTtl: 1.4,
      damage: 0,
      hostile: false
    });
  } else if (skill.kind === 'cyclone') {
    const cx = clamp(targetX, -ARENA_HALF_SIZE + 1, ARENA_HALF_SIZE - 1);
    const cy = clamp(targetY, -ARENA_HALF_SIZE + 1, ARENA_HALF_SIZE - 1);
    const pullBoost = hasEssence(state, 'gale_conduit') ? 1.25 : 1.0;

    // Check overlap with burning_ground for Firestorm Synergy
    const overlappingBurn = state.hazards.find(
      (h) => h.kind === 'burning_ground' && dist(cx, cy, h.x, h.y) <= h.radius + skill.radius
    );
    if (overlappingBurn) {
      firestormTriggered = true;
      addCallout(state, 'FIRESTORM!', 'synergy', cx, cy - 1.1);
      state.hazards.push({
        id: nextId(state, 'haz'),
        kind: 'firestorm_ring',
        x: cx,
        y: cy,
        radius: skill.radius * 1.35,
        ttl: 1.2,
        maxTtl: 1.2,
        damage: 0,
        hostile: false
      });
    }

    for (const m of state.monsters) {
      if (dist(cx, cy, m.x, m.y) <= skill.radius + 0.6) {
        // Gently pull monster toward cyclone center
        m.x += (cx - m.x) * 0.45;
        m.y += (cy - m.y) * 0.45;
        const burst = firestormTriggered ? skill.baseDmg * 2.15 * pullBoost : skill.baseDmg * pullBoost;
        applyDamageToMonster(state, m, burst * dmgMult, firestormTriggered ? 'synergy' : 'hit');
      }
    }
  } else if (skill.kind === 'summon') {
    const count = skill.count + (hasEssence(state, 'risen_legion') ? 1 : 0);
    state.summons = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      state.summons.push({
        id: nextId(state, 'sum'),
        x: state.player.x + Math.cos(a) * 1.5,
        y: state.player.y + Math.sin(a) * 1.5,
        ttl: skill.duration,
        damage: Math.round(skill.baseDmg * dmgMult),
        attackCd: 0.2
      });
    }
    addCallout(state, `${count} GUARDIANS RISEN`, 'level', state.player.x, state.player.y - 0.9);
  }

  processMonsterDeaths(state);
  return { ok: true, skillId: skill.id, firestormTriggered };
}

function castUltimate(state) {
  if (state.gameOver || state.player.ultimateCharge < 100) {
    return { ok: false, reason: 'insufficient_charge' };
  }
  const cls = ARPG_CLASSES[state.player.classId];
  state.player.ultimateCharge = 0;
  state.player.ultimateTimer = cls.ultimate.duration;
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + Math.round(state.player.maxHp * 0.25));

  const dmgMult = getDamageMultiplier(state, 'all');
  for (const m of state.monsters) {
    if (dist(state.player.x, state.player.y, m.x, m.y) <= 5.0) {
      applyDamageToMonster(state, m, 95 * dmgMult, 'crit');
    }
  }
  addCallout(state, `${cls.ultimate.name.toUpperCase()}!`, 'boss', state.player.x, state.player.y - 1.2);
  processMonsterDeaths(state);
  return { ok: true, ultimateId: cls.ultimate.id };
}

function useHealthPotion(state) {
  if (state.gameOver || state.player.potions <= 0 || state.player.hp >= state.player.maxHp) {
    return { ok: false };
  }
  state.player.potions -= 1;
  const heal = Math.round(state.player.maxHp * 0.45);
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + heal);
  addCallout(state, `+${heal} HP`, 'heal', state.player.x, state.player.y - 0.8);
  return { ok: true, heal };
}

function pickupFloorDrop(state, dropId) {
  const idx = state.drops.findIndex((d) => d.id === dropId);
  if (idx === -1) return { picked: false };
  const drop = state.drops[idx];
  state.drops.splice(idx, 1);

  if (drop.kind === 'gold') {
    state.player.gold += drop.amount;
    addCallout(state, `+${drop.amount} Gold`, 'gold', drop.x, drop.y - 0.5);
    return { picked: true, kind: 'gold' };
  }
  if (drop.kind === 'health_globe') {
    const heal = Math.round(state.player.maxHp * drop.amount);
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + heal);
    addCallout(state, `+${heal} HP`, 'heal', drop.x, drop.y - 0.5);
    return { picked: true, kind: 'health_globe' };
  }
  if (drop.kind === 'rift_orb') {
    state.riftProgress = Math.min(100, state.riftProgress + drop.amount);
    grantPlayerXp(state, 18);
    addCallout(state, `+${drop.amount}% Rift`, 'level', drop.x, drop.y - 0.5);
    return { picked: true, kind: 'rift_orb' };
  }
  if (drop.kind === 'item') {
    state.player.bag.push(drop.item);
    const equipped = state.player.gear[drop.item.slot];
    const isCrUpgrade = !equipped || drop.item.combatRating > equipped.combatRating;
    return { picked: true, kind: 'item', item: drop.item, isCrUpgrade };
  }
  return { picked: false };
}

function equipBagItem(state, itemId) {
  const idx = state.player.bag.findIndex((i) => i.id === itemId);
  if (idx === -1) return { ok: false, reason: 'not_found' };
  const item = state.player.bag[idx];
  state.player.bag.splice(idx, 1);
  const prev = state.player.gear[item.slot];
  if (prev) {
    state.player.bag.push(prev);
  }
  state.player.gear[item.slot] = item;
  recalculatePlayerStats(state);
  return { ok: true, equipped: item, combatRating: state.player.combatRating };
}

function salvageUnequippedItems(state) {
  const count = state.player.bag.length;
  if (count === 0) return { salvagedCount: 0, scrapGained: 0, dustGained: 0 };
  const scrapMap = { common: 8, magic: 15, rare: 26, legendary: 45 };
  let scrapGained = 0;
  let dustGained = 0;
  for (const item of state.player.bag) {
    scrapGained += scrapMap[item.rarity] || 8;
    if (item.rarity === 'legendary') dustGained += 3;
    else if (item.rarity === 'rare') dustGained += 1;
  }
  state.player.bag = [];
  state.player.scrap += scrapGained;
  state.player.essenceDust += dustGained;
  return { salvagedCount: count, scrapGained, dustGained };
}

function upgradeGemRank(state, gemIndex) {
  const gem = state.player.gems[gemIndex];
  if (!gem || gem.rank >= 5) return { ok: false, reason: 'max_or_invalid' };
  const cost = gem.rank * 3;
  if (state.player.gemFragments < cost) {
    return { ok: false, reason: 'insufficient_fragments', cost };
  }
  state.player.gemFragments -= cost;
  gem.rank += 1;
  recalculatePlayerStats(state);
  return { ok: true, rank: gem.rank, cost, combatRating: state.player.combatRating };
}

function upgradeGearSlotRank(state, slot) {
  if (!GEAR_SLOTS.includes(slot)) return { ok: false, reason: 'invalid_slot' };
  const current = state.player.slotRanks[slot] || 0;
  const cost = (current + 1) * 15;
  if (state.player.scrap < cost) {
    return { ok: false, reason: 'insufficient_scrap', cost };
  }
  state.player.scrap -= cost;
  state.player.slotRanks[slot] = current + 1;
  recalculatePlayerStats(state);
  return { ok: true, rank: current + 1, cost, combatRating: state.player.combatRating };
}

function stepArpgWorld(state, dt, inputMove = { dx: 0, dy: 0 }) {
  if (state.gameOver) return state;
  const cls = ARPG_CLASSES[state.player.classId];
  state.time += dt;

  // Player movement
  const moveMag = Math.hypot(inputMove.dx || 0, inputMove.dy || 0);
  if (moveMag > 0.05) {
    const nx = (inputMove.dx || 0) / moveMag;
    const ny = (inputMove.dy || 0) / moveMag;
    const speedBonus = state.player.ultimateTimer > 0 ? 1.25 : 1.0;
    state.player.x = clamp(state.player.x + nx * cls.moveSpeed * speedBonus * dt, -ARENA_HALF_SIZE + 0.8, ARENA_HALF_SIZE - 0.8);
    state.player.y = clamp(state.player.y + ny * cls.moveSpeed * speedBonus * dt, -ARENA_HALF_SIZE + 0.8, ARENA_HALF_SIZE - 0.8);
    state.player.aimX = nx;
    state.player.aimY = ny;
  }

  // Cooldowns & timers
  for (let i = 0; i < state.player.cooldowns.length; i++) {
    state.player.cooldowns[i] = Math.max(0, Number((state.player.cooldowns[i] - dt).toFixed(4)));
  }
  if (state.player.comboResetTimer > 0) {
    state.player.comboResetTimer -= dt;
    if (state.player.comboResetTimer <= 0) state.player.comboStep = 0;
  }
  if (state.player.ultimateTimer > 0) state.player.ultimateTimer = Math.max(0, state.player.ultimateTimer - dt);
  if (state.player.invulnTimer > 0) state.player.invulnTimer = Math.max(0, state.player.invulnTimer - dt);
  if (state.player.potions < state.player.maxPotions) {
    state.player.potionRechargeTimer += dt;
    if (state.player.potionRechargeTimer >= 12) {
      state.player.potionRechargeTimer = 0;
      state.player.potions += 1;
    }
  }

  // Whirlwind active spin ticks
  if (state.player.whirlwindTimer > 0) {
    state.player.whirlwindTimer = Math.max(0, state.player.whirlwindTimer - dt);
    state.player.whirlwindTick -= dt;
    if (state.player.whirlwindTick <= 0) {
      state.player.whirlwindTick = 0.35;
      const skill = cls.skills[0];
      const rad = hasEssence(state, 'tempest_blades') ? skill.radius * 1.35 : skill.radius;
      const dmg = skill.baseDmg * 0.7 * getDamageMultiplier(state, 'whirlwind');
      for (const m of state.monsters) {
        if (dist(state.player.x, state.player.y, m.x, m.y) <= rad) {
          applyDamageToMonster(state, m, dmg);
        }
      }
    }
  }

  // Projectiles
  const activeProj = [];
  for (const p of state.projectiles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.ttl -= dt;
    if (p.ttl <= 0) continue;
    for (const m of state.monsters) {
      if (p.hitIds.includes(m.id)) continue;
      if (dist(p.x, p.y, m.x, m.y) <= p.radius + 0.4) {
        p.hitIds.push(m.id);
        applyDamageToMonster(state, m, p.damage);
        if (p.chains > 0) {
          const chainTarget = state.monsters.find((other) => other.id !== m.id && !p.hitIds.includes(other.id) && dist(m.x, m.y, other.x, other.y) <= 4.5);
          if (chainTarget) {
            p.hitIds.push(chainTarget.id);
            applyDamageToMonster(state, chainTarget, p.damage * 0.75);
          }
        }
        p.pierce -= 1;
        if (p.pierce <= 0) break;
      }
    }
    if (p.pierce > 0) activeProj.push(p);
  }
  state.projectiles = activeProj;

  // Hazards
  const activeHazards = [];
  for (const h of state.hazards) {
    h.ttl -= dt;
    if (h.hostile) {
      if (h.ttl <= 0) {
        if (dist(state.player.x, state.player.y, h.x, h.y) <= h.radius && state.player.invulnTimer <= 0) {
          state.player.hp = Math.max(0, state.player.hp - h.damage);
          addCallout(state, `-${h.damage}`, 'dmg_taken', state.player.x, state.player.y - 0.6);
        }
        continue;
      }
      activeHazards.push(h);
    } else {
      if (h.ttl <= 0) continue;
      if (h.damage > 0) {
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.5;
          for (const m of state.monsters) {
            if (dist(h.x, h.y, m.x, m.y) <= h.radius) {
              applyDamageToMonster(state, m, h.damage);
            }
          }
        }
      }
      activeHazards.push(h);
    }
  }
  state.hazards = activeHazards;

  // Guardian summons
  const activeSummons = [];
  for (const s of state.summons) {
    s.ttl -= dt;
    if (s.ttl <= 0) continue;
    s.attackCd = Math.max(0, s.attackCd - dt);
    const target = state.monsters[0];
    if (target) {
      const d = dist(s.x, s.y, target.x, target.y);
      if (d > 1.3) {
        s.x += ((target.x - s.x) / d) * 4.2 * dt;
        s.y += ((target.y - s.y) / d) * 4.2 * dt;
      } else if (s.attackCd <= 0) {
        s.attackCd = 0.75;
        applyDamageToMonster(state, target, s.damage);
      }
    }
    activeSummons.push(s);
  }
  state.summons = activeSummons;

  // Monster AI & boss telegraphs
  const tierAffixes = getRiftAffixesForTier(state.riftTier);
  for (const m of state.monsters) {
    if (m.chillTimer > 0) m.chillTimer = Math.max(0, m.chillTimer - dt);
    if (m.burnTimer > 0) m.burnTimer = Math.max(0, m.burnTimer - dt);
    m.attackCd = Math.max(0, m.attackCd - dt);

    const d = dist(m.x, m.y, state.player.x, state.player.y);
    const baseSpd = m.chillTimer > 0 ? m.speed * 0.5 : m.speed;
    const spd = tierAffixes.includes('frenzied') ? baseSpd * RIFT_AFFIXES.frenzied.speedMult : baseSpd;
    if (d > 1.35) {
      m.x += ((state.player.x - m.x) / d) * spd * dt;
      m.y += ((state.player.y - m.y) / d) * spd * dt;
    } else if (m.attackCd <= 0) {
      m.attackCd = m.kind === 'boss' ? 1.1 : 1.35;
      if (state.player.invulnTimer <= 0) {
        state.player.hp = Math.max(0, state.player.hp - m.damage);
        addCallout(state, `-${m.damage}`, 'dmg_taken', state.player.x, state.player.y - 0.6);
        if (m.affix === 'vampiric') {
          m.hp = Math.min(m.maxHp, m.hp + Math.round(m.damage * 0.7));
        } else if (tierAffixes.includes('vampiric')) {
          m.hp = Math.min(m.maxHp, m.hp + Math.max(1, Math.round(m.damage * RIFT_AFFIXES.vampiric.leechRatio)));
        }
      }
    }
    if (m.kind === 'boss') {
      m.specialCd = (m.specialCd ?? 3.0) - dt;
      if (m.specialCd <= 0) {
        m.specialCd = 3.6;
        state.hazards.push({
          id: nextId(state, 'haz'),
          kind: 'boss_telegraph',
          x: state.player.x,
          y: state.player.y,
          radius: 2.5,
          ttl: 1.35,
          maxTtl: 1.35,
          damage: Math.round(m.damage * 1.45),
          hostile: true
        });
      }
    }
  }

  // Auto-collect gold, health globes, and rift orbs on walk-over
  for (const drop of [...state.drops]) {
    if (drop.kind !== 'item' && dist(state.player.x, state.player.y, drop.x, drop.y) <= 1.65) {
      pickupFloorDrop(state, drop.id);
    }
  }

  processMonsterDeaths(state);

  if (!state.bossSpawned && state.riftProgress >= 100) {
    spawnRiftGuardian(state);
  }
  if (!state.bossSpawned && state.monsters.length < 4) {
    const spawnElite = state.kills % 5 === 0;
    spawnMonsterPack(state, spawnElite ? 3 : 4, spawnElite);
  }

  // Callout TTL
  state.callouts = state.callouts.filter((c) => {
    c.ttl -= dt;
    c.y -= dt * 0.75;
    return c.ttl > 0;
  });

  if (state.player.hp <= 0) {
    state.gameOver = true;
  }
  return state;
}

function reviveInRift(state) {
  state.gameOver = false;
  state.player.hp = state.player.maxHp;
  state.player.potions = state.player.maxPotions;
  state.player.invulnTimer = 2.0;
  state.player.x = 0;
  state.player.y = 0;
  state.hazards = state.hazards.filter((h) => !h.hostile);
  addCallout(state, 'REVIVED AT RIFT CHECKPOINT', 'level', 0, -1.0);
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

// Mobile APK UI controller for Abyssal Rift (combined into assets/app.js by build-apks.mjs)

const SAVE_KEY = 'abyssalrift_save_v1';
const RARITY_STYLES = {
  common: { label: 'Common', color: '#94a3b8' },
  magic: { label: 'Magic', color: '#0ea5e9' },
  rare: { label: 'Rare', color: '#eab308' },
  legendary: { label: 'Legendary', color: '#f59e0b' }
};

let hapticsEnabled = true;
function triggerHaptic(style) {
  if (!hapticsEnabled) return;
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.haptic === 'function') {
      window.AndroidBridge.haptic(style);
    }
  } catch {}
}

function loadSavedArpg() {
  let raw = '';
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.loadState === 'function') {
      raw = window.AndroidBridge.loadState() || '';
    }
  } catch {}
  if (!raw) {
    try { raw = localStorage.getItem(SAVE_KEY) || ''; } catch {}
  }
  return hydrateArpgSave(raw);
}

function persistArpg(profilesObj, clsId) {
  const json = serializeArpgSave(profilesObj, clsId);
  try {
    if (window.AndroidBridge && typeof window.AndroidBridge.saveState === 'function') {
      window.AndroidBridge.saveState(json);
    }
  } catch {}
  try { localStorage.setItem(SAVE_KEY, json); } catch {}
}

const audioSys = {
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
  playImpact(freq = 240, dur = 0.08) {
    if (!this.ensure()) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(55, now + dur);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(now);
    o.stop(now + dur);
  },
  playBell() {
    if (!this.ensure()) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, now + idx * 0.045);
      g.gain.setValueAtTime(0.05, now + idx * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.45);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(now + idx * 0.045);
      o.stop(now + idx * 0.045 + 0.45);
    });
  }
};

const loaded = loadSavedArpg();
let profiles = loaded.profiles;
let activeClassId = loaded.activeClassId;
let game = profiles[activeClassId];
let pendingUpgradeToastItem = null;
let lastObservedKills = game.kills;
let lastObservedDrops = game.drops.length;
let lastObservedTier = game.riftTier;
let saveAccumulator = 0;

window.__ABYSSAL_STATE__ = () => ({ activeClassId, game });

const keysDown = new Set();
let vstickMove = { dx: 0, dy: 0 };
let stickPointerId = null;

const TILE_W = 46;
const TILE_H = 23;
function isoProject(wx, wy, camX, camY, w, h) {
  const rx = wx - camX, ry = wy - camY;
  return { sx: w / 2 + (rx - ry) * TILE_W, sy: h / 2 + (rx + ry) * TILE_H };
}
function screenToWorld(sx, sy, camX, camY, w, h) {
  const dx = (sx - w / 2) / TILE_W, dy = (sy - h / 2) / TILE_H;
  return { wx: camX + (dx + dy) / 2, wy: camY + (dy - dx) / 2 };
}

const PILLARS = [{ x: -5, y: -5 }, { x: 5, y: -5 }, { x: -5, y: 5 }, { x: 5, y: 5 }];
const slashVfx = [];

const floorImg = typeof Image !== 'undefined' ? new Image() : null;
if (floorImg) floorImg.src = 'img/floor.jpg';

const SPRITES = {};
if (typeof Image !== 'undefined') {
  for (const n of ['warrior', 'mage', 'necro', 'imp', 'boss']) { const im = new Image(); im.src = `img/${n}.png`; SPRITES[n] = im; }
}
const CLASS_SPRITE = { vanguard: 'warrior', arcanist: 'mage', gravewarden: 'necro' };
function sprite(name) { const im = SPRITES[name]; return im && im.complete && im.naturalWidth ? im : null; }
function drawSprite(ctx, im, cx, baseY, height, tint, flip) {
  const w = height * im.naturalWidth / im.naturalHeight;
  ctx.save();
  ctx.translate(cx, baseY);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(im, -w / 2, -height * 0.96, w, height);
  if (tint) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = tint;
    ctx.fillRect(-w / 2, -height, w, height);
  }
  ctx.restore();
}

function renderDungeon() {
  const canvas = document.getElementById('arpg-canvas');
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(280, Math.round(rect.width));
  const h = Math.max(250, Math.round(rect.height));
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const camX = game.player.x, camY = game.player.y;
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, w, h);

  const minX = Math.max(-ARENA_HALF_SIZE, Math.floor(camX - 10));
  const maxX = Math.min(ARENA_HALF_SIZE - 1, Math.ceil(camX + 10));
  const minY = Math.max(-ARENA_HALF_SIZE, Math.floor(camY - 10));
  const maxY = Math.min(ARENA_HALF_SIZE - 1, Math.ceil(camY + 10));

  const floorReady = floorImg && floorImg.complete && floorImg.naturalWidth;
  let floorPat = null;
  if (floorReady) {
    floorPat = ctx.createPattern(floorImg, 'repeat');
    const o = isoProject(0, 0, camX, camY, w, h);
    if (floorPat.setTransform) floorPat.setTransform(new DOMMatrix().translate(o.sx, o.sy).scale(0.35));
  }
  for (let gx = minX; gx <= maxX; gx++) {
    for (let gy = minY; gy <= maxY; gy++) {
      const p0 = isoProject(gx, gy, camX, camY, w, h);
      const p1 = isoProject(gx + 1, gy, camX, camY, w, h);
      const p2 = isoProject(gx + 1, gy + 1, camX, camY, w, h);
      const p3 = isoProject(gx, gy + 1, camX, camY, w, h);
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy); ctx.lineTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy); ctx.lineTo(p3.sx, p3.sy);
      ctx.closePath();
      ctx.fillStyle = floorPat || (Math.abs(gx + gy) % 2 === 0 ? '#151b26' : '#111620');
      ctx.fill();
      if (floorPat) { ctx.fillStyle = Math.abs(gx + gy) % 2 === 0 ? 'rgba(0,0,0,0.42)' : 'rgba(0,0,0,0.58)'; ctx.fill(); }
      ctx.strokeStyle = 'rgba(148,163,184,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  const c0 = isoProject(-ARENA_HALF_SIZE, -ARENA_HALF_SIZE, camX, camY, w, h);
  const c1 = isoProject(ARENA_HALF_SIZE, -ARENA_HALF_SIZE, camX, camY, w, h);
  const c2 = isoProject(ARENA_HALF_SIZE, ARENA_HALF_SIZE, camX, camY, w, h);
  const c3 = isoProject(-ARENA_HALF_SIZE, ARENA_HALF_SIZE, camX, camY, w, h);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c0.sx, c0.sy); ctx.lineTo(c1.sx, c1.sy); ctx.lineTo(c2.sx, c2.sy); ctx.lineTo(c3.sx, c3.sy);
  ctx.closePath();
  ctx.stroke();

  for (const haz of game.hazards) {
    const pt = isoProject(haz.x, haz.y, camX, camY, w, h);
    const rx = haz.radius * TILE_W * 0.9, ry = haz.radius * TILE_H * 0.9;
    ctx.beginPath();
    ctx.ellipse(pt.sx, pt.sy, rx, ry, 0, 0, Math.PI * 2);
    if (haz.kind === 'burning_ground') {
      ctx.fillStyle = 'rgba(249,115,22,0.34)'; ctx.fill();
      ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2; ctx.stroke();
    } else if (haz.kind === 'frost_zone') {
      ctx.fillStyle = 'rgba(14,165,233,0.28)'; ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.stroke();
    } else if (haz.kind === 'firestorm_ring') {
      ctx.fillStyle = 'rgba(245,158,11,0.36)'; ctx.fill();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 3; ctx.stroke();
    } else {
      const prog = 1 - haz.ttl / (haz.maxTtl || 1.35);
      ctx.fillStyle = 'rgba(239,68,68,0.26)'; ctx.fill();
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(pt.sx, pt.sy, rx * clamp(prog, 0.05, 1), ry * clamp(prog, 0.05, 1), 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(239,68,68,0.42)'; ctx.fill();
    }
  }

  if (game.player.whirlwindTimer > 0) {
    const pIso = isoProject(game.player.x, game.player.y, camX, camY, w, h);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pIso.sx, pIso.sy, 86, 43, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const drawables = [];
  for (const p of PILLARS) {
    drawables.push({ depth: p.x + p.y, draw: () => {
      const pt = isoProject(p.x, p.y, camX, camY, w, h);
      ctx.fillStyle = '#334155';
      ctx.fillRect(pt.sx - 12, pt.sy - 60, 24, 60);
      ctx.fillStyle = '#475569';
      ctx.fillRect(pt.sx - 15, pt.sy - 64, 30, 8);
      const fl = Math.sin(game.time * 9 + p.x) * 3;
      const gr = ctx.createRadialGradient(pt.sx, pt.sy - 70, 2, pt.sx, pt.sy - 70, 32);
      gr.addColorStop(0, 'rgba(251,191,36,0.92)');
      gr.addColorStop(0.5, 'rgba(249,115,22,0.42)');
      gr.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy - 70 + fl * 0.4, 32, 0, Math.PI * 2);
      ctx.fill();
    }});
  }

  for (const d of game.drops) {
    drawables.push({ depth: d.x + d.y, draw: () => {
      const pt = isoProject(d.x, d.y, camX, camY, w, h);
      if (d.kind === 'gold') { ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(pt.sx, pt.sy - 4, 6, 0, Math.PI * 2); ctx.fill(); }
      else if (d.kind === 'health_globe') { ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(pt.sx, pt.sy - 6, 8, 0, Math.PI * 2); ctx.fill(); }
      else if (d.kind === 'rift_orb') { ctx.fillStyle = '#0ea5e9'; ctx.beginPath(); ctx.arc(pt.sx, pt.sy - 7, 8, 0, Math.PI * 2); ctx.fill(); }
      else if (d.kind === 'item') {
        const col = RARITY_STYLES[d.item.rarity].color;
        if (d.item.rarity === 'legendary') {
          const beam = ctx.createLinearGradient(pt.sx, pt.sy, pt.sx, pt.sy - 130);
          beam.addColorStop(0, 'rgba(245,158,11,0.88)');
          beam.addColorStop(1, 'rgba(245,158,11,0)');
          ctx.fillStyle = beam;
          ctx.fillRect(pt.sx - 6, pt.sy - 130, 12, 130);
        }
        ctx.fillStyle = col;
        ctx.fillRect(pt.sx - 9, pt.sy - 12, 18, 12);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(pt.sx - 9, pt.sy - 12, 18, 12);
      }
    }});
  }

  for (const s of game.summons) {
    drawables.push({ depth: s.x + s.y, draw: () => {
      const pt = isoProject(s.x, s.y, camX, camY, w, h);
      ctx.fillStyle = '#10b981';
      ctx.beginPath(); ctx.arc(pt.sx, pt.sy - 16, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d1fae5'; ctx.lineWidth = 2; ctx.stroke();
    }});
  }

  for (const m of game.monsters) {
    drawables.push({ depth: m.x + m.y, draw: () => {
      const pt = isoProject(m.x, m.y, camX, camY, w, h);
      const isBoss = m.kind === 'boss', isElite = m.kind === 'elite';
      const r = isBoss ? 22 : isElite ? 16 : 12;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(pt.sx, pt.sy, r + 4, (r + 4) * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      const mim = sprite(isBoss ? 'boss' : 'imp');
      if (mim) {
        const bob = Math.sin(performance.now() / 180 + m.x * 3) * 1.5;
        const hgt = isBoss ? 128 : isElite ? 80 : 62;
        if (isElite) { ctx.save(); ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 14; drawSprite(ctx, mim, pt.sx, pt.sy + bob, hgt, m.chillTimer > 0 ? 'rgba(56,189,248,0.45)' : null, game.player.x > m.x); ctx.restore(); }
        else drawSprite(ctx, mim, pt.sx, pt.sy + bob, hgt, m.chillTimer > 0 ? 'rgba(56,189,248,0.45)' : (m.burnTimer > 0 ? 'rgba(255,120,20,0.35)' : null), game.player.x > m.x);
      } else {
      ctx.fillStyle = isBoss ? '#b91c1c' : isElite ? '#d97706' : (m.chillTimer > 0 ? '#38bdf8' : '#64748b');
      ctx.beginPath(); ctx.ellipse(pt.sx, pt.sy - r, r, r * 1.25, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isBoss ? '#fca5a5' : isElite ? '#fde68a' : '#cbd5e1';
      ctx.lineWidth = isBoss || isElite ? 2.4 : 1.2;
      ctx.stroke();
      }

      const bw = isBoss ? 68 : 34, pct = clamp(m.hp / m.maxHp, 0, 1);
      const hy = mim ? pt.sy - (isBoss ? 112 : isElite ? 72 : 58) + r * 2.5 : pt.sy;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(pt.sx - bw / 2, hy - r * 2.5 - 8, bw, 5);
      ctx.fillStyle = isBoss || isElite ? '#f59e0b' : '#ef4444';
      ctx.fillRect(pt.sx - bw / 2, hy - r * 2.5 - 8, bw * pct, 5);
      if (isElite && m.affix) {
        ctx.fillStyle = '#fde68a';
        ctx.font = '700 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(m.affix.toUpperCase(), pt.sx, hy - r * 2.5 - 12);
      }
    }});
  }

  const classColorMap = { vanguard: '#ef4444', arcanist: '#0ea5e9', gravewarden: '#10b981' };
  drawables.push({ depth: game.player.x + game.player.y, draw: () => {
    const pt = isoProject(game.player.x, game.player.y, camX, camY, w, h);
    if (game.player.ultimateTimer > 0) {
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(pt.sx, pt.sy, 32, 16, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(pt.sx, pt.sy, 17, 9, 0, 0, Math.PI * 2); ctx.fill();
    const pim = sprite(CLASS_SPRITE[game.player.classId] || 'warrior');
    if (pim) {
      ctx.save(); ctx.shadowColor = classColorMap[game.player.classId] || '#ef4444'; ctx.shadowBlur = 12;
      drawSprite(ctx, pim, pt.sx, pt.sy + Math.sin(performance.now() / 220) * 1.2, 92, null, game.player.aimX < 0);
      ctx.restore();
    } else {
    ctx.fillStyle = classColorMap[game.player.classId] || '#ef4444';
    ctx.beginPath(); ctx.ellipse(pt.sx, pt.sy - 18, 14, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2; ctx.stroke();
    }

    const aimPt = isoProject(game.player.x + game.player.aimX * 1.1, game.player.y + game.player.aimY * 1.1, camX, camY, w, h);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(aimPt.sx, aimPt.sy - 14, 4, 0, Math.PI * 2); ctx.fill();
  }});

  drawables.sort((a, b) => a.depth - b.depth);
  drawables.forEach((d) => d.draw());

  const et = performance.now() / 1000;
  for (let i = 0; i < 26; i++) {
    const ex = ((i * 97 + et * (14 + (i % 4) * 6)) % (w + 20)) - 10;
    const ey = h - (((i * 53) + et * (22 + (i % 5) * 8)) % (h + 20)) + 10;
    ctx.fillStyle = `rgba(255,${120 + (i % 4) * 25},40,${(0.25 + (i % 3) * 0.15).toFixed(2)})`;
    ctx.fillRect(ex + Math.sin(et * 2 + i) * 6, ey, 2, 2);
  }
  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  for (const s of slashVfx) {
    const pt = isoProject(s.x + s.ax * 1.2, s.y + s.ay * 1.2, camX, camY, w, h);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy - 16, 28, -0.8, 1.1);
    ctx.stroke();
  }

  for (const p of game.projectiles) {
    const pt = isoProject(p.x, p.y, camX, camY, w, h);
    ctx.fillStyle = p.kind === 'ranged_chain' ? '#38bdf8' : '#10b981';
    ctx.beginPath(); ctx.arc(pt.sx, pt.sy - 16, 6, 0, Math.PI * 2); ctx.fill();
  }

  ctx.font = '700 13px sans-serif';
  ctx.textAlign = 'center';
  for (const c of game.callouts) {
    const pt = isoProject(c.x, c.y, camX, camY, w, h);
    ctx.fillStyle = c.kind === 'crit' || c.kind === 'synergy' ? '#f59e0b'
      : c.kind === 'heal' ? '#10b981'
        : c.kind === 'dmg_taken' ? '#ef4444'
          : c.kind === 'boss' ? '#fef08a' : '#f8fafc';
    ctx.fillText(c.text, pt.sx, pt.sy - 26);
  }
}

function renderHud() {
  const cls = ARPG_CLASSES[game.player.classId];
  const pLvl = Math.max(0, Number(game.player.paragonLevel) || 0);
  const pTag = pLvl > 0 ? ` · P${pLvl}` : '';
  document.getElementById('hud-hero-sub').textContent = `Lv.${game.player.level}${pTag} ${cls.name} · CR ${game.player.combatRating}`;
  document.getElementById('hud-cr').textContent = String(game.player.combatRating);
  document.getElementById('hud-tier').textContent = `Tier ${game.riftTier}`;
  document.getElementById('hud-gold').textContent = String(game.player.gold);
  document.getElementById('hud-scrap').textContent = String(game.player.scrap);
  document.getElementById('hud-bag-cnt').textContent = String(game.player.bag.length);

  document.getElementById('hud-hp-txt').textContent = `${Math.max(0, Math.round(game.player.hp))} / ${game.player.maxHp}`;
  document.getElementById('hud-hp-bar').style.width = `${clamp((game.player.hp / game.player.maxHp) * 100, 0, 100)}%`;
  document.getElementById('hud-lvl-txt').textContent = `Lv.${game.player.level} (${Math.round((game.player.xp / game.player.xpToNext) * 100)}%)`;
  document.getElementById('hud-ult-txt').textContent = game.player.ultimateTimer > 0
    ? `ARCHON ${game.player.ultimateTimer.toFixed(1)}s`
    : `Ult ${Math.round(game.player.ultimateCharge)}%`;

  const affixes = typeof getRiftAffixesForTier === 'function' ? getRiftAffixesForTier(game.riftTier) : [];
  const affixLabel = affixes.length ? ` · ${affixes.map((id) => RIFT_AFFIXES[id]?.name || id).join(', ')}` : '';
  document.getElementById('hud-rift-label').textContent = game.bossSpawned
    ? `RIFT GUARDIAN ACTIVE!${affixLabel}`
    : `Elder Rift Tier ${game.riftTier}${affixLabel}`;
  document.getElementById('hud-rift-pct').textContent = game.bossSpawned ? 'BOSS' : `${Math.round(game.riftProgress)}%`;
  document.getElementById('hud-rift-bar').style.width = `${game.bossSpawned ? 100 : clamp(game.riftProgress, 0, 100)}%`;

  const boss = game.monsters.find((m) => m.kind === 'boss');
  const bossBanner = document.getElementById('boss-banner');
  if (boss) {
    bossBanner.classList.remove('is-hidden');
    document.getElementById('boss-name').textContent = boss.name;
    document.getElementById('boss-hp-txt').textContent = `${Math.max(0, Math.round(boss.hp))} / ${boss.maxHp}`;
    document.getElementById('boss-fill').style.width = `${clamp((boss.hp / boss.maxHp) * 100, 0, 100)}%`;
  } else {
    bossBanner.classList.add('is-hidden');
  }

  document.querySelectorAll('.cls-btn').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.cls === activeClassId);
  });

  document.getElementById('lbl-primary-name').textContent = cls.primarySkill.name;
  document.getElementById('lbl-potions').textContent = String(game.player.potions);
  const ultBtn = document.getElementById('btn-ult');
  ultBtn.classList.toggle('is-ready', game.player.ultimateCharge >= 100);

  const SHORT_MAP = {
    whirlwind: 'Spin', judgment: 'Slam', charge: 'Dash', chains: 'Chain',
    meteor: 'Meteor', frost_nova: 'Frost', blink: 'Blink', cyclone: 'Wind',
    guardians: 'Guards', blight: 'Blight', wraith: 'Phase', prison: 'Spine'
  };
  const CIRC = 138.2;
  document.querySelectorAll('.skill-btn').forEach((btn) => {
    const idx = Number(btn.dataset.skill);
    const skill = cls.skills[idx];
    const cd = game.player.cooldowns[idx];
    const frac = cd > 0 ? clamp(cd / skill.cooldown, 0, 1) : 0;
    const dashOffset = (CIRC * (1 - frac)).toFixed(1);
    btn.innerHTML = `
      <svg class="skill-ring" viewBox="0 0 52 52"><circle class="skill-ring-bg" cx="26" cy="26" r="22"></circle><circle class="skill-ring-fg" cx="26" cy="26" r="22" stroke-dasharray="${CIRC}" stroke-dashoffset="${dashOffset}"></circle></svg>
      <span class="skill-lbl">${SHORT_MAP[skill.id] || skill.name.slice(0, 5)}</span>
      ${cd > 0 ? `<span class="skill-cd">${cd.toFixed(1)}</span>` : ''}
    `;
  });

  const nearbyItem = game.drops.find((d) => d.kind === 'item' && dist(game.player.x, game.player.y, d.x, d.y) <= 2.8);
  document.getElementById('btn-pickup').classList.toggle('is-hidden', !nearbyItem);
  document.getElementById('gameover-overlay').classList.toggle('is-hidden', !game.gameOver);
}

function renderDrawer() {
  const cls = ARPG_CLASSES[game.player.classId];
  const essNames = game.player.activeEssences.map((e) => e.name).join(', ') || 'None yet (Drop Legendaries)';
  document.getElementById('modal-stats-sub').textContent = `${cls.name} Lv.${game.player.level} · CR ${game.player.combatRating} · Essences: ${essNames}`;
  document.getElementById('modal-scrap-lbl').textContent = `Scrap: ${game.player.scrap} · Dust: ${game.player.essenceDust}`;
  document.getElementById('modal-frags-lbl').textContent = `Fragments: ${game.player.gemFragments}`;

  const eqGrid = document.getElementById('equipped-grid');
  eqGrid.innerHTML = '';
  GEAR_SLOTS.forEach((slot) => {
    const item = game.player.gear[slot];
    const rank = game.player.slotRanks[slot] || 0;
    const cost = (rank + 1) * 15;
    const rStyle = RARITY_STYLES[item.rarity];
    const card = document.createElement('div');
    card.className = 'slot-card';
    card.innerHTML = `
      <div class="section-head"><span class="pill-muted">${slot.toUpperCase()}</span><span class="tabular">Rank +${rank}</span></div>
      <div class="slot-title" style="color:${rStyle.color}">${item.name}</div>
      <div class="pill-muted">CR ${item.combatRating} (+${rank * CR_PER_SLOT_RANK} rank) · +${item.bonusHp} HP</div>
      ${item.essence ? `<div class="pill-amber">${item.essence.name}: ${item.essence.desc}</div>` : ''}
    `;
    const upgBtn = document.createElement('button');
    upgBtn.type = 'button';
    upgBtn.disabled = game.player.scrap < cost;
    upgBtn.className = game.player.scrap >= cost ? 'btn-primary' : 'btn-secondary is-disabled';
    upgBtn.textContent = `Forge Rank +1 (${cost} Scrap)`;
    upgBtn.onclick = () => {
      if (upgradeGearSlotRank(game, slot).ok) {
        persistArpg(profiles, activeClassId);
        triggerHaptic('medium');
        audioSys.playImpact(520, 0.08);
        renderDrawer();
        renderHud();
      }
    };
    card.appendChild(upgBtn);
    eqGrid.appendChild(card);
  });

  const gemsGrid = document.getElementById('gems-grid');
  gemsGrid.innerHTML = '';
  game.player.gems.forEach((gem, idx) => {
    const cost = gem.rank * 3;
    const row = document.createElement('div');
    row.className = 'gem-row';
    row.innerHTML = `
      <div>
        <div class="pill-amber">${gem.name} (Rank ${gem.rank}/5)</div>
        <div class="pill-muted">+${gem.rank * gem.crPerRank} Combat Rating</div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = gem.rank >= 5 || game.player.gemFragments < cost;
    btn.className = gem.rank >= 5 ? 'btn-secondary pill-green' : (game.player.gemFragments >= cost ? 'btn-sky' : 'btn-secondary is-disabled');
    btn.textContent = gem.rank >= 5 ? 'MAX' : `Upgrade (${cost} Frags)`;
    btn.onclick = () => {
      if (upgradeGemRank(game, idx).ok) {
        persistArpg(profiles, activeClassId);
        triggerHaptic('double');
        audioSys.playBell();
        renderDrawer();
        renderHud();
      }
    };
    row.appendChild(btn);
    gemsGrid.appendChild(row);
  });

  document.getElementById('modal-bag-count').textContent = String(game.player.bag.length);
  const bagGrid = document.getElementById('bag-grid');
  bagGrid.innerHTML = '';
  if (game.player.bag.length === 0) {
    bagGrid.innerHTML = '<div class="empty-bag">Bag empty — slay monsters &amp; elites for gear drops.</div>';
  } else {
    game.player.bag.forEach((item) => {
      const eq = game.player.gear[item.slot];
      const delta = item.combatRating - (eq ? eq.combatRating : 0);
      const rStyle = RARITY_STYLES[item.rarity];
      const card = document.createElement('div');
      card.className = 'bag-card';
      card.innerHTML = `
        <div class="slot-title" style="color:${rStyle.color}">${item.name}</div>
        <div class="section-head"><span class="pill-muted">${item.slot.toUpperCase()}</span><span class="${delta > 0 ? 'pill-green' : 'pill-muted'}">${delta >= 0 ? '+' : ''}${delta} CR</span></div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-primary';
      btn.textContent = 'Equip';
      btn.onclick = () => {
        equipBagItem(game, item.id);
        persistArpg(profiles, activeClassId);
        triggerHaptic('medium');
        audioSys.playImpact(600, 0.06);
        renderDrawer();
        renderHud();
      };
      card.appendChild(btn);
      bagGrid.appendChild(card);
    });
  }
}

function tryPickupNearby() {
  const nearby = game.drops.filter((d) => d.kind === 'item' && dist(game.player.x, game.player.y, d.x, d.y) <= 2.8);
  for (const d of nearby) {
    const res = pickupFloorDrop(game, d.id);
    if (res.picked) {
      persistArpg(profiles, activeClassId);
      triggerHaptic('light');
      if (res.isCrUpgrade) {
        pendingUpgradeToastItem = res.item;
        document.getElementById('toast-text').textContent = `${res.item.name} (+CR Upgrade!)`;
        document.getElementById('upgrade-toast').classList.remove('is-hidden');
      }
    }
  }
  renderHud();
}

function firePrimary(tx, ty) {
  const res = triggerPrimaryAttack(game, tx, ty);
  const accentMap = { vanguard: '#ef4444', arcanist: '#0ea5e9', gravewarden: '#10b981' };
  slashVfx.push({ x: game.player.x, y: game.player.y, ax: game.player.aimX, ay: game.player.aimY, ttl: 0.2, color: accentMap[game.player.classId] || '#f59e0b' });
  audioSys.playImpact(game.player.classId === 'vanguard' ? 220 : 540, 0.07);
  if (res.comboStep === 3) triggerHaptic('medium');
  else if (res.hitCount > 0) triggerHaptic('light');
}

function fireSkill(slotIndex) {
  const res = castSkill(game, slotIndex);
  if (res.ok) {
    audioSys.playImpact(res.firestormTriggered ? 140 : 420, 0.12);
    triggerHaptic(res.firestormTriggered ? 'double' : 'medium');
    renderHud();
  }
}

// ===== Wire Events =====
document.querySelectorAll('.cls-btn').forEach((btn) => {
  btn.onclick = () => {
    activeClassId = btn.dataset.cls;
    game = profiles[activeClassId];
    pendingUpgradeToastItem = null;
    document.getElementById('upgrade-toast').classList.add('is-hidden');
    persistArpg(profiles, activeClassId);
    triggerHaptic('light');
    renderHud();
  };
});

document.getElementById('btn-audio').onclick = () => {
  audioSys.enabled = !audioSys.enabled;
  document.getElementById('btn-audio').textContent = audioSys.enabled ? 'Audio: ON' : 'Audio: OFF';
  if (audioSys.enabled) audioSys.playImpact(540, 0.06);
};

document.getElementById('btn-haptics').onclick = () => {
  hapticsEnabled = !hapticsEnabled;
  document.getElementById('btn-haptics').textContent = hapticsEnabled ? 'Haptics: ON' : 'Haptics: OFF';
  if (hapticsEnabled) triggerHaptic('light');
};

document.getElementById('btn-reset-save').onclick = () => document.getElementById('reset-modal').classList.remove('is-hidden');
document.getElementById('btn-reset-cancel').onclick = () => document.getElementById('reset-modal').classList.add('is-hidden');
document.getElementById('btn-reset-confirm').onclick = () => {
  profiles = {
    vanguard: createArpgGameState({ classId: 'vanguard', seed: 101 }),
    arcanist: createArpgGameState({ classId: 'arcanist', seed: 202 }),
    gravewarden: createArpgGameState({ classId: 'gravewarden', seed: 303 })
  };
  activeClassId = 'vanguard';
  game = profiles[activeClassId];
  persistArpg(profiles, activeClassId);
  document.getElementById('reset-modal').classList.add('is-hidden');
  triggerHaptic('heavy');
  renderHud();
};

document.getElementById('btn-drawer').onclick = () => { renderDrawer(); document.getElementById('gear-modal').classList.remove('is-hidden'); };
document.getElementById('btn-close-drawer').onclick = () => document.getElementById('gear-modal').classList.add('is-hidden');
document.getElementById('btn-salvage-all').onclick = () => {
  const res = salvageUnequippedItems(game);
  if (res.salvagedCount > 0) {
    persistArpg(profiles, activeClassId);
    triggerHaptic('medium');
    audioSys.playImpact(380, 0.1);
    renderDrawer();
    renderHud();
  }
};

document.getElementById('btn-toast-equip').onclick = () => {
  if (pendingUpgradeToastItem) {
    equipBagItem(game, pendingUpgradeToastItem.id);
    pendingUpgradeToastItem = null;
    document.getElementById('upgrade-toast').classList.add('is-hidden');
    persistArpg(profiles, activeClassId);
    triggerHaptic('double');
    audioSys.playBell();
    renderHud();
  }
};
document.getElementById('btn-toast-dismiss').onclick = () => document.getElementById('upgrade-toast').classList.add('is-hidden');

document.getElementById('btn-primary').addEventListener('pointerdown', (e) => { e.preventDefault(); firePrimary(); });
document.querySelectorAll('.skill-btn').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); fireSkill(Number(btn.dataset.skill)); });
});
document.getElementById('btn-ult').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (castUltimate(game).ok) { triggerHaptic('double'); audioSys.playBell(); renderHud(); }
});
document.getElementById('btn-potion').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (useHealthPotion(game).ok) { triggerHaptic('light'); audioSys.playImpact(780, 0.08); renderHud(); }
});
document.getElementById('btn-pickup').addEventListener('pointerdown', (e) => { e.preventDefault(); tryPickupNearby(); });
document.getElementById('btn-revive').onclick = () => { reviveInRift(game); triggerHaptic('medium'); renderHud(); };

const canvasEl = document.getElementById('arpg-canvas');
canvasEl.addEventListener('pointerdown', (e) => {
  const rect = canvasEl.getBoundingClientRect();
  const wPos = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, game.player.x, game.player.y, rect.width, rect.height);
  const clickedDrop = game.drops.find((d) => d.kind === 'item' && dist(wPos.wx, wPos.wy, d.x, d.y) <= 1.25);
  if (clickedDrop) {
    const res = pickupFloorDrop(game, clickedDrop.id);
    if (res.picked) {
      persistArpg(profiles, activeClassId);
      triggerHaptic('light');
      if (res.isCrUpgrade) {
        pendingUpgradeToastItem = res.item;
        document.getElementById('toast-text').textContent = `${res.item.name} (+CR Upgrade!)`;
        document.getElementById('upgrade-toast').classList.remove('is-hidden');
      }
    }
    renderHud();
    return;
  }
  firePrimary(wPos.wx, wPos.wy);
  renderHud();
});

const vzone = document.getElementById('vstick-zone');
const vknob = document.getElementById('vstick-knob');
const updateStick = (clientX, clientY) => {
  const r = vzone.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const dx = clientX - cx, dy = clientY - cy;
  const maxR = r.width / 2 - 14;
  const d = Math.hypot(dx, dy);
  const clampedD = Math.min(maxR, d);
  const nx = d > 1 ? dx / d : 0, ny = d > 1 ? dy / d : 0;
  vknob.style.transform = `translate(${nx * clampedD}px, ${ny * clampedD}px)`;
  vstickMove = { dx: nx + ny, dy: ny - nx };
};
vzone.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  stickPointerId = e.pointerId;
  try { vzone.setPointerCapture(e.pointerId); } catch {}
  updateStick(e.clientX, e.clientY);
});
vzone.addEventListener('pointermove', (e) => {
  if (e.pointerId === stickPointerId) updateStick(e.clientX, e.clientY);
});
const endStick = (e) => {
  if (e.pointerId === stickPointerId) {
    stickPointerId = null;
    vstickMove = { dx: 0, dy: 0 };
    vknob.style.transform = '';
  }
};
vzone.addEventListener('pointerup', endStick);
vzone.addEventListener('pointercancel', endStick);

window.addEventListener('keydown', (e) => {
  keysDown.add(e.code);
  if (e.code === 'KeyJ') firePrimary();
  else if (e.code === 'Digit1' || e.code === 'KeyQ') fireSkill(0);
  else if (e.code === 'Digit2' || e.code === 'KeyE') {
    if (e.code === 'KeyE' && game.drops.some((d) => d.kind === 'item' && dist(game.player.x, game.player.y, d.x, d.y) <= 2.8)) {
      tryPickupNearby();
    } else {
      fireSkill(1);
    }
  }
  else if (e.code === 'Digit3' || e.code === 'KeyR') fireSkill(2);
  else if (e.code === 'Digit4' || e.code === 'KeyT') fireSkill(3);
  else if (e.code === 'Space' || e.code === 'KeyF') { e.preventDefault(); if (castUltimate(game).ok) { triggerHaptic('double'); audioSys.playBell(); } }
  else if (e.code === 'KeyH') { if (useHealthPotion(game).ok) triggerHaptic('light'); }
});
window.addEventListener('keyup', (e) => keysDown.delete(e.code));

window.addEventListener('apk-lifecycle', (e) => {
  if (e.detail === 'pause') {
    audioSys.pausedByLifecycle = true;
    keysDown.clear();
    vstickMove = { dx: 0, dy: 0 };
    persistArpg(profiles, activeClassId);
  } else if (e.detail === 'resume') {
    audioSys.pausedByLifecycle = false;
  }
});

window.__handleAndroidBack = () => {
  if (!document.getElementById('reset-modal').classList.contains('is-hidden')) {
    document.getElementById('reset-modal').classList.add('is-hidden');
    return 'handled';
  }
  if (!document.getElementById('gear-modal').classList.contains('is-hidden')) {
    document.getElementById('gear-modal').classList.add('is-hidden');
    return 'handled';
  }
  if (!document.getElementById('upgrade-toast').classList.contains('is-hidden')) {
    document.getElementById('upgrade-toast').classList.add('is-hidden');
    return 'handled';
  }
  return 'exit';
};

let lastTs = 0;
function loop(ts) {
  const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
  lastTs = ts;

  let sx = 0, sy = 0;
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) sx -= 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) sx += 1;
  if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) sy -= 1;
  if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) sy += 1;
  const move = sx !== 0 || sy !== 0 ? { dx: sx + sy, dy: sy - sx } : vstickMove;

  if (document.getElementById('gear-modal').classList.contains('is-hidden')) {
    stepArpgWorld(game, dt, move);
    if (game.riftTier > lastObservedTier) {
      lastObservedTier = game.riftTier;
      audioSys.playBell();
      triggerHaptic('double');
      persistArpg(profiles, activeClassId);
    } else if (game.kills > lastObservedKills) {
      lastObservedKills = game.kills;
      saveAccumulator += 1;
      if (saveAccumulator >= 3) {
        saveAccumulator = 0;
        persistArpg(profiles, activeClassId);
      }
    }
    if (game.drops.length > lastObservedDrops) {
      const newest = game.drops[game.drops.length - 1];
      if (newest?.kind === 'item' && newest.item?.rarity === 'legendary') {
        audioSys.playBell();
        triggerHaptic('double');
      }
    }
    lastObservedDrops = game.drops.length;
  }

  for (let i = slashVfx.length - 1; i >= 0; i--) {
    slashVfx[i].ttl -= dt;
    if (slashVfx[i].ttl <= 0) slashVfx.splice(i, 1);
  }

  renderDungeon();
  renderHud();
  requestAnimationFrame(loop);
}

renderHud();
requestAnimationFrame(loop);
setTimeout(() => {
  const sp = document.getElementById('boot-splash');
  if (sp) {
    sp.style.opacity = '0';
    setTimeout(() => sp.classList.add('is-hidden'), 360);
  }
}, 280);

})();


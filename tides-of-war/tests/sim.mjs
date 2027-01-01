// Headless balance check: a bot captain (the enemy AI's own brain, firing whenever a broadside
// bears) fights the real wave schedule with the real physics. Prints how far it gets.
// Run: node tests/sim.mjs [runs]
import { aiDecide } from '../src/ai.js';
import { stepBall, hitTest } from '../src/ballistics.js';
import { oceanHeight } from '../src/ocean.js';
import { shipStats } from '../src/shiptypes.js';
import { Waves, waveFleet, toughness, spawnPoints, REPAIR, POINTS } from '../src/waves.js';
import { stepMotion, fireVolley, bearing, PLAYER_STATS, PLAYER_DMG, ENEMY_DMG } from '../src/physics.js';

function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function ship(st, x, z, heading, tough = 1, type = 'player') {
  return { type, stats: st, pos: { x, z }, vel: { x: 0, z: 0 }, heading, trim: 1, maxhp: st.hp * tough, hp: st.hp * tough, reloadPort: 0, reloadStbd: 0, alive: true };
}

function run(seed, maxT = 900) {
  const rng = mulberry(seed);
  const wind = { fromRad: Math.PI * 0.6, speed: 3.4 };
  const p = ship(PLAYER_STATS, 0, -40, 0);
  let enemies = [], balls = [], waves = new Waves(), score = 0, t = 0, shots = 0, hits = 0, taken = 0;
  const dt = 1 / 30;
  while (t < maxT && p.alive) {
    t += dt; wind.fromRad += Math.sin(t * 0.05) * 0.06 * dt;
    const live = enemies.filter((e) => e.alive);
    const ev = waves.step(dt, live.length);
    if (ev === 'spawn') {
      const fleet = waveFleet(waves.n), at = spawnPoints(fleet.length, { ...p.pos, heading: p.heading });
      fleet.forEach((ty, i) => enemies.push(ship(shipStats(ty), at[i].x, at[i].z, at[i].heading, toughness(waves.n), ty)));
    } else if (ev === 'cleared') p.hp = Math.min(p.maxhp, p.hp + REPAIR);
    // player bot: chase the nearest enemy like an AI captain, and fire whichever side bears
    let near = null, nd = 1e9;
    for (const e of live) { const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d < nd) { nd = d; near = e; } }
    const d = near ? aiDecide({ x: p.pos.x, z: p.pos.z, heading: p.heading, reloadPort: p.reloadPort, reloadStbd: p.reloadStbd }, near.pos, wind) : { rudder: 0, trim: 1 };
    stepMotion(p, d.rudder, 1, wind, dt);
    const foes = live.map((e) => e.pos);
    for (const side of ['port', 'stbd']) if (bearing(p, side, foes)) { const v = fireVolley(p, side, foes, rng); if (v) { shots += v.balls.length; v.balls.forEach((b) => balls.push({ b, team: 'p' })); } }
    for (const e of live) {
      const a = aiDecide({ x: e.pos.x, z: e.pos.z, heading: e.heading, reloadPort: e.reloadPort, reloadStbd: e.reloadStbd }, p.pos, wind);
      stepMotion(e, a.rudder, a.trim, wind, dt);
      if (a.fireSide) { const v = fireVolley(e, a.fireSide, [p.pos], rng); if (v) v.balls.forEach((b) => balls.push({ b, team: 'e' })); }
    }
    for (let i = balls.length - 1; i >= 0; i--) {
      const q = balls[i]; stepBall(q.b, dt);
      const targets = (q.team === 'p' ? enemies.filter((e) => e.alive) : [p]).map((s) => ({ id: s, x: s.pos.x, z: s.pos.z, y: 1, radius: 3.2 * s.stats.scale }));
      const hit = hitTest(q.b, targets);
      if (hit) {
        if (q.team === 'p') { hits++; hit.hp -= PLAYER_DMG; if (hit.hp <= 0 && hit.alive) { hit.alive = false; score += POINTS[hit.type]; } }
        else { taken += ENEMY_DMG; p.hp -= ENEMY_DMG; if (p.hp <= 0) p.alive = false; }
        balls.splice(i, 1); continue;
      }
      if (q.b.pos.y < oceanHeight(q.b.pos.x, q.b.pos.z, t)) balls.splice(i, 1);
    }
    enemies = enemies.filter((e) => e.alive);
  }
  return { waves: waves.cleared, score, t: Math.round(t), acc: shots ? Math.round((hits / shots) * 100) : 0, alive: p.alive };
}

const runs = +process.argv[2] || 8;
const out = Array.from({ length: runs }, (_, i) => run(1000 + i));
out.forEach((r) => console.log(JSON.stringify(r)));
const avg = (k) => (out.reduce((a, r) => a + r[k], 0) / out.length).toFixed(1);
console.log(`avg waves cleared ${avg('waves')}, avg time ${avg('t')}s, avg accuracy ${avg('acc')}%`);

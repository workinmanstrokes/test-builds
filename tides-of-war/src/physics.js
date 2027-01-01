// Hull motion, volleys and damage rules. Pure (no Three, no DOM) so the game shell and the
// headless balance sim in tests/ run the exact same rules.
import { sailForce } from './sailing.js';
import { spawnVolley, layGuns } from './ballistics.js';

export const BOUNDS = 300;                 // the sea is a 600 m square
export const HULL = { len: 7, beam: 2.7 };
export const BALL_SPEED = 52;
export const PLAYER_DMG = 10;              // hull lost per cannonball, by who fired it
export const ENEMY_DMG = 2;
export const PLAYER_STATS = { hp: 100, speed: 1.05, scale: 1.05, reload: 2.1, volley: 5, range: 60, hull: 0x4a2f1a, sail: 0xf3ead4 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// s: {pos:{x,z}, vel:{x,z}, heading, trim, stats:{speed}, reloadPort, reloadStbd}
export function stepMotion(s, rudder, trim, wind, dt) {
  s.trim = clamp(trim, 0, 1);
  const f = sailForce(s.heading, wind.fromRad, wind.speed, s.trim) * s.stats.speed;
  s.vel.x += Math.sin(s.heading) * f * dt; s.vel.z += Math.cos(s.heading) * f * dt;
  const drag = Math.exp(-1.5 * dt); s.vel.x *= drag; s.vel.z *= drag;
  s.pos.x += s.vel.x * dt; s.pos.z += s.vel.z * dt;
  // The edge of the map is a soft wall: the hull stops there instead of sailing off the chart.
  if (Math.abs(s.pos.x) > BOUNDS) { s.pos.x = clamp(s.pos.x, -BOUNDS, BOUNDS); s.vel.x *= 0.3; }
  if (Math.abs(s.pos.z) > BOUNDS) { s.pos.z = clamp(s.pos.z, -BOUNDS, BOUNDS); s.vel.z *= 0.3; }
  const speed = Math.hypot(s.vel.x, s.vel.z);
  s.heading += clamp(rudder, -1, 1) * 0.9 * (s.stats.turn || 1) * clamp(speed / 4, 0.3, 1) * dt;
  s.reloadPort = Math.max(0, s.reloadPort - dt); s.reloadStbd = Math.max(0, s.reloadStbd - dt);
  return speed;
}

// Where a broadside leaves the hull, and the balls it throws. Returns null while reloading.
export function fireVolley(s, side, foes, rng = Math.random) {
  const rl = side === 'stbd' ? 'reloadStbd' : 'reloadPort';
  if (s[rl] > 0) return null;
  s[rl] = s.stats.reload;
  const right = { x: Math.cos(s.heading), z: -Math.sin(s.heading) };
  const sign = side === 'stbd' ? 1 : -1;
  const origin = { x: s.pos.x + right.x * sign * HULL.beam * 0.6, y: 1.2, z: s.pos.z + right.z * sign * HULL.beam * 0.6 };
  const aim = layGuns({ ...s.pos, heading: s.heading }, side, foes, BALL_SPEED);
  const balls = spawnVolley(origin, s.heading + aim.yaw, side, { count: s.stats.volley, speed: BALL_SPEED, spread: 0.1, up: aim.up }, rng);
  return { origin, balls, target: aim.target };
}

// Which enemy (if any) a broadside would bear on right now. Drives the glow on the fire buttons
// and the gun-arc wedges on the water.
export function bearing(s, side, foes) {
  return layGuns({ ...s.pos, heading: s.heading }, side, foes, BALL_SPEED).target;
}

// Sinking ships in quick succession chain a bounty multiplier.
export const CHAIN_WINDOW = 10;            // seconds
export const MAX_CHAIN = 4;
export function nextChain(chain, sinceLastSink) {
  return sinceLastSink <= CHAIN_WINDOW ? Math.min(MAX_CHAIN, chain + 1) : 1;
}

// A sunk enemy sometimes leaves a crate of timber: sail through it to patch the hull.
export const CRATE = { chance: 0.35, heal: 15, radius: 5.5, life: 28 };

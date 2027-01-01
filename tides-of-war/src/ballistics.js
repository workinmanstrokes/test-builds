// Cannonball flight + hit tests. Pure. rng defaults to Math.random; pass a stub in tests.
const G = 9.81;

export function spawnVolley(origin, headingRad, side, spec, rng = Math.random) {
  const right = { x: Math.cos(headingRad), z: -Math.sin(headingRad) };
  const sign = side === 'stbd' ? 1 : -1;
  const balls = [];
  for (let i = 0; i < spec.count; i++) {
    const yaw = (rng() * 2 - 1) * spec.spread;
    const bx = right.x * sign, bz = right.z * sign;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const dx = bx * c - bz * s, dz = bx * s + bz * c;   // broadside dir rotated by spread
    const sp = spec.speed * (0.9 + 0.2 * rng());
    balls.push({ id: i, side, pos: { ...origin }, vel: { x: dx * sp, y: spec.up * sp, z: dz * sp } });
  }
  return balls;
}

// The gun crews' part: elevate for the range and traverse a few degrees onto the nearest ship
// off that side. The captain still has to bring the broadside to bear.
export const MAX_TRAVERSE = 0.16;                 // about 9 degrees
const GUN_ARC = 0.45, DEFAULT_UP = 0.08, MAX_UP = 0.17;
export function layGuns(ship, side, targets, speed) {
  const beam = ship.heading + (side === 'stbd' ? Math.PI / 2 : -Math.PI / 2);
  let best = null;
  for (const t of targets) {
    const dx = t.x - ship.x, dz = t.z - ship.z, d = Math.hypot(dx, dz);
    const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - beam), Math.cos(Math.atan2(dx, dz) - beam));
    if (Math.abs(off) < GUN_ARC && d < 100 && (!best || d < best.d)) best = { t, d, off };
  }
  if (!best) return { yaw: 0, up: DEFAULT_UP, target: null };
  return {
    yaw: Math.max(-MAX_TRAVERSE, Math.min(MAX_TRAVERSE, best.off)),
    up: Math.min(MAX_UP, (G * best.d) / (2 * speed * speed)), target: best.t,
  };
}

export function stepBall(b, dt) {
  b.vel.y -= G * dt;
  const drag = 1 - 0.02 * dt;
  b.vel.x *= drag; b.vel.z *= drag;
  b.pos.x += b.vel.x * dt; b.pos.y += b.vel.y * dt; b.pos.z += b.vel.z * dt;
  return b;
}

export const cull = (b, seaY = 0) => b.pos.y < seaY;

export function hitTest(b, ships) {
  for (const s of ships) {
    const dx = b.pos.x - s.x, dy = b.pos.y - (s.y || 0), dz = b.pos.z - s.z;
    if (dx * dx + dy * dy + dz * dz <= s.radius * s.radius) return s.id;
  }
  return null;
}

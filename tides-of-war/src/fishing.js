// The fight on the line. Pure, so tests/fishing.mjs can play thousands of bouts to balance it.
// The bar runs 0..1. The fish darts along it; hold REEL to push the net zone right, let go and it
// drifts left. Keep the fish inside the zone to fill the catch meter; let it out and it drains.

export function newBout(diff, zone, tire = 1, rng = Math.random) {
  return {
    diff, w: zone, tire,
    fish: 0.3 + rng() * 0.4, target: 0.5, vel: 0, retarget: 0,
    x: 0.5, v: 0, progress: 0.36, t: 0, inside: false,
  };
}

export function stepBout(b, dt, holding, rng = Math.random) {
  b.t += dt;
  // The fish picks a new spot to run for, more often and further the harder it fights.
  if ((b.retarget -= dt) <= 0) {
    const reach = 0.15 + 0.6 * b.diff;
    b.target = Math.min(0.97, Math.max(0.03, b.fish + (rng() * 2 - 1) * reach));
    b.retarget = (1.5 - b.diff) * (0.35 + rng() * 0.75);
    if (rng() < b.diff * 0.25) b.target = rng() < 0.5 ? 0.04 : 0.96;      // a hard run for the edge
  }
  const pull = 2.2 + 4.5 * b.diff;
  b.vel += (b.target - b.fish) * pull * dt * 6;
  b.vel *= Math.exp(-6 * dt);
  b.fish = Math.min(1, Math.max(0, b.fish + b.vel * dt));

  // The net zone has weight: it accelerates while you reel and sinks back when you let go.
  b.v += (holding ? 3.1 : -2.6) * dt;
  b.v *= Math.exp(-1.6 * dt);
  b.x += b.v * dt;
  const half = b.w / 2;
  if (b.x < half) { b.x = half; b.v = Math.max(0, b.v) * -0.25; }
  if (b.x > 1 - half) { b.x = 1 - half; b.v = Math.min(0, b.v) * -0.25; }

  b.inside = Math.abs(b.fish - b.x) <= half;
  if (b.inside) b.progress += 0.28 * b.tire * (1 - 0.3 * b.diff) * dt;
  else b.progress -= 0.13 * (0.8 + 0.6 * b.diff) * dt;
  if (b.progress >= 1) return 'caught';
  if (b.progress <= 0) return 'lost';
  return null;
}

// A simple "keep the zone under the fish" player, used by the balance test.
export function botHold(b, lag = 0) {
  const ahead = b.v * (0.35 + lag);
  return b.x + ahead < b.fish;
}

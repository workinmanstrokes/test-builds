// Wave rules: what sails in, where, and when. Pure - shared by the game shell and tests.
export const BREATHER = 8;       // seconds between waves
export const REPAIR = 40;        // hull restored when a wave is cleared
export const MAX_SHIPS = 6;
export const COST = { sloop: 1, frigate: 2, galleon: 4 };
export const POINTS = { sloop: 100, frigate: 200, galleon: 400 };

// Each wave spends one more point than the last, trading small ships for big ones to fit the cap.
export function waveFleet(n) {
  const budget = Math.min(n + 1, MAX_SHIPS * COST.galleon);
  for (let g = Math.min(Math.floor(n / 4), MAX_SHIPS); ; g++) {
    const rest = budget - g * COST.galleon;
    if (rest < 0) return Array(MAX_SHIPS).fill('galleon');
    let f = Math.floor(rest / 2), s = rest % 2;
    if (g + f + s > MAX_SHIPS) continue;
    if (f > 0 && g + f + s + 1 <= MAX_SHIPS && (f > 1 || s === 0)) { f--; s += 2; }   // prefer a mixed fleet
    return [...Array(g).fill('galleon'), ...Array(f).fill('frigate'), ...Array(s).fill('sloop')];
  }
}
export const fleetStrength = (fleet) => fleet.reduce((a, t) => a + COST[t], 0);

// From wave 22 the sea is full of galleons, so hulls get tougher instead.
export const toughness = (n) => 1 + 0.06 * Math.max(0, n - 22);

export function fleetLabel(fleet) {
  return ['galleon', 'frigate', 'sloop']
    .map((t) => [fleet.filter((x) => x === t).length, t]).filter(([c]) => c)
    .map(([c, t]) => `${c} ${t}${c > 1 ? 's' : ''}`).join(', ');
}

// A line abreast on the horizon ahead of the player, swung toward open water near the map edge.
export function spawnPoints(count, player, dist = 115, limit = 285) {
  const fits = (a) => Math.abs(player.x + Math.sin(a) * dist) <= limit - 50 && Math.abs(player.z + Math.cos(a) * dist) <= limit - 50;
  let a = player.heading;
  if (!fits(a)) a = Math.atan2(-player.x, -player.z);
  const cx = player.x + Math.sin(a) * dist, cz = player.z + Math.cos(a) * dist, gap = 20;
  const clamp = (v) => Math.max(-limit, Math.min(limit, v));
  return Array.from({ length: count }, (_, i) => {
    const o = (i - (count - 1) / 2) * gap;
    return { x: clamp(cx + Math.cos(a) * o), z: clamp(cz - Math.sin(a) * o), heading: a + Math.PI };
  });
}

export class Waves {
  constructor() { this.n = 0; this.cleared = 0; this.phase = 'breather'; this.timer = 0; }
  step(dt, living) {               // -> 'spawn' | 'cleared' | null
    if (this.phase === 'fight') {
      if (living > 0) return null;
      this.phase = 'breather'; this.timer = BREATHER; this.cleared = this.n; return 'cleared';
    }
    this.timer -= dt;
    if (this.timer > 0) return null;
    this.phase = 'fight'; this.timer = 0; this.n++; return 'spawn';
  }
  skip() { if (this.phase === 'breather') this.timer = 0; }
}

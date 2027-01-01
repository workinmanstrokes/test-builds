// Balance test for the fishing fight: a bot that keeps the zone under the fish, with some human lag.
// Prints the catch rate and the average fight length for each species at each tackle level.
import { newBout, stepBout, botHold } from '../src/fishing.js';
import { FISH, UPGRADES } from '../src/rpg.js';
let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const dt = 1 / 30;
function play(diff, zone, lag) {
  const b = newBout(diff, zone, 1, rng); let hold = false, react = 0;
  for (let i = 0; i < 30 * 60; i++) {
    if ((react -= dt) <= 0) { hold = botHold(b, lag); react = 0.12 + lag; }
    const r = stepBout(b, dt, hold, rng); if (r) return [r === 'caught', b.t];
  }
  return [false, 60];
}
const rows = [];
for (const [id, f] of Object.entries(FISH)) {
  const out = [id.padEnd(10), f.diff.toFixed(2)];
  for (const zone of UPGRADES.tackle.zone) {
    let ok = 0, t = 0; const N = 300;
    for (let i = 0; i < N; i++) { const [c, s] = play(f.diff, zone, 0.15); ok += c; t += s; }
    out.push(`${String(Math.round(ok / N * 100)).padStart(3)}% ${(t / N).toFixed(1)}s`);
  }
  rows.push(out.join('  '));
}
console.log('fish        diff   tackle0      tackle1      tackle2      tackle3');
console.log(rows.join('\n'));

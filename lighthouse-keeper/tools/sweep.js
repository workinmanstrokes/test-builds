import { Sim } from '../js/sim.js';
import { NIGHTS } from '../js/nights.js';
for (const [i, n] of NIGHTS.entries()) {
  let out = [];
  for (const sp of [0.6, 1.5]) {
    let h = 0, tot = 0;
    for (let k = 0; k < 5; k++) {
      const s = new Sim({ ...n }, 400, 888, { seed: 50 + k }); s.started = true;
      for (let f = 0; f < 60 * 300 && !s.done; f++) { s.beamTarget = Math.sin(s.t * sp) * 1.2; s.update(1 / 60); }
      h += s.home; tot += n.boats;
    }
    out.push(`sweep${sp}: ${(100 * h / tot).toFixed(0)}%`);
  }
  console.log(i + 1, n.name, out.join('  '), 'need', (100 * n.need / n.boats).toFixed(0) + '%');
}

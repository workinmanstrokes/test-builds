import { Sim } from '../js/sim.js';
import { NIGHTS, endlessCfg } from '../js/nights.js';
const W = 400, H = 888;
function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }
function run(cfg, seed, skill) {
  const c = { ...cfg, mix: { ...cfg.mix } };
  const s = new Sim(c, W, H, { seed });
  s.started = true;
  s.autoFast = skill === 'good';
  const dt = 1 / 60;
  let t = 0, err = 0, distract = 0, last = null;
  while (!s.done && t < 1200) {
    if (skill === 'good') s.update(dt, true);
    else {
      const retarget = skill === 'sloppy' ? 0.8 : 1.4;
      s.autoT = Math.min(s.autoT, retarget);
      s.update(dt, true);
      if (s.autoTarget !== last) { last = s.autoTarget; s.aimErr = gauss() * (skill === 'sloppy' ? 0.18 : 0.3); }
      s.aimErr *= Math.exp(-dt * 0.8);
      if (Math.random() < (skill === 'sloppy' ? 0.005 : 0.01)) s.autoFreeze = 0.8 + Math.random() * 1.2;
    }
    t += dt;
  }
  return s.result || { home: s.home, total: s.spawned, timeout: true, time: t };
}
const skills = process.argv[2] ? process.argv[2].split(',') : ['good', 'sloppy', 'weak'];
for (const [i, n] of NIGHTS.entries()) {
  for (const sk of skills) {
    let rs = [];
    for (let k = 0; k < 8; k++) rs.push(run(n, 1000 + k * 17, sk));
    const avg = rs.reduce((a, r) => a + r.home, 0) / rs.length;
    const pass = rs.filter(r => r.pass).length, out = rs.filter(r => r.lampOut).length;
    console.log(`${String(i + 1).padStart(2)} ${n.name.padEnd(16)} ${sk.padEnd(6)} home ${avg.toFixed(1).padStart(4)}/${n.boats} need ${n.need} pass ${pass}/8 out ${out} stars ${rs.map(r => r.stars).join('')} ${(rs[0].time||0).toFixed(0)}s`);
  }
}
const e = endlessCfg();
for (const sk of skills) { const r = run(e, 7, sk); console.log('endless', sk, 'home', r.home, 'level', r.level, (r.time||0).toFixed(0) + 's', r.score); }

// A simple greedy bot that plays the Board: used by the Node sim and the in-browser checks.
import { W, H } from './board.js';

function snapshot(b) {
  // types grid; -2 = locked (busy or slab), null = empty
  return b.cells.map(row => row.map(x => !x ? null : (x.t >= 0 && (x.s === 'idle' || x.s === 'land') ? x.t : -2)));
}
function settle(g) {
  for (let c = 0; c < W; c++) {
    for (let r = H - 2; r >= 0; r--) {
      if (g[r][c] !== null && g[r][c] >= 0) {
        let rr = r; while (rr + 1 < H && g[rr + 1][c] === null) { g[rr + 1][c] = g[rr][c]; g[rr][c] = null; rr++; }
      }
    }
  }
}
function countMatch(g) {
  const hit = new Set();
  for (let r = 0; r < H; r++) for (let c = 0; c < W - 2; c++) { const t = g[r][c]; if (t !== null && t >= 0 && g[r][c + 1] === t && g[r][c + 2] === t) { hit.add(r * W + c); hit.add(r * W + c + 1); hit.add(r * W + c + 2); } }
  for (let c = 0; c < W; c++) for (let r = 0; r < H - 2; r++) { const t = g[r][c]; if (t !== null && t >= 0 && g[r + 1][c] === t && g[r + 2][c] === t) { hit.add(r * W + c); hit.add((r + 1) * W + c); hit.add((r + 2) * W + c); } }
  return hit;
}
function cascade(g) {
  // remove matches and settle until stable; returns [cleared, chainLength]
  let total = 0, chain = 0;
  for (;;) { const hit = countMatch(g); if (!hit.size) break; chain++; total += hit.size; for (const k of hit) g[Math.floor(k / W)][k % W] = null; settle(g); }
  return [total, chain];
}
function colH(g, c) { for (let r = 0; r < H; r++) if (g[r][c] !== null) return H - r; return 0; }

export function think(b, opts = {}) {
  const g0 = snapshot(b);
  let best = null;
  const heights = [...Array(W).keys()].map(c => colH(g0, c));
  const maxH = Math.max(...heights);
  if (b.charge >= 100 && maxH >= (opts.detAt || 10)) return { det: true };
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const a = g0[r][c];
    if (a === null || a < 0) continue;
    // slide crate a from c to c2 through movable cells
    for (const dir of [-1, 1]) {
      const g = g0.map(x => x.slice());
      let cur = c;
      for (let step = 1; step < W; step++) {
        const nx = cur + dir;
        if (nx < 0 || nx >= W || g[r][nx] === -2) break;
        const tmp = g[r][nx]; g[r][nx] = a; g[r][cur] = tmp; cur = nx;
        const gg = g.map(x => x.slice()); settle(gg);
        const hit = countMatch(gg), m = hit.size;
        let score = 0;
        if (m) {
          score = 100 + m * 20 + (H - r) * 3 - step * 4;
          const [, ch] = cascade(gg.map(x => x.slice()));
          if (ch >= 2) score += 150 * (ch - 1);
          for (const k of hit) { const rr = Math.floor(k / W), cc = k % W; for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) { const x = b.at(rr + dr, cc + dc); if (x && x.g) { score += 60; break; } } }
        }
        else if (maxH >= 6 && tmp === null && step === 1 && heights[c] - heights[nx] >= 2) score = 10 + (heights[c] - heights[nx]) * 3 + (H - r);
        if (score > (best ? best.score : 0)) best = { r, c, dir, steps: step, score };
        if (tmp === null) break; // dropped into a gap
      }
    }
  }
  return best;
}

export function play(b, { dt = 1 / 60, think_every = 0.25, maxTime = 600, until = () => false, drillBelow = 6 } = {}) {
  let t = 0, nextThink = 0, plan = null;
  while (!b.over && t < maxTime && !until(b)) {
    if (plan) {
      const cell = b.cells[plan.r] && b.cells[plan.r][plan.c];
      if (!cell || cell.id !== plan.id) plan = null;
      else if (cell.s === 'idle' || cell.s === 'land') {
        const cc = plan.dir > 0 ? plan.c : plan.c - 1;
        if (b.swap(plan.r, cc)) { plan.c += plan.dir; plan.left--; if (!plan.left) plan = null; } else plan = null;
      }
    } else if (t >= nextThink) {
      nextThink = t + think_every;
      const mv = think(b);
      if (mv && mv.det) b.detonate();
      else if (mv) plan = { r: mv.r, c: mv.c, dir: mv.dir, left: mv.steps, id: b.cells[mv.r][mv.c].id };
      b.drilling = drillBelow > 0 && b.height() < drillBelow && !mv;
    }
    const before = b.stats.depth;
    b.update(dt); b.events.length = 0; t += dt;
    if (plan && b.stats.depth > before) plan.r--;
  }
  return t;
}

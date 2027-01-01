// Gerstner-style directional-wave ocean. Vertical-displacement sum so the CPU
// buoyancy sample and the GPU vertex shader agree exactly. Pure: no Three, no DOM.

// dir is a unit vector in the XZ plane; len = wavelength (m); speed = phase speed.
export const WAVES = [
  { dx: 1.00, dz: 0.00, amp: 0.62, len: 19, speed: 1.15 },
  { dx: 0.60, dz: 0.80, amp: 0.36, len: 11, speed: 0.95 },
  { dx: -0.70, dz: 0.70, amp: 0.22, len: 7.0, speed: 1.30 },
  { dx: 0.20, dz: -0.98, amp: 0.12, len: 4.3, speed: 1.65 },
];

// Each sea has its own swell; the shader's amplitudes are scaled by the same factor.
let swell = 1;
export function setSwell(k) { swell = k; }
export const getSwell = () => swell;

export function oceanHeight(x, z, t) {
  let y = 0;
  for (const w of WAVES) {
    const k = (2 * Math.PI) / w.len;
    const phase = k * (w.dx * x + w.dz * z) - w.speed * k * t;
    y += w.amp * swell * Math.cos(phase);
  }
  return y;
}

export function oceanNormal(x, z, t) {
  let dYdx = 0, dYdz = 0;
  for (const w of WAVES) {
    const k = (2 * Math.PI) / w.len;
    const phase = k * (w.dx * x + w.dz * z) - w.speed * k * t;
    const a = w.amp * swell * Math.sin(phase) * k;   // d/d(arg) of amp*cos = -amp*sin; arg deriv = k*dir
    dYdx += -a * w.dx;
    dYdz += -a * w.dz;
  }
  const nx = -dYdx, ny = 1, nz = -dYdz;
  const inv = 1 / Math.hypot(nx, ny, nz);
  return { x: nx * inv, y: ny * inv, z: nz * inv };
}

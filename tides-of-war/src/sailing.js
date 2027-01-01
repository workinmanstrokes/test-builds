// Wind & sail model. Pure. Heading convention: 0 rad = +Z, angles about Y.
// windFromRad is the direction the wind blows FROM.

export const NO_GO_RAD = Math.PI / 4;      // 45° no-go half-zone around dead upwind
const SAIL_GAIN = 6.0;

export function wrapPi(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// 0 = pointed dead into the wind (in irons), PI = running dead downwind.
export function pointOfSail(headingRad, windFromRad) {
  return Math.abs(wrapPi(headingRad - windFromRad));
}

export function sailEfficiency(pos) {
  if (pos <= NO_GO_RAD) return 0;
  const frac = (pos - NO_GO_RAD) / (Math.PI - NO_GO_RAD); // 0 at no-go edge .. 1 dead downwind
  return Math.max(0, Math.sin(frac * Math.PI) * 0.7 + frac * 0.5); // reach bump + downwind floor
}

export function sailForce(headingRad, windFromRad, windSpeed, trim01) {
  return sailEfficiency(pointOfSail(headingRad, windFromRad)) * windSpeed * clamp01(trim01) * SAIL_GAIN;
}

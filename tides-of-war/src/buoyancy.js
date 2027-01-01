// Ride the swell: sample the sea under the hull and fit heave + roll + pitch. Pure.
import { oceanHeight } from './ocean.js';

const MAX_TILT = 0.6;
const clampTilt = (a) => (a > MAX_TILT ? MAX_TILT : a < -MAX_TILT ? -MAX_TILT : a);

// Returns the sample points used (exposed for tests) given ship pose.
export function hullSamples(cx, cz, len, beam, headingRad) {
  const fwd = { x: Math.sin(headingRad), z: Math.cos(headingRad) };
  const right = { x: Math.cos(headingRad), z: -Math.sin(headingRad) };
  const hl = len / 2, hb = beam / 2;
  return {
    fore: { x: cx + fwd.x * hl, z: cz + fwd.z * hl },
    aft: { x: cx - fwd.x * hl, z: cz - fwd.z * hl },
    stbd: { x: cx + right.x * hb, z: cz + right.z * hb },
    port: { x: cx - right.x * hb, z: cz - right.z * hb },
  };
}

export function floatPose(cx, cz, t, len, beam, headingRad) {
  const s = hullSamples(cx, cz, len, beam, headingRad);
  const hFore = oceanHeight(s.fore.x, s.fore.z, t);
  const hAft = oceanHeight(s.aft.x, s.aft.z, t);
  const hStbd = oceanHeight(s.stbd.x, s.stbd.z, t);
  const hPort = oceanHeight(s.port.x, s.port.z, t);
  const y = (hFore + hAft + hStbd + hPort) / 4;
  const pitchRad = clampTilt(Math.atan2(hAft - hFore, len)); // bow dips when fore lower
  const rollRad = clampTilt(Math.atan2(hStbd - hPort, beam));
  return { y, rollRad, pitchRad };
}

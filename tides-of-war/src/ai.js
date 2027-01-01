// Enemy captain: approach, present a broadside, fire, keep out of the no-go zone. Pure.
import { NO_GO_RAD, pointOfSail, wrapPi } from './sailing.js';

const FIRE_RANGE = 60;
const BEAM = Math.PI / 2;      // abeam = 90° off the bow
const BEAM_TOL = 0.22;          // guns traverse about 9 degrees, so be nearly square on
const HOLD_RANGE = 34;          // preferred fighting distance

// self: {x,z,heading,reloadPort,reloadStbd}; target: {x,z}; wind: {fromRad}
export function aiDecide(self, target, wind) {
  const dx = target.x - self.x, dz = target.z - self.z;
  const range = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, dz);           // world bearing to target (0 = +Z)
  const rel = wrapPi(bearing - self.heading);   // target angle off our bow

  let fireSide = null;
  if (range < FIRE_RANGE) {
    if (Math.abs(rel - BEAM) < BEAM_TOL && self.reloadStbd <= 0) fireSide = 'stbd';
    else if (Math.abs(rel + BEAM) < BEAM_TOL && self.reloadPort <= 0) fireSide = 'port';
  }

  // Far: close the distance. Near: put the target on whichever beam is closer, edging in or out
  // to hold a good fighting range.
  const side = rel >= 0 ? 1 : -1;
  const edge = Math.max(-0.35, Math.min(1, (range - HOLD_RANGE) / 24));
  let desired = range > FIRE_RANGE ? bearing : wrapPi(bearing - side * BEAM * (1 - 0.65 * edge));

  // Never aim into the no-go zone: fall back to the nearest tack heading.
  if (pointOfSail(desired, wind.fromRad) < NO_GO_RAD) {
    const off = wrapPi(desired - wind.fromRad);
    desired = wrapPi(wind.fromRad + (off >= 0 ? NO_GO_RAD : -NO_GO_RAD));
  }

  const rudder = Math.max(-1, Math.min(1, wrapPi(desired - self.heading) * 1.2));
  return { rudder, trim: 1, fireSide, desiredHeading: desired };
}

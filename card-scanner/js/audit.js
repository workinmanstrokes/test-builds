/* Card PreGrade v1.7: grade audit, confidence reasons and the shoot guide copy.
 * Pure functions (no DOM, no network) so Node tests can load them.
 *
 * (Named retake reasons live in GradeCore.detectRetake, next to the detector.)
 * - limiter(grade, front, back): which subgrade holds the estimate down, why,
 *   and what would raise it. Mirrors the rules in GradeCore.grade: the estimate
 *   is min(average, lowest + 1), and any print line or scratch caps it at 8.5.
 * - confidenceReasons(grade, front, back): the plain reasons confidence is not
 *   High, from the same inputs GradeCore.grade uses to lower it.
 */
(function (root) {
  'use strict';
  const SHOOT_GUIDE = [
    { key: 'dark', title: 'Dark background', body: 'Lay the card on a plain dark surface, like a black mat or dark table. A busy or light background hides the cut edge.' },
    { key: 'fill', title: 'Fill the frame', body: 'Line the card up with the corner guides and keep the phone level, square above the card, with a little space on every side.' },
    { key: 'glare', title: 'No glare', body: 'Shoot in shade or soft light. Tilt the card until no bright spot sits on it. Take it out of a toploader for an edge grade.' },
  ];
  const SHOOT_GUIDE_KEY = 'cpg.shootGuide.v1';

  const NAMES = { centering: 'Centering', corners: 'Corners', edges: 'Edges', surface: 'Surface' };
  const RAISE = {
    centering: 'Centering is printed into the card, so a rescan will not change it. It decides the ceiling for this copy.',
    corners: 'Check the flagged corner in the crop below. If it looks sharp, rescan on a darker surface with softer light.',
    edges: 'If the edge looks clean by eye, rescan on a dark matte surface so whitening is not confused with background.',
    surface: 'Tilt the card under a light to confirm the flagged line. If it is a reflection, retake without glare.',
  };

  // Which subgrade holds the estimate down, why, and what would raise it.
  // Built on GradeCore's grade().cap so the screen and the math can't disagree.
  function limiter(grade, front, back) {
    if (!grade || !grade.subs) return null;
    const flaws = [front, back].filter(Boolean).reduce((a, s) => a + (s.printLines ? s.printLines.length : 0) + (s.scratches ? s.scratches.length : 0), 0);
    const GC = root.GradeCore || (typeof require === 'function' ? require('./grade-core.js') : null);
    const cap = grade.cap || (GC && GC.gradeCap(grade.subs, flaws));
    if (!cap) return null;
    const vals = Object.values(grade.subs).filter(v => v !== null && v !== undefined);
    const avg = vals.reduce((a, v) => a + v, 0) / vals.length;
    const allHigh = !cap.flawCap && vals.every(v => v >= 9.5);
    const lowestCaps = cap.score + 1 < avg;
    const key = cap.flawCap ? 'surface' : cap.key, why = grade.why || {};
    let headline;
    if (cap.flawCap) headline = `${flaws === 1 ? 'A visible surface flaw rules' : `${flaws} visible surface flaws rule`} out a 10`;
    else if (allHigh) headline = 'Nothing is holding this card back';
    else if (lowestCaps) headline = `${NAMES[key]} caps the grade at about ${cap.maxEst}`;
    else headline = `${NAMES[key]} is the weakest area`;
    const unread = Object.entries(grade.subs).filter(([, v]) => v === null || v === undefined).map(([k]) => NAMES[k]);
    return { key, label: NAMES[key], score: grade.subs[key], maxEst: cap.maxEst, headline, reason: why[key] || '',
      capped: lowestCaps || cap.flawCap, surfaceCap: cap.flawCap, allHigh, raise: allHigh ? '' : RAISE[key], unread };
  }

  // Why confidence is not High. Same inputs as the confidence math in GradeCore.grade.
  function confidenceReasons(grade, front, back) {
    const out = [], sides = [front, back].filter(Boolean);
    for (const s of sides) {
      const who = s === back ? 'back' : 'front';
      if (s.detect && (s.detect.confidence || 0) < 0.75) out.push(`The ${who} card edges were only partly found.`);
      if (s.quality && s.quality.sharp < 9) out.push(`The ${who} photo is a little soft.`);
      if (s.quality && s.quality.glare > 0.01) out.push(`Glare covers part of the ${who}.`);
      if (s.busyFrac > 0.35) out.push(`A busy holo pattern on the ${who} makes scratches harder to see.`);
    }
    if (grade && grade.subs && grade.subs.centering === null) out.push('Centering could not be measured.');
    if (!back) out.push('Only the front was scanned. Adding the back tightens the range.');
    return [...new Set(out)];
  }

  const api = { limiter, confidenceReasons, SHOOT_GUIDE, SHOOT_GUIDE_KEY };
  root.Audit = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);

// Personal remix weighting, with the safeguards the tester asked for.
// Pure logic, no DOM. Rules (also in README):
//  - An anomaly needs MIN_SEEN sightings before miss-rate weighting applies
//    at all, and before it can appear in hardestForYou(). One noisy miss
//    can never dominate sampling.
//  - Weight is capped at MAX_WEIGHT, so even a 100% miss rate at most
//    multiplies an anomaly's draw weight by 2.5x — it cannot block the
//    eight-clean-loop escape or crowd out the rest of the pool.
//  - Weight decays with a half-life of DECAY_HALF_LIFE_LOOPS loops since
//    the anomaly was last seen, so an old weakness fades instead of
//    following the player forever (no frustration spiral).
//  - False alarms never change any anomaly's weight. They are counted
//    separately and only drive player feedback (falseAlarmFeedback).
export const MIN_SEEN = 5;
export const MAX_WEIGHT = 2.5;
export const DECAY_HALF_LIFE_LOOPS = 200;

export const emptyStats = () => ({ byAnomaly: {}, falseAlarms: 0, cleanSeen: 0 });

export function recordOutcome(stats, anomalyId, kind, atLoop = 0) {
  const s = stats && typeof stats === 'object' ? stats : emptyStats();
  s.byAnomaly = s.byAnomaly && typeof s.byAnomaly === 'object' ? s.byAnomaly : {};
  s.falseAlarms = s.falseAlarms | 0; s.cleanSeen = s.cleanSeen | 0;
  if (kind === 'false_alarm') { s.falseAlarms++; s.cleanSeen++; return s; }
  if (kind === 'clean_ok') { s.cleanSeen++; return s; }
  if (!anomalyId) return s;
  const e = s.byAnomaly[anomalyId] || (s.byAnomaly[anomalyId] = { seen: 0, caught: 0, missed: 0, lastLoop: 0 });
  e.seen = (e.seen | 0) + 1;
  if (kind === 'missed') e.missed = (e.missed | 0) + 1; else e.caught = (e.caught | 0) + 1;
  e.lastLoop = atLoop | 0;
  return s;
}

export function weightFor(stat, nowLoop = 0) {
  if (!stat || (stat.seen | 0) < MIN_SEEN) return 1;
  const missRate = Math.min(1, Math.max(0, (stat.missed | 0) / stat.seen));
  const age = Math.max(0, (nowLoop | 0) - (stat.lastLoop | 0));
  const decay = Math.pow(0.5, age / DECAY_HALF_LIFE_LOOPS);
  return Math.min(MAX_WEIGHT, 1 + 2 * missRate * decay);
}

export function hardestForYou(stats, nowLoop = 0, limit = 5) {
  const by = (stats && stats.byAnomaly) || {};
  return Object.entries(by)
    .filter(([, e]) => e && (e.seen | 0) >= MIN_SEEN && (e.missed | 0) > 0)
    .map(([id, e]) => ({ id, seen: e.seen, missed: e.missed, missRate: e.missed / e.seen, weight: weightFor(e, nowLoop) }))
    .sort((a, b) => b.missRate - a.missRate || b.missed - a.missed)
    .slice(0, limit);
}

// False alarms: feedback only. They do not raise any anomaly's weight and
// do not change difficulty; the rate just tells the player whether they
// are turning back on clean rooms too often.
export function falseAlarmFeedback(stats) {
  const fa = (stats && stats.falseAlarms) | 0, clean = Math.max(1, (stats && stats.cleanSeen) | 0);
  const rate = fa / clean;
  return { falseAlarms: fa, cleanSeen: clean, rate,
    level: fa === 0 ? 'none' : rate > 0.34 ? 'high' : rate > 0.15 ? 'watch' : 'low',
    message: fa === 0 ? 'No false alarms yet.'
      : rate > 0.34 ? 'You turn back on clean rooms a lot — look once more before deciding.'
      : 'False alarms are logged for feedback only; they do not change which anomalies you get.' };
}

// Seasonal share of a drawn id list (winter pack identity check).
export function seasonalShare(ids) {
  const drawn = (ids || []).filter(id => id && id !== 'hall_pass');
  if (!drawn.length) return { drawn: 0, seasonal: 0, share: 0 };
  const seasonal = drawn.filter(id => String(id).startsWith('wb_')).length;
  return { drawn: drawn.length, seasonal, share: seasonal / drawn.length };
}

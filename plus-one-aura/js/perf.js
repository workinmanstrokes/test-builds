// Low-end performance budget (VEX fix): one place that caps the juice so a cheap
// Android phone stays playable. Pure helpers — unit-tested in tests/perf-budget.mjs.
// Budget targets (verify on a real low-end device, see README "Performance budget"):
//   first interactive <= 3 s on a Moto G-class phone over 4G, sustained >= 30 fps
//   while tapping, and the particle/text/DPR caps below never exceeded.
export const PERF_BUDGET = {
  standard: { particles: 260, texts: 40, rings: 12, maxDpr: 2 },
  lowEnd: { particles: 120, texts: 20, rings: 6, maxDpr: 1.25 },
  loadMs: 3000, // first-interactive budget on low-end Android / 4G
  minFps: 30, // sustained frame-rate floor while tapping on low-end
};

// Heuristic only: few cores, little RAM, Data Saver, or reduced-motion all mean
// "spend less on juice". Unknown signals count as standard, never as low-end.
export function isLowEnd(env = {}) {
  if (env.saveData) return true;
  if (env.reducedMotion) return true;
  if (typeof env.hardwareConcurrency === 'number' && env.hardwareConcurrency > 0 && env.hardwareConcurrency <= 4) return true;
  if (typeof env.deviceMemory === 'number' && env.deviceMemory > 0 && env.deviceMemory <= 2) return true;
  return false;
}

export function budgetFor(env = {}) {
  return isLowEnd(env) ? PERF_BUDGET.lowEnd : PERF_BUDGET.standard;
}

// Read the live browser signals (safe in Node / tests: returns {}).
export function browserEnv() {
  if (typeof navigator === 'undefined') return {};
  return {
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: navigator.deviceMemory,
    saveData: !!(navigator.connection && navigator.connection.saveData),
    reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
}

// Trim an fx array in place to its budget cap, dropping the oldest entries first.
export function capTo(arr, cap) {
  if (arr.length > cap) arr.splice(0, arr.length - cap);
  return arr;
}

// Platform rule for haptics, stated once: native Capacitor on Android, the
// Vibration API on web browsers that expose it, and a silent no-op elsewhere
// (e.g. iOS Safari) — haptics are never required for gameplay feedback.
export function hapticsMode({ native = false, vibrate = false } = {}) {
  if (native) return 'capacitor';
  if (vibrate) return 'vibrate';
  return 'none';
}

// Load-time check against the budget. `ms` is navigation-start -> first input.
export function withinLoadBudget(ms) {
  return typeof ms === 'number' && ms >= 0 && ms <= PERF_BUDGET.loadMs;
}

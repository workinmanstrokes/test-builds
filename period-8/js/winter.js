// Winter Break date window. Pure: pass any Date (local calendar) so tests and the menu
// can decide without reading the clock themselves. Dec 1 through Jan 6, inclusive.
// After the window the pack stays startable from the menu; it just stops turning itself on.

export const WINTER_PACK = 'winter';
export const WINTER_START = { month: 12, day: 1 };
export const WINTER_END = { month: 1, day: 6 };

/** True when `date`'s local month/day falls in Dec 1–Jan 6, any year. Invalid dates are off. */
export function isWinterBreak(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return false;
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (month === 12 && day >= WINTER_START.day) return true;
  if (month === 1 && day <= WINTER_END.day) return true;
  return false;
}

/**
 * Which pack a new session should use.
 * `choice` 'winter' or 'classic' is an explicit menu (or test) pick and wins over the date.
 * Anything else follows the device date: winter inside the window, classic outside it.
 * Returns 'winter' or null (classic).
 */
export function resolvePack({ date = new Date(), choice = null } = {}) {
  if (choice === 'winter') return WINTER_PACK;
  if (choice === 'classic') return null;
  return isWinterBreak(date) ? WINTER_PACK : null;
}

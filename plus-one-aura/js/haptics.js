// Haptics: Capacitor Haptics on Android, navigator.vibrate on the web, and a
// silent no-op where neither exists (e.g. iOS Safari) — see hapticsMode() in
// perf.js. Throttled for rapid taps; never required for gameplay feedback.
import { hapticsMode } from './perf.js';
const cap = typeof window !== 'undefined' ? window.Capacitor : null;
const H = cap?.isNativePlatform?.() ? cap.Plugins?.Haptics : null;
const mode = hapticsMode({ native: !!H, vibrate: typeof navigator !== 'undefined' && !!navigator.vibrate });
let on = true, last = 0;
export function setVibe(v) { on = v; }
export function getHapticsMode() { return mode; }
export function buzz(kind = 'tap') {
  if (!on || mode === 'none') return; const now = performance.now();
  if (kind === 'tap' && now - last < 45) return; last = now;
  try {
    if (mode === 'capacitor') {
      if (kind === 'tap') H.impact({ style: 'LIGHT' });
      else if (kind === 'heavy') H.impact({ style: 'HEAVY' });
      else H.notification({ type: kind === 'error' ? 'ERROR' : 'SUCCESS' });
    } else navigator.vibrate(kind === 'tap' ? 8 : kind === 'heavy' ? 40 : [20, 40, 20]);
  } catch {}
}

// Playtest log (playtest fix #1): opt-in, stays on this device, never sent anywhere and never stores player names.
// For the blind party playtests: rounds before boredom or a repeat, laughs per character, imposter win rate,
// guess-back success, and the bottom quarter of characters by laughs per draw (cut/rewrite candidates).
const KEY = 'wtb.playtest.v1';
export const emptyLog = () => ({ v: 1, nights: [] });
export function loadLog(ls = globalThis.localStorage) {
  try { const d = JSON.parse(ls.getItem(KEY)); if (d && d.v === 1 && Array.isArray(d.nights)) return d; } catch {}
  return emptyLog();
}
export function saveLog(log, ls = globalThis.localStorage) { try { ls.setItem(KEY, JSON.stringify(log)); } catch {} }

function night(log, nightId) {
  let n = log.nights.find(x => x.id === nightId);
  if (!n) { n = { id: nightId, started: new Date(nightId).toISOString(), rounds: [], boredAt: null, repeatAt: null }; log.nights.push(n); }
  return n;
}
/** A round finished. entry: { secretId, pack, mode, players, hidden, tie, revote, caught, guessed, winner, at? }.
 * `at` (ms epoch) defaults to now so a session's real length is recorded, not assumed. */
export function logRound(log, nightId, entry) {
  const n = night(log, nightId);
  if (n.repeatAt == null && n.rounds.some(r => r.secretId === entry.secretId)) n.repeatAt = n.rounds.length + 1;
  n.rounds.push({ n: n.rounds.length + 1, laughs: 0, at: Date.now(), ...entry });
  return n.rounds[n.rounds.length - 1];
}
/** Count laughs for the round being played (they are attached to its secret when the round is logged). */
export function addLaugh(pending, k = 1) { pending.laughs = (pending.laughs || 0) + k; return pending.laughs; }
/** The group says they're bored: remember how many rounds they lasted. */
export function markBored(log, nightId) { const n = night(log, nightId); if (n.boredAt == null) n.boredAt = n.rounds.length; return n.boredAt; }

export function summary(log) {
  const rounds = log.nights.flatMap(n => n.rounds);
  const hiddenWon = rounds.filter(r => r.winner === 'brainrot' && r.mode !== 'reverse' || r.winner === 'knower').length;
  const guesses = rounds.filter(r => r.caught);
  return {
    nights: log.nights.length, rounds: rounds.length,
    imposterWinRate: rounds.length ? hiddenWon / rounds.length : null,
    guessBackSuccess: guesses.length ? guesses.filter(r => r.guessed).length / guesses.length : null,
    boredAfter: log.nights.map(n => n.boredAt).filter(x => x != null),
    repeatAt: log.nights.map(n => n.repeatAt).filter(x => x != null),
    laughs: rounds.reduce((k, r) => k + (r.laughs || 0), 0),
  };
}
/** Bottom quarter of the given characters by laughs per draw (only characters drawn at least once are ranked). */
export function bottomQuarter(log, chars) {
  const t = new Map(chars.map(c => [c.id, { id: c.id, name: c.name, drawn: 0, laughs: 0 }]));
  for (const n of log.nights) for (const r of n.rounds) { const x = t.get(r.secretId); if (x) { x.drawn++; x.laughs += r.laughs || 0; } }
  const ranked = [...t.values()].filter(x => x.drawn).map(x => ({ ...x, perDraw: x.laughs / x.drawn })).sort((a, b) => a.perDraw - b.perDraw);
  return ranked.slice(0, Math.ceil(ranked.length / 4));
}
/**
 * Party-night evidence gate (VEX red flag): automated smoke tests prove rounds
 * finish, not that a real table stays entertained for 10 rounds. A night only
 * counts as party-night evidence when it actually ran long enough, with a real
 * party-size table, without boredom or a repeat cutting it short. Until three
 * nights qualify, the honest verdict is "not proven" and no character should be
 * cut or kept on playtest grounds. Old logs without round timestamps cannot
 * qualify: their session length was never recorded.
 */
export const PARTY_NIGHT = { sessions: 3, minRounds: 10, minPlayers: 6, maxPlayers: 10, minMinutes: 60 };
export function partyNightEvidence(log) {
  const nights = log.nights.map(n => {
    const start = typeof n.id === 'number' ? n.id : Date.parse(n.started);
    const stamps = n.rounds.map(r => r.at).filter(x => typeof x === 'number');
    const minutes = stamps.length && Number.isFinite(start) ? Math.round((Math.max(...stamps) - start) / 60000) : null;
    const players = n.rounds.reduce((k, r) => Math.max(k, r.players || 0), 0) || null;
    const missing = [];
    if (n.rounds.length < PARTY_NIGHT.minRounds) missing.push(`only ${n.rounds.length}/${PARTY_NIGHT.minRounds} rounds`);
    if (players == null || players < PARTY_NIGHT.minPlayers || players > PARTY_NIGHT.maxPlayers)
      missing.push(`table size ${players ?? 'unrecorded'} outside ${PARTY_NIGHT.minPlayers}-${PARTY_NIGHT.maxPlayers} players`);
    if (minutes == null) missing.push('session length not recorded');
    else if (minutes < PARTY_NIGHT.minMinutes) missing.push(`only ${minutes}/${PARTY_NIGHT.minMinutes} minutes`);
    if (n.boredAt != null && n.boredAt < PARTY_NIGHT.minRounds) missing.push(`bored after ${n.boredAt} rounds`);
    if (n.repeatAt != null && n.repeatAt <= PARTY_NIGHT.minRounds) missing.push(`secret repeated at round ${n.repeatAt}`);
    return { id: n.id, rounds: n.rounds.length, players, minutes, boredAt: n.boredAt ?? null, repeatAt: n.repeatAt ?? null,
      laughs: n.rounds.reduce((k, r) => k + (r.laughs || 0), 0), modes: [...new Set(n.rounds.map(r => r.mode).filter(Boolean))],
      qualifies: missing.length === 0, missing };
  });
  const qualifying = nights.filter(n => n.qualifies).length;
  return { required: PARTY_NIGHT.sessions, qualifying, readyForCut: qualifying >= PARTY_NIGHT.sessions, nights,
    verdict: qualifying >= PARTY_NIGHT.sessions
      ? `${qualifying}/${PARTY_NIGHT.sessions} qualifying party nights logged: bottom-quartile cut/rewrite may proceed on this evidence.`
      : `Not proven: ${qualifying}/${PARTY_NIGHT.sessions} qualifying party nights logged. Smoke tests do not count; run blind ${PARTY_NIGHT.minMinutes}-90-minute sessions (${PARTY_NIGHT.minPlayers}-${PARTY_NIGHT.maxPlayers} players, ${PARTY_NIGHT.minRounds}+ rounds) before cutting or keeping characters on playtest grounds.` };
}
export const exportLog = (log, chars) => JSON.stringify({ summary: summary(log), partyNightEvidence: partyNightEvidence(log), bottomQuarter: bottomQuarter(log, chars), nights: log.nights }, null, 2);

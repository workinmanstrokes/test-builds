// @ts-check
// How a One Mind memory is stored in Hindsight, and read back.
//
// Each memory is one Hindsight document whose id comes from the fact's
// fingerprint ("om-<32 hex>"), so saving the same fact again replaces it
// instead of adding a copy. Where it came from, who it is about and its kind
// ride along as metadata and tags. Memories that other tools put in the same
// bank are shown too, as coming from Hindsight.

import { guessKind } from './facts.js';

export const DOC_PREFIX = 'om-';
export const TAG = 'one-mind';

/** @param {string} fp */
export function docIdFor(fp) {
  return `${DOC_PREFIX}${fp}`;
}

/**
 * The retain item for a memory made or changed in One Mind.
 * @param {{id: string, text: string, about: string, kind: string, source: string, source_ref?: string | null, learned_at?: string | null, original_text?: string | null, pinned?: boolean, wrong?: boolean}} m
 */
export function toRetainItem(m) {
  /** @type {Record<string, string>} */
  const metadata = { one_mind: '1', source: m.source, about: m.about, kind: m.kind };
  if (m.source_ref) metadata.source_ref = m.source_ref;
  if (m.original_text && m.original_text !== m.text) metadata.original_text = m.original_text.slice(0, 1000);
  if (m.pinned) metadata.pinned = '1';
  if (m.wrong) metadata.wrong = '1';
  const item = {
    content: m.text,
    document_id: m.id,
    context: 'one-mind',
    metadata,
    tags: [TAG, `about:${m.about}`, `kind:${m.kind}`, `source:${m.source}`],
  };
  if (m.learned_at) return { ...item, timestamp: m.learned_at };
  return item;
}

/**
 * A One Mind memory from one row of Hindsight's memories/list.
 * @param {any} row
 */
export function fromListItem(row) {
  const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
  const ours = typeof row.document_id === 'string' && row.document_id.startsWith(DOC_PREFIX) && meta.one_mind === '1';
  const learned = row.mentioned_at || row.occurred_start || row.date || row.created_at || null;
  const text = String(row.text || '');
  return {
    id: ours ? row.document_id : `hs-${row.id}`,
    hs_id: String(row.id),
    native: !ours,
    text,
    about: ours ? String(meta.about || 'me') : 'me',
    kind: ours ? String(meta.kind || guessKind(text)) : guessKind(text),
    source: ours ? String(meta.source || 'other') : 'hindsight',
    source_ref: ours ? meta.source_ref || null : row.context || null,
    status: row.state === 'invalidated' ? 'outdated' : 'active',
    original_text: ours ? meta.original_text || null : null,
    pinned: ours ? meta.pinned === '1' : false,
    wrong: ours ? meta.wrong === '1' : false,
    learned_at: learned,
    last_seen: row.updated_at || learned,
    updated_at: row.updated_at || learned,
  };
}

/**
 * Turn a phone-only record from 0.1 into a One Mind document record.
 * @param {any} m
 * @param {string} fp
 */
export function upgradeLegacy(m, fp) {
  return {
    ...m,
    id: docIdFor(fp),
    fp,
    hs_id: null,
    native: false,
    pending: undefined,
    failed: undefined,
    dirty: true,
    stateDirty: m.status === 'outdated',
    v: 2,
  };
}

/**
 * Read the code that the PC setup page puts in its QR link
 * (…/one-mind/#pair=<base64url JSON {u, t, b}>).
 * Returns the bridge settings, or null if the code is damaged.
 * @param {string} hash location.hash, starting with #pair=
 * @returns {{url: string, token: string, bank: string} | null}
 */
export function parsePairing(hash) {
  const m = /^#pair=([A-Za-z0-9_-]{8,2000})$/.exec(hash || '');
  if (!m) return null;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    const p = JSON.parse(new TextDecoder().decode(bytes));
    const url = typeof p?.u === 'string' ? p.u.trim().replace(/\/+$/, '') : '';
    const token = typeof p?.t === 'string' ? p.t.trim() : '';
    const bank = typeof p?.b === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(p.b) ? p.b : 'one-mind';
    if (!/^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(url) || token.length < 16 || token.length > 200) return null;
    return { url, token, bank };
  } catch {
    return null;
  }
}

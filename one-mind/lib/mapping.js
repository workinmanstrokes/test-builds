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
 * @param {{id: string, text: string, about: string, kind: string, source: string, source_ref?: string | null, learned_at?: string | null}} m
 */
export function toRetainItem(m) {
  /** @type {Record<string, string>} */
  const metadata = { one_mind: '1', source: m.source, about: m.about, kind: m.kind };
  if (m.source_ref) metadata.source_ref = m.source_ref;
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

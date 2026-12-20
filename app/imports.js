// Check the library format before opening files or modifying local state.
import { PEDALS, MAX_PEDALS } from './pedals.js';
import { hashBytes } from './store.js';

const record = x => !!x && typeof x === 'object' && !Array.isArray(x);
const scalar = x => typeof x === 'boolean' || typeof x === 'string' || Number.isFinite(x);
const fields = obj => record(obj) && Object.entries(obj).every(([key, value]) =>
  !Object.hasOwn(Object.prototype, key) && scalar(value));
const reference = id => id == null || typeof id === 'string';

export function validBank(bank) {
  return Array.isArray(bank) && bank.length > 0 && bank.every(pr => {
    if (!record(pr) || typeof pr.name !== 'string' || !fields(pr.params)) return false;
    if (![pr.amp, pr.cab, pr.pedal, pr.room].every(reference)) return false;
    if (pr.pedals != null && (!record(pr.pedals) || !Object.values(pr.pedals).every(reference))) return false;
    if (pr.board == null) return true; // Earlier fixed chains.
    if (!Array.isArray(pr.board) || pr.board.length > MAX_PEDALS) return false;
    const ids = new Set();
    return pr.board.every(b => {
      if (!record(b) || typeof b.type !== 'string' || !Object.hasOwn(PEDALS, b.type)) return false;
      if (b.p != null && !fields(b.p)) return false;
      if (b.uid == null) return pr.board[0].uid == null;
      if (pr.board[0].uid == null || typeof b.uid !== 'string' || !b.uid || ids.has(b.uid)) return false;
      ids.add(b.uid);
      return true;
    });
  });
}

export const MiB = 1024 * 1024;
export const maxAsset = 64 * MiB;
export const maxBank = 256 * MiB;

export async function prepareBank(data) {
  if (data?.app !== 'profondo' || (data.version != null && data.version !== 1) ||
      !validBank(data.bank) || (data.files != null && !record(data.files)))
    throw new Error('Unsupported or incomplete preset bank');
  const items = [];
  for (const [id, item] of Object.entries(data.files ?? {})) {
    if (!record(item) || !['ir', 'nam'].includes(item.kind) || typeof item.name !== 'string' ||
        typeof item.bytes !== 'string' || !item.bytes.length || item.bytes.length > 4 * Math.ceil(maxAsset / 3))
      throw new Error('Invalid embedded file or file over 64 MiB');
    const raw = atob(item.bytes);
    if (!raw.length || raw.length > maxAsset) throw new Error('Invalid embedded file size');
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    if (id !== item.kind + '-' + await hashBytes(bytes.buffer)) throw new Error('Embedded file ID mismatch');
    items.push({ ...item, id, bytes: bytes.buffer });
  }
  return items;
}

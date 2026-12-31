// B266 phase 2: the queue of files waiting to be checked, and a later reading of a file merged with what the person typed.
import type { PendingFile } from './ContractCheck';
import { CONTRACT_FIELDS, type ContractScan, type ContractValues } from './contractsLogic';

// ── The files waiting to be checked and the one on screen, changed together so the next file is always the right one ──
export type Queue = { files: PendingFile[]; at: string | null };
export type QueueAction =
  | { t: 'add'; files: PendingFile[]; open?: boolean; front?: boolean }
  /** Replace one file (`to`), or take it out (null): the screen moves on to the file after it. */
  | { t: 'set'; id: string; to: PendingFile | null }
  | { t: 'pick'; id: string | null };
export function queueReducer(s: Queue, a: QueueAction): Queue {
  if (a.t === 'pick') return { ...s, at: a.id };
  if (a.t === 'add') {
    const known = new Set(s.files.map((f) => f.id));
    const fresh = a.files.filter((f) => !known.has(f.id));
    if (!fresh.length) return a.open ? { ...s, at: a.files[0]?.id ?? s.at } : s;
    return { files: a.front ? [...fresh, ...s.files] : [...s.files, ...fresh], at: a.open ? (a.front ? fresh[0].id : s.at ?? fresh[0].id) : s.at };
  }
  const i = s.files.findIndex((f) => f.id === a.id);
  if (i < 0) return s;
  const to = a.to;
  if (to && (to.id === a.id || !s.files.some((f) => f.id === to.id))) return { files: s.files.map((f) => (f.id === a.id ? to : f)), at: s.at === a.id ? to.id : s.at };
  const rest = s.files.filter((f) => f.id !== a.id);
  return { files: rest, at: s.at === a.id ? (to?.id ?? (rest[i] ?? rest[0])?.id ?? null) : s.at };
}
/**
 * A later reading of a file, kept apart from what the person already changed: their fields stay theirs and are no longer yellow.
 * `owned` remembers those fields across readings (a fast reading, then the check), so a field typed before the first one stays theirs;
 * the caller then keeps the merged values as what the person has (see `rebase`).
 */
export function laterReading(scan: ContractScan, next: ContractScan, edited?: ContractValues, owned?: Set<string>): ContractScan {
  if (!edited) return { ...next, url: scan.url };
  const mine = CONTRACT_FIELDS.filter((f) => edited[f] !== scan.values[f] || owned?.has(f));
  for (const f of mine) owned?.add(f);
  const values = { ...next.values };
  for (const f of mine) values[f] = edited[f];
  return { ...next, url: scan.url, values, unsure: next.unsure.filter((f) => !mine.includes(f)) };
}
/** After a later reading the form shows the merged values: they are what the person has now, their own fields kept in `owned`. */
export const rebase = (edits: Map<string, ContractValues>, id: string, scan: ContractScan) => { if (edits.has(id)) edits.set(id, scan.values); };
export const sameScan = (a: ContractScan, b: ContractScan) => CONTRACT_FIELDS.every((f) => a.values[f] === b.values[f]) && a.unsure.join() === b.unsure.join() && a.note === b.note && !!a.checking === !!b.checking;

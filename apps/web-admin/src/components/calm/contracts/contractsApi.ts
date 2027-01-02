// B266 phase 2: the calls behind Hồ sơ và hợp đồng (/api/v1/contracts) and the shape the screen keeps a record in.
import { authFetch } from '@/lib/auth';
import { CONTRACT_FIELDS, type ContractField, type ContractValues, type ManagedContract } from './contractsLogic';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const BASE = `${API_URL}/api/v1/contracts`;

/** One record as the API answers it (dates YYYY-MM-DD or null, value digits or null). */
export interface ContractRow {
  id: string; status: 'DRAFT' | 'SAVED'; code: string | null; title: string; number: string; party: string;
  signedDate: string | null; startDate: string | null; term: string; endDate: string | null; value: string | null;
  endComputed: boolean; termComputed?: boolean; unsure: ContractField[]; quotes: Partial<Record<ContractField, string>>; readState: string; checkState: string;
  confirmed: boolean; ended: boolean; reminded: number; source: 'ADMIN' | 'ZALO'; uploadedByName: string; fileName: string; fileMime: string;
  note: string | null; canAskA?: boolean; createdAt: string; history?: { at: string; text: string }[];
}

/** A change asked for on Zalo (renew, correct one field, end), waiting for Duyệt or Bỏ; `text` says it in words. */
export interface Proposal {
  id: string; contractId: string; contractCode: string | null; kind: 'RENEW' | 'FIX' | 'END'; text: string; note: string;
  askedByName: string; askedAt: string;
}

export class ContractsError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try { res = await authFetch(`${BASE}${path}`, init); } catch { throw new ContractsError('Không kết nối được máy chủ. Thử lại.', 0); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ContractsError(body.error || 'Máy chủ đang bận. Thử lại.', res.status);
  return body as T;
}
const post = (values: unknown) => ({ method: 'POST', body: JSON.stringify(values) });

export const valuesOfRow = (r: ContractRow): ContractValues => Object.fromEntries(CONTRACT_FIELDS.map((f) => [f, r[f] ?? ''])) as ContractValues;
export const fileKindOfMime = (mime: string) => (mime === 'application/pdf' ? 'PDF' : 'PHOTO') as ManagedContract['fileKind'];
export function toManaged(r: ContractRow): ManagedContract {
  return {
    ...valuesOfRow(r), id: r.id, code: r.code ?? '', source: r.source, uploadedBy: r.uploadedByName, fileName: r.fileName, fileKind: fileKindOfMime(r.fileMime),
    pages: 0, unsure: r.unsure ?? [], quotes: r.quotes ?? {}, endComputed: r.endComputed, termComputed: r.termComputed, ended: r.ended, reminded: r.reminded, confirmed: r.confirmed,
    history: r.history ?? [],
  };
}

export const listContracts = () => call<{ data: ContractRow[]; drafts: ContractRow[]; proposals: Proposal[]; reminders: boolean }>('');
export const getContract = (id: string) => call<{ data: ContractRow }>(`/${encodeURIComponent(id)}`).then((b) => b.data);
/** `id` is made on the screen, so sending the same file again never makes a second record. */
export function uploadContract(id: string, file: File) {
  const form = new FormData();
  form.append('id', id);
  form.append('file', file, file.name);
  return call<{ data: ContractRow; already: boolean }>('/files', { method: 'POST', body: form });
}
export const saveContract = (id: string, values: ContractValues) => call<{ data: ContractRow }>(`/${encodeURIComponent(id)}/save`, post({ values })).then((b) => b.data);
export const handleContract = (id: string, input: { action: 'RENEW'; endDate: string } | { action: 'END' }) =>
  call<{ data: ContractRow }>(`/${encodeURIComponent(id)}/handle`, post(input)).then((b) => b.data);
/** Duyệt makes the change, by the person pressing it; Bỏ leaves the contract as it is. Answers the contract with its history. */
export const decideProposal = (id: string, approve: boolean) =>
  call<{ data: ContractRow; changed: boolean }>(`/proposals/${encodeURIComponent(id)}/${approve ? 'approve' : 'drop'}`, post({}));
/** "Đọc lại bằng AI" on a draft the machine read: A reads it in the background; answers the draft, still checking. */
export const askAgainByAi = (id: string) => call<{ data: ContractRow }>(`/${encodeURIComponent(id)}/ask-a`, post({})).then((b) => b.data);
export const removeDraft = (id: string) => call<{ removed: boolean }>(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
/** A link to the original file, good for one hour. */
export const fileLink = (id: string) => call<{ data: { url: string; mime: string } }>(`/${encodeURIComponent(id)}/file`).then((b) => b.data);

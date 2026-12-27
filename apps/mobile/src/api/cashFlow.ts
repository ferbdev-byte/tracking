import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';

const API_URL =
  process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined'
    ? process.env.EXPO_PUBLIC_API_URL
    : 'https://tracking-ih70.onrender.com';
const auth = async () => ({ Authorization: `Bearer ${await getAuthToken()}` });

/** Dòng tiền (B242, web Kế toán › Dòng tiền): the same GET /accounting/flow the web reads; the phone shows one day. */
export type FlowTag = 'SALARY' | 'OPERATIONS' | 'PAYMENT' | 'OTHER';
export const FLOW_TAGS: { tag: FlowTag; label: string }[] = [
  { tag: 'SALARY', label: 'Lương' }, { tag: 'OPERATIONS', label: 'Vận hành' }, { tag: 'PAYMENT', label: 'Chi trả' }, { tag: 'OTHER', label: 'Khác' },
];
export type FlowLine = {
  id: string; source: 'BANK' | 'CASH'; direction: 'IN' | 'OUT'; amount: number | string; time?: string | null; text?: string | null;
  account?: string | null; tag?: FlowTag | null; canTag?: boolean;
};
export type CashFlow = {
  day: string; periods?: { today?: { in: number | string; out: number | string } }; tags?: { untagged?: number; untaggedDays?: string[] };
  lines: FlowLine[]; balance?: { cash?: { amount: number | string } | null };
};
export type FlowFilter = 'all' | 'in' | 'out' | 'untagged';

export async function getCashFlow(day?: string): Promise<CashFlow> {
  const r = await axios.get(`${API_URL}/api/v1/accounting/flow`, { headers: await auth(), params: day ? { day } : {}, timeout: 30000 });
  return { ...r.data, lines: Array.isArray(r.data?.lines) ? r.data.lines : [] };
}
/** `id` is made once per tap by the caller and sent again on a retry: the server answers `replay` instead of a second change. */
export async function tagFlowLine(id: string, line: FlowLine, tag: FlowTag | null) {
  const r = await axios.post(`${API_URL}/api/v1/accounting/flow/tag`, { id, lineId: line.id, source: line.source, tag }, { headers: await auth(), timeout: 30000 });
  return r.data as { lineId: string; tag: FlowTag | null; replay?: boolean };
}

/** Only money that left can be sorted (B242 canTag = counted && OUT); "Chưa phân loại" is such a line with no tag yet. */
export const untagged = (l: FlowLine) => !!l.canTag && !l.tag;
export function filterFlow(lines: FlowLine[], f: FlowFilter): FlowLine[] {
  return lines.filter(l => f === 'all' || (f === 'in' ? l.direction === 'IN' : f === 'out' ? l.direction === 'OUT' : untagged(l)));
}
/** F2a (B258): a day that still has a line to sort (newest first), other than `except`; null when none or the server is older. */
export const untaggedDay = (f: Pick<CashFlow, 'tags'> | null | undefined, except?: string) =>
  f?.tags?.untaggedDays?.find(d => d !== except && /^\d{4}-\d{2}-\d{2}$/.test(d)) ?? null;

// Đề xuất B240f vòng 2 (C7): the phone suggests a tag, the accountant taps "Đúng" or picks another. An earlier sorted line
// with two name words in common (one, when the line has only one) is the same payee and wins; else a word rule. Bank and
// company words do not count as names.
// shortcut: history is the lines loaded (the day shown and the day before); a server-side suggestion from all past tags is better.
const fold = (s?: string | null) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const STOP = new Set(['chuyen', 'khoan', 'tien', 'cho', 'den', 'nhan', 'thanh', 'toan', 'mau', 'unc', 'cong', 'tnhh', 'ctcp', 'dich', 'van']);
const names = (s?: string | null) => fold(s).split(/[^a-z]+/).filter(w => w.length >= 3 && !STOP.has(w));
const RULES: [FlowTag, RegExp][] = [
  ['SALARY', /\b(luong|thuong)\b/],
  ['OPERATIONS', /\b(xang|dien|nuoc|cuoc|van chuyen|thue xe|sua chua|vpp|van phong pham|internet|bao tri|boc xep)\b/],
  ['PAYMENT', /\b(hoa don|ncc|nha cung cap|tra no)\b/],
];
export function suggestTag(line: FlowLine, history: FlowLine[]): FlowTag | null {
  if (!untagged(line)) return null;
  const mine = new Set(names(line.text));
  const past = mine.size ? history.find(h => h.tag && h.id !== line.id && [...new Set(names(h.text))].filter(w => mine.has(w)).length >= Math.min(2, mine.size)) : null;
  if (past?.tag) return past.tag;
  const text = fold(line.text);
  return RULES.find(([, re]) => re.test(text))?.[0] ?? null;
}

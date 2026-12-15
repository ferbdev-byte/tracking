/**
 * Biến động ACB on the phone (07/11/2026): the pure rules of the accountant's bank feed — the three groups, the words, the
 * confirm body and the ids reused on every retry. No React, no network: tests/bank-feed-mobile.test.cjs loads this file as is.
 * The server keeps every rule (keeper only, one record per line, PERSONAL owner only); this file only says what the person chose.
 */

export type FeedState = 'WAITING' | 'MACHINE' | 'DONE';
export interface FeedParty { id: string; name: string }
export interface FeedSuggestion { classification: string | null; category: string | null; party: FeedParty | null; pattern: string | null }
export interface FeedAccount {
  id: string; name: string; bankName: string | null; accountLast4: string | null; keeperUserId: string | null; keeperName: string | null;
  connectionStatus: string | null; lastSyncAt: string | null; lastSyncStatus: string | null; connectionError: boolean;
}
export interface FeedLine {
  id: string; accountId: string; date: string; occurredAt: string | null; direction: 'IN' | 'OUT'; amount: string; description: string | null;
  reference: string | null; classification: string; classifiedByRuleId: string | null; movementId: string | null; entryId: string | null;
  entryTitle: string | null; entryCategory: string | null; entryParty: string | null; entryKind: string | null; missingPaper: boolean;
  state: FeedState; suggestion: FeedSuggestion | null;
}
export interface FeedCounts { waiting: number; machine: number; done: number; missingPaper: number }
export interface BankFeed { accounts: FeedAccount[]; lines: FeedLine[]; counts: FeedCounts }
export interface ConfirmBody {
  id: string; classification?: string; partyId?: string; noParty?: true; remember?: { id: string; pattern: string };
}
export interface ConfirmResult { lineId: string; classification: string; entryId: string | null; ruleId: string | null; replay: boolean }

/** The words of the web for each purpose (docs/accounting-bank-feed/THIET-KE.md). */
export const LABEL_TEXT: Record<string, string> = {
  PURCHASE: 'Mua hàng', EXPENSE: 'Chi phí', ADVANCE: 'Ứng tiền', REVENUE: 'Tiền thu', FUNDING: 'Tiền nạp',
  INTERNAL_TRANSFER: 'Chuyển giữa tài khoản', ADVANCE_RETURN: 'Hoàn ứng',
};
/** One short line under each purpose button, so nobody has to guess what it means. */
export const LABEL_HINT: Record<string, string> = {
  PURCHASE: 'Trả tiền mua hàng', EXPENSE: 'Xăng dầu, sửa chữa, phí…', ADVANCE: 'Đưa trước cho người đi làm việc', REVENUE: 'Khách trả tiền',
  FUNDING: 'Người nạp tiền chuyển vào', INTERNAL_TRANSFER: 'Tiền công ty chuyển qua lại', ADVANCE_RETURN: 'Người nhận ứng trả lại tiền',
};
/** The purposes a line can have, by the way the money went (the server refuses the others). */
export const PURPOSES: Record<'IN' | 'OUT', string[]> = {
  OUT: ['PURCHASE', 'EXPENSE', 'ADVANCE', 'INTERNAL_TRANSFER'],
  IN: ['REVENUE', 'FUNDING', 'ADVANCE_RETURN', 'INTERNAL_TRANSFER'],
};
/** Purposes that make a record (thu/chi/ứng): they take a party. The others are only labelled. */
export const RECORDED = ['PURCHASE', 'EXPENSE', 'ADVANCE', 'REVENUE'];
export const needsParty = (classification: string | null) => classification === 'ADVANCE';
export const takesParty = (classification: string | null) => !!classification && RECORDED.includes(classification);

const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const count = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };
/** The server's answer, with every list and count present (an older or partial answer never crashes the screen). */
export function normalizeFeed(data: any): BankFeed {
  const lines = list<FeedLine>(data?.lines).map(l => ({ ...l, missingPaper: !!l.missingPaper, suggestion: l.suggestion ?? null }));
  const c = data?.counts || {};
  return {
    accounts: list<FeedAccount>(data?.accounts).map(a => ({ ...a, connectionError: !!a.connectionError })),
    lines,
    counts: { waiting: count(c.waiting), machine: count(c.machine), done: count(c.done), missingPaper: count(c.missingPaper) },
  };
}

export function groupFeed(lines: FeedLine[]) {
  return {
    waiting: lines.filter(l => l.state === 'WAITING'),
    machine: lines.filter(l => l.state === 'MACHINE'),
    done: lines.filter(l => l.state === 'DONE'),
  };
}

const digits = (amount: unknown) => String(amount ?? '').split('.')[0].replace(/\D/g, '').replace(/^0+(?=\d)/, '') || '0';
/** "1500000" → "1.500.000 đ" (vi-VN dots). */
export const vndText = (amount: unknown) => `${digits(amount).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} đ`;
/** Money in "+1.500.000 đ", money out "−350.000 đ" (a real minus sign). */
export const signedAmount = (l: Pick<FeedLine, 'direction' | 'amount'>) => `${l.direction === 'IN' ? '+' : '−'}${vndText(l.amount)}`;

const pad = (n: number) => String(n).padStart(2, '0');
/** "07/11 · 09:12" in Vietnam time; the day alone when the bank gave no time. */
export function lineWhen(l: Pick<FeedLine, 'date' | 'occurredAt'>) {
  const day = /^\d{4}-\d{2}-\d{2}/.test(l.date || '') ? `${l.date.slice(8, 10)}/${l.date.slice(5, 7)}` : '';
  const t = l.occurredAt ? Date.parse(l.occurredAt) : NaN;
  if (!Number.isFinite(t)) return day;
  const vn = new Date(t + 7 * 3600000);
  return `${day || `${pad(vn.getUTCDate())}/${pad(vn.getUTCMonth() + 1)}`} · ${pad(vn.getUTCHours())}:${pad(vn.getUTCMinutes())}`;
}

/** "ACB Kế toán · ACB ··1234" */
export const accountTitle = (a: Pick<FeedAccount, 'name' | 'bankName' | 'accountLast4'>) =>
  [a.name, [a.bankName, a.accountLast4 ? `··${a.accountLast4}` : ''].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
/** Whether the movements arrive by themselves, in words the accountant can act on. */
export function connectionWords(a: Pick<FeedAccount, 'connectionStatus' | 'connectionError'>) {
  const live = a.connectionStatus === 'ACTIVE';
  return {
    live,
    text: live ? 'Đang nhận tự động' : 'Chưa nối tự động — báo chủ',
    problem: live && a.connectionError ? 'Lần nhận gần nhất bị lỗi — báo chủ' : null,
  };
}
export const noAccountText = (role: string | null | undefined) =>
  String(role || '').toUpperCase() === 'ACCOUNTANT' ? 'Chủ chưa giao tài khoản kế toán cho bạn' : 'Chưa có tài khoản ngân hàng công ty nào';

/** What the Kế toán hub card says: how many lines wait for a press (WAITING + MACHINE: nothing is recorded without one). */
export function hubBankSummary(feed: BankFeed | null, role: string | null | undefined) {
  if (!feed) return null;
  const toConfirm = feed.counts.waiting + feed.counts.machine;
  const first = feed.accounts[0];
  return {
    hasAccount: feed.accounts.length > 0,
    toConfirm,
    missingPaper: feed.counts.missingPaper,
    account: first ? accountTitle(first) : noAccountText(role),
    connection: first ? connectionWords(first) : null,
    badge: toConfirm ? `${toConfirm} chờ xác nhận` : feed.accounts.length ? 'Đã xác nhận hết' : null,
  };
}

// ---------- one press per line ----------
export interface Choice { classification: string | null; party: FeedParty | null; remember: boolean }
/** What a line starts with: the purpose the server suggests (when it fits the direction), its party, "lần sau tự nhận" on when
 *  there are words to remember (only for a line nobody has a rule for yet). */
export function initialChoice(l: Pick<FeedLine, 'state' | 'direction' | 'suggestion'>): Choice {
  const s = l.suggestion;
  const fits = !!s?.classification && PURPOSES[l.direction].includes(s.classification);
  return { classification: fits ? s!.classification : null, party: s?.party ?? null, remember: l.state === 'WAITING' && !!s?.pattern };
}

/** What still stops the "Xác nhận" button, in plain words (the server checks again). A machine line as suggested needs nothing. */
export function confirmProblem(l: Pick<FeedLine, 'state'>, choice: Choice, edited = false) {
  if (l.state === 'MACHINE' && !edited) return null;
  if (!choice.classification) return 'Chọn khoản này là gì.';
  if (needsParty(choice.classification) && !choice.party) return 'Chọn người nhận tiền ứng.';
  return null;
}

/**
 * The body of POST /bank/:lineId/confirm. `ids` are made once per line and kept, so a second press or a retry after a dropped
 * connection sends the same record id (the server answers `replay: true`) and never writes a second record.
 * A machine line as suggested sends `{ id }` only: the server uses the group and party of its rule.
 */
export function confirmBody(l: Pick<FeedLine, 'state' | 'suggestion'>, choice: Choice, ids: { entryId: string; ruleId: string }, edited = false): ConfirmBody {
  if (l.state === 'MACHINE' && !edited) return { id: ids.entryId };
  const body: ConfirmBody = { id: ids.entryId, classification: choice.classification || undefined };
  if (takesParty(choice.classification)) {
    if (choice.party) body.partyId = choice.party.id;
    else if (!needsParty(choice.classification)) body.noParty = true;
  }
  const pattern = l.suggestion?.pattern;
  if (choice.remember && l.state === 'WAITING' && pattern) body.remember = { id: ids.ruleId, pattern };
  return body;
}

/** Ids made once per line for this app session (the record id and the "lần sau tự nhận" rule id). */
export function idKeeper(make: () => string) {
  const kept = new Map<string, { entryId: string; ruleId: string }>();
  return {
    idsFor(lineId: string) {
      let ids = kept.get(lineId);
      if (!ids) { ids = { entryId: make(), ruleId: make() }; kept.set(lineId, ids); }
      return ids;
    },
  };
}

/** The server's code for a refusal, when it sent one. */
export const errorCode = (e: any): string | null => (typeof e?.response?.data?.code === 'string' ? e.response.data.code : null);
/** A few refusals said the way the accountant needs them; null → the screen shows the server's own words. */
export function confirmErrorText(e: any): string | null {
  const code = errorCode(e);
  if (code === 'PARTY_REQUIRED') return 'Chọn người nhận tiền ứng.';
  if (code === 'ALREADY_RECONCILED') return 'Khoản này đã được ghi rồi (có thể ở máy khác). Đã tải lại danh sách, không ghi thêm.';
  return null;
}
/** No answer from the server at all (no network, timeout). */
export const noAnswer = (e: any) => !e?.response;

/** The line as the server now has it, after it answered a confirm: settled, with its record (if any). */
export function settledLine(l: FeedLine, r: ConfirmResult): FeedLine {
  const recorded = !!r.entryId;
  return {
    ...l, state: 'DONE', classification: r.classification || l.classification, entryId: r.entryId, suggestion: null,
    // an expense or purchase record starts without its paper (the server says "thiếu chứng từ" the same way)
    missingPaper: recorded && ['EXPENSE', 'PURCHASE'].includes(r.classification),
  };
}
/** What a settled line says: never "đã chuyển tiền" — only what the books now hold. */
export function doneWords(l: Pick<FeedLine, 'classification' | 'entryId' | 'entryTitle' | 'entryParty'>) {
  const label = LABEL_TEXT[l.classification] || 'Đã phân loại';
  if (!l.entryId) return `Đã xác nhận: ${label}`;
  const who = l.entryParty && l.entryParty !== '(Không có đối tượng)' ? ` · ${l.entryParty}` : '';
  return `Đã ghi sổ: ${label}${l.entryTitle ? ` “${l.entryTitle}”` : ''}${who}`;
}

/**
 * "Xác nhận tất cả": one press each, one after the other (never in parallel, so the order on the server is the order shown).
 * A refused line keeps its error and the rest go on; no answer at all (network) stops, so nothing is sent blindly.
 */
export async function confirmEach<T extends { id: string }>(lines: T[], send: (line: T) => Promise<ConfirmResult>,
  onDone?: (line: T, r: ConfirmResult) => void, onFail?: (line: T, e: unknown) => void, onStep?: (index: number) => void) {
  const done: string[] = [];
  const failed: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    onStep?.(i);
    try {
      const r = await send(lines[i]);
      done.push(lines[i].id); onDone?.(lines[i], r);
    } catch (e) {
      failed.push(lines[i].id); onFail?.(lines[i], e);
      if (noAnswer(e)) return { done, failed, stopped: true };
    }
  }
  return { done, failed, stopped: false };
}

// ---------- choosing the party ----------
/** Accent-free, lower case, single spaces: "Bên A" and "ben a" are the same search. */
export const fold = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
export function filterParties<T extends FeedParty>(parties: T[], query: string, limit = 40): T[] {
  const q = fold(query);
  return (q ? parties.filter(p => fold(p.name).includes(q)) : parties).slice(0, limit);
}

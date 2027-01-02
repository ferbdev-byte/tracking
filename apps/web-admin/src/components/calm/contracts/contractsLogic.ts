// B266: contract status, expiry countdown, the assistant's reminder plan, its contract lookup and its Zalo wording.
// Pure functions, no data.
import { dateLabel, money } from '@/components/accounting/types';
import { addDaysToDateString } from '@/lib/dateUtils';

/** Same list as CONTRACT_ROLES in apps/api-server/src/routes/contracts.ts. */
export const CONTRACT_ROLES: string[] = ['SUPER_ADMIN', 'ADMIN', 'IT', 'MANAGER'];
/** A contract ending within this many days is "Sắp hết hạn". */
export const SOON_DAYS = 30;
/** The assistant writes at 8:00 on the end date and on the two mornings after. */
export const REMIND_TIMES = 3;

/** The name of this part of the admin, as the menu, the page title and the assistant's Zalo messages write it. */
export const SECTION_NAME = 'Hồ sơ và hợp đồng';

/** In the order the check screen, the detail and the assistant's messages list them. */
export const CONTRACT_FIELDS = ['title', 'number', 'party', 'signedDate', 'startDate', 'term', 'endDate', 'value'] as const;
export type ContractField = (typeof CONTRACT_FIELDS)[number];
export const FIELD_LABEL: Record<ContractField, string> = {
  title: 'Tên hợp đồng', number: 'Số hợp đồng', party: 'Đối tác', signedDate: 'Ngày ký', startDate: 'Ngày hiệu lực', term: 'Thời hạn', endDate: 'Ngày kết thúc', value: 'Giá trị',
};
/** Written wherever a contract has no number of its own on the paper. */
export const NO_NUMBER = 'Không có số';
/** Written for any other field the paper does not give: it stays empty, nothing is guessed. */
export const NOT_ON_PAPER = 'Giấy không ghi';
/** Dates are YYYY-MM-DD, value is digits only, term is the paper's own words ("12 tháng", "2 năm"); '' when the paper has none. */
export type ContractValues = Record<ContractField, string>;

export interface ContractEvent { at: string; text: string }
/** What was read from one paper, before it is a saved contract. */
export interface ContractReading {
  values: ContractValues;
  /** Fields the assistant read without being sure and nobody has checked yet. */
  unsure: ContractField[];
  /** The words on the paper an unsure field was read from. */
  quotes?: Partial<Record<ContractField, string>>;
  /** The paper gives a term and no end date: the end date was worked out as start date + term. */
  endComputed?: boolean;
  /** The paper gives both dates and no term: the term was worked out from them (owner 30/12/2026 23:29). */
  termComputed?: boolean;
}
export interface ManagedContract extends ContractValues, Omit<ContractReading, 'values'> {
  id: string;
  /** The record code the system issues (HS-2026-0001). Not the contract number printed on the paper. */
  code: string;
  source: 'ADMIN' | 'ZALO';
  uploadedBy: string;
  fileName: string;
  fileKind: FileKind;
  pages: number;
  /** Someone marked the contract as ended: the assistant no longer reminds. */
  ended: boolean;
  /** Reminders already sent for the current end date (0 to REMIND_TIMES). */
  reminded: number;
  /** False for a paper the assistant saved from Zalo that nobody has confirmed yet. */
  confirmed?: boolean;
  history: ContractEvent[];
}
export type FileKind = 'PDF' | 'PHOTO';
/** What the assistant read from one uploaded file. */
export interface ContractScan extends ContractReading {
  id: string; fileName: string; fileKind: FileKind; pages: number;
  /** What the reader could not do with this file, said to the person checking it. */
  note?: string | null;
  /** The file as it sits on this computer, shown at once while it uploads. */
  url?: string;
  /** The fast reading is shown greyed while the two careful readings run; Lưu waits for them. */
  checking?: boolean;
  /** Read by the machine only: "Đọc lại bằng AI" is offered, once per file. */
  canAskA?: boolean;
}

/** PDF or picture by name and type; null for anything else, which is not taken. */
export function fileKindOf(name: string, type = ''): FileKind | null {
  if (type === 'application/pdf' || /\.pdf$/i.test(name)) return 'PDF';
  return type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(name) ? 'PHOTO' : null;
}

// ── Record code ──
export const recordCode = (year: string, n: number): string => `HS-${year}-${String(n).padStart(4, '0')}`;
/** The next free code of this year. */
export function nextRecordCode(list: { code: string }[], today: string): string {
  const year = today.slice(0, 4);
  const used = list.map((c) => /^HS-(\d{4})-(\d+)$/.exec(c.code)).filter((m) => m?.[1] === year).map((m) => Number(m?.[2]));
  return recordCode(year, Math.max(0, ...used) + 1);
}

// ── Status and countdown ──
export type Bucket = 'OVERDUE' | 'SOON' | 'ACTIVE' | 'CLOSED';
export const BUCKETS: Bucket[] = ['OVERDUE', 'SOON', 'ACTIVE', 'CLOSED'];
export const BUCKET_LABEL: Record<Bucket, string> = { OVERDUE: 'Quá hạn', SOON: 'Sắp hết hạn', ACTIVE: 'Còn hạn', CLOSED: 'Đã kết thúc' };

export const daysLeft = (endDate: string, today: string): number => Math.round((Date.parse(endDate) - Date.parse(today)) / 86400000);

export function bucketOf(c: ManagedContract, today: string): Bucket {
  if (c.ended) return 'CLOSED';
  if (!c.endDate) return 'ACTIVE';
  const d = daysLeft(c.endDate, today);
  return d < 0 ? 'OVERDUE' : d <= SOON_DAYS ? 'SOON' : 'ACTIVE';
}

export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'mute';
/** The box on each row. Empty once the contract is ended: there is nothing left to count. */
export function daysBox(c: ManagedContract, today: string): { text: string; tone: Tone } {
  if (c.ended) return { text: '', tone: 'mute' };
  if (!c.endDate) return { text: 'Không hạn', tone: 'mute' };
  const d = daysLeft(c.endDate, today);
  if (d < 0) return { text: `Quá ${-d} ngày`, tone: 'danger' };
  if (d === 0) return { text: 'Hôm nay', tone: 'danger' };
  return { text: `Còn ${d} ngày`, tone: d <= SOON_DAYS ? 'warn' : 'ok' };
}
/** The one label a row carries. A reading nobody has confirmed comes before the time left: it is what someone has to act on. */
export function statusOf(c: ManagedContract, today: string): { label: string; tone: Tone } {
  if (c.ended) return { label: BUCKET_LABEL.CLOSED, tone: 'mute' };
  if (c.unsure.length > 0 || c.confirmed === false) return { label: 'Chưa xác nhận', tone: 'info' };
  const bucket = bucketOf(c, today);
  if (bucket === 'OVERDUE') return { label: BUCKET_LABEL.OVERDUE, tone: 'danger' };
  if (bucket === 'SOON') return c.endDate === today ? { label: 'Hết hạn hôm nay', tone: 'danger' } : { label: BUCKET_LABEL.SOON, tone: 'warn' };
  return { label: BUCKET_LABEL.ACTIVE, tone: 'ok' };
}
/** "còn 5 ngày" and the like, as the assistant writes it; '' without an end date. */
export function timeLeftText(c: ManagedContract, today: string): string {
  if (c.ended) return 'đã kết thúc';
  if (!c.endDate) return '';
  const d = daysLeft(c.endDate, today);
  return d < 0 ? `quá hạn ${-d} ngày` : d === 0 ? 'hết hạn hôm nay' : `còn ${d} ngày`;
}

// ── Reminder plan ──
export type SlotState = 'SENT' | 'PLANNED' | 'OFF' | 'PAST';
export interface ReminderSlot { n: number; day: string; state: SlotState }
/** 8:00 on the end date and the two mornings after; nothing more once the contract is ended. */
export function reminderPlan(c: ManagedContract, today: string): ReminderSlot[] {
  if (!c.endDate) return [];
  return Array.from({ length: REMIND_TIMES }, (_, i) => {
    const day = addDaysToDateString(c.endDate, i);
    const state: SlotState = i < c.reminded ? 'SENT' : c.ended ? 'OFF' : day < today ? 'PAST' : 'PLANNED';
    return { n: i + 1, day, state };
  });
}
/** `on`: the assistant's Zalo reminders are switched on; until then a planned one is not promised. */
export function slotLabel(slot: ReminderSlot, on = true): string {
  if (slot.state === 'SENT') return 'Đã gửi';
  if (slot.state === 'OFF') return 'Thôi nhắc';
  if (slot.state === 'PAST') return 'Không gửi';
  if (!on) return 'Chưa bật nhắc';
  return slot.n === 1 ? 'Sẽ gửi' : 'Nếu chưa xong';
}

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export function dayWord(day: string, today: string): string {
  const d = daysLeft(day, today);
  if (d === 0) return 'Hôm nay';
  if (d === 1) return 'Ngày mai';
  if (d === -1) return 'Hôm qua';
  // a day a year or more away carries its year: "30/12" alone would read as the coming one
  return `${WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]}, ${day.slice(8)}/${day.slice(5, 7)}${Math.abs(d) >= 365 ? `/${day.slice(0, 4)}` : ''}`;
}

// ── Marking a contract as handled: renewed (it runs on) or ended ──
/** The same day N months on; a day that month does not have (the 31st, 29/02) becomes its last day. */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.toISOString().slice(0, 8)}${String(Math.min(d, last)).padStart(2, '0')}`;
}
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
/** Months in a term as the paper writes it; null when it is written another way (then no end date is worked out). */
export function termMonths(term: string): number | null {
  const m = plain(term).trim().match(/^(\d{1,3})\s*(thang|nam)$/);
  return m && Number(m[1]) > 0 ? Number(m[1]) * (m[2] === 'nam' ? 12 : 1) : null;
}
/** The owner's rule (30/12/2026): a paper that gives a term and no end date ends on start date + term. '' when it cannot be worked out. */
export function endFromTerm(startDate: string, term: string): string {
  const months = termMonths(term);
  return startDate && months ? addMonths(startDate, months) : '';
}
const dayOf = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 864e5;
/** The API's rule for a paper with both dates and no term: whole months to the end (or to the day after it, "đến hết"), else days. */
export function termFromDates(startDate: string, endDate: string): string {
  if (!startDate || !endDate || endDate <= startDate) return '';
  const e = dayOf(endDate);
  for (let n = 1; n <= 1200; n++) {
    const m = dayOf(addMonths(startDate, n));
    if (m === e || m === e + 1) return `${n} tháng`;
    if (m > e + 1) break;
  }
  return `${e - dayOf(startDate)} ngày`;
}
/** The date a renewal most likely runs to: the old end date plus the old term. Only a starting value for the person to check. */
export function suggestedRenewal(c: ContractValues): string {
  const months = termMonths(c.term);
  return c.endDate && months ? addMonths(c.endDate, months) : '';
}
export function renewProblem(c: ContractValues, newEnd: string, today: string): string | null {
  if (!newEnd) return 'Nhập ngày kết thúc mới, ví dụ 15/02/2027.';
  if (c.endDate && newEnd <= c.endDate) return `Ngày mới phải sau ngày kết thúc cũ, ${dateLabel(c.endDate)}.`;
  return newEnd < today ? 'Ngày kết thúc mới đã qua.' : null;
}
/** The contract runs on to a new end date: the reminders start over for that date. */
export function renewContract(c: ManagedContract, newEnd: string, at: string, by: string): ManagedContract {
  const text = c.endDate ? `${by} ghi gia hạn: ngày kết thúc ${dateLabel(c.endDate)} đổi thành ${dateLabel(newEnd)}.` : `${by} ghi gia hạn đến ${dateLabel(newEnd)}.`;
  return { ...c, endDate: newEnd, endComputed: false, unsure: c.unsure.filter((f) => f !== 'endDate'), reminded: 0, history: [...c.history, { at, text }] };
}
export const endContract = (c: ManagedContract, at: string, by: string): ManagedContract => (
  { ...c, ended: true, history: [...c.history, { at, text: `${by} ghi kết thúc. Trợ lý thôi nhắc.` }] }
);

// ── What the assistant writes on Zalo ──
export function fieldText(c: ContractValues, field: ContractField): string {
  const v = c[field];
  if (!v) return field === 'number' ? NO_NUMBER : NOT_ON_PAPER;
  return field === 'value' ? money(v) : field.endsWith('Date') ? dateLabel(v) : v;
}
const named = (c: ContractValues & { code: string }) => `${c.title} (${c.code}) với ${c.party}`;
const HOW_TO_ANSWER = 'Xong thì nhắn: gia hạn đến ngày nào, hoặc kết thúc.';

export function reminderText(c: ContractValues & { code: string }, n: number): string {
  const end = dateLabel(c.endDate);
  if (n === 1) return `Hôm nay ${end} hết hạn hợp đồng ${named(c)}.\n${HOW_TO_ANSWER} Chưa xong thì 8:00 sáng mai trợ lý nhắc lại.`;
  if (n === 2) return `Nhắc lần 2: hợp đồng ${named(c)} hết hạn hôm qua, ${end}.\n${HOW_TO_ANSWER}`;
  return `Nhắc lần 3, lần cuối: hợp đồng ${named(c)} hết hạn từ ${end}.\nSau hôm nay trợ lý thôi nhắc. Hợp đồng vẫn mang nhãn ${BUCKET_LABEL.OVERDUE} trong mục ${SECTION_NAME} trên admin.`;
}
export const renewedText = (c: ContractValues, newEnd: string): string => `Đã ghi gia hạn hợp đồng ${c.title} đến ${dateLabel(newEnd)}. Trợ lý nhắc lại lúc 8:00 ngày đó.`;
export const endedText = (c: ContractValues): string => `Đã ghi kết thúc hợp đồng ${c.title}. Trợ lý thôi nhắc.`;

type Read = ContractValues & { code: string; unsure: ContractField[]; endComputed?: boolean };
/** One line per field after the name; `doubt` is what an unchecked field is tagged with. */
function fieldLines(c: Read, doubt: string, endNote = ''): string[] {
  const tag = (f: ContractField) => (!c.unsure.includes(f) ? '' : f === 'endDate' && c.endComputed ? ` (tự tính từ thời hạn, ${doubt})` : ` (${doubt})`);
  return CONTRACT_FIELDS.filter((f) => f !== 'title').map((f) => `${FIELD_LABEL[f]}: ${fieldText(c, f)}${f === 'endDate' ? endNote : ''}${tag(f)}`);
}
/** The summary the assistant sends back right after it saved a paper it was sent. */
export function uploadSummaryText(c: Read): string {
  const ask = 'Sai ô nào thì nhắn ngắn, ví dụ: hết hạn 15/2/2027.';
  return [`Đã lưu ${c.code} vào mục ${SECTION_NAME} trên admin: ${c.title}`, ...fieldLines(c, 'chưa chắc'), c.unsure.length ? `Đúng thì nhắn: đúng. ${ask}` : ask].join('\n');
}
export function correctedText(c: ContractValues & { unsure: ContractField[] }, field: ContractField): string {
  const rest = c.unsure.filter((f) => f !== field).map((f) => FIELD_LABEL[f].toLowerCase());
  return `Đã sửa ${FIELD_LABEL[field].toLowerCase()}: ${fieldText(c, field)}.${rest.length ? ` Còn chưa chắc: ${rest.join(', ')}.` : ''}`;
}
export const confirmedText = (c: ContractValues): string => (c.endDate
  ? `Đã xác nhận. Trợ lý sẽ nhắc lúc 8:00 ngày ${dateLabel(c.endDate)}.`
  : 'Đã xác nhận. Hợp đồng không có ngày kết thúc nên trợ lý không nhắc.');

// ── Looking a contract up for someone who asks on Zalo (stands in for the assistant's tra_hop_dong tool) ──
// The assistant answers from saved contracts only: one match is answered, several are asked about, none is said plainly.
const tokens = (s: string) => plain(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1);
/** Words that say "a contract" or "show me", not which one. */
const FILLER = new Set(['hop', 'dong', 'hd', 'cho', 'xem', 'tim', 'gui', 'anh', 'chi', 'em', 'toi', 'minh', 'voi', 'cua', 'cai', 'thong', 'tin', 've', 'nao', 'la', 'di', 'nhe']);
const squeeze = (s: string) => plain(s).replace(/[^a-z0-9]/g, '');
/** One typing slip apart: a letter changed, missing or extra. */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  const [x, y] = a.length >= b.length ? [a, b] : [b, a];
  return x.slice(i + 1) === y.slice(x.length === y.length ? i + 1 : i);
}
/** The words of the question that say which contract, as the person typed them. */
export const askedWords = (query: string): string => query.trim().split(/\s+/).filter((w) => tokens(w).some((t) => !FILLER.has(t))).join(' ');

export type Lookup = { kind: 'ONE'; contract: ManagedContract } | { kind: 'MANY'; contracts: ManagedContract[] } | { kind: 'NONE'; nearest: ManagedContract | null };
/** By record code or contract number when the question holds one; else by the words of the name and the partner, one slip per word allowed. */
export function lookupContracts(list: ManagedContract[], query: string): Lookup {
  const whole = squeeze(query);
  // a number of one or two digits ("05") would be found inside any date in the question
  const exact = list.filter((c) => [c.code, c.number].some((k) => squeeze(k).length > 3 && whole.includes(squeeze(k))));
  if (exact.length === 1) return { kind: 'ONE', contract: exact[0] };
  if (exact.length > 1) return { kind: 'MANY', contracts: exact };
  const asked = tokens(query).filter((w) => !FILLER.has(w));
  if (asked.length === 0) return { kind: 'NONE', nearest: null };
  const scored = list.map((c) => {
    const words = tokens(`${c.title} ${c.party}`);
    return { c, hits: asked.filter((w) => words.some((x) => near(w, x))).length };
  });
  const full = scored.filter((s) => s.hits === asked.length).map((s) => s.c);
  if (full.length === 1) return { kind: 'ONE', contract: full[0] };
  if (full.length > 1) return { kind: 'MANY', contracts: full };
  const best = Math.max(...scored.map((s) => s.hits));
  return { kind: 'NONE', nearest: best > 0 ? scored.find((s) => s.hits === best)?.c ?? null : null };
}
/** Everything saved about one contract. A field nobody confirmed says so; a field the paper lacks says so. */
export function answerText(c: ManagedContract, today: string): string {
  const left = timeLeftText(c, today);
  return [`${c.title} (${c.code})`, ...fieldLines(c, 'chưa xác nhận', left && c.endDate ? `, ${left}` : '')].join('\n');
}
export const askWhichText = (query: string, contracts: ManagedContract[]): string => (
  [`Có ${contracts.length} hợp đồng khớp “${askedWords(query)}”:`, ...contracts.map((c, i) => `${i + 1}. ${c.title}, ${c.party}`), 'Nhắn số thứ tự, ví dụ: 1.'].join('\n')
);
export function notFoundText(query: string, nearest: ManagedContract | null): string {
  const none = `Không thấy hợp đồng nào khớp “${askedWords(query) || query.trim()}”.`;
  return nearest ? `${none}\nGần nhất: ${nearest.title} (${nearest.code}), ${nearest.party}. Cần hợp đồng này thì nhắn: có.` : `${none} Nhắn tên, số hợp đồng hoặc đối tác để trợ lý tìm lại.`;
}

// ── List order, search, checks before saving ──
export const matches = (c: ContractValues & { code: string }, q: string): boolean => !q.trim() || plain(`${c.title} ${c.party} ${c.number} ${c.code}`).includes(plain(q.trim()));

/** What a link from the assistant points at, after #: a draft to check (nhap-<id>), a request to approve (de-xuat-<id>), or a saved contract by its code. */
export function linkTarget(hash: string): { draft: string } | { ask: string } | { code: string } | null {
  let at = '';
  try { at = decodeURIComponent(hash.replace(/^#/, '')).trim(); } catch { return null; }
  if (!at) return null;
  if (at.startsWith('nhap-')) return { draft: at.slice(5) };
  if (at.startsWith('de-xuat-')) return { ask: at.slice(8) };
  return { code: at };
}

const ORDER: Record<Bucket, number> = { OVERDUE: 0, SOON: 1, ACTIVE: 2, CLOSED: 3 };
/** Most urgent first; ended contracts last, newest end date first. */
export function byUrgency(list: ManagedContract[], today: string): ManagedContract[] {
  return [...list].sort((a, b) => {
    const [ba, bb] = [bucketOf(a, today), bucketOf(b, today)];
    if (ba !== bb) return ORDER[ba] - ORDER[bb];
    return ba === 'CLOSED' ? b.endDate.localeCompare(a.endDate) : (a.endDate || '9999').localeCompare(b.endDate || '9999');
  });
}

/** A date as typed (dd/mm/yyyy) -> YYYY-MM-DD; null when it is not a real day. */
export function parseDay(text: string): string | null {
  const m = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const time = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === iso ? iso : null;
}
export function reviewProblem(v: ContractValues): { field: ContractField; text: string } | null {
  if (!v.title.trim()) return { field: 'title', text: 'Nhập tên hợp đồng.' };
  if (!v.party.trim()) return { field: 'party', text: 'Nhập tên đối tác.' };
  if (v.endDate && v.startDate && v.endDate < v.startDate) return { field: 'endDate', text: 'Ngày kết thúc phải sau ngày hiệu lực.' };
  if (v.endDate && v.signedDate && v.endDate < v.signedDate) return { field: 'endDate', text: 'Ngày kết thúc phải sau ngày ký.' };
  return null;
}
/** Another saved contract with the same number on the paper: most likely the same file dropped twice. */
export const sameNumber = (list: ManagedContract[], number: string, exceptId?: string): ManagedContract | null => (
  (number.trim() && list.find((c) => c.id !== exceptId && squeeze(c.number) === squeeze(number))) || null
);

export const valuesOf = (c: ContractValues): ContractValues => Object.fromEntries(CONTRACT_FIELDS.map((f) => [f, c[f]])) as ContractValues;
/** 'YYYY-MM-DD HH:MM' -> 'dd/mm/yyyy HH:MM' */
export const whenLabel = (at: string): string => `${dateLabel(at.slice(0, 10))} ${at.slice(11)}`.trim();

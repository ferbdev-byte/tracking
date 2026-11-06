/**
 * "Ghi nhanh": one line of plain Vietnamese → a complete draft record, so the accountant types what happened and only
 * confirms. Pure and deterministic (no network, no AI): the same text and context always give the same draft.
 *
 *   "chi 350k mua dầu máy cắt sắt tiền mặt"      → khoản chi 350.000 đ, tiền mặt, đã chi hôm nay
 *   "thu 5tr Hòa Bình ck"                         → khoản thu 5.000.000 đ từ Khách hàng Hòa Bình, chuyển khoản
 *   "nợ Minh Phát 5tr4 vật tư hạn 30/11"          → công ty còn phải trả 5.400.000 đ, hạn 30/11
 *   "Hòa Bình nợ 3tr hạn 20/11"                   → khách còn phải trả công ty 3.000.000 đ
 *   "ứng 2tr cho An đi công trình"                → ứng tiền công việc cho Nguyễn Văn An
 *   "ứng lương An 1tr"                            → ứng lương cho Nguyễn Văn An
 *
 * Money safety: an amount is never guessed. A bare number under 1.000 ("chi 350") or two different amounts in one line
 * come back as a question instead of a value; the server validates everything again before anything is written.
 */
import { today as vnToday } from "./today";

export type LineKind = "EXPENSE" | "INCOME" | "PAYABLE" | "RECEIVABLE" | "WORK_ADVANCE" | "SALARY_ADVANCE";
export type LineMethod = "CASH" | "BANK";

export interface LineParty {
  id: string; name: string; aliases?: string[];
  /** How money last moved with this partner, and the group it was last filed under (đợt 4: fill it like last time). */
  lastMethod?: LineMethod | null; lastCategory?: string | null;
}
export interface LinePerson { id: string; name: string }
export interface LineCategory { id: string; name: string; words: string[] }
export interface LineContext {
  /** yyyy-mm-dd in Vietnam; defaults to today. */
  today?: string;
  parties?: LineParty[];
  /** Employees, for advances. */
  people?: LinePerson[];
  categories?: LineCategory[];
  /** The kind the user picked with a button when the line did not say it (the line still wins when it does). */
  kind?: LineKind;
}

export interface LineDraft {
  kind: LineKind | null;
  /** Whole đồng as digits, or null when not said or not certain. */
  amount: string | null;
  title: string;
  party: LineParty | null;
  person: LinePerson | null;
  method: LineMethod | null;
  /** Money already moved (đã chi / đã thu / đã đưa). Debts are never paid by the parser. */
  paid: boolean;
  date: string;
  dueDate: string | null;
  category: LineCategory | null;
  /** Questions the user still has to answer, in plain Vietnamese. Empty → ready to record. */
  missing: string[];
}

export const LINE_KIND_LABEL: Record<LineKind, string> = {
  EXPENSE: "Khoản chi",
  INCOME: "Khoản thu",
  PAYABLE: "Công ty còn phải trả",
  RECEIVABLE: "Khách còn phải trả công ty",
  WORK_ADVANCE: "Ứng tiền công việc",
  SALARY_ADVANCE: "Ứng lương",
};

type Tok = { raw: string; f: string; used: boolean };

// Accent-free lower case that keeps "." and "," (statementImport's fold drops them, and "1.500.000" needs them).
const key = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9/.,]+/g, " ").trim();
const words = (s: string) => key(s).split(/\s+/).filter(Boolean);

function tokens(text: string): Tok[] {
  return text
    .replace(/[;:()]/g, " ")
    .split(/\s+|,(?=\D)|(?<=\D),/)
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((raw) => ({ raw, f: key(raw), used: false }));
}

/** Index of the first place where `phrase` (folded words) appears in the tokens, or -1. */
function find(toks: Tok[], phrase: string, from = 0, onlyFree = true): number {
  const p = phrase.split(" ");
  for (let i = from; i + p.length <= toks.length; i++) {
    if (p.every((w, j) => toks[i + j].f === w && (!onlyFree || !toks[i + j].used))) return i;
  }
  return -1;
}
const take = (toks: Tok[], at: number, n: number) => { for (let j = 0; j < n; j++) toks[at + j].used = true; };

// ── kind ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Only the first one or two words decide (names such as "Thu", "Chi" must not), plus a few phrases that cannot be names.
// Longer phrases first, so "thu tiền" takes "tiền" with it and "chi" never beats "chi tiền".
const LEAD: [string, LineKind][] = [
  ["ung luong", "SALARY_ADVANCE"], ["tam ung", "WORK_ADVANCE"],
  ["ghi no", "PAYABLE"], ["mua chiu", "PAYABLE"], ["con no", "PAYABLE"],
  ["tra tien", "EXPENSE"], ["chi tien", "EXPENSE"], ["thanh toan", "EXPENSE"],
  ["thu tien", "INCOME"], ["nhan tien", "INCOME"],
  ["ung", "WORK_ADVANCE"], ["no", "PAYABLE"],
  ["chi", "EXPENSE"], ["mua", "EXPENSE"], ["dong", "EXPENSE"], ["nop", "EXPENSE"],
  ["thu", "INCOME"], ["ban", "INCOME"], ["nhan", "INCOME"],
];
const ANYWHERE: [string, LineKind][] = [
  ["ung luong", "SALARY_ADVANCE"], ["phai tra", "PAYABLE"], ["phai thu", "RECEIVABLE"], ["mua chiu", "PAYABLE"],
];

function kindOf(toks: Tok[], partyAt: { start: number; end: number } | null): LineKind | null {
  for (const [phrase, kind] of LEAD) {
    const n = phrase.split(" ").length;
    if (find(toks, phrase) === 0) { take(toks, 0, n); return kind; }
  }
  // "Hòa Bình nợ 3tr" / "khách Hòa Bình nợ 3tr": the party comes first, then "nợ" → the customer owes the company.
  if (partyAt && partyAt.start <= 1) {
    const at = find(toks, "no", partyAt.end);
    if (at === partyAt.end || at === partyAt.end + 1) { take(toks, at, 1); return "RECEIVABLE"; }
    for (const [phrase, kind] of LEAD) {
      const i = find(toks, phrase, partyAt.end);
      if (i === partyAt.end) { take(toks, i, phrase.split(" ").length); return kind === "PAYABLE" ? "RECEIVABLE" : kind; }
    }
  }
  for (const [phrase, kind] of ANYWHERE) {
    const i = find(toks, phrase);
    if (i >= 0) { take(toks, i, phrase.split(" ").length); return kind; }
  }
  return null;
}

// ── amount ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
// BigInt(…) rather than 1000n: the web app compiles for targets without BigInt literals
const THOUSAND = BigInt(1000), MILLION = BigInt(1000000), BILLION = BigInt(1000000000);
const UNIT: Record<string, bigint> = { k: THOUSAND, nghin: THOUSAND, ngan: THOUSAND, tr: MILLION, trieu: MILLION, cu: MILLION, m: MILLION, ty: BILLION, ti: BILLION };

/** "350k", "1tr2", "5tr45", "1,5tr", "1ty2", "1.500.000", "1500000" (+ optional next-token unit) → đồng, or a reason. */
function moneyOf(word: string, next?: string): { value: bigint; units: number } | { problem: string } | null {
  const m = word.match(/^(\d+(?:[.,]\d+)*)(k|nghin|ngan|tr|trieu|cu|m|ty|ti)?(\d{1,3})?(d|vnd)?$/);
  if (!m) return null;
  let [, num, unit, tail] = m;
  let units = 1;
  if (!unit && next && UNIT[next] !== undefined) { unit = next; units = 2; }
  if (unit) {
    const scale = UNIT[unit];
    const [intPart, frac = ""] = num.replace(/[.,](?=\d{3}(\D|$))/g, "").split(/[.,]/);
    const decimals = tail ? tail : frac;
    if (tail && frac) return { problem: `Không hiểu số tiền “${word}”.` };
    const scaleDigits = scale.toString().length - 1;
    if (decimals.length > scaleDigits) return { problem: `Không hiểu số tiền “${word}”.` };
    const value = BigInt(intPart || "0") * scale + (decimals ? BigInt(decimals.padEnd(scaleDigits, "0")) : BigInt(0));
    return { value, units };
  }
  if (tail) return null;
  const digits = num.replace(/[.,]/g, "");
  const grouped = /^\d{1,3}([.,]\d{3})+$/.test(num);
  if (!grouped && /[.,]/.test(num)) return { problem: `Không hiểu số tiền “${word}”. Gõ 1.500.000 hoặc 1tr5.` };
  const value = BigInt(digits);
  if (value < THOUSAND) return { problem: `Số tiền “${word}” là ${word} đồng hay ${word}.000 đồng? Gõ ${word}k nếu là ${word}.000 đ.` };
  return { value, units: 1 };
}

// ── dates ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
function addDays(iso: string, n: number) {
  const t = new Date(`${iso}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
function dayOf(word: string, base: string): string | null {
  const m = word.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
  if (!m) return null;
  const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : Number(base.slice(0, 4));
  const iso = `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const t = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : null;
}

// ── who ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Longest run of tokens that names a known party/person: full name, alias, or a distinctive tail ("Minh Phát", "Bình").
 * A short given name ("An") only counts right after "cho" / "ứng" / an address word, so "tiền ăn" never means Mr An.
 */
function whoIn<T extends { id: string; name: string; aliases?: string[] }>(toks: Tok[], list: T[]): { item: T; start: number; end: number } | null {
  let best: { item: T; start: number; end: number } | null = null;
  const generic = new Set(["cong", "ty", "khach", "hang", "nha", "xe", "cua", "anh", "chi", "em", "co", "chu", "ong", "ba"]);
  const before = new Set(["cho", "ung", "luong", "anh", "chi", "em", "co", "chu", "ong", "ba", "ban"]);
  for (const item of list) {
    const names = [item.name, ...(item.aliases ?? [])].map(words).filter((w) => w.length);
    for (const full of names) {
      // every tail of the name that still says something: "cong ty vat tu minh phat" → … "minh phat", "phat"
      for (let cut = 0; cut < full.length; cut++) {
        const tail = full.slice(cut);
        if (tail.every((w) => generic.has(w))) continue;
        // a shortened name never starts with a generic word, so "sửa xe Thành Công" keeps its "xe"
        if (cut > 0 && generic.has(tail[0])) continue;
        const short = tail.length === 1 && tail[0].length < 3;
        if (tail.length === 1 && generic.has(tail[0])) continue;
        for (let at = find(toks, tail.join(" ")); at >= 0; at = find(toks, tail.join(" "), at + 1)) {
          if (short && !(at > 0 && before.has(toks[at - 1].f))) continue;
          if (!best || tail.length > best.end - best.start) best = { item, start: at, end: at + tail.length };
          break;
        }
      }
    }
  }
  return best;
}

// ── main ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export function parseQuickLine(text: string, ctx: LineContext = {}): LineDraft {
  const base = ctx.today ?? vnToday();
  const toks = tokens(text);
  const missing: string[] = [];

  // "trả nợ …" / "thu nợ …" settle a debt that is already on the books: a new khoản chi/thu would count it twice.
  if (find(toks, "tra no") === 0 || find(toks, "thu no") === 0) {
    return {
      kind: null, amount: null, title: text.trim(), party: null, person: null, method: null, paid: false, date: base, dueDate: null, category: null,
      missing: ["Tiền này trả hoặc thu cho một khoản nợ đã ghi. Mở khoản nợ đó trong Công nợ để ghi tiền, tránh ghi hai lần."],
    };
  }

  const partyHit = whoIn(toks, ctx.parties ?? []);
  const personHit = whoIn(toks, ctx.people ?? []);
  const kind = kindOf(toks, partyHit && (!personHit || partyHit.start <= personHit.start) ? partyHit : null) ?? ctx.kind ?? null;
  const isAdvance = kind === "WORK_ADVANCE" || kind === "SALARY_ADVANCE";
  const who = isAdvance ? personHit : partyHit;
  if (who) take(toks, who.start, who.end - who.start);

  // method
  let method: LineMethod | null = null;
  for (const [phrase, m] of [["tien mat", "CASH"], ["tm", "CASH"], ["chuyen khoan", "BANK"], ["ck", "BANK"], ["ngan hang", "BANK"], ["acb", "BANK"], ["qr", "BANK"]] as [string, LineMethod][]) {
    const at = find(toks, phrase);
    if (at >= 0) { take(toks, at, phrase.split(" ").length); method = method ?? m; }
  }

  // not paid yet ("chưa trả", "chưa chi", "chưa thu")
  let unpaid = false;
  for (const phrase of ["chua tra", "chua chi", "chua thu", "chua dua", "tra sau", "thu sau"]) {
    const at = find(toks, phrase);
    if (at >= 0) { take(toks, at, 2); unpaid = true; }
  }

  // dates: "hạn 30/11", "hôm qua", "15/10"
  let date = base;
  let dueDate: string | null = null;
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].used) continue;
    if (toks[i].f === "han" && toks[i + 1]) {
      const d = dayOf(toks[i + 1].f, base);
      if (d) { dueDate = d; take(toks, i, 2); continue; }
      if (/^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(toks[i + 1].f)) { missing.push(`Hạn “${toks[i + 1].raw}” không có trên lịch.`); take(toks, i, 2); continue; }
    }
    if (toks[i].f === "hom" && toks[i + 1] && ["qua", "kia", "nay"].includes(toks[i + 1].f)) {
      date = addDays(base, toks[i + 1].f === "qua" ? -1 : toks[i + 1].f === "kia" ? -2 : 0);
      take(toks, i, 2);
      continue;
    }
    const d = dayOf(toks[i].f, base);
    if (d) { date = d; take(toks, i, 1); continue; }
    if (/^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(toks[i].f)) { missing.push(`Ngày “${toks[i].raw}” không có trên lịch.`); take(toks, i, 1); }
  }

  // amount: exactly one, never guessed
  let amount: string | null = null;
  const found: bigint[] = [];
  const amountProblems: string[] = [];
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].used) continue;
    const r = moneyOf(toks[i].f, toks[i + 1] && !toks[i + 1].used ? toks[i + 1].f : undefined);
    if (!r) continue;
    if ("problem" in r) { amountProblems.push(r.problem); take(toks, i, 1); continue; }
    found.push(r.value);
    take(toks, i, r.units);
  }
  const distinct = Array.from(new Set(found.map(String)));
  if (amountProblems.length) missing.push(...amountProblems);
  else if (distinct.length === 1) amount = distinct[0];
  else if (distinct.length > 1) missing.push(`Có ${distinct.length} số tiền trong câu. Mỗi lần ghi một khoản.`);
  else missing.push("Số tiền bao nhiêu?");

  // the words left are the content; small linking words at the edges go. Compared with their accents on, because
  // folding merges "từ" (from) with "tư" (vật tư).
  const glue = new Set(["cho", "của", "từ", "ở", "tại", "với", "và", "lúc", "ngày", "đã", "khách"]);
  const exact = (t: Tok) => t.raw.normalize("NFC").toLocaleLowerCase("vi-VN");
  const rest = toks.filter((t) => !t.used);
  while (rest.length && glue.has(exact(rest[0]))) rest.shift();
  while (rest.length && glue.has(exact(rest[rest.length - 1]))) rest.pop();
  let title = rest.map((t) => t.raw).join(" ").replace(/\s+/g, " ").trim();
  if (title) title = title[0].toLocaleUpperCase("vi-VN") + title.slice(1);

  // category from the content words: the word said first wins ("mua dầu máy cắt sắt" is about the oil, not the iron)
  const content = ` ${key(title)} `;
  let category: LineCategory | null = null;
  let earliest = Infinity;
  for (const c of ctx.categories ?? []) {
    for (const w of c.words) {
      const at = content.indexOf(` ${key(w)} `);
      if (at >= 0 && at < earliest) { earliest = at; category = c; }
    }
  }

  const isDebt = kind === "PAYABLE" || kind === "RECEIVABLE";
  const paid = !!kind && !isDebt && !unpaid;
  if (!kind) missing.unshift("Đây là khoản chi, thu, nợ hay ứng?");
  if (isAdvance && !who) missing.push("Ứng cho ai?");
  if (paid && !method) missing.push("Tiền mặt hay chuyển khoản?");
  if (!title && !who) missing.push("Nội dung là gì?");

  return {
    kind,
    amount,
    title: title || (who ? who.item.name : ""),
    party: !isAdvance && who ? (who.item as LineParty) : null,
    person: isAdvance && who ? (who.item as LinePerson) : null,
    method: paid ? method : null,
    paid,
    date,
    dueDate: isDebt ? dueDate : null,
    category,
    missing,
  };
}

/**
 * Pure rules for the record-entry wizard (no React): steps, per-step validation, money input,
 * request body and local draft storage. Kept separate so they can be tested without a browser.
 */
import { PAY_DEFAULTS, type PayFields } from "./recordPlan";
import { GOODS_KINDS, goodsBody, goodsProblems, goodsTotal, type GoodsRow } from "./goodsForm";
export type Draft = {
  id: string;
  kind: string;
  title: string;
  party: string;
  partyId: string;
  noParty: boolean;
  category: string;
  workplace: string;
  amount: string;
  date: string;
  dueDate: string;
  note: string;
  missingDocumentReason: string;
  payrollSlipId: string;
  /** what was sold or bought (optional); when present the amount is their sum */
  goods?: GoodsRow[];
} & Partial<PayFields>;

export const NO_PARTY_LABEL = "(Không có đối tượng)";
export const KINDS_WITHOUT_PARTY = ["INCOME", "EXPENSE", "TRANSFER_OUT", "TRANSFER_IN"];
/**
 * The five steps of the entry form. "pay" (has the money really moved?) only exists for a NEW, non-payroll record:
 * payroll keeps its separate approver, and an edited draft goes back to the record to be recorded.
 */
export const STEPS = [
  { id: "who", title: "Khoản gì, của ai" },
  { id: "money", title: "Số tiền và ngày" },
  { id: "notes", title: "Chứng từ" },
  { id: "pay", title: "Tiền đã đi/về chưa" },
  { id: "review", title: "Kiểm tra và ghi nhận" },
] as const;
export type StepId = (typeof STEPS)[number]["id"];
export const stepsFor = (kind: string, editing: boolean) => STEPS.filter((s) => s.id !== "pay" || (!editing && kind !== "PAYROLL"));
/** The payment answers of a draft, with defaults for drafts saved before these fields existed. */
export const payOf = (d: Draft): PayFields => ({ ...PAY_DEFAULTS(), ...Object.fromEntries(Object.entries({ paidNow: d.paidNow, payMethod: d.payMethod, payAccountId: d.payAccountId, payReference: d.payReference, payDate: d.payDate }).filter(([, v]) => v !== undefined)) });

export const digitsOnly = (value: string) => value.replace(/\D/g, "").replace(/^0+/, "");
/** 1500000 → "1.500.000" (display only; state keeps plain digits). */
export const groupDigits = (value: string) => digitsOnly(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const validAmount = (value: string) => /^[1-9]\d{0,11}$/.test(value);
/** Số dư (có thể bằng 0 hoặc âm): "-0012500" → "-12500"; giữ "0". State lưu dạng này, không có dấu chấm. */
export const signedDigits = (value: string) => {
  const negative = /^\s*-/.test(value);
  const digits = value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return (negative ? "-" : "") + digits;
};
/** "-12500000" → "-12.500.000" (chỉ để hiển thị trong ô nhập). */
export const groupSigned = (value: string) => {
  const s = signedDigits(value);
  const negative = s.startsWith("-");
  return (negative ? "-" : "") + s.replace("-", "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

export const hasParty = (d: Draft) => d.noParty || Boolean(d.partyId) || d.party.trim().length > 0;

/** Messages are the fix, not just the fault. Empty object = step is complete. */
export function validateStep(step: StepId, d: Draft): Record<string, string> {
  const e: Record<string, string> = {};
  if (step === "who") {
    if (!d.title.trim()) e.title = "Ghi ngắn gọn khoản này là gì, ví dụ “Mua xi măng đợt 2”.";
    if (!hasParty(d))
      e.party = KINDS_WITHOUT_PARTY.includes(d.kind)
        ? "Chọn đối tượng trong danh mục, thêm mới, hoặc tích “Không có đối tượng”."
        : "Loại này cần đối tượng liên quan. Chọn trong danh mục hoặc thêm mới.";
    if (d.noParty && !KINDS_WITHOUT_PARTY.includes(d.kind)) e.party = "Loại này bắt buộc có đối tượng liên quan.";
  }
  if (step === "money") {
    if (!validAmount(d.amount)) e.amount = "Nhập số tiền bằng số, lớn hơn 0, tối đa 12 chữ số.";
    const g = goodsProblem(d);
    if (g) e.goods = g;
    if (!d.date) e.date = "Chọn ngày phát sinh.";
    if (["RECEIVABLE", "PAYABLE"].includes(d.kind) && !d.dueDate) e.dueDate = "Công nợ cần ngày đến hạn.";
    if (d.dueDate && d.date && d.dueDate < d.date) e.dueDate = "Hạn thanh toán không được trước ngày phát sinh.";
  }
  return e;
}

export const firstIncompleteStep = (d: Draft): StepId | null =>
  (["who", "money"] as StepId[]).find((s) => Object.keys(validateStep(s, d)).length) ?? null;

/** Goods lines of a sale or purchase: every line complete and the amount their sum (null = fine). */
export function goodsProblem(d: Draft): string | null {
  const rows = GOODS_KINDS.includes(d.kind) ? d.goods ?? [] : [];
  if (!rows.length) return null;
  if (Object.keys(goodsProblems(rows)).length) return "Điền đủ tên hàng, số lượng và đơn giá ở từng dòng hàng (hoặc bỏ dòng thừa).";
  if (goodsTotal(rows) !== d.amount) return "Số tiền phải bằng tổng các dòng hàng.";
  return null;
}

/** What goes to the server. Nothing here records money; the server decides every result. */
export function toRequestBody(d: Draft, version?: number) {
  const body: Record<string, unknown> = {
    id: d.id,
    kind: d.kind,
    title: d.title.trim(),
    category: d.category.trim(),
    workplace: d.workplace.trim(),
    amount: d.amount,
    date: d.date,
    dueDate: ["RECEIVABLE", "PAYABLE"].includes(d.kind) ? d.dueDate : "",
    note: d.note,
    missingDocumentReason: d.missingDocumentReason,
  };
  if (d.partyId) body.partyId = d.partyId;
  // Income/expense with nobody chosen = "no party": the server needs it said explicitly and refuses an empty name.
  else if (d.noParty || (!d.party.trim() && KINDS_WITHOUT_PARTY.includes(d.kind))) body.noParty = true;
  else body.party = d.party.trim();
  if (d.payrollSlipId) body.payrollSlipId = d.payrollSlipId;
  // Goods are sent whenever the draft carries them (an empty list removes the lines of an edited record).
  if (GOODS_KINDS.includes(d.kind) && d.goods) body.goods = goodsBody(d.goods);
  if (version !== undefined) body.version = version;
  return body;
}

/** Local draft (per user, per new record) so a closed tab or a slip of the mouse loses nothing. */
const key = (userId: string, id: string) => `acct-draft:${userId}:${id}`;
const slot = (userId: string) => `acct-draft-latest:${userId}`;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem"> & Partial<Pick<Storage, "key" | "length">>;
/** Unfinished drafts hold amounts and partner names: they expire, and are removed on logout. */
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
const safeStore = (store?: Store): Store | null => {
  try {
    return store ?? (typeof localStorage === "undefined" ? null : localStorage);
  } catch {
    return null;
  }
};
export function saveLocalDraft(userId: string, d: Draft, store?: Store) {
  const s = safeStore(store);
  if (!s || !userId) return;
  try {
    s.setItem(key(userId, d.id), JSON.stringify({ at: Date.now(), draft: d }));
    s.setItem(slot(userId), d.id);
  } catch {
    /* storage full or blocked: the form still works */
  }
}
export function loadLocalDraft(userId: string, store?: Store): { at: number; draft: Draft } | null {
  const s = safeStore(store);
  if (!s || !userId) return null;
  try {
    const id = s.getItem(slot(userId));
    const raw = id ? s.getItem(key(userId, id)) : null;
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.draft?.id || typeof parsed.draft.kind !== "string") return null;
    if (Date.now() - (Number(parsed.at) || 0) > DRAFT_TTL_MS) {
      clearLocalDraft(userId, parsed.draft.id, s);
      return null;
    }
    return { at: Number(parsed.at) || 0, draft: parsed.draft as Draft };
  } catch {
    return null;
  }
}
export function clearLocalDraft(userId: string, id: string, store?: Store) {
  const s = safeStore(store);
  if (!s || !userId) return;
  try {
    s.removeItem(key(userId, id));
    if (s.getItem(slot(userId)) === id) s.removeItem(slot(userId));
  } catch {
    /* ignore */
  }
}
/** Remove every local draft of every user in this browser (logout / account switch on a shared computer). */
export function purgeLocalDrafts(store?: Store) {
  const s = safeStore(store);
  if (!s || typeof s.key !== "function" || typeof s.length !== "number") return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && k.startsWith("acct-draft")) keys.push(k);
    }
    keys.forEach((k) => s.removeItem(k));
  } catch {
    /* ignore */
  }
}
/** A draft with nothing typed is not worth restoring. */
export const isBlank = (d: Draft) => !d.title && !d.party && !d.partyId && !d.amount && !d.note && !d.noParty;

/** Count of typed characters/fields, for the measured input-count comparison. */
export const filledFields = (d: Draft) =>
  ["title", "party", "partyId", "category", "workplace", "amount", "dueDate", "note", "missingDocumentReason"].filter(
    (k) => String((d as any)[k] ?? "").trim(),
  ).length + (d.noParty ? 1 : 0);

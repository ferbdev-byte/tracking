/**
 * "Ghi nhanh" → the entry form's own Draft. One typed line becomes exactly the Draft the one-screen form would have
 * produced, so it is saved by the same steps (create → record → one payment line), with the same client-made ids, the
 * same checks (quickProblems) and the same server rules. What the line does not say becomes ONE question with one-tap
 * answers; nothing about money is guessed.
 */
import type { Draft } from "./entryForm";
import { quickModeOf, quickProblems } from "./quickEntry";
import { parseQuickLine, type LineContext, type LineDraft, type LineKind, type LineParty } from "./quickLine";
import { accountLabel, type AccountChoice } from "./paymentAccount";
import { PURPOSE_GROUPS } from "./types";

/** The form's groups ("Nhóm"), with the words that point to them. Anything else stays empty: the server files it as before. */
export const GROUP_WORDS: { id: string; name: string; words: string[] }[] = [
  { id: "g-buy", name: PURPOSE_GROUPS[1], words: ["mua hàng", "vật tư", "phế liệu", "sắt", "thép", "nhôm", "đồng", "hàng hóa", "nhập hàng"] },
  { id: "g-run", name: PURPOSE_GROUPS[2], words: ["dầu", "xăng", "sửa", "điện", "nước", "ăn", "cơm", "công tác", "thuê", "phí", "văn phòng phẩm", "lương", "tạm ứng"] },
  { id: "g-state", name: PURPOSE_GROUPS[4], words: ["vat", "thuế", "bảo hiểm", "đấu giá"] },
];

/** Line kind → the form's record kind. "Ứng lương" is not a record: it has its own screen (salary advances). */
const ENTRY_KIND: Partial<Record<LineKind, string>> = {
  EXPENSE: "EXPENSE", INCOME: "INCOME", PAYABLE: "PAYABLE", RECEIVABLE: "RECEIVABLE", WORK_ADVANCE: "ADVANCE",
};
export const KIND_CHOICES: { kind: LineKind; label: string }[] = [
  { kind: "EXPENSE", label: "Khoản chi" }, { kind: "INCOME", label: "Khoản thu" },
  { kind: "PAYABLE", label: "Công ty còn phải trả" }, { kind: "RECEIVABLE", label: "Khách còn phải trả" },
  { kind: "WORK_ADVANCE", label: "Ứng tiền công việc" }, { kind: "SALARY_ADVANCE", label: "Ứng lương" },
];

export type Answers = {
  kind?: LineKind;
  method?: "CASH" | "BANK";
  /** "later" = the money has not moved yet (only offered when a bank transfer cannot be recorded). */
  paid?: "later";
  accountId?: string;
  dueDate?: string;
  party?: LineParty;
  person?: { id: string; name: string };
};
export type Choice = { label: string; answer: Answers };
export type Question = { key: "kind" | "text" | "party" | "person" | "method" | "account" | "due" | "wait"; text: string; choices: Choice[] };

export type QuickPlan =
  | { state: "empty" }
  | { state: "ask"; line: LineDraft; kind: LineKind | null; question: Question }
  | { state: "salary-advance"; line: LineDraft; person: { id: string; name: string } | null; amount: string | null }
  | { state: "ready"; line: LineDraft; kind: LineKind; draft: Omit<Draft, "id">; facts: [string, string][]; learned: string[] };

const addDays = (iso: string, n: number) => { const t = new Date(`${iso}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const endOfMonth = (iso: string) => { const t = new Date(`${iso.slice(0, 7)}-01T00:00:00Z`); t.setUTCMonth(t.getUTCMonth() + 1); t.setUTCDate(0); return t.toISOString().slice(0, 10); };
const dmy = (iso: string) => iso.split("-").reverse().join("/");

/** The parser's context from what the form already loads: partners, employees, the form's groups. */
export function lineContext(parties: LineParty[], people: { id: string; name: string }[], today?: string): LineContext {
  return { today, parties, people, categories: GROUP_WORDS };
}

/**
 * What to do with a typed line: nothing, one question, the salary-advance screen, or a ready Draft.
 * `bank` is the company's bank accounts as the form sees them; `today` is Vietnam's date.
 */
export function planQuickLine(text: string, ctx: LineContext, answers: Answers, bank: AccountChoice, today: string): QuickPlan {
  if (!text.trim()) return { state: "empty" };
  const line = parseQuickLine(text, { ...ctx, today, kind: answers.kind });
  const kind = line.kind;
  const ask = (question: Question): QuickPlan => ({ state: "ask", line, kind, question });

  // the parser's own doubts come first and are fixed in the text (an amount is never picked from buttons)
  const textual = line.missing.filter((m) => !/chi, thu, nợ hay ứng|Tiền mặt hay chuyển khoản|Ứng cho ai/.test(m));
  if (textual.length) return ask({ key: "text", text: textual[0], choices: [] });
  if (!kind) return ask({ key: "kind", text: "Đây là khoản gì?", choices: KIND_CHOICES.map((c) => ({ label: c.label, answer: { kind: c.kind } })) });
  if (!line.amount) return ask({ key: "text", text: "Số tiền bao nhiêu? Gõ thêm vào câu, ví dụ 350k hoặc 1tr2.", choices: [] });

  const isAdvance = kind === "WORK_ADVANCE" || kind === "SALARY_ADVANCE";
  const person = line.person ?? answers.person ?? null;
  if (kind === "SALARY_ADVANCE") return { state: "salary-advance", line, person, amount: line.amount };
  if (isAdvance && !person)
    return ask({ key: "person", text: "Ứng cho ai?", choices: (ctx.people ?? []).slice(0, 8).map((p) => ({ label: p.name, answer: { person: p } })) });

  const isDebt = kind === "PAYABLE" || kind === "RECEIVABLE";
  const party = line.party ?? answers.party ?? null;
  // the name in the line fits two partners equally: one tap says which, nothing is picked for the person
  if (!isAdvance && !party && line.partyChoices.length > 1)
    return ask({ key: "party", text: "Có nhiều đối tượng trùng tên này. Chọn đúng người:", choices: line.partyChoices.map((p) => ({ label: p.name, answer: { party: p } })) });
  if (isDebt && !party)
    return ask({ key: "party", text: kind === "PAYABLE" ? "Công ty nợ ai?" : "Ai còn nợ công ty?", choices: (ctx.parties ?? []).slice(0, 8).map((p) => ({ label: p.name, answer: { party: p } })) });
  const due = line.dueDate ?? answers.dueDate ?? null;
  if (isDebt && !due)
    return ask({ key: "due", text: "Hạn trả ngày nào?", choices: [7, 15, 30].map((n) => ({ label: `${n} ngày (${dmy(addDays(today, n))})`, answer: { dueDate: addDays(today, n) } }))
      .concat([{ label: `Cuối tháng (${dmy(endOfMonth(today))})`, answer: { dueDate: endOfMonth(today) } }]) });

  // money already moved: how, and through which company account
  const paid = line.paid && answers.paid !== "later";
  // đợt 4: a partner paid the same way every time is not asked again (what the line or a tap says still wins)
  const learned: string[] = [];
  const usual = !isAdvance && party?.lastMethod ? party.lastMethod : null;
  const method = paid ? line.method ?? answers.method ?? usual ?? null : null;
  if (paid && !line.method && !answers.method && usual) learned.push(`${usual === "BANK" ? "chuyển khoản" : "tiền mặt"} như lần trước với ${party!.name}`);
  if (paid && !method)
    return ask({ key: "method", text: kind === "INCOME" ? "Tiền về bằng gì?" : "Tiền đi bằng gì?", choices: [{ label: "Tiền mặt", answer: { method: "CASH" } }, { label: "Chuyển khoản", answer: { method: "BANK" } }] });
  let accountId = "";
  if (paid && method === "BANK") {
    if (bank.state === "loading") return ask({ key: "wait", text: "Đang tải tài khoản ngân hàng…", choices: [] });
    if (bank.state === "none")
      return ask({ key: "method", text: "Công ty chưa có tài khoản ngân hàng trong hệ thống. Ghi bằng tiền mặt, hoặc ghi chưa trả rồi ghi tiền sau?", choices: [{ label: "Tiền mặt", answer: { method: "CASH" } }, { label: "Chưa trả, ghi sau", answer: { paid: "later" } }] });
    if (bank.state === "one") accountId = bank.account.id;
    else if (answers.accountId && bank.options.some((o) => o.id === answers.accountId)) accountId = answers.accountId;
    else return ask({ key: "account", text: "Tiền qua tài khoản nào?", choices: bank.options.map((o) => ({ label: accountLabel(o), answer: { accountId: o.id } })) });
  }

  const entryKind = ENTRY_KIND[kind]!;
  const title = line.title || (party ? party.name : person ? `Ứng cho ${person.name}` : "");
  if (!title) return ask({ key: "text", text: "Nội dung là gì? Gõ thêm vào câu.", choices: [] });
  const lastGroup = !isAdvance && !line.category && party?.lastCategory ? party.lastCategory : null;
  if (lastGroup) learned.push(`nhóm “${lastGroup}” như lần trước`);
  const group = line.category?.name ?? lastGroup ?? (kind === "INCOME" || kind === "RECEIVABLE" ? PURPOSE_GROUPS[0] : isAdvance ? PURPOSE_GROUPS[2] : "");
  const draft: Omit<Draft, "id"> = {
    kind: entryKind,
    title: title.slice(0, 200),
    party: isAdvance ? person!.name : party?.name ?? "",
    partyId: !isAdvance && party ? party.id : "",
    // a chi/thu nobody in particular (bank fee, petrol at a pump) is recorded as such, never with an empty name
    noParty: !isAdvance && !party,
    category: group,
    workplace: "",
    amount: line.amount,
    date: line.date,
    dueDate: isDebt ? due! : "",
    note: `Ghi nhanh: ${text.trim()}`.slice(0, 2000),
    missingDocumentReason: "",
    payrollSlipId: "",
    paidNow: paid ? "yes" : "no",
    payMethod: method ?? "CASH",
    payAccountId: accountId,
    payReference: "",
    payDate: line.date,
  };
  // the form's own checks decide whether it can be recorded; any leftover becomes a plain question
  const mode = quickModeOf(entryKind)!;
  const left = quickProblems(mode, { id: "check", ...draft }, bank);
  if (left.length) return ask({ key: "text", text: left[0].text, choices: [] });

  const facts: [string, string][] = [
    ["Nội dung", draft.title],
    [isAdvance ? "Người nhận ứng" : "Người nhận / trả", isAdvance ? person!.name : party?.name ?? "Không có người cụ thể"],
    ["Ngày", dmy(draft.date)],
    ["Tiền", paid ? `${method === "BANK" ? "Chuyển khoản" : "Tiền mặt"}, đã ${kind === "INCOME" ? "thu" : kind === "WORK_ADVANCE" ? "đưa" : "chi"}` : isDebt ? `Chưa trả · hạn ${dmy(due!)}` : "Chưa trả, ghi tiền sau"],
  ];
  if (group) facts.push(["Nhóm", group]);
  return { state: "ready", line, kind, draft, facts, learned };
}

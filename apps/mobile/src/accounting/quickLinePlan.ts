/**
 * "Ghi nhanh" on the phone (làm lại Kế toán, đợt 5): the web's rules, step for step (web: quickLineDraft.ts), with the same
 * parser (./quickLine, a copy of the web file that a test keeps identical). One typed line becomes the record the app saves
 * with its own quick-entry steps (create → record → one payment line, ids made on the phone). What the line does not say
 * becomes ONE question with one-tap answers; nothing about money is guessed; the server checks everything again.
 */
import { parseQuickLine, type LineContext, type LineDraft, type LineKind, type LineParty } from './quickLine';

/** The web form's groups ("Nhóm"); a line's words point to one, anything else stays empty as on the web. */
export const PURPOSE_GROUPS = ['Thu từ khách hàng', 'Kinh doanh / mua hàng', 'Vận hành / lương / tạm ứng', 'Cấp tiền cho kế toán', 'Nhà nước: VAT / bảo hiểm / đấu giá'];
export const GROUP_WORDS: { id: string; name: string; words: string[] }[] = [
  { id: 'g-buy', name: PURPOSE_GROUPS[1], words: ['mua hàng', 'vật tư', 'phế liệu', 'sắt', 'thép', 'nhôm', 'đồng', 'hàng hóa', 'nhập hàng'] },
  { id: 'g-run', name: PURPOSE_GROUPS[2], words: ['dầu', 'xăng', 'sửa', 'điện', 'nước', 'ăn', 'cơm', 'công tác', 'thuê', 'phí', 'văn phòng phẩm', 'lương', 'tạm ứng'] },
  { id: 'g-state', name: PURPOSE_GROUPS[4], words: ['vat', 'thuế', 'bảo hiểm', 'đấu giá'] },
];
export const KIND_CHOICES: { kind: LineKind; label: string }[] = [
  { kind: 'EXPENSE', label: 'Khoản chi' }, { kind: 'INCOME', label: 'Khoản thu' },
  { kind: 'PAYABLE', label: 'Công ty còn phải trả' }, { kind: 'RECEIVABLE', label: 'Khách còn phải trả' },
  { kind: 'WORK_ADVANCE', label: 'Ứng tiền công việc' }, { kind: 'SALARY_ADVANCE', label: 'Ứng lương' },
];
/** Line kind → record kind. "Ứng lương" is not a record: it has its own screen. */
const ENTRY_KIND = { EXPENSE: 'EXPENSE', INCOME: 'INCOME', PAYABLE: 'PAYABLE', RECEIVABLE: 'RECEIVABLE', WORK_ADVANCE: 'ADVANCE' } as const;
/** Kinds the server records without a partner (petrol at a pump, a bank fee); the others need one. */
const WITHOUT_PARTY = ['INCOME', 'EXPENSE'];

export type Answers = {
  kind?: LineKind;
  method?: 'CASH' | 'BANK';
  /** "later" = the money has not moved yet (only offered when a bank transfer cannot be recorded). */
  paid?: 'later';
  accountId?: string;
  dueDate?: string;
  party?: LineParty;
  person?: { id: string; name: string };
};
export type Choice = { label: string; answer: Answers };
export type Question = { key: 'kind' | 'text' | 'party' | 'person' | 'method' | 'account' | 'due' | 'wait'; text: string; choices: Choice[] };
export type BankAccount = { id: string; name: string };
/** The company's bank accounts as the app knows them; null while they load. */
export type Bank = { state: 'none' } | { state: 'one'; account: BankAccount } | { state: 'many'; accounts: BankAccount[] } | null;

/** What the app saves: one record, and one payment line when the money already moved. */
export interface QuickRecord {
  kind: (typeof ENTRY_KIND)[keyof typeof ENTRY_KIND];
  title: string;
  party: string;
  partyId: string;
  noParty: boolean;
  category: string;
  /** digits only */
  amount: string;
  date: string;
  dueDate: string;
  note: string;
  paid: boolean;
  method: 'CASH' | 'BANK' | '';
  accountId: string;
}

export type QuickPlan =
  | { state: 'empty' }
  | { state: 'ask'; line: LineDraft; kind: LineKind | null; question: Question }
  | { state: 'salary-advance'; line: LineDraft; person: { id: string; name: string } | null; amount: string | null }
  | { state: 'ready'; line: LineDraft; kind: LineKind; record: QuickRecord; facts: [string, string][]; learned: string[] };

const addDays = (iso: string, n: number) => { const t = new Date(`${iso}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const endOfMonth = (iso: string) => { const t = new Date(`${iso.slice(0, 7)}-01T00:00:00Z`); t.setUTCMonth(t.getUTCMonth() + 1); t.setUTCDate(0); return t.toISOString().slice(0, 10); };
const dmy = (iso: string) => iso.split('-').reverse().join('/');

/** The parser's context from what the app loads: partners (with last time's method and group), employees, the groups. */
export function lineContext(parties: LineParty[], people: { id: string; name: string }[], today?: string): LineContext {
  return { today, parties, people, categories: GROUP_WORDS };
}

/** What to do with a typed line: nothing, one question, the salary-advance screen, or a record ready to save. */
export function planQuickLine(text: string, ctx: LineContext, answers: Answers, bank: Bank, today: string): QuickPlan {
  if (!text.trim()) return { state: 'empty' };
  const line = parseQuickLine(text, { ...ctx, today, kind: answers.kind });
  const kind = line.kind;
  const ask = (question: Question): QuickPlan => ({ state: 'ask', line, kind, question });

  // the parser's own doubts come first and are fixed in the text (an amount is never picked from buttons)
  const textual = line.missing.filter((m) => !/chi, thu, nợ hay ứng|Tiền mặt hay chuyển khoản|Ứng cho ai/.test(m));
  if (textual.length) return ask({ key: 'text', text: textual[0], choices: [] });
  if (!kind) return ask({ key: 'kind', text: 'Đây là khoản gì?', choices: KIND_CHOICES.map((c) => ({ label: c.label, answer: { kind: c.kind } })) });
  if (!line.amount) return ask({ key: 'text', text: 'Số tiền bao nhiêu? Gõ thêm vào câu, ví dụ 350k hoặc 1tr2.', choices: [] });

  const isAdvance = kind === 'WORK_ADVANCE' || kind === 'SALARY_ADVANCE';
  const person = line.person ?? answers.person ?? null;
  if (kind === 'SALARY_ADVANCE') return { state: 'salary-advance', line, person, amount: line.amount };
  if (isAdvance && !person)
    return ask({ key: 'person', text: 'Ứng cho ai?', choices: (ctx.people ?? []).slice(0, 8).map((p) => ({ label: p.name, answer: { person: p } })) });

  const isDebt = kind === 'PAYABLE' || kind === 'RECEIVABLE';
  const party = line.party ?? answers.party ?? null;
  // the name in the line fits two partners equally: one tap says which, nothing is picked for the person
  if (!isAdvance && !party && line.partyChoices.length > 1)
    return ask({ key: 'party', text: 'Có nhiều đối tượng trùng tên này. Chọn đúng người:', choices: line.partyChoices.map((p) => ({ label: p.name, answer: { party: p } })) });
  if (isDebt && !party)
    return ask({ key: 'party', text: kind === 'PAYABLE' ? 'Công ty nợ ai?' : 'Ai còn nợ công ty?', choices: (ctx.parties ?? []).slice(0, 8).map((p) => ({ label: p.name, answer: { party: p } })) });
  const due = line.dueDate ?? answers.dueDate ?? null;
  if (isDebt && !due)
    return ask({ key: 'due', text: 'Hạn trả ngày nào?', choices: [7, 15, 30].map((n) => ({ label: `${n} ngày (${dmy(addDays(today, n))})`, answer: { dueDate: addDays(today, n) } }))
      .concat([{ label: `Cuối tháng (${dmy(endOfMonth(today))})`, answer: { dueDate: endOfMonth(today) } }]) });

  // money already moved: how, and through which company account
  const paid = line.paid && answers.paid !== 'later';
  // đợt 4: a partner paid the same way every time is not asked again (what the line or a tap says still wins)
  const learned: string[] = [];
  const usual = !isAdvance && party?.lastMethod ? party.lastMethod : null;
  const method = paid ? line.method ?? answers.method ?? usual ?? null : null;
  if (paid && !line.method && !answers.method && usual) learned.push(`${usual === 'BANK' ? 'chuyển khoản' : 'tiền mặt'} như lần trước với ${party!.name}`);
  if (paid && !method)
    return ask({ key: 'method', text: kind === 'INCOME' ? 'Tiền về bằng gì?' : 'Tiền đi bằng gì?', choices: [{ label: 'Tiền mặt', answer: { method: 'CASH' } }, { label: 'Chuyển khoản', answer: { method: 'BANK' } }] });
  let accountId = '';
  if (paid && method === 'BANK') {
    if (bank === null) return ask({ key: 'wait', text: 'Đang tải tài khoản ngân hàng…', choices: [] });
    if (bank.state === 'none')
      return ask({ key: 'method', text: 'Công ty chưa có tài khoản ngân hàng trong hệ thống. Ghi bằng tiền mặt, hoặc ghi chưa trả rồi ghi tiền sau?', choices: [{ label: 'Tiền mặt', answer: { method: 'CASH' } }, { label: 'Chưa trả, ghi sau', answer: { paid: 'later' } }] });
    if (bank.state === 'one') accountId = bank.account.id;
    else if (answers.accountId && bank.accounts.some((o) => o.id === answers.accountId)) accountId = answers.accountId;
    else return ask({ key: 'account', text: 'Tiền qua tài khoản nào?', choices: bank.accounts.map((o) => ({ label: o.name, answer: { accountId: o.id } })) });
  }

  const recordKind = ENTRY_KIND[kind as keyof typeof ENTRY_KIND];
  const title = line.title || (party ? party.name : person ? `Ứng cho ${person.name}` : '');
  if (!title) return ask({ key: 'text', text: 'Nội dung là gì? Gõ thêm vào câu.', choices: [] });
  const lastGroup = !isAdvance && !line.category && party?.lastCategory ? party.lastCategory : null;
  if (lastGroup) learned.push(`nhóm “${lastGroup}” như lần trước`);
  const group = line.category?.name ?? lastGroup ?? (kind === 'INCOME' || kind === 'RECEIVABLE' ? PURPOSE_GROUPS[0] : isAdvance ? PURPOSE_GROUPS[2] : '');
  const record: QuickRecord = {
    kind: recordKind,
    title: title.slice(0, 200),
    party: isAdvance ? person!.name : party?.name ?? '',
    partyId: !isAdvance && party ? party.id : '',
    // a chi/thu nobody in particular (bank fee, petrol at a pump) is recorded as such, never with an empty name
    noParty: !isAdvance && !party,
    category: group,
    amount: line.amount,
    date: line.date,
    dueDate: isDebt ? due! : '',
    note: `Ghi nhanh: ${text.trim()}`.slice(0, 2000),
    paid,
    method: paid ? method! : '',
    accountId,
  };
  // the web form's own checks, for what a line can carry
  if (!/^[1-9]\d{0,11}$/.test(record.amount)) return ask({ key: 'text', text: 'Nhập số tiền lớn hơn 0.', choices: [] });
  if (!record.noParty && !record.partyId && !record.party.trim() && !WITHOUT_PARTY.includes(record.kind)) return ask({ key: 'text', text: 'Chọn người nhận hoặc trả tiền.', choices: [] });
  if (isDebt && record.dueDate < record.date) return ask({ key: 'text', text: 'Hạn không được trước ngày ghi.', choices: [] });
  if (paid && record.date > today) return ask({ key: 'text', text: 'Tiền đã đi/về thì ngày không được sau hôm nay.', choices: [] });

  const facts: [string, string][] = [
    ['Nội dung', record.title],
    [isAdvance ? 'Người nhận ứng' : 'Người nhận / trả', isAdvance ? person!.name : party?.name ?? 'Không có người cụ thể'],
    ['Ngày', dmy(record.date)],
    ['Tiền', paid ? `${method === 'BANK' ? 'Chuyển khoản' : 'Tiền mặt'}, đã ${kind === 'INCOME' ? 'thu' : kind === 'WORK_ADVANCE' ? 'đưa' : 'chi'}` : isDebt ? `Chưa trả · hạn ${dmy(due!)}` : 'Chưa trả, ghi tiền sau'],
  ];
  if (group) facts.push(['Nhóm', group]);
  return { state: 'ready', line, kind, record, facts, learned };
}

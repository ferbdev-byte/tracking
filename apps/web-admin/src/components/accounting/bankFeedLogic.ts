/**
 * "Biến động ACB" (07/11/2026) — pure rules for the keeper's feed: which group a line sits in, the words on the buttons, what one
 * press sends, and what the screen says afterwards. No fetching. The server (GET /accounting/bank/feed, POST /bank/:id/confirm)
 * checks everything again; these helpers only make sure the page asks once, sends the same record id on every retry and never
 * claims more than the server answered.
 */
import { money } from "./types";
import { funderLabel, FUNDER_NEUTRAL, type Funder } from "./funderName";

export type FeedState = "WAITING" | "MACHINE" | "DONE";
export type FeedParty = { id: string; name: string };
export type FeedSuggestion = { classification: string | null; category: string | null; party: FeedParty | null; pattern: string | null };
export type FeedLine = {
  id: string; accountId: string; date: string; occurredAt: string | null; direction: "IN" | "OUT"; amount: string;
  description: string | null; reference: string | null; classification: string; classifiedByRuleId: string | null; movementId: string | null;
  entryId: string | null; entryTitle: string | null; entryCategory: string | null; entryParty: string | null; entryKind: string | null;
  missingPaper: boolean; state: FeedState; suggestion: FeedSuggestion | null;
};
export type FeedAccount = {
  id: string; name: string; bankName: string | null; accountLast4: string | null; keeperUserId: string | null; keeperName: string | null;
  connectionStatus: string | null; lastSyncAt: string | null; lastSyncStatus: string | null; connectionError: boolean;
};
export type FeedCounts = { waiting: number; machine: number; done: number; missingPaper: number };
export type Feed = { accounts: FeedAccount[]; lines: FeedLine[]; counts: FeedCounts };
export type ConfirmResult = { lineId: string; classification: string; entryId: string | null; ruleId: string | null; replay: boolean; depositId?: string | null };

/** The words on the screen for each purpose (the codes are the server's). */
export const PURPOSE_WORDS: Record<string, string> = {
  PURCHASE: "Mua hàng",
  EXPENSE: "Chi phí",
  ADVANCE: "Ứng tiền",
  REVENUE: "Tiền thu",
  FUNDING: "Tiền nạp",
  INTERNAL_TRANSFER: "Chuyển giữa tài khoản",
  ADVANCE_RETURN: "Hoàn ứng",
  CASH_DEPOSIT: "Nộp tiền mặt",
  CASH_WITHDRAWAL: "Rút tiền mặt",
};
/**
 * "Nộp tiền mặt" / "Rút tiền mặt" (09/11/2026) are choices of the screen, not labels of the server: the line is sent as an internal
 * transfer with cashDeposit / cashWithdrawal, and the server matches it to the deposit or withdrawal already recorded (or records
 * it from the line). Never income, never expense.
 */
export const CASH_DEPOSIT = "CASH_DEPOSIT";
export const CASH_WITHDRAWAL = "CASH_WITHDRAWAL";
/** "Tiền nạp" names who gives the money (the configured funder, or the neutral "Người nạp tiền"); never a nickname. */
export const purposeLabel = (code: string, funder?: Funder | null) =>
  code === "FUNDING" ? `Tiền nạp (${funder ? funderLabel(funder) : FUNDER_NEUTRAL})` : PURPOSE_WORDS[code] ?? code;

/**
 * The purposes offered for a line, by the direction of the money (the server refuses a label that does not fit it).
 * Personal money is not offered: only the SUPER_ADMIN labels a line as personal, on the statement screen.
 */
export const purposesFor = (direction: "IN" | "OUT", scrap = true) =>
  direction === "OUT" ? [...(scrap ? ["PURCHASE"] : []), "EXPENSE", CASH_WITHDRAWAL, "ADVANCE", "INTERNAL_TRANSFER"] : ["REVENUE", CASH_DEPOSIT, "FUNDING", "ADVANCE_RETURN", "INTERNAL_TRANSFER"]; // B242: no "Mua hàng" with the scrap trade off
/** Purposes that become a record (thu, chi, mua hàng, ứng tiền) and so may name a party; the others are only labelled. */
export const makesRecord = (code: string | null | undefined) => !!code && ["REVENUE", "EXPENSE", "PURCHASE", "ADVANCE"].includes(code);
/** Records that can carry an invoice (an expense or a purchase). Always optional. */
export const takesPaper = (code: string | null | undefined) => code === "EXPENSE" || code === "PURCHASE";
export const partyLabel = (code: string | null, direction: "IN" | "OUT") =>
  code === "ADVANCE" ? "Người nhận tiền ứng (bắt buộc)" : direction === "IN" ? "Người trả tiền" : "Người nhận tiền";

/** IN in green with "+", OUT with "−" (the colour is the screen's; the sign is always in the text). */
export const signedAmount = (direction: "IN" | "OUT", amount: string) => `${direction === "IN" ? "+" : "−"}${money(amount)}`;

export type AccountFeed = { account: FeedAccount; waiting: FeedLine[]; machine: FeedLine[]; done: FeedLine[] };
/** One block per account, each with its three groups, in the server's order (newest first). */
export function groupFeed(feed: Feed): AccountFeed[] {
  return feed.accounts.map((account) => {
    const mine = feed.lines.filter((l) => l.accountId === account.id);
    return { account, waiting: mine.filter((l) => l.state === "WAITING"), machine: mine.filter((l) => l.state === "MACHINE"), done: mine.filter((l) => l.state === "DONE") };
  });
}

/** Vietnam time (UTC+7, no daylight saving) as "YYYY-MM-DDTHH:mm", the same shift `today()` uses. */
const vn = (d: Date | string) => new Date(new Date(d).getTime() + 25200000).toISOString().slice(0, 16);
/** "HH:mm" for today, "HH:mm dd/MM" for an older moment (Vietnam time). */
export function clock(iso: string, now = new Date()): string {
  const at = vn(iso);
  const hm = at.slice(11, 16);
  return at.slice(0, 10) === vn(now).slice(0, 10) ? hm : `${hm} ${at.slice(8, 10)}/${at.slice(5, 7)}`;
}

/** The account header's connection line. "Đang nhận tự động" only for an ACTIVE connection; anything else says plainly it is not. */
export function connectionText(a: Pick<FeedAccount, "connectionStatus" | "lastSyncAt" | "lastSyncStatus" | "connectionError">, now = new Date()): { tone: "ok" | "warn" | "off"; text: string; automatic: boolean } {
  if (a.connectionStatus === "ACTIVE") {
    const failed = a.connectionError || String(a.lastSyncStatus ?? "").startsWith("FAILED");
    const when = a.lastSyncAt ? `cập nhật ${clock(a.lastSyncAt, now)}` : "chưa cập nhật lần nào";
    return { tone: failed ? "warn" : "ok", text: `Đang nhận tự động · ${when}${failed ? " · lần hỏi ngân hàng gần nhất bị lỗi" : ""}`, automatic: true };
  }
  if (a.connectionStatus === "PAUSED") return { tone: "warn", text: "Đã tạm dừng nhận tự động", automatic: false };
  if (a.connectionStatus === "PENDING_OWNER_GRANT") return { tone: "off", text: "Chưa nối tự động: kết nối đã tạo nhưng chưa kích hoạt", automatic: false };
  return { tone: "off", text: "Chưa nối tự động", automatic: false };
}

/** What the keeper picked for a line. */
export type LinePick = { classification: string | null; party: FeedParty | null; remember: boolean };
/**
 * Starts from what the machine suggests: the purpose (if it fits the direction), the party it found by name, and "remember" ticked
 * when there are words to remember. A line a rule already recognised ("Đổi" on Máy đã nhận) never offers a second rule: the same
 * words with another purpose are refused by the server until the old rule is switched off.
 */
export const offersRemember = (line: FeedLine) => line.state === "WAITING" && !!line.suggestion?.pattern;
export function defaultPick(line: FeedLine, scrap = true): LinePick {
  const s = line.suggestion;
  const fits = !!s?.classification && purposesFor(line.direction, scrap).includes(s.classification);
  return { classification: fits ? s!.classification : null, party: s?.party ?? null, remember: offersRemember(line) };
}

/** The ids one line's press uses: made once, kept for every retry (a double press or a lost answer never makes a second record or rule). */
export type LineIds = { entry: string; rule: string };
export function idsFor(book: Map<string, LineIds>, lineId: string, make: () => string = () => crypto.randomUUID()): LineIds {
  let ids = book.get(lineId);
  if (!ids) { ids = { entry: make(), rule: make() }; book.set(lineId, ids); }
  return ids;
}

export type ConfirmBody = { id: string; classification?: string; category?: string; partyId?: string; noParty?: boolean; remember?: { id: string; pattern: string }; cashDeposit?: boolean; cashWithdrawal?: boolean };
/** A line the machine recognised, confirmed as it is: only the record id (the server uses the rule's group and party). */
export const machineBody = (ids: LineIds): ConfirmBody => ({ id: ids.entry });
/** A line confirmed with the keeper's choice. */
export function confirmBody(line: FeedLine, pick: LinePick, ids: LineIds): ConfirmBody {
  const code = pick.classification ?? "";
  if (code === CASH_DEPOSIT) return { id: ids.entry, classification: "INTERNAL_TRANSFER", cashDeposit: true };
  if (code === CASH_WITHDRAWAL) return { id: ids.entry, classification: "INTERNAL_TRANSFER", cashWithdrawal: true };
  const body: ConfirmBody = { id: ids.entry, classification: code };
  const s = line.suggestion;
  if (s?.category && s.classification === code) body.category = s.category;
  if (makesRecord(code)) {
    if (pick.party) body.partyId = pick.party.id;
    else if (code !== "ADVANCE") body.noParty = true;
  }
  if (pick.remember && offersRemember(line)) body.remember = { id: ids.rule, pattern: s!.pattern! };
  return body;
}

/** What stops the press, in plain words ("" = it can be sent). */
export function pickProblem(line: FeedLine, pick: LinePick): string {
  if (!pick.classification) return "Chọn đây là khoản gì.";
  if (!purposesFor(line.direction).includes(pick.classification)) return "Loại này không hợp với chiều tiền của giao dịch.";
  if (pick.classification === "ADVANCE" && !pick.party) return "Chọn người nhận tiền ứng.";
  return "";
}

/** Machine lines one "Xác nhận tất cả" may send as they are (an advance the rule gave no recipient needs a person's choice first). */
export const bulkReady = (lines: FeedLine[]) => lines.filter((l) => l.state === "MACHINE" && !(l.suggestion?.classification === "ADVANCE" && !l.suggestion.party));

/** "Mua hàng · Bên A · Vật tư": what the machine recognised. */
export function machineText(line: FeedLine, funder?: Funder | null): string {
  const s = line.suggestion;
  const code = s?.classification ?? line.classification;
  const parts = [purposeLabel(code, funder)];
  if (s?.party) parts.push(s.party.name);
  if (s?.category && s.category !== PURPOSE_WORDS[code]) parts.push(s.category);
  return parts.join(" · ");
}
/** A settled line: its label, and the record's title and party when it has one. */
export function doneText(line: FeedLine, funder?: Funder | null): string {
  const parts = [purposeLabel(line.classification, funder)];
  if (line.entryTitle) parts.push(line.entryTitle);
  if (line.entryParty) parts.push(line.entryParty);
  return parts.join(" · ");
}

/**
 * Refusals the keeper may overrule with a reason (09/11/2026): the line has the same amount as a cash deposit or withdrawal not yet
 * matched (a customer can pay the same round sum), or the cash transfer looks recorded already. The reason goes to the server and
 * stays in the record history; nothing is overruled silently.
 */
export function overrideFor(code?: string | null): { ask: string; button: string; flags: (reason: string) => Record<string, unknown> } | null {
  if (code === "DEPOSIT_LIKELY") return { ask: "Nếu đây là tiền khách chuyển, không phải tiền mặt nộp vào, ghi lý do (ví dụ nội dung chuyển khoản ghi tên khách) rồi bấm:", button: "Đây là tiền khách, ghi tiền thu", flags: (reason) => ({ notCashTransfer: true, notCashTransferReason: reason }) };
  if (code === "WITHDRAWAL_LIKELY") return { ask: "Nếu đây là khoản chi thật, không phải rút tiền mặt, ghi lý do rồi bấm:", button: "Đây là khoản chi, ghi chi phí", flags: (reason) => ({ notCashTransfer: true, notCashTransferReason: reason }) };
  if (code === "POSSIBLE_DUPLICATE") return { ask: "Nếu đây là một lần khác (không phải lần đã ghi), ghi lý do rồi bấm:", button: "Đây là lần khác, vẫn ghi", flags: (reason) => ({ confirmDuplicate: true, duplicateReason: reason }) };
  return null;
}

/** The server's refusals, in plain Vietnamese. */
export function feedErrorText(code?: string | null, message?: string | null): string {
  switch (code) {
    case "KEEPER_ONLY": return "Bạn không giữ tài khoản này nên không xác nhận được giao dịch của nó. Chủ công ty giao tài khoản ở Thiết lập.";
    case "ALREADY_RECONCILED": return "Giao dịch này vừa được xác nhận (có thể ở máy khác). Đã tải lại danh sách; không ghi thêm.";
    case "PARTY_REQUIRED": return "Chọn người nhận tiền ứng.";
    case "LABEL_REQUIRED": return "Chọn đây là khoản gì.";
    case "PERSONAL_OWNER_ONLY": return "Khoản riêng do chủ công ty xử lý ở màn sao kê.";
    case "RULE_EXISTS":
    case "RULE_PATTERN":
    case "RULE_ACCOUNT_NAME_ONLY":
      return `${message ?? "Chưa lưu được cách tự nhận."} Hoặc bỏ dấu “Lần sau tự nhận khoản giống thế này” rồi bấm Xác nhận lại.`;
    default: return message || "Chưa xác nhận được. Tải lại để kiểm tra rồi thử lại.";
  }
}

/** Said only after the server answered. A record from a bank line is recorded AND matched to that line in one go. */
export function confirmedText(line: FeedLine, r: ConfirmResult, funder?: Funder | null): string {
  if (r.replay) return "Giao dịch này đã được xác nhận trước đó. Không ghi thêm.";
  if (r.depositId)
    return line.direction === "IN"
      ? `Đã ghi là tiền mặt nộp vào tài khoản ${signedAmount(line.direction, line.amount)}: đã khớp với lần nộp tiền mặt, không tính là doanh thu.`
      : `Đã ghi là rút tiền mặt từ tài khoản ${signedAmount(line.direction, line.amount)}: đã khớp với lần rút, không tính là chi phí (chi phí ghi khi tiêu tiền mặt).`;
  const label = purposeLabel(r.classification, funder);
  const base = r.entryId
    ? `Đã ghi ${label} ${signedAmount(line.direction, line.amount)}: đã có hồ sơ và đã khớp với giao dịch ngân hàng.`
    : `Đã ghi nhận là ${label}. Khoản này không cần hồ sơ thu chi.`;
  return `${base}${r.ruleId ? " Lần sau máy tự nhận khoản giống thế này." : ""}`;
}
/** The summary after "Xác nhận tất cả". */
export function allConfirmedText(ok: number, total: number, problems: string[]): string {
  const head = ok === total ? `Đã xác nhận ${ok} giao dịch máy đã nhận.` : `Đã xác nhận ${ok}/${total} giao dịch.`;
  return problems.length ? `${head} Chưa được ${problems.length}: ${problems[0]}` : head;
}

/**
 * Pure rules for the redesigned accounting screens (accounting UX redesign, 2026-11-05). No fetching here.
 *
 * - The state words of one record, one per dimension. The dimensions are never merged: "đã ghi nhận" is not "đã chi",
 *   "đã chi" is not "đã đối chiếu", and a record's own check is not the bank statement match ("đối soát sao kê").
 * - The figures of "Hôm nay": only numbers the API returns; a figure that cannot be computed says why, never a guess.
 */
import { money, isIncoming, type Entry, type Summary } from "./types";
import type { Metrics } from "./moneyLogic";
import { basisOf } from "./moneyLogic";
import { payVerb } from "./recordPlan";

export type Tone = "ok" | "wait" | "neutral" | "bad";
export type StateWord = { label: string; tone: Tone; help: string };
type EntryFacts = Pick<Entry, "status" | "kind" | "createdBy" | "approvedBy" | "paid" | "remaining" | "amount" | "advanceBalance" | "reconciledVersion" | "version" | "pendingAdjustments">;

/** "Chi" or "thu", as the money of this kind of record moves. */
export const verbOf = (kind: string) => (isIncoming(kind) ? "thu" : "chi");

/**
 * Dimension 1 — the record itself.
 * An APPROVED record whose approver is its maker was recorded directly by the accountant ("Ghi nhận", no separate approver):
 * the database only lets the maker approve through that path, so approvedBy === createdBy means exactly "đã ghi nhận".
 */
export function recordState(e: Pick<EntryFacts, "status" | "createdBy" | "approvedBy">): StateWord {
  switch (e.status) {
    case "DRAFT": return { label: "Bản nháp", tone: "wait", help: "Chưa ghi nhận: còn sửa được, chưa tính vào sổ." };
    case "SUBMITTED": return { label: "Chờ duyệt", tone: "wait", help: "Đã gửi, đang chờ người khác duyệt." };
    case "REJECTED": return { label: "Bị trả lại", tone: "bad", help: "Người duyệt trả lại: xem lý do ở Lịch sử, sửa rồi gửi lại." };
    case "CANCELLED": return { label: "Đã hủy", tone: "neutral", help: "Giữ để tra cứu, không ghi thêm tiền." };
    case "APPROVED":
      return e.approvedBy && e.approvedBy === e.createdBy
        ? { label: "Đã ghi nhận", tone: "ok", help: "Kế toán đã ghi nhận vào sổ, không cần người duyệt riêng." }
        : { label: "Đã duyệt", tone: "ok", help: "Người khác đã duyệt, được phép thu/chi." };
    default: return { label: e.status, tone: "neutral", help: "" };
  }
}

/** Dimension 2 — the money: has it actually been paid / received (recorded by a person after it happened outside the system)? */
export function moneyState(e: Pick<EntryFacts, "status" | "kind" | "paid" | "remaining">): StateWord {
  const v = payVerb(e.kind);
  if (e.status !== "APPROVED") return { label: `Chưa đến bước ${v} tiền`, tone: "neutral", help: "Tiền chỉ được ghi sau khi hồ sơ đã ghi nhận hoặc đã duyệt." };
  if (BigInt(e.remaining || "0") === BigInt(0)) return { label: e.kind === "ADVANCE" ? "Đã đưa đủ tiền ứng" : `Đã ${v} đủ`, tone: "ok", help: "Đã ghi đủ số tiền thực tế. Hệ thống không chuyển tiền ngân hàng." };
  if (BigInt(e.paid || "0") > BigInt(0)) return { label: `Đã ${v} một phần`, tone: "wait", help: "Còn một phần chưa ghi." };
  return { label: e.kind === "ADVANCE" ? "Chưa đưa tiền ứng" : `Chưa ${v}`, tone: "wait", help: `Ghi khi tiền đã thực sự ${v}.` };
}

/** Dimension 3 — the record's own check ("đối chiếu hồ sơ"), not the bank statement match. */
export function checkState(e: Pick<EntryFacts, "status" | "reconciledVersion" | "version">): StateWord {
  if (e.reconciledVersion !== null && e.reconciledVersion === e.version) return { label: "Đã đối chiếu", tone: "ok", help: "Đã đối chiếu số còn lại của phiên bản này." };
  if (e.status === "APPROVED") return { label: "Chưa đối chiếu", tone: "neutral", help: "Không bắt buộc: chỉ đối chiếu khi cần kiểm tra lại số còn lại." };
  return { label: "Chưa áp dụng", tone: "neutral", help: "Đối chiếu sau khi ghi nhận." };
}

/** For an advance: what is still to be accounted for (spent with receipts, or paid back). */
export function advanceState(e: Pick<EntryFacts, "kind" | "status" | "paid" | "advanceBalance">): StateWord | null {
  if (e.kind !== "ADVANCE" || e.status !== "APPROVED" || BigInt(e.paid || "0") === BigInt(0)) return null;
  return BigInt(e.advanceBalance || "0") > BigInt(0)
    ? { label: `Còn ${money(e.advanceBalance)} chưa quyết toán`, tone: "wait", help: "Người nhận nộp chứng từ chi tiêu hoặc trả lại tiền thừa." }
    : { label: "Đã quyết toán xong", tone: "ok", help: "Toàn bộ tiền ứng đã có chứng từ hoặc đã hoàn lại." };
}

/** The single next thing to do on a record, as a short button text for a list row (opening the record does the rest). */
export function rowAction(e: EntryFacts, actor: string): string {
  const mine = e.createdBy === actor;
  if (["DRAFT", "REJECTED"].includes(e.status)) return mine ? (e.status === "REJECTED" ? "Sửa & gửi lại" : "Tiếp tục") : "Xem";
  if (e.status === "SUBMITTED") return mine ? "Xem" : "Xem & duyệt";
  if (e.status !== "APPROVED") return "Xem";
  if (e.pendingAdjustments > 0) return "Xem điều chỉnh";
  if (BigInt(e.remaining || "0") > BigInt(0)) return e.kind === "ADVANCE" ? "Ghi đã đưa tiền" : `Ghi đã ${payVerb(e.kind)}`;
  if (e.kind === "ADVANCE" && BigInt(e.advanceBalance || "0") > BigInt(0)) return "Quyết toán";
  return "Xem";
}

// ── "Hôm nay": figures ────────────────────────────────────────────────────────────────────────────────────────────────

export type Figure = { key: string; label: string; value: string | null; note: string; href?: string; accent?: boolean; warn?: boolean };

const cashTotal = (s: Summary, dir: "IN" | "OUT") => s.cash.filter((r) => r.direction === dir).reduce((n, r) => n + BigInt(r.amount), BigInt(0));

/** How far the bank balance is verified, in words (book balance and verified bank balance are never shown as the same thing). */
export function bankVerification(m: Metrics): string {
  const basis = basisOf(m);
  if (basis === "BANK_CONNECTION") return "Số dư ngân hàng đã xác minh trực tiếp từ ngân hàng.";
  if (basis === "STATEMENT_FILE") return "Số dư ngân hàng theo file sao kê đã nhập, chưa xác minh trực tiếp với ngân hàng.";
  return "Chưa xác minh số dư ngân hàng.";
}

/**
 * Company money (needs a configured company bank account): funded, spent, left by the books, not yet reconciled.
 * Returns null when no company account exists: the screen then says "Chưa thiết lập tài khoản ngân hàng." instead of numbers.
 */
export function companyMoney(m: Metrics | null, fundedLabel: string): Figure[] | null {
  if (!m || !m.hasCompanyAccount) return null;
  const why = (b?: { message: string }[]) => (b?.length ? b.map((x) => x.message).join(" ") : "Chưa đủ dữ liệu để tính.");
  const open = m.transactionCheck?.open ?? null;
  return [
    { key: "funded", label: fundedLabel, value: money(m.s1.amount), note: m.s1.pending.count ? `${m.s1.pending.count} khoản đang chờ xác nhận, chưa cộng` : "Không tính là doanh thu", href: "/accounting/cashflow" },
    { key: "spent", label: "Tiền đã chi", value: m.s2.amount === null ? null : money(m.s2.amount), note: m.s2.amount === null ? why(m.s2.blockers) : "Tiền thật đã ra theo sao kê", href: "/accounting/cashflow" },
    { key: "left", label: "Tiền công ty còn lại (theo sổ)", value: m.s4.amount === null ? null : money(m.s4.amount), note: m.s4.amount === null ? why(m.s4.blockers) : bankVerification(m), href: "/accounting/cashflow", accent: true },
    { key: "open", label: "Chưa đối soát", value: open === null ? null : `${open} việc`, note: open ? "Dòng sao kê chưa phân loại hoặc chưa ghép hồ sơ" : open === 0 ? "Mọi giao dịch đã ghép hồ sơ" : "Chưa có số liệu đối soát", href: "/accounting/worklist", warn: !!open },
  ];
}

/** Figures from the books (work without any bank account): open advances, and the warnings to look at. */
export function bookFigures(s: Summary | null, m: Metrics | null): Figure[] {
  if (!s) return [];
  const anomalies = m?.anomalies?.length ?? 0;
  const warnings = anomalies + s.open.overdue;
  return [
    { key: "advance", label: "Tạm ứng chưa quyết toán", value: money(s.open.advanceBalance), note: "Tiền đã đưa, chưa có chứng từ hoặc chưa trả lại" },
    {
      key: "warn",
      label: "Cảnh báo cần xem",
      value: `${warnings}`,
      note: warnings ? [anomalies ? `${anomalies} cảnh báo sao kê` : "", s.open.overdue ? `${s.open.overdue} công nợ quá hạn` : ""].filter(Boolean).join(" · ") : "Không có cảnh báo",
      warn: warnings > 0,
    },
  ];
}

/** This month's money from the books (Thu & Chi screen). */
export const monthCash = (s: Summary) => ({ in: cashTotal(s, "IN"), out: cashTotal(s, "OUT") });

/** First-time help for "Hôm nay", adapted to whether a company bank account exists (production may have none) and to the role. */
export function firstSteps(hasBank: boolean | null, owner = true): string[] {
  if (!owner)
    return ["Ghi các khoản thu, chi, tạm ứng bằng nút ở mục “Bắt đầu một việc”.", "Làm danh sách “Việc cần xử lý” từ trên xuống.", "Chụp hoặc tải chứng từ lên từng hồ sơ. Sao kê và đối soát ngân hàng do SUPER_ADMIN làm."];
  return hasBank
    ? ["Ghi các khoản thu, chi, tạm ứng bằng nút ở mục “Bắt đầu một việc”.", "Làm danh sách “Việc cần xử lý” từ trên xuống.", "Mỗi ngày nhập sao kê ngân hàng rồi phân loại, ghép từng dòng."]
    : ["Ghi các khoản thu, chi, tạm ứng bằng nút ở mục “Bắt đầu một việc”.", "Làm danh sách “Việc cần xử lý” từ trên xuống.", "Phần sao kê và đối soát chưa dùng được cho đến khi chủ thiết lập tài khoản ngân hàng."];
}

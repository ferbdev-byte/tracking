/**
 * Minh bạch thu chi (DAC-TA-WEB-CAP-CAO.md, bước 4): the words of the three checks and the counts; tested in
 * tests/transparency.test.ts. The server decides each check; the page only says it.
 */
export type Issue = "NO_DOCUMENT" | "NO_INVOICE" | "BANK_UNMATCHED" | "NOT_PAID";
export type Row = {
  id: string; kind: string; title: string; party: string; amount: string; date: string; contractCode: string | null;
  document: "ATTACHED" | "REASON" | "NOT_REQUIRED" | "MISSING"; invoice: boolean; bank: "MATCHED" | "UNMATCHED" | "CASH" | "NOT_PAID"; issues: Issue[];
};
export type Summary = {
  month: string; records: number; inTotal: string; outTotal: string; withDocument: number; withInvoice: number;
  bankRecords: number; bankMatched: number; issues: Record<Issue, number>;
};
type Tone = "ok" | "warn" | "mute";
export const DOCUMENT: Record<Row["document"], { label: string; tone: Tone }> = {
  ATTACHED: { label: "Có chứng từ", tone: "ok" },
  REASON: { label: "Thiếu, đã ghi lý do", tone: "warn" },
  NOT_REQUIRED: { label: "Không bắt buộc", tone: "mute" },
  MISSING: { label: "Thiếu chứng từ", tone: "warn" },
};
export const BANK: Record<Row["bank"], { label: string; tone: Tone }> = {
  MATCHED: { label: "Đã khớp sao kê", tone: "ok" },
  UNMATCHED: { label: "Chuyển khoản chưa khớp sao kê", tone: "warn" },
  CASH: { label: "Tiền mặt", tone: "mute" },
  NOT_PAID: { label: "Chưa ghi tiền", tone: "warn" },
};
export const invoiceWord = (has: boolean) => (has ? { label: "Có hóa đơn", tone: "ok" as Tone } : { label: "Chưa có hóa đơn", tone: "mute" as Tone });
export const ISSUE_LABELS: Record<Issue, string> = {
  NO_DOCUMENT: "Thiếu chứng từ",
  NO_INVOICE: "Chưa có hóa đơn",
  BANK_UNMATCHED: "Chuyển khoản chưa khớp sao kê",
  NOT_PAID: "Chưa ghi tiền",
};
/** "2 / 4" and a whole percent; nothing to count reads "—". */
export const share = (part: number, whole: number) => (whole ? `${part} / ${whole} (${Math.round((part / whole) * 100)}%)` : "—");
/** The query string of GET /accounting/transparency. */
export function transparencyQuery(f: { month: string; contractId: string; issue: string }) {
  const p = new URLSearchParams({ month: f.month });
  if (f.contractId) p.set("contractId", f.contractId);
  if (f.issue) p.set("issue", f.issue);
  return `?${p.toString()}`;
}

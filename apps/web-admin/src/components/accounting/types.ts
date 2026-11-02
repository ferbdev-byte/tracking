export type Module = "overview" | "cash" | "advances" | "debts" | "payroll";
export interface Entry {
  id: string;
  kind: string;
  title: string;
  party: string;
  category: string;
  workplace: string;
  amount: string;
  date: string;
  dueDate: string | null;
  status: string;
  note: string;
  missingDocumentReason: string;
  createdBy: string;
  creatorName: string;
  approvedBy: string | null;
  version: number;
  reconciledVersion: number | null;
  paid: string;
  returned: string;
  expensed: string;
  remaining: string;
  advanceBalance: string;
  documents: number;
  pendingAdjustments: number;
  payrollSlipId: string | null;
}
export interface Detail {
  historyHasMore: boolean;
  entry: Entry;
  movements: {
    id: string;
    kind: string;
    direction: string;
    amount: string;
    method: string;
    reference: string;
    date: string;
    note: string;
    reversed: boolean;
    actorName: string;
  }[];
  settlements: {
    id: string;
    kind: string;
    amount: string;
    date: string;
    note: string;
    status: string;
  }[];
  documents: { id: string; name: string; mime: string }[];
  history: {
    id: string;
    action: string;
    detail: Record<string, unknown>;
    createdAt: string;
    actorName: string;
  }[];
  adjustments: {
    id: string;
    targetType: string;
    targetId: string;
    reason: string;
    status: string;
    requestedBy: string;
    requesterName: string;
    decisionNote: string | null;
  }[];
}
export interface Summary {
  cash: { direction: string; method: string; amount: string }[];
  open: {
    review: number;
    adjustments: number;
    payment: number;
    advanceBalance: string;
    overdue: number;
    receivable: string;
    payable: string;
  };
}
export interface CashbookRow {
  id: string;
  entryId: string;
  kind: string;
  direction: string;
  amount: string;
  reference: string;
  date: string;
  note: string;
  title: string;
  party: string;
  category: string;
  actorName: string;
  reversed: boolean;
  bankBalanceAfter: string | null;
  balanceAfter: string | null;
  isMatched: boolean | null;
  mismatchAmount: string | null;
}
export interface Cashbook {
  settings: {
    account: string;
    openingBalance: string;
    openingDate: string;
    updatedByName: string;
    updatedAt: string;
  } | null;
  rows: CashbookRow[];
  summary: {
    openingBalance: string;
    closingBalance: string;
    totalIn: string;
    totalOut: string;
    mismatchCount: number;
    missingBankCount: number;
    lastBank: { date: string; bank: string; system: string; diff: string } | null;
    totalsByCategory: { category: string; direction: string; total: string }[];
  } | null;
}
/** Tuần hiện tại theo giờ Việt Nam, thứ 2 → chủ nhật. */
export function currentWeek() {
  const now = new Date(Date.now() + 25200000),
    offset = (now.getUTCDay() + 6) % 7;
  const monday = new Date(now.getTime() - offset * 86400000);
  return {
    from: monday.toISOString().slice(0, 10),
    to: new Date(monday.getTime() + 6 * 86400000).toISOString().slice(0, 10),
  };
}
export interface Source {
  id: string;
  amount: string;
  party: string;
  employeeCode: string;
  name: string;
  entryId: string | null;
}
export const modules: {
  id: Module;
  label: string;
  description: string;
  steps: string[];
}[] = [
  {
    id: "overview",
    label: "Tổng quan",
    description: "Việc cần xử lý, dòng tiền và nghĩa vụ còn mở.",
    steps: [],
  },
  {
    id: "cash",
    label: "Thu & Chi",
    description:
      "Mỗi khoản tiền có hồ sơ, người duyệt, chứng từ và từng lần thu/chi.",
    steps: [
      "Lập hồ sơ",
      "Kiểm tra & gửi",
      "Người khác duyệt",
      "Ghi thu / chi",
      "Đối chiếu",
    ],
  },
  {
    id: "advances",
    label: "Tạm ứng",
    description:
      "Tách số đề nghị, số đã chi, chi phí đã quyết toán và tiền đã hoàn.",
    steps: [
      "Đề nghị ứng",
      "Kiểm tra & gửi",
      "Duyệt số tiền",
      "Chi thực tế",
      "Quyết toán / hoàn",
    ],
  },
  {
    id: "debts",
    label: "Công nợ",
    description:
      "Theo dõi phải thu / phải trả, ngày đến hạn và thanh toán từng phần.",
    steps: [
      "Lập khoản nợ",
      "Chứng từ & hạn",
      "Duyệt",
      "Thanh toán từng lần",
      "Đối chiếu / tất toán",
    ],
  },
  {
    id: "payroll",
    label: "Lương",
    description:
      "Nhập công và phát phiếu tại Công & Lương; theo dõi thanh toán tại đây.",
    steps: [
      "Nhập Excel công",
      "Kiểm tra & phát phiếu",
      "Duyệt thanh toán",
      "Chuyển tiền thủ công",
      "Ghi nhận & đối chiếu",
    ],
  },
];
export const kinds: Record<string, string> = {
  INCOME: "Thu tiền",
  EXPENSE: "Chi tiền",
  ADVANCE: "Tạm ứng",
  RECEIVABLE: "Phải thu khách hàng",
  PAYABLE: "Phải trả nhà cung cấp",
  PAYROLL: "Thanh toán lương",
};
export const statuses: Record<string, string> = {
  DRAFT: "Bản nháp",
  SUBMITTED: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Cần bổ sung",
  CANCELLED: "Đã hủy",
};
export const actions: Record<string, string> = {
  REFRESH_PAYROLL: "Đưa hồ sơ về nháp sau khi đọc lại nguồn",
  PAYROLL_SOURCE_REFRESH: "Đọc lại số tiền phiếu lương nguồn",
  RESTORE: "Khôi phục bản nháp",
  CREATE: "Lập hồ sơ",
  EDIT: "Sửa bản nháp",
  SUBMIT: "Gửi duyệt",
  APPROVE: "Duyệt hồ sơ",
  REJECT: "Trả lại bổ sung",
  CANCEL: "Hủy bản nháp",
  PAYMENT: "Ghi nhận thu / chi",
  SETTLEMENT: "Quyết toán / hoàn ứng",
  RECONCILE: "Đối chiếu",
  DOCUMENT_ADD: "Thêm chứng từ",
  DOCUMENT_VIEW: "Tải chứng từ",
  ADJUSTMENT_REQUEST: "Đề nghị điều chỉnh",
  ADJUSTMENT_APPROVE: "Duyệt điều chỉnh",
  ADJUSTMENT_REJECT: "Từ chối điều chỉnh",
};
export const filters = {
  ALL: "Trong tháng",
  DRAFT: "Nháp / bổ sung",
  REVIEW: "Chờ duyệt",
  PAYMENT: "Chờ thu / chi",
  SETTLEMENT: "Ứng chưa quyết toán",
  OVERDUE: "Nợ quá hạn",
  RECONCILE: "Chưa đối chiếu",
};
export const money = (value: string | bigint) =>
  `${BigInt(value || "0").toLocaleString("vi-VN")} đ`;
export const today = () =>
  new Date(Date.now() + 25200000).toISOString().slice(0, 10);
export const dateLabel = (value: string | null) =>
  value ? value.slice(0, 10).split("-").reverse().join("/") : "—";
export function paymentLabel(e: Entry) {
  if (e.status !== "APPROVED") return "Chưa ghi nhận tiền";
  return BigInt(e.remaining) === BigInt(0)
    ? "Đã thu / chi đủ"
    : BigInt(e.paid) > BigInt(0)
      ? "Thanh toán một phần"
      : "Chưa thu / chi";
}
export function balance(e: Entry) {
  return e.kind === "ADVANCE" ? e.advanceBalance : e.remaining;
}
export const inputStyle =
  "mt-2 w-full rounded-xl border border-slate-700 bg-[#0c131d] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-orange-400 disabled:opacity-60";
export const buttonStyle =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-600 px-4 py-2 text-sm font-semibold transition-colors hover:border-orange-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400 disabled:cursor-not-allowed disabled:opacity-40";
export const primaryStyle = `${buttonStyle} border-orange-500 bg-orange-500 text-black hover:bg-orange-400`;

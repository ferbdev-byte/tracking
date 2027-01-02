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
  /** Money lines of this record matched to a bank statement line (đối soát ngân hàng). Older servers do not send it. */
  bankMatched?: number;
  /** The contract this record belongs to (a label; hợp đồng, bước 2). Older servers do not send it. */
  contractId?: string | null;
  partyId?: string | null;
}
export interface Detail {
  historyHasMore: boolean;
  entry: Entry;
  /** what was sold or bought (empty when the record has no goods lines) */
  goods?: { name: string; unit: string; quantity: string; unitPrice: string; amount: string }[];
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
    label: "Cần xử lý",
    description: "Mọi việc đang chờ trong một danh sách. Làm xong việc nào, việc đó tự ẩn.",
    steps: [],
  },
  {
    id: "cash",
    label: "Thu chi",
    description:
      "Mỗi khoản thu hoặc chi là một hồ sơ: số tiền, người nhận hoặc trả, chứng từ và từng lần tiền đi hoặc về.",
    steps: [
      "Bấm “Ghi khoản chi” hoặc “Ghi khoản thu”: một màn hình duy nhất.",
      "Chọn người nhận hoặc trả tiền, nhập số tiền và nội dung, chọn đã trả chưa.",
      "Có chứng từ thì đính kèm; chưa có vẫn lưu được, bổ sung sau.",
      "Bấm Ghi. Khoản thường ngày không cần người khác duyệt; khoản chi trên mức phải duyệt thì nút thành “Gửi Xin chi” để chủ công ty duyệt trước.",
      "Khoản chuyển khoản qua tài khoản ACB đã nối tự động thì không ghi tay ở đây: xác nhận ở “Biến động ACB” để không ghi hai lần.",
    ],
  },
  {
    id: "advances",
    label: "Ứng tiền",
    description:
      "Ứng lương: trả trước một phần lương, tự trừ vào phiếu lương. Ứng tiền công việc: đưa trước để mua vật tư hoặc đi công tác, sau đó quyết toán.",
    steps: [
      "Bấm “Ứng tiền công việc”: chọn nhân viên, nhập số tiền và mục đích, chọn đã đưa tiền chưa rồi bấm Ghi.",
      "Không trừ vào lương: khoản này được quyết toán bằng biên nhận.",
      "Người nhận nộp chứng từ: mở khoản ứng, bấm “Quyết toán / hoàn ứng” và chọn quyết toán chi phí.",
      "Có tiền thừa trả lại: mở khoản ứng, bấm “Quyết toán / hoàn ứng” và chọn đã nhận lại tiền.",
      "Khoản còn treo hiện ở “Cần xử lý” cho đến khi quyết toán xong.",
    ],
  },
  {
    id: "debts",
    label: "Công nợ",
    description:
      "Khách còn nợ công ty (phải thu) và công ty còn nợ nhà cung cấp (phải trả), có hạn thanh toán.",
    steps: [
      "Bấm “Ghi khoản phải trả” hoặc “Ghi khoản phải thu”: người liên quan, số tiền, nội dung, hạn thanh toán.",
      "Khi tiền về hoặc đi: mở khoản nợ, bấm “Ghi đã thu” hoặc “Ghi đã trả”.",
      "Trả nhiều lần được; số còn lại hệ thống tự tính.",
      "Khoản đến hạn hoặc quá hạn hiện ở “Cần xử lý”.",
    ],
  },
  {
    id: "payroll",
    label: "Trả lương",
    description:
      "Bảng lương làm ở Công & Lương. Ở đây lập hồ sơ trả lương cho từng phiếu đã phát hành, gửi chủ duyệt, rồi ghi tiền đã trả.",
    steps: [
      "Hoàn tất và phát hành bảng lương ở Công & Lương.",
      "Bấm “Lập hồ sơ thanh toán” ở từng phiếu lương bên dưới.",
      "Mở hồ sơ, kiểm tra rồi gửi chủ duyệt. Lương luôn cần người duyệt riêng.",
      "Chuyển tiền bên ngoài hệ thống, rồi ghi đã trả trong hồ sơ.",
    ],
  },
];
export const kinds: Record<string, string> = {
  INCOME: "Thu tiền",
  EXPENSE: "Chi tiền",
  ADVANCE: "Ứng tiền công việc",
  RECEIVABLE: "Phải thu khách hàng",
  PAYABLE: "Phải trả nhà cung cấp",
  PAYROLL: "Thanh toán lương",
  TRANSFER_OUT: "Chuyển sang tài khoản khác",
  TRANSFER_IN: "Nhận từ tài khoản khác",
};
/** Nhóm mục đích theo sơ đồ tài khoản của công ty (chọn nhanh ở bước "Số tiền"). Vẫn gõ nhóm khác được. */
/** Loại hồ sơ làm TĂNG tiền (thu): thu tiền, phải thu, nhận từ tài khoản khác. */
export const isIncoming = (kind: string) => ["INCOME", "RECEIVABLE", "TRANSFER_IN"].includes(kind);
export const PURPOSE_GROUPS = [
  "Thu từ khách hàng",
  "Kinh doanh / mua hàng",
  "Vận hành / lương / tạm ứng",
  "Cấp tiền cho kế toán",
  "Nhà nước: VAT / bảo hiểm / đấu giá",
];
/** B242: the quick-pick groups; "Kinh doanh / mua hàng" (the scrap trade) only while that trade is on. Typing any group still works. */
export const purposeGroups = (scrap: boolean) => PURPOSE_GROUPS.filter((g) => scrap || g !== "Kinh doanh / mua hàng");
export const statuses: Record<string, string> = {
  DRAFT: "Bản nháp",
  SUBMITTED: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Bị trả lại",
  CANCELLED: "Đã hủy",
};
export const actions: Record<string, string> = {
  REFRESH_PAYROLL: "Đưa hồ sơ về nháp sau khi đọc lại nguồn",
  PAYROLL_SOURCE_REFRESH: "Đọc lại số tiền phiếu lương nguồn",
  RESTORE: "Khôi phục bản nháp",
  CREATE: "Lập hồ sơ",
  EDIT: "Sửa bản nháp",
  SUBMIT: "Gửi duyệt",
  POST: "Ghi nhận trực tiếp",
  POST_DIRECT: "Ghi nhận vào sổ",
  IMPORT: "Nhập từ tệp Excel",
  BANK_MATCH: "Khớp với giao dịch ngân hàng",
  BANK_UNMATCH: "Gỡ khớp giao dịch ngân hàng",
  APPROVE: "Duyệt hồ sơ",
  REJECT: "Trả lại bổ sung",
  CANCEL: "Hủy bản nháp",
  PAYMENT: "Ghi nhận thu / chi",
  SETTLEMENT: "Quyết toán / hoàn ứng",
  RECONCILE: "Đối chiếu",
  DOCUMENT_ADD: "Thêm chứng từ",
  DOCUMENT_LINK: "Gắn chứng từ từ hộp chứng từ",
  CONTRACT_LINK: "Đổi hợp đồng của khoản",
  DOCUMENT_VIEW: "Tải chứng từ",
  ADJUSTMENT_REQUEST: "Đề nghị điều chỉnh",
  ADJUSTMENT_APPROVE: "Duyệt điều chỉnh",
  ADJUSTMENT_REJECT: "Từ chối điều chỉnh",
};
export const filters = {
  ALL: "Trong tháng",
  DRAFT: "Bản nháp",
  REVIEW: "Lương, điều chỉnh chờ duyệt",
  PAYMENT: "Chưa thu/chi xong",
  SETTLEMENT: "Ứng chưa quyết toán",
  // same debts as the "Công nợ đến hạn hoặc quá hạn" task: due within 7 days or already past due
  DUE_SOON: "Đến hạn hoặc quá hạn",
  OVERDUE: "Quá hạn",
};
export const money = (value: string | bigint) =>
  `${BigInt(value || "0").toLocaleString("vi-VN")} đ`;
export const today = () =>
  new Date(Date.now() + 25200000).toISOString().slice(0, 10);
export const dateLabel = (value: string | null) =>
  value ? value.slice(0, 10).split("-").reverse().join("/") : "—";
/** Direction-aware payment state. Payment only starts after approval; approval itself is not a payment. */
export function paymentLabel(e: Entry) {
  const verb = isIncoming(e.kind) ? "thu" : "chi";
  if (e.status !== "APPROVED") return "Chưa đến bước thanh toán";
  return BigInt(e.remaining) === BigInt(0)
    ? `Đã ${verb} đủ`
    : BigInt(e.paid) > BigInt(0)
      ? `Đã ${verb} một phần`
      : `Chưa ${verb}`;
}
export function balance(e: Entry) {
  return e.kind === "ADVANCE" ? e.advanceBalance : e.remaining;
}
/* Calm Enterprise: ba chuỗi class dùng chung của mọi control kế toán (accounting-calm.css). Giữ tên export để các component/test cũ không đổi. */
export const inputStyle = "acct-input";
export const buttonStyle = "acct-btn";
export const primaryStyle = "acct-btn acct-btn--primary";
export const dangerStyle = "acct-btn acct-btn--danger";
export const smallStyle = "acct-btn acct-btn--sm";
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

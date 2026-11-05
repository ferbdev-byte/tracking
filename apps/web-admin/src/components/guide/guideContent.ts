/**
 * Reusable in-app guide content (Phase 1 foundation, docs/financial-audit/16).
 * Rules for every text here:
 *  - describe only behaviour that exists TODAY (no tour of features that are not built),
 *  - never imply that the system transfers money or syncs with a bank,
 *  - Vietnamese, short, action-oriented.
 * Bump `version` when a topic's meaning changes so users see a "Mới" hint (never an auto-open loop).
 */
export type GuideRole = string;

export interface GuideTopic {
  id: string;
  version: number;
  title: string;
  intro: string;
  steps: { title: string; text: string }[];
  pitfalls: string[];
  /** Extra sentence for one role; shown only to that role. */
  roleNotes?: Record<GuideRole, string>;
  /** Roles that can see the topic. Omit for everyone who reaches the screen. */
  roles?: GuideRole[];
}

export const GUIDE_TOPICS: GuideTopic[] = [
  {
    id: "finance-home",
    version: 1,
    title: "Cách dùng “Việc của tôi”",
    intro: "Danh sách này gom những việc đang chờ bạn xử lý. Mỗi dòng có một nút dẫn thẳng tới hồ sơ cần làm.",
    steps: [
      { title: "Đọc nhóm việc", text: "Mỗi nhóm cho biết việc gì và ai là người đang phải làm bước tiếp theo." },
      { title: "Bấm nút trên dòng", text: "Nút mở đúng hồ sơ. Việc thật sự được làm trong màn chi tiết hồ sơ, không phải ở danh sách này." },
      { title: "Xem tất cả", text: "Khi một nhóm có nhiều hơn 5 việc, bấm “Xem tất cả” để mở danh sách đã lọc sẵn." },
      { title: "Hiểu bốn trạng thái", text: "Hồ sơ, thanh toán, ghi sổ và đối chiếu là bốn việc khác nhau. “Đã duyệt” chưa có nghĩa là đã chi hay đã thu tiền." },
    ],
    pitfalls: [
      "Duyệt chỉ cho phép chi/thu; không tạo bản ghi tiền.",
      "Ghi nhận là bạn xác nhận tiền đã chi/thu ngoài hệ thống; hệ thống không chuyển tiền.",
      "Sao kê ngân hàng là dữ liệu do bạn nhập, hệ thống không kết nối ngân hàng.",
    ],
    roleNotes: {
      ACCOUNTANT: "Hồ sơ thu/chi thông thường bạn tự ghi nhận, không cần người khác duyệt. Riêng hồ sơ lương vẫn cần người khác duyệt và bạn không tự duyệt hồ sơ lương do chính mình lập.",
      SUPER_ADMIN: "Bạn không phải duyệt từng khoản thu/chi thông thường: kế toán tự ghi nhận. Hồ sơ lương vẫn cần người khác duyệt (bạn không tự duyệt hồ sơ lương do chính mình lập). Điều chỉnh phiếu lương đã phát hành chỉ SUPER_ADMIN được duyệt.",
    },
    roles: ["ACCOUNTANT", "SUPER_ADMIN"],
  },
  {
    id: "entry-list",
    version: 1,
    title: "Danh sách hồ sơ",
    intro: "Mỗi dòng cho thấy bốn trạng thái độc lập của hồ sơ.",
    steps: [
      { title: "Lọc nhanh", text: "Dùng các nút lọc phía trên; số trong ngoặc là số hồ sơ đang cần xử lý." },
      { title: "Đọc bốn chip", text: "Hồ sơ (đã duyệt chưa) · Thanh toán (đã thu/chi bao nhiêu) · Ghi sổ (có bản ghi tiền chưa) · Đối chiếu hồ sơ." },
      { title: "Mở hồ sơ", text: "Bấm “Xem” ở cuối dòng để mở chi tiết và thấy bước tiếp theo." },
    ],
    pitfalls: ["“Đối chiếu hồ sơ” là kiểm tra số còn lại của hồ sơ, khác với ghép dòng sao kê ngân hàng ở màn Ngân hàng & Đối soát."],
    roles: ["ACCOUNTANT", "SUPER_ADMIN"],
  },
  {
    id: "entry-detail",
    version: 1,
    title: "Chi tiết hồ sơ và bước tiếp theo",
    intro: "Dòng “Bước tiếp theo” cho biết việc kế tiếp và ai làm. Nó chỉ gợi ý theo trạng thái hiện tại.",
    steps: [
      { title: "Xem trạng thái", text: "Dải chip ở đầu hồ sơ cho biết riêng từng việc: hồ sơ đã ghi nhận chưa, tiền đã đi/về chưa, đã đối chiếu chưa." },
      { title: "Làm theo bước tiếp theo", text: "Các nút thao tác nằm trong các tab bên dưới (thông tin, chứng từ, thanh toán, điều chỉnh, lịch sử)." },
      { title: "Kiểm tra lịch sử", text: "Tab Lịch sử ghi mọi thay đổi: ai làm, lúc nào, lý do." },
    ],
    pitfalls: [
      "Khoản chi cần chứng từ hoặc lý do chưa có chứng từ trước khi ghi nhận (lương: trước khi gửi duyệt).",
      "Ghi sai một khoản tiền thì không sửa trực tiếp: tạo yêu cầu điều chỉnh để người khác duyệt.",
    ],
    roles: ["ACCOUNTANT", "SUPER_ADMIN"],
  },
];

export function topicById(id: string, role?: string | null): GuideTopic | null {
  const topic = GUIDE_TOPICS.find((t) => t.id === id);
  if (!topic) return null;
  if (topic.roles && (!role || !topic.roles.includes(role))) return null;
  return topic;
}

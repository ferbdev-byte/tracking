import { Detail, actions, statuses, money, buttonStyle } from "./types";
import { Chip } from "../calm/Chip";
const labels: Record<string, string> = {
  title: "Nội dung",
  party: "Đối tượng",
  category: "Nhóm",
  workplace: "Kho / công trình",
  date: "Ngày",
  dueDate: "Hạn",
  note: "Ghi chú / kết quả",
  reason: "Lý do",
  amount: "Số tiền",
  balance: "Số đối chiếu",
  beforeAmount: "Số tiền trước",
  afterAmount: "Số tiền mới",
  reference: "Mã giao dịch / số phiếu",
  name: "Chứng từ",
  from: "Trạng thái trước",
  to: "Trạng thái sau",
  kind: "Loại",
  missingDocumentReason: "Lý do chưa có chứng từ",
  fileName: "Tệp nguồn",
  line: "Dòng trong tệp",
};
function display(key: string, value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  const str = String(value);
  if (
    ["amount", "balance", "beforeAmount", "afterAmount"].includes(key) &&
    /^-?\d+$/.test(str)
  )
    return money(str);
  if (key === "from" || key === "to") return statuses[str] || str;
  return str;
}
export default function HistoryTrail({
  history,
  hasMore,
  busy,
  onMore,
}: {
  history: Detail["history"];
  hasMore: boolean;
  busy: boolean;
  onMore: () => void;
}) {
  return (
    <>
      <h3 className="acct-h3" style={{ marginBottom: 12 }}>
        Lịch sử nghiệp vụ · người thực hiện và nội dung thay đổi
      </h3>
      <ol className="flex flex-col gap-2" style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {history.map((h) => {
          const before = h.detail.before as Record<string, unknown> | undefined,
            after = h.detail.after as Record<string, unknown> | undefined;
          return (
            <li key={h.id} className="acct-card acct-card--tight">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="acct-strong" style={{ fontSize: 14 }}>
                  {actions[h.action] || h.action}
                  {" "}
                  <Chip tone="mute">{h.action}</Chip>
                </strong>
                <time className="acct-caption" dateTime={h.createdAt}>
                  {new Date(h.createdAt).toLocaleString("vi-VN")}
                </time>
              </div>
              <p className="acct-caption" style={{ marginTop: 4 }}>{h.actorName}</p>
              <div className="acct-muted" style={{ marginTop: 8, fontSize: 12, lineHeight: "18px", display: "flex", flexDirection: "column", gap: 4 }}>
                {Object.entries(h.detail)
                  .filter(([key]) => labels[key])
                  .map(([key, value]) => (
                    <p key={key} className="break-words" style={{ margin: 0 }}>
                      {labels[key]}: {display(key, value)}
                    </p>
                  ))}
                {before &&
                  after &&
                  Object.entries(after)
                    .filter(
                      ([key, value]) =>
                        labels[key] &&
                        String(before[key] ?? "") !== String(value ?? ""),
                    )
                    .map(([key, value]) => (
                      <p key={key} className="break-words" style={{ margin: 0 }}>
                        {labels[key]}:{" "}
                        <span className="acct-subtle">
                          {display(key, before[key])}
                        </span>{" "}
                        →{" "}
                        <span className="acct-navy" style={{ fontWeight: 600 }}>
                          {display(key, value)}
                        </span>
                      </p>
                    ))}
              </div>
            </li>
          );
        })}
      </ol>
      {hasMore && (
        <button
          type="button"
          disabled={busy}
          className={`${buttonStyle} mt-4`}
          onClick={onMore}
        >
          Tải lịch sử cũ hơn
        </button>
      )}
      <p className="acct-caption" style={{ marginTop: 12 }}>Hiển thị 200 sự kiện mới nhất; mỗi lần tải thêm 100.</p>
    </>
  );
}

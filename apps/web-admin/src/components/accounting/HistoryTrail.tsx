import { Detail, actions, statuses, money, buttonStyle } from "./types";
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
      <h3 className="mb-4 font-semibold">
        Lịch sử nghiệp vụ · người thực hiện và nội dung thay đổi
      </h3>
      <ol className="space-y-3">
        {history.map((h) => {
          const before = h.detail.before as Record<string, unknown> | undefined,
            after = h.detail.after as Record<string, unknown> | undefined;
          return (
            <li key={h.id} className="rounded-xl border border-slate-700 p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <strong className="text-sm">
                  {actions[h.action] || h.action}
                </strong>
                <time className="text-xs text-slate-500">
                  {new Date(h.createdAt).toLocaleString("vi-VN")}
                </time>
              </div>
              <p className="mt-2 text-xs text-slate-400">{h.actorName}</p>
              <div className="mt-3 space-y-2 text-xs leading-5 text-slate-300">
                {Object.entries(h.detail)
                  .filter(([key]) => labels[key])
                  .map(([key, value]) => (
                    <p key={key} className="break-words">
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
                      <p key={key} className="break-words">
                        {labels[key]}:{" "}
                        <span className="text-slate-500">
                          {display(key, before[key])}
                        </span>{" "}
                        →{" "}
                        <span className="text-orange-200">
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
          disabled={busy}
          className={`${buttonStyle} mt-4`}
          onClick={onMore}
        >
          Tải lịch sử cũ hơn
        </button>
      )}
    </>
  );
}

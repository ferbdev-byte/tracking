"use client";
import { useState } from "react";
import { inputStyle, money } from "./types";
type Scan = {
  kind: "TRANSFER_RECEIPT" | "BALANCE_ALERT" | "OTHER";
  direction: "IN" | "OUT" | null;
  amount: string | null;
  date: string | null;
  reference: string | null;
  note: string | null;
  bankBalanceAfter: string | null;
};
const LABELS: Record<string, string> = {
  amount: "số tiền",
  date: "ngày",
  reference: "mã giao dịch",
  note: "nội dung",
  bankBalanceAfter: "số dư ACB",
};
// Lưu ảnh làm chứng từ rồi đọc để điền sẵn; người dùng vẫn tự kiểm tra và bấm xác nhận.
export default function ReceiptScan({
  request,
  entryId,
  version,
  expected,
  incoming,
  onRead,
}: {
  request: (path: string, options?: RequestInit) => Promise<Response>;
  entryId: string;
  version: number;
  expected: string;
  incoming: boolean;
  onRead: (
    fields: Record<string, string>,
    version: number,
    doc: { id: string; name: string; mime: string },
  ) => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [warning, setWarning] = useState("");
  async function read(file?: File) {
    if (!file) return;
    setMessage("");
    setWarning("");
    if (file.size > 2097152) {
      setWarning("Ảnh tối đa 2 MB.");
      return;
    }
    setBusy(true);
    let saved: { id: string; version: number } | null = null;
    const doc = (id: string) => ({ id, name: file.name, mime: file.type });
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("version", String(version));
      const answer = await (
        await request(`/entries/${entryId}/documents`, { method: "POST", body })
      ).json();
      // The server answers with the saved document id and the record's new version; without them nothing can be read.
      if (typeof answer?.id !== "string" || !Number.isInteger(answer?.version))
        throw Error("Máy chủ chưa trả mã ảnh. Tải lại trang để xem chứng từ.");
      saved = { id: answer.id, version: answer.version };
      const scan: Scan = await (
        await request(`/documents/${saved.id}/scan`, {
          method: "POST",
          signal: AbortSignal.timeout(45000),
        })
      ).json();
      const fields = Object.fromEntries(
        Object.entries(scan).filter(
          ([key, value]) => key in LABELS && typeof value === "string",
        ),
      ) as Record<string, string>;
      onRead(fields, saved.version, doc(saved.id));
      const warnings: string[] = [];
      if (!Object.keys(fields).length)
        warnings.push(
          "Đã lưu ảnh làm chứng từ nhưng không nhận ra biên lai / tin nhắn. Nhập tay.",
        );
      else
        setMessage(
          `Đã lưu chứng từ và điền: ${Object.keys(fields)
            .map((key) => LABELS[key])
            .join(", ")}. Kiểm tra lại từng ô trước khi xác nhận.`,
        );
      if (fields.amount && fields.amount !== expected)
        warnings.push(
          `Số tiền trên ảnh ${money(fields.amount)} khác số còn phải ${incoming ? "thu" : "chi"} ${money(expected)}.`,
        );
      if (scan.direction && (scan.direction === "IN") !== incoming)
        warnings.push(
          `Ảnh cho thấy tiền ${scan.direction === "IN" ? "VÀO" : "RA"} tài khoản, nhưng hồ sơ này là khoản ${incoming ? "thu" : "chi"}. Kiểm tra lại ảnh.`,
        );
      setWarning(warnings.join(" "));
    } catch (e) {
      // Ảnh đã lưu thì vẫn phải cập nhật version, nếu không lần xác nhận sau sẽ báo xung đột.
      if (saved) onRead({}, saved.version, doc(saved.id));
      const reason = e instanceof Error ? e.message : "lỗi không rõ.";
      setWarning(
        saved
          ? `Đã lưu ảnh làm chứng từ. ${reason}`
          : `Chưa tải được ảnh: ${reason} Nhập tay.`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="acct-card" style={{ borderStyle: "dashed", marginBottom: 16 }}>
      <label className="acct-label acct-strong">
        Đọc từ ảnh biên lai / tin nhắn ACB (tự lưu làm chứng từ)
        <input
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          disabled={busy}
          onChange={(event) => {
            void read(event.target.files?.[0]);
            event.target.value = "";
          }}
          className={inputStyle}
        />
      </label>
      {busy && (
        <p className="acct-caption" style={{ marginTop: 8 }} role="status">
          Đang đọc ảnh…
        </p>
      )}
      {message && (
        <p className="acct-notice" style={{ marginTop: 8 }} role="status">
          {message}
        </p>
      )}
      {warning && (
        <p className="acct-warn" style={{ marginTop: 8 }} role="alert">
          {warning}
        </p>
      )}
    </div>
  );
}

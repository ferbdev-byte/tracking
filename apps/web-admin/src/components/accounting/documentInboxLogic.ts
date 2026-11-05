/**
 * Hộp chứng từ chờ gắn (Giai đoạn 4): the words and checks the page shows; tested in tests/document-inbox.test.ts.
 * The server decides what a file really is from its bytes and stores each file once; the page only says it in plain words.
 */
export type InboxFile = {
  id: string; name: string; mime: string; size: number; source: "WEB" | "MOBILE"; createdAt: string; uploadedByName: string;
  links: { entryId: string; title: string; amount: string }[];
};
export const ACCEPT = ".jpg,.jpeg,.png,.pdf,.xlsx,.docx";
export const FILE_MAX = 5 * 1024 * 1024;
const KIND: Record<string, string> = {
  "image/jpeg": "Ảnh", "image/png": "Ảnh", "application/pdf": "PDF",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
};
export const kindLabel = (mime: string) => KIND[mime] ?? "Tệp";
export const sizeLabel = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * The four states the owner asked to keep apart. "Đã sao lưu offline" is never shown as done: no backup agent reports on
 * these files yet, so the page says so instead.
 */
export function fileStates(f: Pick<InboxFile, "links">) {
  return [
    { label: "Đã nhận file", done: true },
    { label: "Đã lưu an toàn", done: true },
    { label: f.links.length ? `Đã gắn ${f.links.length} hồ sơ` : "Chờ gắn hồ sơ", done: f.links.length > 0 },
    { label: "Chưa sao lưu offline", done: false },
  ];
}

/** Checks before sending (the server checks again from the bytes): type by extension, size, nothing empty. */
export function precheck(file: { name: string; size: number }): string | null {
  if (!file.size) return `“${file.name}” trống.`;
  if (file.size > FILE_MAX) return `“${file.name}” lớn hơn 5 MB.`;
  if (!/\.(jpe?g|png|pdf|xlsx|docx)$/i.test(file.name)) {
    return /\.(xls|doc)$/i.test(file.name)
      ? `“${file.name}” là định dạng Excel/Word cũ: mở rồi lưu lại dạng .xlsx/.docx.`
      : `“${file.name}”: chỉ nhận ảnh JPG/PNG, PDF, Excel (.xlsx), Word (.docx).`;
  }
  return null;
}

/** The result line after uploading several files at once. */
export function uploadSummary(results: { name: string; ok: boolean; already?: boolean; error?: string }[]) {
  const saved = results.filter((r) => r.ok && !r.already).length;
  const again = results.filter((r) => r.ok && r.already).length;
  const failed = results.filter((r) => !r.ok);
  const parts = [saved ? `Đã nhận và lưu ${saved} tệp` : "", again ? `${again} tệp đã có sẵn (không lưu lần hai)` : "", failed.length ? `${failed.length} tệp chưa lưu được` : ""].filter(Boolean);
  return { text: parts.join(" · ") || "Chưa chọn tệp nào.", failed };
}

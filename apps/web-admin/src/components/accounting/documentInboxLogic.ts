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

/* ───── Kho tài liệu (DAC-TA-WEB-CAP-CAO.md, bước 1): what kind of paper, a first guess from the name, the list filters ───── */

export type DocKind = "CONTRACT" | "ACCEPTANCE" | "HAZARD_MANIFEST" | "WEIGH_TICKET" | "HANDOVER" | "INVOICE" | "PERMIT" | "GUARANTEE" | "BANK_RECEIPT" | "OTHER";
/** The same list as the server (services/accounting/files.ts KINDS) and the database CHECK, in the order people look for them. */
export const DOC_KINDS: { id: DocKind; label: string }[] = [
  { id: "CONTRACT", label: "Hợp đồng, phụ lục" },
  { id: "ACCEPTANCE", label: "Biên bản nghiệm thu, xác nhận khối lượng" },
  { id: "HAZARD_MANIFEST", label: "Chứng từ chất thải nguy hại" },
  { id: "WEIGH_TICKET", label: "Phiếu cân" },
  { id: "HANDOVER", label: "Biên bản giao nhận" },
  { id: "INVOICE", label: "Hóa đơn" },
  { id: "PERMIT", label: "Giấy phép, hồ sơ năng lực" },
  { id: "GUARANTEE", label: "Bảo lãnh, bảo đảm hợp đồng" },
  { id: "BANK_RECEIPT", label: "Sao kê, biên lai" },
  { id: "OTHER", label: "Khác" },
];
/** A paper uploaded straight onto a money record has no kind: it is that record's receipt. */
export const docKindLabel = (kind: string | null) => (kind ? DOC_KINDS.find((k) => k.id === kind)?.label ?? "Khác" : "Chứng từ của khoản thu chi");

const foldName = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const GUESS: [RegExp, DocKind][] = [
  [/\b(giay phep|qlctnh|nang luc)\b/, "PERMIT"],
  [/\b(chat thai|ctnh|nguy hai)\b/, "HAZARD_MANIFEST"],
  [/\b(nghiem thu|khoi luong)\b/, "ACCEPTANCE"],
  [/\b(phieu can|phieucan)\b/, "WEIGH_TICKET"],
  [/\b(giao nhan|ban giao)\b/, "HANDOVER"],
  [/\b(bao lanh|bao dam)\b/, "GUARANTEE"],
  [/\b(hop dong|hd|phu luc)\b/, "CONTRACT"],
  [/\b(hoa don|gtgt|vat)\b/, "INVOICE"],
  [/\b(sao ke|bien lai|uy nhiem chi|unc|chuyen khoan)\b/, "BANK_RECEIPT"],
];
/** A first guess from the file name; the person sees it in the list and changes it when wrong. */
export function guessKind(fileName: string): DocKind {
  const n = foldName(fileName.replace(/\.[^.]*$/, ""));
  return GUESS.find(([re]) => re.test(n))?.[1] ?? "OTHER";
}

export type LibraryLink = { entryId: string; title: string; amount: string; date?: string; partyId?: string | null };
export type LibraryItem = Omit<InboxFile, "links" | "source" | "uploadedByName"> & {
  origin: "FILE" | "ENTRY"; kind: DocKind | null; partyId: string | null; partyName: string | null; docDate: string | null; note: string;
  source: "WEB" | "MOBILE" | null; uploadedByName: string | null; links: LibraryLink[];
  /** Hợp đồng (bước 2): the contract the paper belongs to, and its number. */
  contractId?: string | null; contractCode?: string | null;
  /** Bước 5: the day the paper stops being valid. */
  expiresAt?: string | null;
};
export type LibraryFilters = { status: "all" | "waiting" | "linked"; kind: string; partyId: string; month: string; q: string; expiring?: boolean };
export const NO_FILTERS: LibraryFilters = { status: "all", kind: "", partyId: "", month: "", q: "" };
/** Bước 5: "hết hạn" words for a paper on `today` — ended, ending within 30 days (warn), or later. */
export function expiryWord(expiresAt: string | null | undefined, today: string) {
  if (!expiresAt) return null;
  const days = Math.round((Date.parse(`${expiresAt}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  if (days < 0) return { label: `Đã hết hạn ${-days} ngày`, tone: "danger" as const };
  if (days <= 30) return { label: days === 0 ? "Hết hạn hôm nay" : `Còn ${days} ngày hết hạn`, tone: "warn" as const };
  return { label: "Còn hạn", tone: "mute" as const };
}
/** The query string of GET /accounting/library: only the filters that are set, then the page. */
export function libraryQuery(f: LibraryFilters, page = 0) {
  const p = new URLSearchParams();
  if (f.status !== "all") p.set("status", f.status);
  for (const k of ["kind", "partyId", "month"] as const) if (f[k]) p.set(k, f[k]);
  if (f.expiring) p.set("expiring", "1");
  if (f.q.trim()) p.set("q", f.q.trim());
  if (page) p.set("page", String(page));
  const s = p.toString();
  return s ? `?${s}` : "";
}
/** Only images and PDF open in the browser; Excel and Word are saved to the computer. */
export const opensInBrowser = (mime: string) => mime === "application/pdf" || mime.startsWith("image/");

/** The result line after uploading several files at once. */
export function uploadSummary(results: { name: string; ok: boolean; already?: boolean; error?: string }[]) {
  const saved = results.filter((r) => r.ok && !r.already).length;
  const again = results.filter((r) => r.ok && r.already).length;
  const failed = results.filter((r) => !r.ok);
  const parts = [saved ? `Đã nhận và lưu ${saved} tệp` : "", again ? `${again} tệp đã có sẵn (không lưu lần hai)` : "", failed.length ? `${failed.length} tệp chưa lưu được` : ""].filter(Boolean);
  return { text: parts.join(" · ") || "Chưa chọn tệp nào.", failed };
}

/* ───── B252b: papers the machine read (Chụp giấy tờ on the phone, GET /api/v1/papers), waiting for kế toán's look ───── */

export type PaperKind = "INVOICE" | "RECEIPT" | "PAYMENT" | "BANK_SLIP" | "CONTRACT" | "MINUTES" | "OTHER";
export type PaperField = "date" | "number" | "party" | "amount" | "content";
/** The server's seven kinds (receiptScan.ts PAPER_KINDS), with the phone's words. */
export const PAPER_KINDS: { id: PaperKind; label: string }[] = [
  { id: "INVOICE", label: "Hóa đơn" }, { id: "RECEIPT", label: "Phiếu thu" }, { id: "PAYMENT", label: "Phiếu chi" },
  { id: "BANK_SLIP", label: "Ủy nhiệm chi / Giấy nộp tiền" }, { id: "CONTRACT", label: "Hợp đồng" }, { id: "MINUTES", label: "Biên bản" }, { id: "OTHER", label: "Giấy khác" },
];
export const PAPER_FIELDS: { id: PaperField; label: string }[] = [
  { id: "date", label: "Ngày" }, { id: "number", label: "Số giấy" }, { id: "party", label: "Bên bán / mua" }, { id: "amount", label: "Số tiền" }, { id: "content", label: "Nội dung" },
];
/** One paper as the server shows it: fields as words (dd/mm/yyyy, "1.250.000 đ"), the ones the machine is unsure of, the ACB line. */
export type ReadPaper = {
  id: string; status: "READ" | "SAVED"; kind: PaperKind; pages: string[]; fields: Partial<Record<PaperField, string>>;
  unsure: PaperField[]; match: { lineId: string; text: string } | null; sentBy: string | null;
};
/** "Đúng hết" takes only the papers read with no doubt; a yellow field always gets a look first (the server checks again). */
export const surePapers = (list: ReadPaper[]) => list.filter((p) => p.unsure.length === 0);
/** The line after "Đúng, lưu": where the paper went and, when the server paired it, the ACB line. */
export function paperSavedText(p: ReadPaper) {
  const where = `Đã lưu hồ sơ · Đã xếp vào: ${PAPER_KINDS.find((k) => k.id === p.kind)?.label ?? "Giấy khác"}`;
  return p.match ? `${where} · Đã ghép với dòng ACB ${p.match.text}` : where;
}

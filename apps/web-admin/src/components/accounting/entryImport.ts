/**
 * "Chứng từ & dữ liệu" › nhập thu chi / công nợ từ Excel: the page side (pure, tested in tests/entry-import.test.ts).
 *
 * The file is read in the browser (nothing is uploaded), the accountant checks which column is which, every row is turned
 * into plain values, and rows that cannot be read are sent with their reason (`problem`) so the server logs them as errors.
 * The server re-checks everything, finds duplicates and writes only after "Nhập dữ liệu".
 */
import { fold, parseAmount, parseDate, type Grid } from "./statementImport";

export type ImportKind = "INCOME" | "EXPENSE" | "RECEIVABLE" | "PAYABLE";
export type EntryColumn = "kind" | "date" | "title" | "party" | "amount" | "income" | "expense" | "category" | "dueDate" | "paid" | "method" | "reference" | "note";
export type EntryMapping = Partial<Record<EntryColumn, number>>;
/** What applies to every row when the file has no such column. */
export type EntryDefaults = { kind: ImportKind | "" | "SIGN"; paid: "yes" | "no"; method: "CASH" | "BANK" | "" };
export const DEFAULTS: EntryDefaults = { kind: "", paid: "no", method: "" };
export const MAX_ROWS = 500;
export const MAX_FILE = 5 * 1024 * 1024;

export const KIND_LABEL: Record<ImportKind, string> = { INCOME: "Thu", EXPENSE: "Chi", RECEIVABLE: "Phải thu", PAYABLE: "Phải trả" };
export const COLUMN_LABEL: Record<EntryColumn, string> = {
  kind: "Loại (Thu / Chi / Phải thu / Phải trả)",
  date: "Ngày",
  title: "Nội dung",
  party: "Người nhận / người trả",
  amount: "Số tiền",
  income: "Cột tiền thu (nếu thu, chi tách 2 cột)",
  expense: "Cột tiền chi (nếu thu, chi tách 2 cột)",
  category: "Nhóm",
  dueDate: "Hạn thanh toán (công nợ)",
  paid: "Đã thanh toán?",
  method: "Hình thức (tiền mặt / chuyển khoản)",
  reference: "Số chứng từ / số phiếu",
  note: "Ghi chú",
};
export const COLUMN_ORDER: EntryColumn[] = ["kind", "date", "title", "party", "amount", "income", "expense", "category", "dueDate", "paid", "method", "reference", "note"];

// header words as accountants write them (compared accent-free, lower case)
const SYNONYMS: Record<EntryColumn, string[]> = {
  kind: ["loai", "loai phieu", "phan loai", "thu/chi", "thu chi", "loai giao dich", "loai nghiep vu", "loai khoan", "kind", "type"],
  date: ["ngay", "ngay chung tu", "ngay ghi so", "ngay phat sinh", "ngay giao dich", "ngay thang", "date"],
  title: ["noi dung", "dien giai", "mo ta", "ten khoan", "khoan muc", "ly do", "noi dung thu chi", "description"],
  party: ["doi tuong", "nguoi nhan", "nguoi nop", "nguoi tra", "nguoi nhan/nguoi tra", "nguoi nhan / nguoi tra", "nguoi nhan nguoi tra", "khach hang", "nha cung cap", "ten doi tuong", "doi tac", "party"],
  amount: ["so tien", "thanh tien", "gia tri", "tong tien", "so tien vnd", "amount"],
  income: ["thu", "tien thu", "so tien thu", "phat sinh thu", "thu vao"],
  expense: ["chi", "tien chi", "so tien chi", "phat sinh chi", "chi ra"],
  category: ["nhom", "danh muc", "hang muc", "loai chi phi", "nhom chi phi", "category"],
  dueDate: ["han", "han thanh toan", "ngay den han", "den han", "han tra", "due date"],
  paid: ["da thanh toan", "da thanh toan?", "trang thai", "tinh trang", "da tra", "da thu/chi", "thanh toan", "paid"],
  method: ["hinh thuc", "hinh thuc thanh toan", "phuong thuc", "phuong thuc thanh toan", "tien mat/chuyen khoan", "method"],
  reference: ["so chung tu", "so phieu", "ma chung tu", "so hoa don", "chung tu", "so ct", "reference"],
  note: ["ghi chu", "note"],
};
const key = (s: string) => fold(s).replace(/\?/g, "").replace(/\s*\/\s*/g, "/").trim();

/** The header row (first 15 rows) and the columns it names; null when nothing looks like a header. */
export function detectEntryHeader(grid: Grid): { headerRow: number; mapping: EntryMapping } | null {
  let best: { headerRow: number; mapping: EntryMapping; score: number } | null = null;
  for (let r = 0; r < Math.min(grid.length, 15); r++) {
    const mapping: EntryMapping = {};
    (grid[r] ?? []).forEach((cell, c) => {
      const k = key(String(cell ?? ""));
      if (!k) return;
      for (const col of COLUMN_ORDER) if (mapping[col] === undefined && SYNONYMS[col].some((s) => key(s) === k)) { mapping[col] = c; break; }
    });
    const score = Object.keys(mapping).length;
    if (score >= 2 && (mapping.date !== undefined || mapping.amount !== undefined || mapping.income !== undefined) && (!best || score > best.score))
      best = { headerRow: r, mapping, score };
  }
  return best && { headerRow: best.headerRow, mapping: best.mapping };
}

const KIND_WORDS: Array<[ImportKind, string[]]> = [
  ["RECEIVABLE", ["phai thu", "cong no phai thu", "khach no", "no phai thu", "receivable"]],
  ["PAYABLE", ["phai tra", "cong no phai tra", "no nha cung cap", "no phai tra", "mua no", "payable"]],
  ["INCOME", ["thu", "phieu thu", "tien vao", "khoan thu", "pt", "income", "in"]],
  ["EXPENSE", ["chi", "phieu chi", "tien ra", "khoan chi", "pc", "expense", "out"]],
];
export function kindOf(word: string): ImportKind | null {
  const k = key(word);
  for (const [kind, words] of KIND_WORDS) if (words.includes(k)) return kind;
  return null;
}
const YES = ["da thanh toan", "da tra", "da thu", "da chi", "da thu/chi", "roi", "da", "co", "x", "yes", "y", "1", "true", "ok", "xong", "paid"];
const NO = ["chua", "chua thanh toan", "chua tra", "chua thu", "chua chi", "khong", "no", "n", "0", "false"];
export function paidOf(word: string): boolean | null | undefined {
  const k = key(word);
  if (!k) return undefined; // empty cell: the default applies
  if (YES.includes(k)) return true;
  if (NO.includes(k)) return false;
  return null;
}
export function methodOf(word: string): "CASH" | "BANK" | null | undefined {
  const k = key(word);
  if (!k) return undefined;
  if (["tien mat", "tm", "cash", "mat"].includes(k)) return "CASH";
  if (["chuyen khoan", "ck", "ngan hang", "bank", "banking", "chuyen tien", "internet banking", "the", "qr"].includes(k)) return "BANK";
  return null;
}

/** dd/mm/yyyy, yyyy-mm-dd, and the Excel day number a date cell can lose its format into (36526 = 01/01/2000). */
export function dayOf(raw: string): string | null {
  const s = String(raw ?? "").trim();
  if (/^\d{5}$/.test(s)) {
    const n = Number(s);
    if (n < 36526 || n > 73050) return null;
    return new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10);
  }
  return parseDate(s);
}

export type EntryRow = {
  line: number; // row number in the sheet, as the accountant sees it
  kind: ImportKind | "";
  date: string;
  title: string;
  party: string;
  amount: string; // digits
  category: string;
  dueDate: string;
  paid: boolean;
  method: "CASH" | "BANK" | "";
  reference: string;
  note: string;
  problems: string[];
};
const SUMMARY = /^(tong|cong|total|so du|ton quy|luy ke|cong phat sinh)/;

/** The rows below the header as the server will receive them. Blank lines and total lines are skipped (and counted). */
export function parseEntryRows(grid: Grid, headerRow: number, mapping: EntryMapping, defaults: EntryDefaults = DEFAULTS) {
  const rows: EntryRow[] = [];
  let skipped = 0;
  const used = COLUMN_ORDER.filter((c) => mapping[c] !== undefined);
  for (let r = headerRow + 1; r < grid.length; r++) {
    const cells = grid[r] ?? [];
    const cell = (c: EntryColumn) => (mapping[c] === undefined ? "" : String(cells[mapping[c]!] ?? "").trim());
    if (!used.some((c) => cell(c))) { skipped++; continue; }
    const first = cells.map((v) => String(v ?? "").trim()).find(Boolean) ?? "";
    if (!cell("date") && SUMMARY.test(fold(first))) { skipped++; continue; }
    const problems: string[] = [];

    // kind and amount
    let kind: ImportKind | "" = "";
    let amount = "";
    const money = (raw: string) => {
      const p = parseAmount(raw);
      if (p === null) return null;
      if (!p.ok) { problems.push(p.message); return null; }
      return p;
    };
    if (mapping.income !== undefined || mapping.expense !== undefined) {
      const inn = money(cell("income")), out = money(cell("expense"));
      const has = (p: ReturnType<typeof money>) => p && p.digits !== "0";
      if (has(inn) && has(out)) problems.push("Dòng có cả tiền thu và tiền chi. Tách thành hai dòng.");
      else if (has(inn)) { kind = "INCOME"; amount = inn!.digits; }
      else if (has(out)) { kind = "EXPENSE"; amount = out!.digits; }
    }
    if (!amount && mapping.amount !== undefined) {
      const p = money(cell("amount"));
      if (p) {
        amount = p.digits;
        if (defaults.kind === "SIGN" && mapping.kind === undefined) kind = p.negative ? "EXPENSE" : "INCOME";
        else if (p.negative) problems.push("Số tiền âm. Ghi số dương và ghi rõ loại ở cột Loại.");
      }
    }
    if (mapping.kind !== undefined && cell("kind")) {
      const k = kindOf(cell("kind"));
      if (!k) problems.push(`Không hiểu loại “${cell("kind")}”. Dùng Thu, Chi, Phải thu hoặc Phải trả.`);
      else kind = k;
    }
    if (!kind && defaults.kind && defaults.kind !== "SIGN") kind = defaults.kind;
    if (!problems.length && !kind) problems.push("Chưa rõ là thu, chi hay công nợ. Chọn cột Loại hoặc chọn loại cho mọi dòng.");
    if (!problems.length && (!amount || amount === "0")) problems.push("Thiếu số tiền.");

    // date and due date
    const rawDate = cell("date");
    const date = rawDate ? dayOf(rawDate) : null;
    if (!rawDate) problems.push("Thiếu ngày.");
    else if (!date) problems.push(`“${rawDate}” không phải ngày (dùng ngày/tháng/năm).`);
    const rawDue = cell("dueDate");
    const dueDate = rawDue ? dayOf(rawDue) : null;
    if (rawDue && !dueDate) problems.push(`Hạn “${rawDue}” không phải ngày.`);

    // paid and how
    const isDebt = kind === "RECEIVABLE" || kind === "PAYABLE";
    let paid = !isDebt && defaults.paid === "yes";
    if (mapping.paid !== undefined) {
      const p = paidOf(cell("paid"));
      if (p === null) problems.push(`Không hiểu “${cell("paid")}” ở cột Đã thanh toán. Dùng “Đã” hoặc “Chưa”.`);
      else if (p !== undefined) paid = p;
    }
    let method: "CASH" | "BANK" | "" = defaults.method;
    if (mapping.method !== undefined) {
      const m = methodOf(cell("method"));
      if (m === null) problems.push(`Không hiểu hình thức “${cell("method")}”. Dùng “Tiền mặt” hoặc “Chuyển khoản”.`);
      else if (m) method = m;
    }

    rows.push({
      line: r + 1, kind, date: date ?? "", title: cell("title"), party: cell("party"), amount, category: cell("category"),
      dueDate: dueDate ?? "", paid, method: paid ? method : "", reference: cell("reference"), note: cell("note"), problems,
    });
  }
  return { rows, skipped };
}

/** What the server receives: rows that could not be read carry their reason and are logged as errors, never imported. */
export const toServerRows = (rows: EntryRow[]) =>
  rows.map(({ problems, ...r }) => ({ ...r, ...(problems.length ? { problem: problems.join(" ") } : {}) }));

export type ServerItem = { line: number; status: "NEW" | "DUPLICATE" | "SUSPECT" | "INVALID"; message: string; warnings: string[]; entryId: string | null };
export const STATUS_TEXT: Record<ServerItem["status"], string> = { NEW: "Sẽ nhập", SUSPECT: "Có thể trùng", DUPLICATE: "Đã nhập trước · bỏ qua", INVALID: "Lỗi" };

/** The rows to give back to the accountant: the original cells of each problem row plus the reason, ready to fix and import again. */
export function errorSheet(grid: Grid, headerRow: number, reasons: Map<number, string>): string[][] {
  const width = Math.max(0, ...grid.map((r) => (r ?? []).length));
  const pad = (r: string[]) => Array.from({ length: width }, (_, i) => String(r?.[i] ?? ""));
  const out = [[...pad(grid[headerRow] ?? []), "Dòng trong tệp", "Lý do chưa nhập"]];
  for (const [line, reason] of [...reasons.entries()].sort((a, b) => a[0] - b[0])) out.push([...pad(grid[line - 1] ?? []), String(line), reason]);
  return out;
}

/** The sample file offered for download: the columns this page recognises by themselves, with one row of each kind. */
export const TEMPLATE: string[][] = [
  ["Loại", "Ngày", "Nội dung", "Người nhận / người trả", "Số tiền", "Nhóm", "Hạn thanh toán", "Đã thanh toán", "Hình thức", "Số chứng từ", "Ghi chú"],
  ["Chi", "15/10/2026", "Mua giấy in", "Nhà sách ABC", "350.000", "Văn phòng", "", "Đã", "Tiền mặt", "PC-001", ""],
  ["Thu", "16/10/2026", "Thu tiền dịch vụ tháng 10", "Công ty XYZ", "12.000.000", "Doanh thu", "", "Đã", "Chuyển khoản", "", ""],
  ["Phải trả", "17/10/2026", "Mua vật tư chưa trả", "Cửa hàng vật tư Minh", "5.400.000", "Vật tư", "30/11/2026", "Chưa", "", "", ""],
  ["Phải thu", "18/10/2026", "Khách còn nợ tiền dịch vụ", "Công ty XYZ", "3.000.000", "Doanh thu", "20/11/2026", "Chưa", "", "", ""],
];

/** One import confirmation id per checked file + columns + choices: a double click or a retry sends the same id. */
export const newBatchId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));

/** One Excel cell as text: dates as yyyy-mm-dd, a formula as its last computed value, a link as its text. */
export function cellText(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? "" : raw.toISOString().slice(0, 10);
  if (typeof raw === "object") {
    const o = raw as { richText?: { text: string }[]; result?: unknown; text?: unknown; error?: unknown };
    if (Array.isArray(o.richText)) return o.richText.map((t) => t.text).join("");
    if ("result" in o) return cellText(o.result);
    if ("text" in o) return cellText(o.text);
    return "";
  }
  return String(raw);
}

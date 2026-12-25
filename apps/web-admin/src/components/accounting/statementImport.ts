/**
 * Pure helpers for importing a bank statement by hand (no React, no network).
 *
 * IMPORTANT — format honesty: the real ACB export layout has NOT been verified against a real file yet. So nothing
 * here claims to be "the ACB format". Columns are recognised by generic header names and the accountant can always
 * correct the mapping before anything is stored. Once a real statement is verified, add its exact header names to
 * `SYNONYMS` and a fixture to the tests.
 */
export type Grid = string[][];
export type ColumnKey = "date" | "description" | "reference" | "debit" | "credit" | "amount" | "direction" | "balance";
export type Mapping = Partial<Record<ColumnKey, number>>;

export const COLUMN_LABELS: Record<ColumnKey, string> = {
  date: "Ngày giao dịch",
  description: "Nội dung",
  reference: "Mã tham chiếu",
  debit: "Tiền ra (ghi nợ)",
  credit: "Tiền vào (ghi có)",
  amount: "Số tiền (một cột)",
  direction: "Chiều (vào/ra)",
  balance: "Số dư sau giao dịch",
};

/** Generic header names (accent-free, lower-case). Order matters: first match wins. */
export const SYNONYMS: Record<ColumnKey, string[]> = {
  date: ["ngay giao dich", "ngay gd", "ngay hach toan", "ngay", "transaction date", "posting date", "date"],
  description: ["noi dung giao dich", "noi dung", "dien giai", "mo ta", "chi tiet", "description", "details", "narrative"],
  reference: ["so tham chieu", "ma tham chieu", "ma giao dich", "so giao dich", "so but toan", "so chung tu", "reference", "ref no", "ref"],
  debit: ["so tien ghi no", "ghi no", "tien ra", "so tien chi", "rut ra", "chi ra", "debit", "withdrawal"],
  credit: ["so tien ghi co", "ghi co", "tien vao", "so tien thu", "nop vao", "thu vao", "credit", "deposit"],
  amount: ["so tien giao dich", "so tien", "amount"],
  direction: ["loai giao dich", "chieu", "dr/cr", "d/c", "direction"],
  balance: ["so du sau giao dich", "so du cuoi", "so du", "balance"],
};

export const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Look for a header row in the first rows; returns null when nothing looks like a statement. */
export function detectHeader(grid: Grid, scan = 40): { headerRow: number; mapping: Mapping } | null {
  for (let r = 0; r < Math.min(grid.length, scan); r++) {
    const mapping: Mapping = {};
    const used = new Set<number>();
    const cells = grid[r].map(fold);
    (Object.keys(SYNONYMS) as ColumnKey[]).forEach((key) => {
      for (const name of SYNONYMS[key]) {
        const idx = cells.findIndex((c, i) => !used.has(i) && c === name);
        if (idx >= 0) {
          mapping[key] = idx;
          used.add(idx);
          return;
        }
      }
      // a looser pass: header contains the phrase (e.g. "Số tiền ghi nợ (VND)")
      for (const name of SYNONYMS[key]) {
        if (name.length < 6) continue;
        const idx = cells.findIndex((c, i) => !used.has(i) && c.includes(name));
        if (idx >= 0) {
          mapping[key] = idx;
          used.add(idx);
          return;
        }
      }
    });
    if (mapping.date !== undefined && (mapping.debit !== undefined || mapping.credit !== undefined || mapping.amount !== undefined))
      return { headerRow: r, mapping };
  }
  return null;
}

/** "1.234.567" / "1,234,567" / "1 234 567" / "1.234.567,00" → "1234567"; anything with a real fraction is refused. */
export function parseAmount(raw: string): { ok: true; digits: string; negative: boolean } | { ok: false; message: string } | null {
  let s = String(raw ?? "").replace(/[\s ₫đVNDvnd]/g, "");
  if (s === "") return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) s = s.slice(1);
  if (!/^[\d.,]+$/.test(s)) return { ok: false, message: `“${raw}” không phải là số tiền.` };
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  let integer = s, fraction = "";
  const sep = Math.max(lastDot, lastComma);
  if (sep >= 0) {
    const after = s.slice(sep + 1);
    const kind = s[sep];
    const count = (s.match(kind === "." ? /\./g : /,/g) || []).length;
    const other = kind === "." ? lastComma : lastDot;
    const isDecimal = other >= 0 || (count === 1 && after.length !== 3) ; // "1.234" is thousands, "1.5" / "1.50" is decimal
    if (isDecimal) {
      integer = s.slice(0, sep);
      fraction = after;
    }
  }
  integer = integer.replace(/[.,]/g, "");
  if (!/^\d+$/.test(integer || "0")) return { ok: false, message: `“${raw}” không phải là số tiền.` };
  if (fraction && /[1-9]/.test(fraction)) return { ok: false, message: `“${raw}” có phần lẻ. Chỉ nhận số tiền VND nguyên.` };
  const digits = integer.replace(/^0+(?=\d)/, "") || "0";
  if (digits.length > 12) return { ok: false, message: `“${raw}” vượt giới hạn 999.999.999.999.` };
  return { ok: true, digits, negative };
}

/** dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy and yyyy-mm-dd (optionally followed by a time) → yyyy-mm-dd, or null. */
export function parseDate(raw: string): string | null {
  const s = String(raw ?? "").trim();
  let y: number, m: number, d: number;
  let hit = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/);
  if (hit) [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else if ((hit = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[T ].*)?$/))) [d, m, y] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else return null;
  // day 32+ makes an Invalid Date (toISOString would throw): refuse it before building the date
  if (y < 2000 || y > 2099 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const t = new Date(iso + "T00:00:00Z");
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : null;
}

export type StatementRow = {
  line: number; // 1-based row number in the file, as the accountant sees it
  date: string;
  description: string;
  reference: string;
  direction: "IN" | "OUT" | "";
  amount: string;
  balanceAfter: string;
  problems: string[];
};

const SUMMARY_LINE = /^(tong|cong|total|so du dau|so du cuoi|opening|closing|cong phat sinh)/;
const IN_WORDS = ["cr", "c", "credit", "ghi co", "co", "vao", "thu", "in"];
const OUT_WORDS = ["dr", "d", "debit", "ghi no", "no", "ra", "chi", "out"];

/** Turn the grid below the header into rows. Rows with neither a date nor an amount (blank lines, totals) are skipped. */
export function parseRows(grid: Grid, headerRow: number, mapping: Mapping): { rows: StatementRow[]; skipped: number; notes: string[] } {
  const rows: StatementRow[] = [];
  const notes: string[] = [];
  let skipped = 0;
  const cell = (row: string[], key: ColumnKey) => (mapping[key] === undefined ? "" : String(row[mapping[key]!] ?? "").trim());
  const hasSplit = mapping.debit !== undefined || mapping.credit !== undefined;
  if (!hasSplit && mapping.amount !== undefined && mapping.direction === undefined)
    notes.push("Chỉ có một cột số tiền và không có cột chiều: số tiền ÂM được hiểu là tiền ra, số tiền dương là tiền vào. Hãy kiểm tra.");
  for (let i = headerRow + 1; i < grid.length; i++) {
    const src = grid[i];
    const r: StatementRow = { line: i + 1, date: "", description: cell(src, "description"), reference: cell(src, "reference"), direction: "", amount: "", balanceAfter: "", problems: [] };
    const rawDate = cell(src, "date");
    const money = (key: ColumnKey) => (mapping[key] === undefined ? null : parseAmount(cell(src, key)));
    const debit = money("debit"), credit = money("credit"), single = money("amount");
    const anyMoney = [debit, credit, single].some((m) => m && (!m.ok || m.digits !== "0"));
    // Blank lines and summary lines (totals, opening/closing balance) carry no transaction: skip them, but only when
    // they say so in plain words. Any other line without a date is a problem the accountant must see.
    if ((!rawDate && !anyMoney) || (!rawDate && SUMMARY_LINE.test(fold(r.description)))) {
      skipped++;
      continue;
    }
    const date = parseDate(rawDate);
    if (!date) r.problems.push(rawDate ? `Ngày “${rawDate}” không hiểu được (dùng dd/mm/yyyy hoặc yyyy-mm-dd).` : "Thiếu ngày giao dịch.");
    else r.date = date;
    const bad = [debit, credit, single].find((m) => m && !m.ok);
    if (bad && !bad.ok) r.problems.push(bad.message);
    else if (hasSplit) {
      const out = debit && debit.ok && debit.digits !== "0" ? debit.digits : "";
      const inn = credit && credit.ok && credit.digits !== "0" ? credit.digits : "";
      if (out && inn) r.problems.push("Dòng có cả tiền vào và tiền ra.");
      else if (!out && !inn) r.problems.push("Dòng không có số tiền.");
      else {
        r.direction = out ? "OUT" : "IN";
        r.amount = out || inn;
      }
    } else if (single && single.ok) {
      if (single.digits === "0") r.problems.push("Số tiền bằng 0.");
      else {
        const word = fold(cell(src, "direction"));
        if (mapping.direction !== undefined && cell(src, "direction") !== "") {
          if (IN_WORDS.includes(word)) r.direction = "IN";
          else if (OUT_WORDS.includes(word)) r.direction = "OUT";
          else r.problems.push(`Chiều “${cell(src, "direction")}” không hiểu được (vào/ra, Cr/Dr).`);
        } else r.direction = single.negative ? "OUT" : "IN";
        r.amount = single.digits;
      }
    } else r.problems.push("Chưa chọn cột số tiền.");
    const bal = mapping.balance === undefined ? null : parseAmount(cell(src, "balance"));
    if (bal && !bal.ok) r.problems.push(bal.message);
    else if (bal && bal.ok) r.balanceAfter = (bal.negative && bal.digits !== "0" ? "-" : "") + bal.digits;
    rows.push(r);
  }
  return { rows, skipped, notes };
}

/** Checks that every balance equals the previous one plus the line's signed amount (either file order). */
export function checkBalances(rows: StatementRow[]): { order: "ASC" | "DESC" | "UNKNOWN"; warnings: { line: number; message: string }[] } {
  const signed = (r: StatementRow) => (r.direction === "IN" ? BigInt(r.amount) : -BigInt(r.amount));
  const usable = rows.filter((r) => r.balanceAfter !== "" && r.amount !== "" && r.direction !== "");
  if (usable.length < 2) return { order: "UNKNOWN", warnings: [] };
  const run = (order: "ASC" | "DESC") => {
    const bad: { line: number; message: string }[] = [];
    let good = 0;
    for (let i = 1; i < usable.length; i++) {
      const [older, newer] = order === "ASC" ? [usable[i - 1], usable[i]] : [usable[i], usable[i - 1]];
      if (BigInt(older.balanceAfter) + signed(newer) === BigInt(newer.balanceAfter)) good++;
      else bad.push({ line: usable[i].line, message: `Số dư không khớp với dòng liền trước (dòng ${usable[i - 1].line}). Có thể thiếu dòng giao dịch ở giữa hoặc sao kê bị sắp xếp lại.` });
    }
    return { good, bad };
  };
  const asc = run("ASC"), desc = run("DESC");
  const pick = asc.good >= desc.good ? { order: "ASC" as const, ...asc } : { order: "DESC" as const, ...desc };
  return { order: pick.order, warnings: pick.bad };
}

/** Minimal CSV reader (quotes, , ; tab delimiters). */
export function parseCsv(text: string): Grid {
  const clean = text.replace(/^﻿/, "");
  // Statements start with title lines that have no delimiter, so look at several lines: the delimiter that splits
  // the most lines into 3+ fields wins (ties: the widest line).
  const sample = clean.split(/\r?\n/).filter((l) => l.trim()).slice(0, 25);
  const delimiter = [",", ";", "\t"]
    .map((d) => [d, sample.filter((l) => l.split(d).length >= 3).length, Math.max(...sample.map((l) => l.split(d).length))] as const)
    .sort((x, y) => y[1] - x[1] || y[2] - x[2])[0][0];
  const out: Grid = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(field); out.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); out.push(row); }
  return out.filter((r) => r.some((c) => c.trim() !== ""));
}

/** Payload rows for the server (only valid rows; the caller must refuse to send when any row has problems). */
export const toServerRows = (rows: StatementRow[]) =>
  rows.map((r) => ({
    date: r.date,
    direction: r.direction,
    amount: r.amount,
    description: r.description,
    ...(r.reference ? { reference: r.reference } : {}),
    ...(r.balanceAfter !== "" ? { balanceAfter: r.balanceAfter } : {}),
  }));

export const CHUNK = 500;
export const chunk = <T,>(items: T[], size = CHUNK): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

/** Remember a mapping per account by HEADER TEXT (robust to column reordering). */
export const mappingToHeaders = (mapping: Mapping, header: string[]): Record<string, string> =>
  Object.fromEntries((Object.entries(mapping) as [ColumnKey, number][]).filter(([, i]) => header[i] !== undefined).map(([k, i]) => [k, header[i]]));
export const mappingFromHeaders = (saved: Record<string, string>, header: string[]): Mapping => {
  const out: Mapping = {};
  for (const [key, label] of Object.entries(saved)) {
    const idx = header.findIndex((h) => h === label);
    if (idx >= 0) out[key as ColumnKey] = idx;
  }
  return out;
};

export const classLabels: Record<string, string> = {
  UNCLASSIFIED: "Chưa phân loại",
  FUNDING: "Tiền nhận từ người nạp tiền",
  REVENUE: "Doanh thu kinh doanh",
  EXPENSE: "Chi phí kinh doanh",
  PURCHASE: "Mua hàng",
  ADVANCE: "Tạm ứng",
  INTERNAL_TRANSFER: "Chuyển nội bộ",
  ADVANCE_RETURN: "Thu hồi tạm ứng (nhân viên trả lại)",
  PERSONAL: "Khoản riêng của chủ tài khoản",
};
/** Which labels make sense for a statement direction (mirrors the server rule). */
export const allowedLabels = (direction: "IN" | "OUT", scrap = true) =>
  Object.keys(classLabels).filter((k) => !(direction === "OUT" && ["FUNDING", "REVENUE", "ADVANCE_RETURN"].includes(k)) && !(direction === "IN" && ["EXPENSE", "PURCHASE", "ADVANCE"].includes(k)) && (scrap || k !== "PURCHASE")); // B242: no "Mua hàng" with the scrap trade off

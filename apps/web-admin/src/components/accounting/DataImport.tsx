"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { authFetch, getToken } from "@/lib/auth";
import { money, dateLabel, inputStyle, buttonStyle, primaryStyle } from "./types";
import { parseCsv, type Grid } from "./statementImport";
import {
  COLUMN_LABEL, COLUMN_ORDER, DEFAULTS, KIND_LABEL, MAX_FILE, MAX_ROWS, STATUS_TEXT, TEMPLATE,
  cellText, detectEntryHeader, errorSheet, newBatchId, parseEntryRows, toServerRows,
  type EntryColumn, type EntryDefaults, type EntryMapping, type ServerItem,
} from "./entryImport";
import { AccountingChecking, AccountingForbidden, requestAccountingEntry, useClientRole } from "./AccountingShell";
import { StateBlock } from "../calm/StateBlock";
import DocumentInbox from "./DocumentInbox";
import MissingDocuments from "./MissingDocuments";
import LedgerExportCard from "./LedgerExportCard";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Preview = {
  summary: { total: number; new: number; duplicate: number; suspect: number; invalid: number };
  items: ServerItem[];
  bankAccounts: { id: string; name: string }[];
  sameFileBefore: { id: string; fileName: string; at: string; created: number; byName: string } | null;
};
type Result = { importId: string; already: boolean; rowCount: number; created: number; duplicates: number; failed: number; rows: { line: number; outcome: string; message: string; entryId: string | null }[] };
type Logged = { id: string; fileName: string; source: string; rowCount: number; created: number; duplicates: number; failed: number; createdAt: string; byName: string };
type LoggedRow = { line: number; outcome: "CREATED" | "DUPLICATE" | "ERROR"; message: string; entryId: string | null; title: string | null; amount: string | null };
const OUTCOME: Record<LoggedRow["outcome"], string> = { CREATED: "Đã nhập", DUPLICATE: "Trùng · bỏ qua", ERROR: "Lỗi" };
const SOURCE: Record<string, string> = { EXCEL: "Excel", CSV: "CSV", GOOGLE_SHEETS_EXPORT: "Google Sheets (tải về)" };

async function call(path: string, body?: unknown) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/accounting${path}`, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra.");
  return data;
}

async function downloadXlsx(fileName: string, rows: string[][]) {
  const ExcelJS = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Du lieu");
  rows.forEach((r) => sheet.addRow(r));
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((c) => { c.width = 18; });
  const buffer = await book.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const HOW_TO = [
  "Chọn tệp Excel (.xlsx) hoặc CSV có các khoản thu, chi, phải thu, phải trả. Chưa có mẫu? Bấm “Tải tệp mẫu”.",
  "Kiểm tra cột: hệ thống tự nhận cột theo tiêu đề; sai thì chọn lại. Thiếu cột nào thì chọn giá trị chung cho mọi dòng.",
  "Xem trước: mỗi dòng ghi rõ sẽ nhập, có thể trùng, đã nhập trước hay lỗi. Chưa có gì được lưu ở bước này.",
  "Bấm “Nhập dữ liệu”. Các dòng hợp lệ thành hồ sơ thu chi, công nợ như ghi tay. Dòng lỗi tải về để sửa rồi nhập lại.",
];

/** "Chứng từ & dữ liệu" (master plan, Giai đoạn 2): Excel / CSV / Google Sheets đã tải về → xem trước → nhập vào hồ sơ thật. */
export default function DataImport() {
  const role = useClientRole();
  const router = useRouter();
  const [sheets, setSheets] = useState<{ name: string; grid: Grid }[] | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [fileName, setFileName] = useState("");
  const [fileHash, setFileHash] = useState("");
  const [fromSheets, setFromSheets] = useState(false);
  const [headerRow, setHeaderRow] = useState(0);
  const [mapping, setMapping] = useState<EntryMapping>({});
  const [detected, setDetected] = useState(false);
  const [defaults, setDefaults] = useState<EntryDefaults>(DEFAULTS);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [checking, setChecking] = useState(false);
  const [include, setInclude] = useState<number[]>([]);
  const [accountId, setAccountId] = useState("");
  const [batchId, setBatchId] = useState(newBatchId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ result: Result; fileName: string; grid: Grid; headerRow: number } | null>(null);
  const [log, setLog] = useState<Logged[] | null>(null);
  const [openLog, setOpenLog] = useState<{ id: string; rows: LoggedRow[] } | null>(null);
  const sequence = useRef(0);
  const allowed = role === "ACCOUNTANT" || role === "SUPER_ADMIN";

  const loadLog = useCallback(async () => {
    try { setLog((await call("/imports")).data); } catch { setLog([]); }
  }, []);
  useEffect(() => { if (allowed) void loadLog(); }, [allowed, loadLog]);
  useEffect(() => {
    const reset = () => { setSheets(null); setPreview(null); setResult(null); setLog(null); setOpenLog(null); };
    window.addEventListener("auth-logout", reset);
    window.addEventListener("auth-account-changed", reset);
    return () => { window.removeEventListener("auth-logout", reset); window.removeEventListener("auth-account-changed", reset); };
  }, []);

  const grid = sheets?.[sheetIndex]?.grid ?? null;
  const parsed = useMemo(() => (grid ? parseEntryRows(grid, headerRow, mapping, defaults) : null), [grid, headerRow, mapping, defaults]);
  const tooMany = (parsed?.rows.length ?? 0) > MAX_ROWS;
  const mappedEnough = mapping.date !== undefined && (mapping.amount !== undefined || mapping.income !== undefined || mapping.expense !== undefined);

  // Ask the server what an import would do (writes nothing). Every new answer gets a new confirmation id.
  useEffect(() => {
    setPreview(null);
    if (!parsed || !parsed.rows.length || !mappedEnough || tooMany || !fileHash) return;
    const mine = ++sequence.current;
    setChecking(true);
    const timer = setTimeout(async () => {
      try {
        const p = (await call("/imports/preview", { fileHash, rows: toServerRows(parsed.rows), ...(accountId ? { accountId } : {}) })) as Preview;
        if (mine === sequence.current) { setPreview(p); setError(""); setInclude([]); setBatchId(newBatchId()); }
      } catch (e) {
        if (mine === sequence.current) setError(e instanceof Error ? e.message : "Chưa kiểm tra được với hệ thống.");
      } finally {
        if (mine === sequence.current) setChecking(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [parsed, mappedEnough, tooMany, fileHash, accountId]);

  function applyGrid(g: Grid) {
    const found = detectEntryHeader(g);
    setHeaderRow(found?.headerRow ?? 0);
    setMapping(found?.mapping ?? {});
    setDetected(Boolean(found));
  }

  async function onFile(file: File) {
    setError(""); setResult(null); setPreview(null); setSheets(null); setDefaults(DEFAULTS); setAccountId("");
    try {
      if (file.size > MAX_FILE) throw Error("Tệp tối đa 5MB. Chia tệp thành nhiều phần.");
      const bytes = await file.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      setFileHash(Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join(""));
      let found: { name: string; grid: Grid }[];
      if (/\.csv$/i.test(file.name) || file.type === "text/csv") found = [{ name: "CSV", grid: parseCsv(new TextDecoder("utf-8").decode(bytes)) }];
      else if (/\.xlsx$/i.test(file.name)) {
        const ExcelJS = await import("exceljs");
        const book = new ExcelJS.Workbook();
        await book.xlsx.load(bytes);
        found = book.worksheets.slice(0, 20).map((sheet) => {
          const g: Grid = [];
          sheet.eachRow({ includeEmpty: true }, (row, index) => {
            const cells: string[] = [];
            for (let c = 1; c <= Math.max(row.cellCount, sheet.columnCount); c++) cells.push(cellText(row.getCell(c).value));
            g[index - 1] = cells;
          });
          return { name: sheet.name, grid: Array.from(g, (r) => r ?? []) };
        });
      } else throw Error("Chỉ nhận tệp .xlsx hoặc .csv. Tệp .xls cũ: mở bằng Excel rồi lưu lại dạng .xlsx.");
      const first = Math.max(0, found.findIndex((s) => s.grid.some((r) => r.some(Boolean))));
      if (!found.length || !found[first].grid.length) throw Error("Tệp trống.");
      setSheets(found); setSheetIndex(first); setFileName(file.name); setFromSheets(false);
      applyGrid(found[first].grid);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đọc được tệp.");
    }
  }

  function setColumn(key: EntryColumn, value: string) {
    const next = { ...mapping };
    if (value === "") delete next[key]; else next[key] = Number(value);
    setMapping(next);
  }

  const reasons = useMemo(() => {
    const m = new Map<number, string>();
    for (const r of parsed?.rows ?? []) if (r.problems.length) m.set(r.line, r.problems.join(" "));
    for (const i of preview?.items ?? []) if (i.status === "INVALID" && !m.has(i.line)) m.set(i.line, i.message);
    return m;
  }, [parsed, preview]);

  async function confirm() {
    if (!parsed || !preview || busy) return;
    setBusy(true); setError("");
    try {
      const r = (await call("/imports", {
        batchId, fileName, fileHash, source: fromSheets ? "GOOGLE_SHEETS_EXPORT" : /\.csv$/i.test(fileName) ? "CSV" : "EXCEL",
        mapping: Object.fromEntries(Object.entries(mapping).map(([k, v]) => [k, (grid?.[headerRow] ?? [])[v as number] || `Cột ${(v as number) + 1}`])),
        rows: toServerRows(parsed.rows), includeSuspects: include, ...(accountId ? { accountId } : {}),
      })) as Result;
      setResult({ result: r, fileName, grid: grid!, headerRow });
      setSheets(null); setPreview(null);
      await loadLog();
    } catch (e) {
      setError(`${e instanceof Error ? e.message : "Không nhập được."} Bấm lại là an toàn: dòng đã lưu không bị nhập hai lần.`);
    } finally {
      setBusy(false);
    }
  }

  async function showLog(id: string) {
    if (openLog?.id === id) return setOpenLog(null);
    try { setOpenLog({ id, rows: (await call(`/imports/${id}`)).rows }); } catch (e) { setError(e instanceof Error ? e.message : "Chưa mở được lần nhập."); }
  }
  function openEntry(id: string) {
    requestAccountingEntry(id);
    router.push("/accounting");
  }

  if (role === null) return <AccountingChecking />;
  if (!allowed) return <AccountingForbidden role={role} sentence="Chỉ kế toán và chủ công ty được nhập dữ liệu kế toán." />;

  const header = grid?.[headerRow] ?? [];
  const byLine = new Map((preview?.items ?? []).map((i) => [i.line, i]));
  const toImport = preview ? preview.summary.new + include.length : 0;
  const bankRows = (parsed?.rows ?? []).filter((r) => r.paid && r.method === "BANK" && !r.problems.length).length;
  const ordered = parsed ? [...parsed.rows].sort((a, b) => rank(byLine.get(a.line)?.status, a.problems.length) - rank(byLine.get(b.line)?.status, b.problems.length) || a.line - b.line) : [];

  return (
    <div className="space-y-4">
      <header>
        <h1 className="acct-h2">Chứng từ &amp; dữ liệu</h1>
        <p className="acct-muted text-sm leading-6">Giấy tờ của công ty để trong Kho tài liệu ngay dưới đây. Sổ thu chi, công nợ đang ghi trên Excel thì đưa vào hệ thống ở phần sau: tệp chỉ được đọc trên máy của bạn để xem trước; <strong className="acct-strong">chưa có gì được lưu cho tới khi bạn bấm “Nhập dữ liệu”</strong>.</p>
      </header>

      {/* the missing-document row of Cần xử lý (B257; was the card "Khoản thiếu hóa đơn" on Hôm nay) leads here: those records come first */}
      <MissingDocuments />

      <DocumentInbox />

      <section className="acct-card space-y-3" aria-labelledby="imp-title">
        <h2 id="imp-title" className="acct-h3">Nhập thu chi, công nợ từ Excel</h2>
        <ol className="acct-howto" aria-label="Các bước làm">
          {HOW_TO.map((step, index) => <li key={step}><span className="acct-step-no" aria-hidden="true">{index + 1}</span><span>{step}</span></li>)}
        </ol>
        <p className="acct-info text-sm"><strong>Dữ liệu đang ở Google Sheets?</strong> Mở bảng tính › Tệp › Tải xuống › Microsoft Excel (.xlsx), rồi chọn tệp đó ở đây. Hệ thống chưa kết nối thẳng với Google Sheets nên không tự đồng bộ: mỗi lần cập nhật, tải tệp mới về và nhập lại (dòng đã nhập sẽ được bỏ qua).</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="acct-label">Tệp Excel hoặc CSV
            <input aria-label="Chọn tệp Excel hoặc CSV" type="file" accept=".xlsx,.csv" disabled={busy} className={`${inputStyle} py-2`} onChange={(e) => { if (e.target.files?.[0]) void onFile(e.target.files[0]); e.target.value = ""; }} />
          </label>
          <button type="button" className={buttonStyle} onClick={() => void downloadXlsx("mau-nhap-thu-chi.xlsx", TEMPLATE)}>Tải tệp mẫu</button>
        </div>
        {error && <p role="alert" className="acct-alert">{error}</p>}
      </section>

      {result && (
        <section className="acct-card space-y-2" aria-labelledby="imp-result">
          <h2 id="imp-result" className="acct-h3">Kết quả nhập “{result.fileName}”</h2>
          <p role="status" className="acct-notice">
            {result.result.already ? "Lần nhập này đã được lưu trước đó (không ghi thêm). " : ""}
            Đã nhập <strong>{result.result.created}</strong> hồ sơ · bỏ qua <strong>{result.result.duplicates}</strong> dòng trùng · <strong>{result.result.failed}</strong> dòng lỗi.
          </p>
          {result.result.rows.some((r) => r.outcome === "CREATED" && /chưa (khai báo|chọn) tài khoản/.test(r.message)) && (
            <p className="acct-warn text-sm">Một số khoản chuyển khoản đã được ghi hồ sơ nhưng chưa ghi tiền vì công ty chưa có tài khoản ngân hàng trong sổ. Ghi tiền sau trong từng hồ sơ.</p>
          )}
          <div className="flex flex-wrap gap-3">
            {result.result.failed > 0 && (
              <button type="button" className={buttonStyle} onClick={() => void downloadXlsx(`loi-${result.fileName.replace(/\.(xlsx|csv)$/i, "")}.xlsx`, errorSheet(result.grid, result.headerRow, new Map(result.result.rows.filter((r) => r.outcome === "ERROR").map((r) => [r.line, r.message]))))}>Tải danh sách lỗi ({result.result.failed} dòng)</button>
            )}
            <button type="button" className={buttonStyle} onClick={() => void showLog(result.result.importId)}>Xem từng dòng</button>
          </div>
        </section>
      )}

      {sheets && grid && parsed && (
        <div className="space-y-3">
          <fieldset className="acct-fieldset">
            <legend>Bước 1 · Kiểm tra cột</legend>
            <p className="acct-caption">
              Tệp “{fileName}”. {detected ? "Đã tự nhận cột theo tiêu đề. Kiểm tra lại, sai thì chọn lại." : "Chưa tự nhận được cột. Chọn hàng tiêu đề và cột tương ứng."}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sheets.length > 1 && (
                <label className="acct-label">Trang tính
                  <select className={inputStyle} value={sheetIndex} onChange={(e) => { const i = Number(e.target.value); setSheetIndex(i); applyGrid(sheets[i].grid); }}>
                    {sheets.map((s, i) => <option key={i} value={i}>{s.name}</option>)}
                  </select>
                </label>
              )}
              <label className="acct-label">Hàng tiêu đề
                <select className={inputStyle} value={headerRow} onChange={(e) => { setHeaderRow(Number(e.target.value)); setMapping({}); setDetected(false); }}>
                  {grid.slice(0, 15).map((_, i) => <option key={i} value={i}>Hàng {i + 1}: {(grid[i] || []).filter(Boolean).slice(0, 3).join(" · ").slice(0, 40) || "(trống)"}</option>)}
                </select>
              </label>
              {COLUMN_ORDER.map((key) => (
                <label key={key} className="acct-label">{COLUMN_LABEL[key]}
                  <select className={inputStyle} value={mapping[key] ?? ""} onChange={(e) => setColumn(key, e.target.value)}>
                    <option value="">— không có —</option>
                    {header.map((h, i) => <option key={i} value={i}>{h || `Cột ${i + 1}`}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mapping.kind === undefined && mapping.income === undefined && mapping.expense === undefined && (
                <label className="acct-label">Loại cho mọi dòng (tệp không có cột Loại)
                  <select className={inputStyle} value={defaults.kind} onChange={(e) => setDefaults({ ...defaults, kind: e.target.value as EntryDefaults["kind"] })}>
                    <option value="">Chọn…</option>
                    <option value="EXPENSE">Chi</option>
                    <option value="INCOME">Thu</option>
                    <option value="PAYABLE">Phải trả</option>
                    <option value="RECEIVABLE">Phải thu</option>
                    <option value="SIGN">Theo dấu số tiền (âm là chi, dương là thu)</option>
                  </select>
                </label>
              )}
              {mapping.paid === undefined && (
                <label className="acct-label">Các khoản thu, chi trong tệp
                  <select className={inputStyle} value={defaults.paid} onChange={(e) => setDefaults({ ...defaults, paid: e.target.value as EntryDefaults["paid"] })}>
                    <option value="no">Chưa thu/chi: chỉ ghi hồ sơ</option>
                    <option value="yes">Đã thu/chi rồi: ghi luôn tiền</option>
                  </select>
                </label>
              )}
              {mapping.method === undefined && (defaults.paid === "yes" || mapping.paid !== undefined) && (
                <label className="acct-label">Hình thức cho mọi dòng đã thanh toán
                  <select className={inputStyle} value={defaults.method} onChange={(e) => setDefaults({ ...defaults, method: e.target.value as EntryDefaults["method"] })}>
                    <option value="">Chọn…</option>
                    <option value="CASH">Tiền mặt</option>
                    <option value="BANK">Chuyển khoản</option>
                  </select>
                </label>
              )}
              <label className="acct-label acct-check" style={{ alignSelf: "end" }}>
                <input type="checkbox" checked={fromSheets} onChange={(e) => setFromSheets(e.target.checked)} /> Tệp tải về từ Google Sheets
              </label>
            </div>
            {!mappedEnough && <p className="acct-warn-text mt-2 text-xs">Cần ít nhất cột Ngày và cột tiền (Số tiền, hoặc cột tiền thu / tiền chi).</p>}
          </fieldset>

          {mappedEnough && (
            <fieldset className="acct-fieldset">
              <legend>Bước 2 · Xem trước và kiểm tra lỗi, trùng</legend>
              <p className="text-sm" role="status" aria-live="polite">
                {parsed.rows.length} dòng dữ liệu{parsed.skipped ? ` · bỏ qua ${parsed.skipped} dòng trống/dòng tổng` : ""}
                {preview ? ` · sẽ nhập ${preview.summary.new} · có thể trùng ${preview.summary.suspect} · đã nhập trước ${preview.summary.duplicate} · lỗi ${preview.summary.invalid}` : checking ? " · đang kiểm tra với hệ thống…" : ""}
              </p>
              {tooMany && <p role="alert" className="acct-alert mt-2">Tệp có {parsed.rows.length} dòng. Mỗi lần nhập tối đa {MAX_ROWS} dòng: chia tệp thành nhiều phần.</p>}
              {preview?.sameFileBefore && <p className="acct-warn mt-2 text-sm">Tệp này đã được nhập ngày {new Date(preview.sameFileBefore.at).toLocaleString("vi-VN")} bởi {preview.sameFileBefore.byName} ({preview.sameFileBefore.created} hồ sơ). Nhập lại không tạo trùng: các dòng đã nhập được bỏ qua.</p>}
              {preview && bankRows > 0 && preview.bankAccounts.length > 1 && (
                <label className="acct-label mt-2" style={{ maxWidth: 420 }}>Tài khoản ngân hàng của {bankRows} dòng chuyển khoản
                  <select className={inputStyle} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                    <option value="">Chưa chọn: chỉ ghi hồ sơ, ghi tiền sau</option>
                    {preview.bankAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>
              )}
              <div className="acct-table-wrap mt-3 max-h-[28rem] overflow-auto">
                <table className="acct-table">
                  <thead><tr>{["Dòng", "Loại", "Ngày", "Nội dung", "Người nhận / trả", "Số tiền", "Thanh toán", "Kết quả"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>
                    {ordered.slice(0, 300).map((r) => {
                      const s = byLine.get(r.line);
                      const ticked = include.includes(r.line);
                      return (
                        <tr key={r.line}>
                          <td className="acct-td-num">{r.line}</td>
                          <td>{r.kind ? KIND_LABEL[r.kind] : "—"}</td>
                          <td className="whitespace-nowrap">{r.date ? dateLabel(r.date) : "—"}</td>
                          <td>{r.title || "—"}</td>
                          <td>{r.party || "—"}</td>
                          <td className="acct-td-num">{r.amount ? money(r.amount) : "—"}</td>
                          <td>{r.kind === "RECEIVABLE" || r.kind === "PAYABLE" ? (r.dueDate ? `Hạn ${dateLabel(r.dueDate)}` : "—") : r.paid ? (r.method === "CASH" ? "Đã · tiền mặt" : r.method === "BANK" ? "Đã · chuyển khoản" : "Đã") : "Chưa"}</td>
                          <td>
                            {r.problems.length ? <span className="acct-danger-text">Lỗi · {r.problems.join(" ")}</span>
                              : !s ? "…"
                              : s.status === "SUSPECT" ? (
                                <span className="acct-warn-text">{STATUS_TEXT.SUSPECT} · {s.message}{" "}
                                  <label className="acct-check" style={{ display: "inline-flex" }}><input type="checkbox" checked={ticked} onChange={(e) => { setInclude((v) => (e.target.checked ? [...v, r.line] : v.filter((x) => x !== r.line))); setBatchId(newBatchId()); }} /> Vẫn nhập</label>
                                </span>
                              ) : (
                                <span className={s.status === "NEW" ? "acct-ok" : s.status === "INVALID" ? "acct-danger-text" : "acct-subtle"}>{STATUS_TEXT[s.status]}{s.status !== "NEW" ? ` · ${s.message}` : ""}{s.warnings.length ? ` · ${s.warnings.join(" ")}` : ""}</span>
                              )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {ordered.length > 300 && <p className="acct-caption p-2">Chỉ hiện 300 dòng đầu (lỗi và dòng cần xem hiện trước). Toàn bộ {ordered.length} dòng vẫn được kiểm tra và nhập.</p>}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" className={primaryStyle} disabled={!preview || busy || checking || toImport === 0} onClick={() => void confirm()}>
                  {busy ? "Đang nhập…" : `Nhập dữ liệu (${toImport} dòng)`}
                </button>
                {reasons.size > 0 && (
                  <button type="button" className={buttonStyle} onClick={() => void downloadXlsx(`loi-${fileName.replace(/\.(xlsx|csv)$/i, "")}.xlsx`, errorSheet(grid, headerRow, reasons))}>Tải danh sách lỗi ({reasons.size} dòng)</button>
                )}
                <button type="button" className={buttonStyle} disabled={busy} onClick={() => { setSheets(null); setPreview(null); }}>Hủy</button>
                {preview && toImport === 0 && <span className="acct-caption">Không có dòng mới để nhập.</span>}
                {preview && reasons.size > 0 && toImport > 0 && <span className="acct-caption">Dòng lỗi được bỏ qua; tải danh sách lỗi để sửa rồi nhập lại.</span>}
              </div>
            </fieldset>
          )}
        </div>
      )}

      <section className="acct-card space-y-2" aria-labelledby="imp-log">
        <h2 id="imp-log" className="acct-h3">Các lần nhập</h2>
        {log === null ? <StateBlock kind="loading" title="Đang tải nhật ký nhập…" lines={2} />
          : log.length === 0 ? <p className="acct-caption">Chưa có lần nhập nào.</p>
          : (
            <div className="acct-table-wrap">
              <table className="acct-table">
                <thead><tr>{["Thời gian", "Tệp", "Nguồn", "Người nhập", "Đã nhập", "Trùng", "Lỗi", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>
                  {log.map((l) => (
                    <tr key={l.id}>
                      <td className="whitespace-nowrap">{new Date(l.createdAt).toLocaleString("vi-VN")}</td>
                      <td>{l.fileName}</td>
                      <td>{SOURCE[l.source] ?? l.source}</td>
                      <td>{l.byName}</td>
                      <td className="acct-td-num">{l.created}</td>
                      <td className="acct-td-num">{l.duplicates}</td>
                      <td className="acct-td-num">{l.failed}</td>
                      <td><button type="button" className={buttonStyle} aria-expanded={openLog?.id === l.id} onClick={() => void showLog(l.id)}>{openLog?.id === l.id ? "Thu gọn" : "Xem từng dòng"}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        {openLog && (
          <div className="acct-table-wrap max-h-96 overflow-auto">
            <table className="acct-table" aria-label="Kết quả từng dòng">
              <thead><tr>{["Dòng", "Kết quả", "Hồ sơ", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {openLog.rows.map((r) => (
                  <tr key={r.line}>
                    <td className="acct-td-num">{r.line}</td>
                    <td className={r.outcome === "ERROR" ? "acct-danger-text" : r.outcome === "CREATED" ? "acct-ok" : "acct-subtle"}>{OUTCOME[r.outcome]} · {r.message}</td>
                    <td>{r.title ? `${r.title}${r.amount ? ` · ${money(r.amount)}` : ""}` : "—"}</td>
                    <td>{r.entryId && <button type="button" className={buttonStyle} onClick={() => openEntry(r.entryId!)}>Mở hồ sơ</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <LedgerExportCard />
      <p className="acct-caption">Gắn chứng từ ngay trong hồ sơ: mở hồ sơ › Chứng từ › tải lên. Khoản chi nhập từ Excel được ghi “chứng từ gốc bổ sung sau” và hiện ở việc “Bổ sung chứng từ” trong Cần xử lý.</p>
    </div>
  );
}

/** Rows that need a look come first: errors, possible duplicates, then the rest; already-imported rows last. */
function rank(status: ServerItem["status"] | undefined, problems: number) {
  if (problems || status === "INVALID") return 0;
  if (status === "SUSPECT") return 1;
  if (status === "DUPLICATE") return 3;
  return 2;
}

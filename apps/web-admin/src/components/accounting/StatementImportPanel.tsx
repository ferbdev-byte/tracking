"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { authFetch, getToken } from "@/lib/auth";
import { money, dateLabel, inputStyle, buttonStyle, primaryStyle } from "./types";
import {
  Grid, Mapping, ColumnKey, COLUMN_LABELS, detectHeader, parseRows, checkBalances, parseCsv, toServerRows, chunk,
  mappingToHeaders, mappingFromHeaders,
} from "./statementImport";
import type { Account } from "./accountCatalogLogic";
import { StateBlock } from "../calm/StateBlock";
import { NO_BANK_ACCOUNT, NO_BANK_ACCOUNT_HELP } from "./paymentAccount";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Item = { line: number; status: "NEW" | "DUPLICATE" | "CONFLICT" | "INVALID"; message: string; referenceSource?: string };
type Server = { summary: { total: number; new: number; duplicate: number; conflict: number; invalid: number }; items: Item[]; sameFileBefore: { at: string; fileName: string; imported: number } | null };
type History = { id: string; accountName: string; fileName: string; rowCount: number; imported: number; duplicate: number; createdAt: string; importedByName: string };
const statusText: Record<Item["status"], string> = { NEW: "Sẽ nhập", DUPLICATE: "Đã có · bỏ qua", CONFLICT: "Xung đột", INVALID: "Lỗi" };
const MAX_FILE = 5 * 1024 * 1024;

async function call(path: string, body?: unknown) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/accounting${path}`, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra.");
  return data;
}

/** KT-DS › drawer nhập sao kê (AC-219…231). Luồng 2 bước, dry-run 250 ms, chunk 500, xem trước 300 dòng và nhớ ánh xạ cột theo tài khoản giữ nguyên; chỉ đổi vỏ sang Calm. */
export default function StatementImportPanel({ onImported, onlyAccountIds }: { onImported: () => void; onlyAccountIds?: string[] }) {
  // B116 GĐ1: the keeper (not the SUPER_ADMIN) picks only among the accounts they keep; the server checks it again.
  const only = useRef(onlyAccountIds);
  only.current = onlyAccountIds;
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [accountId, setAccountId] = useState("");
  const [grid, setGrid] = useState<Grid | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileHash, setFileHash] = useState("");
  const [headerRow, setHeaderRow] = useState(0);
  const [mapping, setMapping] = useState<Mapping>({});
  const [detected, setDetected] = useState(false);
  const [server, setServer] = useState<Server | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<History[]>([]);
  const sequence = useRef(0);

  const loadHistory = useCallback(async (id: string) => {
    if (!id) return setHistory([]);
    try {
      setHistory((await call(`/bank/imports?accountId=${id}`)).data);
    } catch {
      setHistory([]);
    }
  }, []);

  useEffect(() => {
    let live = true;
    call("/accounts")
      .then((d) => {
        if (!live) return;
        const banks = (d.data as Account[]).filter((a) => a.type === "BANK" && a.isActive && (!only.current || only.current.includes(a.id)));
        setAccounts(banks);
        if (banks.length === 1) setAccountId(banks[0].id);
      })
      .catch((e) => live && (setAccounts([]), setError(e.message)));
    const reset = () => { setGrid(null); setServer(null); setAccounts([]); setAccountId(""); };
    window.addEventListener("auth-logout", reset);
    window.addEventListener("auth-account-changed", reset);
    return () => { live = false; window.removeEventListener("auth-logout", reset); window.removeEventListener("auth-account-changed", reset); };
  }, []);
  useEffect(() => { void loadHistory(accountId); }, [accountId, loadHistory]);

  const parsed = useMemo(() => (grid ? parseRows(grid, headerRow, mapping) : null), [grid, headerRow, mapping]);
  const balances = useMemo(() => (parsed ? checkBalances(parsed.rows) : null), [parsed]);
  const localProblems = parsed ? parsed.rows.filter((r) => r.problems.length).length : 0;
  const mappedEnough = mapping.date !== undefined && (mapping.debit !== undefined || mapping.credit !== undefined || mapping.amount !== undefined);

  // Ask the server what would happen (duplicates, conflicts) — writes nothing.
  useEffect(() => {
    setServer(null);
    if (!parsed || !accountId || !mappedEnough || !parsed.rows.length || localProblems) return;
    const mine = ++sequence.current;
    setChecking(true);
    const timer = setTimeout(async () => {
      try {
        const parts = chunk(toServerRows(parsed.rows));
        const merged: Server = { summary: { total: 0, new: 0, duplicate: 0, conflict: 0, invalid: 0 }, items: [], sameFileBefore: null };
        let offset = 0;
        for (const part of parts) {
          const r = (await call("/bank/import/preview", { accountId, rows: part, fileHash })) as Server;
          (Object.keys(merged.summary) as (keyof Server["summary"])[]).forEach((k) => (merged.summary[k] += r.summary[k]));
          merged.items.push(...r.items.map((i) => ({ ...i, line: parsed.rows[offset + i.line - 1]?.line ?? i.line })));
          merged.sameFileBefore = merged.sameFileBefore || r.sameFileBefore;
          offset += part.length;
        }
        if (mine === sequence.current) { setServer(merged); setError(""); }
      } catch (e) {
        if (mine === sequence.current) setError(e instanceof Error ? e.message : "Chưa kiểm tra được với hệ thống.");
      } finally {
        if (mine === sequence.current) setChecking(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [parsed, accountId, mappedEnough, localProblems, fileHash]);

  async function onFile(file: File) {
    setError(""); setMessage(""); setServer(null); setGrid(null);
    try {
      if (file.size > MAX_FILE) throw Error("Tệp tối đa 5MB.");
      const bytes = await file.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      setFileHash(Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join(""));
      let g: Grid;
      if (/\.csv$/i.test(file.name) || file.type === "text/csv") g = parseCsv(new TextDecoder("utf-8").decode(bytes));
      else if (/\.xlsx$/i.test(file.name)) {
        const ExcelJS = await import("exceljs");
        const book = new ExcelJS.Workbook();
        await book.xlsx.load(bytes);
        const sheet = book.worksheets[0];
        if (!sheet) throw Error("Tệp chưa có trang dữ liệu.");
        g = [];
        sheet.eachRow({ includeEmpty: true }, (row, index) => {
          const cells: string[] = [];
          for (let c = 1; c <= Math.max(row.cellCount, sheet.columnCount); c++) {
            const raw = row.getCell(c).value as unknown;
            if (raw instanceof Date) cells.push(raw.toISOString().slice(0, 10));
            else if (raw && typeof raw === "object") {
              const rich = (raw as { richText?: { text: string }[] }).richText;
              if (rich) cells.push(rich.map((t) => t.text).join(""));
              else throw Error("Không dùng công thức hoặc liên kết trong sao kê nhập.");
            } else cells.push(raw === null || raw === undefined ? "" : String(raw));
          }
          g[index - 1] = cells;
        });
        g = Array.from(g, (r) => r ?? []);
      } else throw Error("Chỉ nhận tệp .xlsx hoặc .csv.");
      if (!g.length) throw Error("Tệp trống.");
      const found = detectHeader(g);
      const header = g[found?.headerRow ?? 0] ?? [];
      let map: Mapping = found?.mapping ?? {};
      try {
        const saved = JSON.parse(localStorage.getItem(`acct-stmt-map:${accountId}`) || "null");
        if (saved) { const m = mappingFromHeaders(saved, header); if (Object.keys(m).length >= 2) map = m; }
      } catch { /* a missing or blocked store just means automatic detection */ }
      setGrid(g); setFileName(file.name); setHeaderRow(found?.headerRow ?? 0); setMapping(map); setDetected(Boolean(found));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đọc được tệp.");
    }
  }

  function setColumn(key: ColumnKey, value: string) {
    const next = { ...mapping };
    if (value === "") delete next[key]; else next[key] = Number(value);
    setMapping(next);
    try {
      if (grid && accountId) localStorage.setItem(`acct-stmt-map:${accountId}`, JSON.stringify(mappingToHeaders(next, grid[headerRow] ?? [])));
    } catch { /* optional convenience */ }
  }

  async function confirm() {
    if (!parsed || !accountId || localProblems || !server || server.summary.conflict || server.summary.invalid) return;
    setBusy(true); setError(""); setMessage("");
    try {
      let imported = 0, duplicate = 0, auto = 0;
      for (const part of chunk(toServerRows(parsed.rows))) {
        const r = await call("/bank/import", { accountId, rows: part, fileName, fileHash });
        imported += r.imported; duplicate += r.duplicate; auto += Number(r.autoClassified || 0);
      }
      setMessage(`Đã nhập ${imported} dòng mới, bỏ qua ${duplicate} dòng đã có.${auto ? ` Tự phân loại ${auto} dòng theo quy tắc (xem ở Cần xử lý, có nút Hoàn tác).` : ""} Chưa tạo khoản thu/chi nào và chưa đối soát dòng nào.${only.current ? " Dòng nào chưa rõ là tiền gì thì chọn loại ở mục Biến động ACB." : ""}`);
      setGrid(null); setServer(null); setFileName("");
      await loadHistory(accountId);
      onImported();
    } catch (e) {
      setError(`${e instanceof Error ? e.message : "Không nhập được."} Nhập lại cùng tệp là an toàn: dòng đã lưu sẽ được bỏ qua.`);
    } finally {
      setBusy(false);
    }
  }

  // Trạng thái đang tải danh mục (hôm nay trả null — AC-220): chỉ đổi hiển thị.
  if (accounts === null) return <StateBlock kind="loading" title="Đang tải danh mục tài khoản…" lines={2} />;
  if (accounts.length === 0)
    return (
      <StateBlock
        kind="empty"
        title={NO_BANK_ACCOUNT}
        message={NO_BANK_ACCOUNT_HELP}
        actionLabel="Mở “Tài khoản & quỹ”"
        actionHref="/accounting/accounts"
      />
    );

  const canConfirm = Boolean(server && !busy && !checking && !localProblems && !server.summary.conflict && !server.summary.invalid && server.summary.new > 0);
  const header = grid ? grid[headerRow] ?? [] : [];
  const serverByLine = new Map((server?.items ?? []).map((i) => [i.line, i]));

  return (
    <div className="space-y-4">
      <p className="acct-muted text-sm leading-6">Sao kê do bạn nhập, hệ thống không kết nối ngân hàng. Nhập sao kê <strong className="acct-strong">chỉ lưu các dòng giao dịch</strong>: không tạo khoản thu/chi, không đổi số dư sổ cái và không đánh dấu đã đối soát.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="acct-label">Tài khoản của sao kê
          <select aria-label="Tài khoản của sao kê" className={inputStyle} value={accountId} onChange={(e) => { setAccountId(e.target.value); setGrid(null); setServer(null); }}>
            <option value="">Chọn tài khoản…</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.accountLast4 ? ` · …${a.accountLast4}` : ""}</option>)}
          </select>
        </label>
        <label className="acct-label">Tệp sao kê (.xlsx hoặc .csv)
          <input aria-label="Chọn tệp sao kê" type="file" accept=".xlsx,.csv" disabled={!accountId || busy} className={`${inputStyle} py-2`} onChange={(e) => { if (e.target.files?.[0]) void onFile(e.target.files[0]); e.target.value = ""; }} />
        </label>
      </div>
      {!accountId && <p className="acct-warn-text text-xs">Chọn tài khoản trước. Mỗi sao kê thuộc về đúng một tài khoản.</p>}
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {message && <p role="status" className="acct-notice">{message}</p>}

      {grid && parsed && (
        <div className="space-y-3">
          <fieldset className="acct-fieldset">
            <legend>Bước 1 · Kiểm tra cột đã nhận</legend>
            <p className="acct-caption">{detected ? "Đã tự nhận các cột theo tên tiêu đề. Hãy kiểm tra, sai thì chọn lại." : "Chưa tự nhận được các cột. Hãy chọn hàng tiêu đề và cột tương ứng."} Định dạng sao kê ACB thật chưa được xác minh nên mọi cột đều do bạn xác nhận.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="acct-label">Hàng tiêu đề
                <select className={inputStyle} value={headerRow} onChange={(e) => { setHeaderRow(Number(e.target.value)); setMapping({}); setDetected(false); }}>
                  {grid.slice(0, 15).map((_, i) => <option key={i} value={i}>Hàng {i + 1}: {(grid[i] || []).filter(Boolean).slice(0, 3).join(" · ").slice(0, 40) || "(trống)"}</option>)}
                </select>
              </label>
              {(Object.keys(COLUMN_LABELS) as ColumnKey[]).map((key) => (
                <label key={key} className="acct-label">{COLUMN_LABELS[key]}
                  <select className={inputStyle} value={mapping[key] ?? ""} onChange={(e) => setColumn(key, e.target.value)}>
                    <option value="">— không có —</option>
                    {header.map((h, i) => <option key={i} value={i}>{h || `Cột ${i + 1}`}</option>)}
                  </select>
                </label>
              ))}
            </div>
            {!mappedEnough && <p className="acct-warn-text mt-2 text-xs">Cần ít nhất cột ngày và cột tiền (tiền ra/tiền vào hoặc số tiền).</p>}
          </fieldset>

          {mappedEnough && (
            <fieldset className="acct-fieldset">
              <legend>Bước 2 · Xem trước và kiểm tra lỗi</legend>
              <p className="text-sm" role="status" aria-live="polite">
                {parsed.rows.length} dòng giao dịch{parsed.skipped ? ` · bỏ qua ${parsed.skipped} dòng trống/tổng` : ""}
                {localProblems ? ` · ${localProblems} dòng có lỗi` : ""}
                {server ? ` · mới ${server.summary.new} · đã có ${server.summary.duplicate}${server.summary.conflict ? ` · xung đột ${server.summary.conflict}` : ""}` : checking ? " · đang kiểm tra với hệ thống…" : ""}
              </p>
              {parsed.notes.map((n) => <p key={n} className="acct-warn-text mt-1 text-xs">{n}</p>)}
              {server?.sameFileBefore && <p className="acct-warn-text mt-1 text-xs">Tệp này đã được nhập lúc {new Date(server.sameFileBefore.at).toLocaleString("vi-VN")} ({server.sameFileBefore.imported} dòng mới). Nhập lại không tạo trùng.</p>}
              {mapping.balance === undefined && <p role="alert" className="acct-warn mt-2 text-xs">Sao kê thiếu cột số dư: không xác minh được số dư ngân hàng và không phát hiện được giao dịch bị thiếu. Vẫn nhập được, nhưng mục đối soát số dư sẽ ghi “Chưa xác minh số dư ngân hàng”. Nếu tệp có cột số dư, hãy chọn cột “Số dư sau giao dịch”.</p>}
              {mapping.balance !== undefined && parsed.rows.some((r) => r.balanceAfter === "" && !r.problems.length) && <p role="alert" className="acct-warn mt-2 text-xs">{parsed.rows.filter((r) => r.balanceAfter === "" && !r.problems.length).length} dòng không có số dư sau giao dịch: các dòng này không dùng được để xác minh số dư ngân hàng.</p>}
              {balances && balances.warnings.length > 0 && <p role="alert" className="acct-warn mt-2 text-xs">Số dư sau giao dịch không liền mạch ở {balances.warnings.length} chỗ (ví dụ dòng {balances.warnings[0].line}): có thể thiếu dòng hoặc sao kê bị sắp xếp lại. Vẫn nhập được, nhưng nên kiểm tra.</p>}
              <div className="acct-table-wrap mt-3 max-h-96 overflow-auto">
                <table className="acct-table">
                  <thead><tr>{["Dòng", "Ngày", "Nội dung", "Tiền vào", "Tiền ra", "Số dư sau GD", "Mã tham chiếu", "Kết quả"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>
                    {[...parsed.rows].sort((a, b) => Number(Boolean(b.problems.length)) - Number(Boolean(a.problems.length))).slice(0, 300).map((r) => {
                      const s = serverByLine.get(r.line);
                      return (
                        <tr key={r.line}>
                          <td className="acct-td-num">{r.line}</td>
                          <td className="whitespace-nowrap">{r.date ? dateLabel(r.date) : "—"}</td>
                          <td>{r.description || "—"}</td>
                          <td className="acct-td-num">{r.direction === "IN" ? money(r.amount) : ""}</td>
                          <td className="acct-td-num">{r.direction === "OUT" ? money(r.amount) : ""}</td>
                          <td className="acct-td-num">{r.balanceAfter ? money(r.balanceAfter) : ""}</td>
                          <td>{r.reference || (s?.referenceSource === "GENERATED" ? "(tự sinh)" : "—")}</td>
                          <td>{r.problems.length ? <span className="acct-danger-text">{r.problems.join(" ")}</span> : s ? <span className={s.status === "NEW" ? "acct-ok" : "acct-warn-text"} title={s.message}>{statusText[s.status]}{s.status !== "NEW" ? ` · ${s.message}` : ""}</span> : "…"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {parsed.rows.length > 300 && <p className="acct-caption p-2">Chỉ hiện 300 dòng đầu (lỗi hiện trước). Toàn bộ {parsed.rows.length} dòng vẫn được kiểm tra và nhập.</p>}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" className={primaryStyle} disabled={!canConfirm} onClick={() => void confirm()}>{busy ? "Đang nhập…" : `Xác nhận nhập ${server?.summary.new ?? 0} dòng mới`}</button>
                <button type="button" className={buttonStyle} disabled={busy} onClick={() => { setGrid(null); setServer(null); }}>Hủy</button>
                {!canConfirm && !busy && <span className="acct-caption">{localProblems ? "Sửa hoặc chọn lại cột để hết lỗi trước khi nhập." : server && server.summary.new === 0 ? "Không có dòng mới để nhập." : server && (server.summary.conflict || server.summary.invalid) ? "Có dòng xung đột/lỗi, chưa nhập được." : ""}</span>}
              </div>
            </fieldset>
          )}
        </div>
      )}

      {history.length > 0 && (
        <details className="acct-details acct-card acct-card--tight">
          <summary>Các lần nhập gần đây của tài khoản này ({history.length})</summary>
          <ul className="acct-list mt-2 text-sm">
            {history.map((h) => <li key={h.id}>{new Date(h.createdAt).toLocaleString("vi-VN")} · {h.fileName || "(không tên)"} · {h.imported} mới / {h.duplicate} bỏ qua · {h.importedByName}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

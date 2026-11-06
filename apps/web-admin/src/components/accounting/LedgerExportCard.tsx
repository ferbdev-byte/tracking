"use client";
import { useState } from "react";
import { authFetch, getToken } from "@/lib/auth";
import { inputStyle, buttonStyle, today } from "./types";
import { downloadLedgerExcel, type LedgerRow } from "./ledgerExport";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/**
 * Xuất Sổ thu chi ra Excel (DAC-TA-WEB-CAP-CAO.md, bước 5): one month of records, as the list shows them, for the outside
 * accountant to enter the official books. Reads the same list API page by page; writes nothing.
 */
export default function LedgerExportCard() {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  async function run() {
    setBusy(true); setError(""); setNotice("");
    try {
      const rows: LedgerRow[] = [];
      for (let page = 0; page < 200; page++) {
        const token = getToken();
        const res = await authFetch(`${API}/api/v1/accounting/entries?month=${month}&module=overview&filter=ALL&page=${page}&search=`);
        if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw Error(d.error || "Chưa tải được sổ thu chi.");
        rows.push(...(d.data || []));
        if (!d.hasMore) break;
      }
      if (!rows.length) { setNotice(`Tháng ${month} chưa có khoản thu chi nào.`); return; }
      await downloadLedgerExcel(month, rows);
      setNotice(`Đã xuất ${rows.length} khoản của tháng ${month} ra Excel.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Chưa xuất được."); } finally { setBusy(false); }
  }
  return (
    <section className="acct-card space-y-2" aria-labelledby="ledger-export-title">
      <h2 id="ledger-export-title" className="acct-h3">Xuất Sổ thu chi ra Excel</h2>
      <p className="acct-muted text-sm leading-6">Mọi khoản thu chi của một tháng, kèm số đã thu, đã trả, còn lại, số chứng từ và lý do thiếu, để gửi dịch vụ kế toán nhập sổ sách chính thức mà không phải gõ lại. Khoản đã hủy được gạch, không tính vào tổng.</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="acct-label">Tháng
          <input type="month" className={inputStyle} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>
        <button type="button" className={buttonStyle} disabled={busy} onClick={() => void run()}>{busy ? "Đang xuất…" : "Xuất Excel"}</button>
      </div>
      {notice && <p role="status" className="acct-notice">{notice}</p>}
      {error && <p role="alert" className="acct-alert">{error}</p>}
    </section>
  );
}

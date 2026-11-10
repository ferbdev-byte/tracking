"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authFetch, getToken } from "@/lib/auth";
import { money, dateLabel, buttonStyle } from "./types";
import { requestAccountingEntry } from "./AccountingShell";
import { missingHeading, type MissingRow } from "./myWorkLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

/**
 * "Khoản chi còn thiếu chứng từ" on Giấy tờ (11/11/2026). The card "Khoản thiếu hóa đơn" on Hôm nay counts these records and
 * sends the accountant to this page, so the page lists them: the same read as the card (one number, one list), each row with a
 * button that opens the record on its Chứng từ tab, where the file is attached. Read only. Nothing missing, or the list did not
 * load: no box at all.
 */
export default function MissingDocuments() {
  const router = useRouter();
  const [rows, setRows] = useState<MissingRow[] | null>(null);
  useEffect(() => {
    let live = true;
    const token = getToken();
    authFetch(`${API}/api/v1/accounting/documents/missing`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && token === getToken() && d && Array.isArray(d.data)) setRows(d.data); })
      .catch(() => undefined);
    return () => { live = false; };
  }, []);
  if (!rows || rows.length === 0) return null;
  const open = (row: MissingRow) => {
    requestAccountingEntry(row.id, "DOCUMENTS");
    router.push("/accounting");
  };
  return (
    <section className="acct-card space-y-2" aria-labelledby="missing-docs-title">
      <h2 id="missing-docs-title" className="acct-h3">{missingHeading(rows.length)}</h2>
      <p className="acct-caption">Khoản chi, khoản phải trả đã ghi mà chưa có tệp chứng từ nào. Bấm “Gắn chứng từ” để mở khoản đó ở tab Chứng từ, rồi chụp hoặc tải tệp lên.</p>
      {/* the same rows as "Hồ sơ gần đây" on Hôm nay: they wrap on a phone, the button stays in reach */}
      <ul className="acct-recent max-h-96 overflow-auto">
        {rows.map((row) => (
          <li key={row.id}>
            <div className="min-w-0" style={{ flex: "1 1 260px" }}>
              <p className="acct-strong" style={{ margin: 0 }}>{row.title}</p>
              <p className="acct-caption" style={{ margin: 0 }}>{[row.party, dateLabel(row.date), row.status === "DRAFT" ? "bản nháp" : ""].filter(Boolean).join(" · ")}</p>
            </div>
            <p className="acct-strong acct-num" style={{ margin: 0, whiteSpace: "nowrap" }}>{money(row.amount)}</p>
            <button type="button" className={`${buttonStyle} acct-btn--sm`} aria-label={`Gắn chứng từ: ${row.title}`} onClick={() => open(row)}>Gắn chứng từ</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

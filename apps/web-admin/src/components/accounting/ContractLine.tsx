"use client";
import { useEffect, useState } from "react";
import { authFetch, getToken } from "@/lib/auth";
import { inputStyle } from "./types";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Option = { id: string; code: string; partyId: string; partyName: string };

/**
 * "Hợp đồng" on a money record's details (DAC-TA-WEB-CAP-CAO.md, bước 2): which contract the record belongs to. Changing it
 * changes only the label (never the money); the record's history shows who changed it. The partner's contracts come first.
 */
export default function ContractLine({ entry, onChanged }: { entry: { id: string; version: number; status: string; contractId?: string | null; partyId?: string | null }; onChanged: () => void }) {
  const [options, setOptions] = useState<Option[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    authFetch(`${API}/api/v1/accounting/contracts`).then((r) => (r.ok ? r.json() : { data: [] })).then((d) => setOptions(d.data || [])).catch(() => setOptions([]));
  }, []);
  async function change(contractId: string) {
    setBusy(true); setError("");
    try {
      const token = getToken();
      const res = await authFetch(`${API}/api/v1/accounting/entries/${entry.id}/contract`, { method: "POST", body: JSON.stringify({ version: entry.version, contractId: contractId || null }) });
      if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
      if (!res.ok) throw Error((await res.json().catch(() => ({}))).error || "Chưa đổi được hợp đồng.");
      onChanged();
    } catch (e) { setError(e instanceof Error ? e.message : "Chưa đổi được hợp đồng."); } finally { setBusy(false); }
  }
  const sorted = (options ?? []).slice().sort((a, b) => Number(b.partyId === entry.partyId) - Number(a.partyId === entry.partyId));
  return (
    <div>
      <dt>Hợp đồng</dt>
      <dd>
        <select className={inputStyle} aria-label="Hợp đồng của khoản" value={entry.contractId ?? ""} disabled={busy || options === null || entry.status === "CANCELLED"} onChange={(e) => void change(e.target.value)}>
          <option value="">Chưa gắn hợp đồng</option>
          {sorted.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.partyName}</option>)}
        </select>
        {error && <span role="alert" className="acct-alert block">{error}</span>}
      </dd>
    </div>
  );
}

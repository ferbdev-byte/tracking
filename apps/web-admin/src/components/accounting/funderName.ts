/**
 * Who provides the money, as the screens name them.
 *
 * Rule (owner, 2026-11-05): the product never calls this person "sếp", "co-founder" or "đồng sáng lập". The name comes from the
 * configured funding-source profile: an active catalogue account treated as FUNDING_SOURCE, holder name in "Ghi chú chủ tài khoản".
 * Nothing is hardcoded and nothing is guessed: without a profile (or with several different names) the screens use the neutral
 * "Người cấp tiền" and say what to configure.
 */
import { useEffect, useState } from "react";
import { authFetch, getToken } from "@/lib/auth";
import { classLabels } from "./statementImport";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export type FunderSource = { bookTreatment: string; holderNote?: string | null; isActive?: boolean };
/** known=false while the profile is still loading (never show "not configured" before we know). */
export type Funder = { known: boolean; configured: boolean; name: string | null; many: boolean };

export const FUNDER_NEUTRAL = "Người cấp tiền";
export const NOT_KNOWN: Funder = { known: false, configured: false, name: null, many: false };

export function funderFrom(accounts: FunderSource[]): Funder {
  const sources = accounts.filter((a) => a.bookTreatment === "FUNDING_SOURCE" && a.isActive !== false);
  const names = Array.from(new Set(sources.map((a) => (a.holderNote ?? "").trim()).filter(Boolean)));
  return { known: true, configured: sources.length > 0, name: names.length === 1 ? names[0] : null, many: names.length > 1 };
}

/** "Lê Thanh Duy" — or "Người cấp tiền" when no single configured name exists. */
export const funderLabel = (f: Funder) => f.name ?? FUNDER_NEUTRAL;
/** The same, inside a sentence. */
export const funderInText = (f: Funder) => f.name ?? "người cấp tiền";
export const fundedTitle = (f: Funder) => (f.name ? `Tiền ${f.name} đã cấp` : "Tiền đã được cấp");
export const receivedFrom = (f: Funder) => `Tiền nhận từ ${funderInText(f)}`;
export const fundingArrived = (f: Funder) => `${funderLabel(f)} vừa chuyển tiền`;

/** What to configure, or null when the name is known (or still loading). */
export function funderHint(f: Funder): string | null {
  if (!f.known || f.name) return null;
  if (f.many) return "Có nhiều người cấp tiền khác tên nên màn hình dùng nhãn chung “Người cấp tiền”.";
  if (f.configured) return "Tài khoản nguồn cấp tiền chưa ghi tên chủ tài khoản: chủ công ty ghi tên ở Thiết lập › Tài khoản.";
  return "Chưa cấu hình người cấp tiền: chủ công ty khai báo tài khoản nguồn cấp tiền (ghi tên chủ tài khoản) ở Thiết lập › Tài khoản.";
}

/** A bank-line label as shown to people: the funding label carries the funder's name. Codes and posting rules are unchanged. */
export const classLabelFor = (code: string, f: Funder) => (code === "FUNDING" ? receivedFrom(f) : classLabels[code] ?? code);

let cache: { token: string | null; at: number; value: Funder } | null = null;

/** The funder as configured in the catalogue (one small request, cached for a minute per signed-in user). */
export function useFunder(): Funder {
  const [funder, setFunder] = useState<Funder>(() => (cache && cache.token === getToken() ? cache.value : NOT_KNOWN));
  useEffect(() => {
    let live = true;
    const token = getToken();
    if (cache && cache.token === token && Date.now() - cache.at < 60_000) { setFunder(cache.value); return; }
    authFetch(`${API}/api/v1/accounting/accounts`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live || !d || token !== getToken()) return;
        const value = funderFrom(Array.isArray(d.data) ? d.data : []);
        cache = { token, at: Date.now(), value };
        setFunder(value);
      })
      .catch(() => { /* names stay neutral; nothing else depends on this */ });
    return () => { live = false; };
  }, []);
  return funder;
}

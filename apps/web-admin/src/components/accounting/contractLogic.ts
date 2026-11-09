/**
 * Hợp đồng (DAC-TA-WEB-CAP-CAO.md, bước 2): the words and small sums the contract page shows; tested in tests/contracts.test.ts.
 * The server keeps the numbers (đồng, kg) as whole numbers; the page only formats them and builds the request.
 */
import { digitsOnly } from "./entryForm";

export type Contract = {
  id: string; partyId: string; partyName: string; code: string; title: string; signedDate: string | null; endDate: string | null;
  unitPrice: string; vatIncluded: boolean; maxKg: string | null; value: string | null; note: string; version: number;
  documents?: number; entries: number; inTotal: string; inPaid: string; outTotal: string; outPaid: string;
};
export type ContractDraft = {
  id: string; partyId: string; partyName: string; code: string; title: string; signedDate: string; endDate: string;
  unitPrice: string; vatIncluded: boolean; maxKg: string; value: string; note: string;
};
export const emptyContract = (id: string): ContractDraft => ({ id, partyId: "", partyName: "", code: "", title: "", signedDate: "", endDate: "", unitPrice: "", vatIncluded: false, maxKg: "", value: "", note: "" });
export const draftOf = (c: Contract): ContractDraft => ({
  id: c.id, partyId: c.partyId, partyName: c.partyName, code: c.code, title: c.title, signedDate: c.signedDate ?? "", endDate: c.endDate ?? "",
  unitPrice: c.unitPrice, vatIncluded: c.vatIncluded, maxKg: c.maxKg ?? "", value: c.value ?? "", note: c.note,
});

/** What is missing before saving, in the words the form shows (the server checks again). */
export function contractProblem(d: ContractDraft): string | null {
  if (!d.partyId) return "Chọn đối tác (UBND xã…) của hợp đồng.";
  if (!d.code.trim()) return "Nhập số hợp đồng.";
  if (!digitsOnly(d.unitPrice)) return "Nhập đơn giá mỗi tấn.";
  if (d.signedDate && d.endDate && d.endDate < d.signedDate) return "Ngày hết hạn phải sau ngày ký.";
  return null;
}
/** The body of POST /contracts (new) or PUT /contracts/:id (with the version the person was looking at). */
export function contractBody(d: ContractDraft, version?: number): Record<string, unknown> {
  const body: Record<string, unknown> = {
    partyId: d.partyId, code: d.code.trim(), title: d.title.trim(), signedDate: d.signedDate || null, endDate: d.endDate || null,
    unitPrice: digitsOnly(d.unitPrice), vatIncluded: d.vatIncluded, maxKg: digitsOnly(d.maxKg) || null, value: digitsOnly(d.value) || null, note: d.note.trim(),
  };
  return version === undefined ? { id: d.id, ...body } : { version, ...body };
}

/** kg as tonnes for people: 9000 → "9 tấn", 2040 → "2,04 tấn". */
export function tonnes(kg: string | null | undefined) {
  if (!kg) return "—";
  const t = Number(kg) / 1000;
  return `${t.toLocaleString("vi-VN", { maximumFractionDigits: 3 })} tấn`;
}
/** Whether the contract is still running on `today` (YYYY-MM-DD): no end date, or not yet past it. */
export const contractState = (c: Pick<Contract, "endDate">, today: string) =>
  !c.endDate || c.endDate >= today ? { label: "Đang thực hiện", tone: "ok" as const } : { label: "Đã hết hạn", tone: "mute" as const };
/** Money still to come from the partner: what the records say is owed to us minus what was actually received. */
export const stillToCollect = (c: Pick<Contract, "inTotal" | "inPaid">) => String(BigInt(c.inTotal || "0") - BigInt(c.inPaid || "0"));

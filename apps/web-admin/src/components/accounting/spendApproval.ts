/**
 * Duyệt chi (B116 GĐ1): what a record's buttons become when it is spending above the owner's limit. Same rule as the server
 * (services/accounting/spendLimit.ts): kinds EXPENSE, PAYABLE, ADVANCE, amount strictly above the limit. Payroll keeps its own
 * approval. Pure: the limit comes from GET /accounting/context (spendLimit), null while unknown (then nothing changes here,
 * and the server still refuses).
 */
export const SPEND_KINDS = ["EXPENSE", "PAYABLE", "ADVANCE"];

export const needsOwnerApproval = (kind: string, amount: string, limit: string | null) =>
  !!limit && /^\d+$/.test(limit) && /^\d+$/.test(amount || "") && SPEND_KINDS.includes(kind) && BigInt(amount) > BigInt(limit);

/**
 * ASK: the author sends it as "Xin chi" instead of recording it. WAIT_OWNER: sent, only the owner decides (the viewer is not the
 * owner). OWNER_DECIDES: the owner sees Duyệt chi / Từ chối. null: the ordinary buttons.
 */
export type SpendStep = "ASK" | "WAIT_OWNER" | "OWNER_DECIDES" | null;
export function spendStep(e: { kind: string; amount: string; status: string; createdBy: string }, me: string, owner: boolean, limit: string | null): SpendStep {
  if (!needsOwnerApproval(e.kind, e.amount, limit)) return null;
  const mine = e.createdBy === me;
  if (["DRAFT", "REJECTED"].includes(e.status)) return mine && !owner ? "ASK" : null;
  if (e.status === "SUBMITTED") return owner && !mine ? "OWNER_DECIDES" : "WAIT_OWNER";
  return null;
}

/** "5.000.000 đ" from the digits the API sends. */
export const limitLabel = (limit: string) => `${BigInt(limit).toLocaleString("vi-VN")} đ`;

/** The "Mức chi phải duyệt" form on Thiết lập: digits only, more than 0. Returns the problem, or null. */
export function limitProblem(typed: string): string | null {
  const digits = typed.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits || digits === "0") return "Nhập số tiền lớn hơn 0, ví dụ 5.000.000.";
  if (digits.length > 12) return "Số tiền quá lớn.";
  return null;
}
export const limitBody = (typed: string) => ({ amount: typed.replace(/\D/g, "").replace(/^0+(?=\d)/, "") });

import { Prisma } from "@prisma/client";
import { AccountingError, isAccountingOwner } from "./rules";

/**
 * Người giữ tài khoản (07/11/2026). The accountant's own ACB account carries the company's day-to-day spending (the company's
 * business ACB account handles VAT, insurance and state dealings; the owner may move spending there later). The SUPER_ADMIN names its keeper; outside the SUPER_ADMIN, only that keeper confirms what the account's
 * movements are — on that account only, never as personal money, never another account (the funder's stays owner-only).
 * Clearing the keeper ("Thôi giao", when the accountant leaves) removes the access at once and deletes nothing.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw">;
type Actor = { id: string; organizationId: string; role?: string | null };

export const isKeptBy = (a: { type?: string | null; bookTreatment?: string | null; isActive?: boolean | null; keeperUserId?: string | null } | null | undefined, userId: string) =>
  !!a && a.type === "BANK" && a.bookTreatment === "COMPANY" && a.isActive === true && !!a.keeperUserId && a.keeperUserId === userId;

export const KEEPER_MESSAGE = "Chỉ người giữ tài khoản này và SUPER_ADMIN xác nhận giao dịch của tài khoản.";
export const keeperError = () => new AccountingError(KEEPER_MESSAGE, 403, { code: "KEEPER_ONLY" });

/** The SUPER_ADMIN, or the keeper of this (active, company-book) bank account. */
export async function requireKeeperOrOwner(db: DB, actor: Actor, accountId: string | null | undefined) {
  if (isAccountingOwner(actor.role)) return;
  if (!accountId) throw keeperError();
  const rows = await db.$queryRaw<any[]>`SELECT "type","bookTreatment","isActive","keeperUserId" FROM "AccountingAccount" WHERE "id"=${accountId} AND "organizationId"=${actor.organizationId}`;
  if (!isKeptBy(rows[0], actor.id)) throw keeperError();
}

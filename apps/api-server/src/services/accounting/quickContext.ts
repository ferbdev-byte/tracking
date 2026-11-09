/**
 * "Ghi nhanh" context (làm lại Kế toán, đợt 4): partners with how money last moved with them and the group they were last
 * filed under, so a typed line is filled the way the same partner was filled last time. Read only, one organisation, only
 * fields the entry form already shows (never bank lines, payroll or private data). Employees for advances still come from
 * the salary-advance list the form uses.
 */
import { Prisma } from "@prisma/client";

type DB = Pick<Prisma.TransactionClient, "$queryRaw">;

export async function quickContext(db: DB, org: string) {
  const parties = await db.$queryRaw<any[]>`
    SELECT p."id", p."name",
      (SELECT m."method" FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
        WHERE e."organizationId"=${org} AND e."partyId"=p."id" AND e."status"='APPROVED' AND m."kind"<>'REVERSAL' AND m."method" IN ('CASH','BANK')
        ORDER BY m."date" DESC, m."createdAt" DESC LIMIT 1) AS "lastMethod",
      (SELECT e."category" FROM "AccountingEntry" e
        WHERE e."organizationId"=${org} AND e."partyId"=p."id" AND e."status"='APPROVED' AND COALESCE(e."category",'') NOT IN ('','Khác')
        ORDER BY e."date" DESC, e."createdAt" DESC LIMIT 1) AS "lastCategory",
      (SELECT COUNT(*)::int FROM "AccountingEntry" e WHERE e."organizationId"=${org} AND e."partyId"=p."id") AS uses
    FROM "AccountingParty" p
    WHERE p."organizationId"=${org} AND p."isActive"
    ORDER BY uses DESC, p."name"
    LIMIT 300`;
  return { parties: parties.map((p) => ({ id: p.id, name: p.name, lastMethod: p.lastMethod ?? null, lastCategory: p.lastCategory ?? null })) };
}

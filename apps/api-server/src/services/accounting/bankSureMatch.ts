/**
 * "Ghép chắc chắn" (làm lại Kế toán, đợt 3). A statement line and a recorded bank payment are a SURE pair only when:
 *   - same direction, same amount, same company account;
 *   - dates at most 1 day apart, or at most 3 days when the bank reference also matches;
 *   - the line has exactly ONE plausible payment and that payment exactly ONE plausible line, counting everything within
 *     the same ±10-day window the manual "Gợi ý" uses — so an ambiguous line or payment is never in the list.
 * Listing matches nothing. The person sees the pairs and confirms with one press; each pair then goes through the existing
 * matchMovement (row locks, label/kind rules, private access, bank history, record history) with the reasons written as the
 * basis. Inside that transaction the pairs are computed again under an advisory lock, so a second press, another tab or a
 * pair that stopped being sure in between is skipped and reported, never matched twice.
 */
import { Prisma } from "@prisma/client";
import { AccountingError, uuid } from "./rules";
import type { Actor } from "./workflow";
import { matchMovement } from "./bank";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
export type SurePair = {
  lineId: string; movementId: string; entryId: string; title: string; party: string; amount: string; direction: string;
  lineDate: string; movementDate: string; lineReference: string; description: string; daysApart: number; sameReference: boolean;
};

const POSTABLE = Prisma.sql`t."visibility"='SHARED' AND t."isSandbox"=FALSE AND t."scope"='REAL' AND t."verification" IN ('VERIFIED','MANUAL')`;

export async function surePairs(db: DB, org: string): Promise<SurePair[]> {
  const rows = await db.$queryRaw<any[]>`
    WITH pairs AS (
      SELECT t."id" AS "lineId", m."id" AS "movementId", m."entryId", e."title", e."party", t."amount"::text AS amount, t."direction",
             t."date"::text AS "lineDate", m."date"::text AS "movementDate", COALESCE(t."reference", '') AS "lineReference",
             COALESCE(t."description", '') AS description, ABS(m."date" - t."date"::date)::int AS "daysApart",
             (COALESCE(t."reference", '') <> '' AND COALESCE(m."reference", '') <> ''
               AND (POSITION(LOWER(t."reference") IN LOWER(m."reference")) > 0 OR POSITION(LOWER(m."reference") IN LOWER(t."reference")) > 0)) AS "sameReference"
      FROM "AccountingBankTransaction" t
      JOIN "AccountingMovement" m ON m."organizationId"=t."organizationId" AND m."method"='BANK' AND m."kind"<>'REVERSAL'
        AND m."direction"=t."direction" AND m."amount"=t."amount" AND m."accountId"=t."accountId"
        AND m."date" BETWEEN t."date"::date - 10 AND t."date"::date + 10
      JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId" AND e."status"='APPROVED'
      WHERE t."organizationId"=${org} AND ${POSTABLE} AND t."movementId" IS NULL AND t."accountId" IS NOT NULL
        AND t."classification" <> 'PERSONAL'
        AND (CASE WHEN t."classification"='ADVANCE_RETURN' THEN m."kind"='ADVANCE_RETURN'
                  WHEN t."classification"='UNCLASSIFIED' THEN TRUE ELSE m."kind"<>'ADVANCE_RETURN' END)
        AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" rev WHERE rev."originalMovementId"=m."id")
        AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id")
    )
    SELECT p.* FROM pairs p
    WHERE (p."daysApart" <= 1 OR (p."sameReference" AND p."daysApart" <= 3))
      AND (SELECT COUNT(*) FROM pairs x WHERE x."lineId"=p."lineId") = 1
      AND (SELECT COUNT(*) FROM pairs x WHERE x."movementId"=p."movementId") = 1
    ORDER BY p."lineDate", p."lineId"`;
  return rows.map((r) => ({ ...r, daysApart: Number(r.daysApart), sameReference: Boolean(r.sameReference) }));
}

/** The basis written on the match, from the reasons the pair is sure. */
export function surePairNote(p: Pick<SurePair, "daysApart" | "sameReference">): string {
  return `Ghép chắc chắn: cùng chiều, cùng số tiền, cùng tài khoản${p.sameReference ? ", cùng mã tham chiếu" : ""}, ngày cách ${p.daysApart} ngày; dòng sao kê và khoản đã ghi chỉ có đúng một cặp phù hợp.`;
}

export async function matchSurePairs(tx: DB, actor: Actor, input: any) {
  if (input?.confirm !== true) throw new AccountingError("Xác nhận ghép các cặp đã chọn.", 400);
  const wanted = Array.isArray(input?.pairs) ? input.pairs : [];
  if (!wanted.length || wanted.length > 200) throw new AccountingError("Chọn từ 1 đến 200 cặp để ghép.", 400);
  const asked = wanted.map((p: any) => ({ lineId: uuid(p?.lineId), movementId: uuid(p?.movementId) }));
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"bank-sure-match:" + actor.organizationId}))) l`;
  const sure = new Map((await surePairs(tx, actor.organizationId)).map((p) => [p.lineId, p]));
  let matched = 0;
  const skipped: { lineId: string; reason: "ALREADY_MATCHED" | "NOT_SURE_ANY_MORE" }[] = [];
  const seen = new Set<string>();
  for (const a of asked) {
    if (seen.has(a.lineId)) continue;
    seen.add(a.lineId);
    const p = sure.get(a.lineId);
    if (!p || p.movementId !== a.movementId) {
      const done = await tx.$queryRaw<any[]>`SELECT 1 FROM "AccountingBankTransaction" WHERE "id"=${a.lineId} AND "organizationId"=${actor.organizationId} AND "movementId"=${a.movementId}`;
      skipped.push({ lineId: a.lineId, reason: done.length ? "ALREADY_MATCHED" : "NOT_SURE_ANY_MORE" });
      continue;
    }
    await matchMovement(tx, actor, a.lineId, { movementId: a.movementId, confirm: true, note: surePairNote(p) });
    matched++;
  }
  return { matched, skipped };
}

import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, amount, actualDate, text, uuid } from "./rules";
import { Actor, history } from "./workflow";
import { requirePrivateAccess } from "./privacy";
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
export async function importStatement(tx: DB, actor: Actor, input: any) {
 const account=text(input.account,80); if(!account) throw new AccountingError("Nhập tài khoản ACB.",400);
 if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>100) throw new AccountingError("Mỗi lần nhập 1–100 giao dịch.",400);
 let imported=0, duplicate=0;
 for(const row of input.rows){
  const reference=text(row.reference,120), description=text(row.description,1000), date=actualDate(row.date), value=amount(row.amount);
  if(!reference || !["IN","OUT"].includes(row.direction)) throw new AccountingError("Thiếu mã giao dịch hoặc chiều thu/chi.",400);
  const existing=await tx.$queryRaw<any[]>`SELECT * FROM "AccountingBankTransaction" WHERE "organizationId"=${actor.organizationId} AND "account"=${account} AND "reference"=${reference} FOR UPDATE`;
  if(existing.length){ const old=existing[0]; if(String(old.amount)!==String(value)||old.direction!==row.direction||new Date(old.date).toISOString().slice(0,10)!==date||old.description!==description) throw new AccountingError("Mã giao dịch trùng nhưng nội dung khác. Kiểm tra sao kê."); duplicate++; continue; }
  const id=randomUUID();
  await tx.$executeRaw`INSERT INTO "AccountingBankTransaction" (id,"organizationId",account,reference,date,direction,amount,description,"importedBy") VALUES (${id},${actor.organizationId},${account},${reference},${date}::date,${row.direction},${value},${description},${actor.id})`;
  await tx.$executeRaw`INSERT INTO "AccountingBankHistory" (id,"organizationId","transactionId","actorId",action,detail) VALUES (${randomUUID()},${actor.organizationId},${id},${actor.id},'IMPORT',${JSON.stringify({source:"ACB statement manual import"})}::jsonb)`; imported++;
 }
 return {imported,duplicate};
}
export async function matchMovement(tx: DB, actor: Actor, id: string, input: any){
 const rows=await tx.$queryRaw<any[]>`SELECT t.*,(SELECT a."holderType" FROM "AccountingAccount" a WHERE a.id=t."accountId" AND a."organizationId"=t."organizationId") AS "holderType" FROM "AccountingBankTransaction" t WHERE t.id=${uuid(id)} AND t."organizationId"=${actor.organizationId} AND t."visibility"='SHARED' AND t."isSandbox"=FALSE FOR UPDATE OF t`;
 if(!rows.length) throw new AccountingError("Không tìm thấy giao dịch.",404);
 requirePrivateAccess(actor.role,rows[0],AccountingError);
 const bank=rows[0]; if(bank.movementId) throw new AccountingError("Giao dịch đã được đối soát.");
 const movements=await tx.$queryRaw<any[]>`SELECT m.*,e.status FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e.id=m."entryId" AND e."organizationId"=m."organizationId" WHERE m.id=${uuid(input.movementId)} AND m."organizationId"=${actor.organizationId} FOR UPDATE OF m,e`;
 const m=movements[0]; if(!m) throw new AccountingError("Không tìm thấy khoản thu/chi.",404);
 const reversals=await tx.$queryRaw<any[]>`SELECT id FROM "AccountingMovement" WHERE "originalMovementId"=${m.id} AND "organizationId"=${actor.organizationId}`;
 if(m.method!=="BANK"||m.kind==="REVERSAL"||reversals.length||m.status!=="APPROVED"||String(m.amount)!==String(bank.amount)||m.direction!==bank.direction) throw new AccountingError("Khoản thu/chi phải được duyệt, chưa đảo và đúng chiều, đúng số tiền.");
 if(m.accountId&&bank.accountId&&m.accountId!==bank.accountId) throw new AccountingError("Khoản thu/chi này đã gắn với một tài khoản khác với tài khoản của giao dịch ngân hàng.",409,{code:"ACCOUNT_MISMATCH"});
 // Đợt 1: the label of the line and the kind of the recorded money must tell the same story.
 if(bank.classification==="PERSONAL") throw new AccountingError("Giao dịch đang là khoản riêng nên không ghép với hồ sơ công ty. Đổi loại trước nếu đây là khoản của công ty.",409,{code:"PERSONAL_NOT_MATCHABLE"});
 if(bank.classification==="ADVANCE_RETURN"&&m.kind!=="ADVANCE_RETURN") throw new AccountingError("Dòng hoàn ứng chỉ ghép với khoản hoàn ứng đã ghi (Quyết toán → Đã nhận hoàn tiền).",409,{code:"ADVANCE_RETURN_ONLY"});
 if(m.kind==="ADVANCE_RETURN"&&!["ADVANCE_RETURN","UNCLASSIFIED"].includes(bank.classification)) throw new AccountingError("Khoản hoàn ứng chỉ ghép với dòng sao kê loại “Hoàn ứng”, không ghép với doanh thu hay loại khác.",409,{code:"ADVANCE_RETURN_ONLY"});
 if(input.confirm!==true) throw new AccountingError("Xác nhận tài khoản nhận, nội dung và ngày trên sao kê.",400);
 const note=text(input.note,1000); if(!note) throw new AccountingError("Ghi căn cứ đối soát.",400);
 await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "movementId"=${m.id},"matchedBy"=${actor.id},"matchedAt"=NOW() WHERE id=${bank.id} AND "organizationId"=${actor.organizationId}`;
 // Confirming the match also records which physical account the money moved through, so the book balance knows (never overwrites an existing value).
 const accountSet=Boolean(bank.accountId&&!m.accountId);
 if(accountSet) await tx.$executeRaw`UPDATE "AccountingMovement" SET "accountId"=${bank.accountId} WHERE id=${m.id} AND "organizationId"=${actor.organizationId} AND "accountId" IS NULL`;
 await tx.$executeRaw`INSERT INTO "AccountingBankHistory" (id,"organizationId","transactionId","actorId",action,detail) VALUES (${randomUUID()},${actor.organizationId},${bank.id},${actor.id},'MATCH',${JSON.stringify({movementId:m.id,note,...(accountSet?{accountSet:true}:{})})}::jsonb)`;
 await history(tx,actor,m.entryId,"BANK_MATCH",{transactionId:bank.id,reference:bank.reference,note}); return {success:true};
}
/** Undo a wrong manual match: the line goes back to "waiting for reconciliation" and the movement becomes matchable again. Nothing is deleted; history keeps both steps. */
export async function unmatchMovement(tx: DB, actor: Actor, id: string, input: any){
 const rows=await tx.$queryRaw<any[]>`SELECT t.*,(SELECT a."holderType" FROM "AccountingAccount" a WHERE a.id=t."accountId" AND a."organizationId"=t."organizationId") AS "holderType" FROM "AccountingBankTransaction" t WHERE t.id=${uuid(id)} AND t."organizationId"=${actor.organizationId} AND t."visibility"='SHARED' AND t."isSandbox"=FALSE FOR UPDATE OF t`;
 if(!rows.length) throw new AccountingError("Không tìm thấy giao dịch.",404);
 requirePrivateAccess(actor.role,rows[0],AccountingError);
 const bank=rows[0]; if(!bank.movementId) throw new AccountingError("Giao dịch chưa được đối soát nên không có gì để gỡ.",409,{code:"NOT_MATCHED"});
 // A record created FROM this line has no other basis: unlinking would leave it orphaned. Fix it on the record (reverse the movement) instead.
 const created=await tx.$queryRaw<any[]>`SELECT id FROM "AccountingEntry" WHERE "createdFromBankTxId"=${bank.id} AND "organizationId"=${actor.organizationId}`;
 if(created.length) throw new AccountingError("Hồ sơ thu/chi được tạo từ chính giao dịch này nên không gỡ khớp được (gỡ sẽ làm hồ sơ mất căn cứ). Nếu ghi sai, đảo khoản thu/chi trên hồ sơ.",409,{code:"CREATED_FROM_LINE",entryId:created[0].id});
 if(input?.confirm!==true) throw new AccountingError("Xác nhận gỡ khớp giao dịch này.",400);
 const reason=text(input?.reason,1000); if(!reason) throw new AccountingError("Ghi lý do gỡ khớp.",400);
 const m=(await tx.$queryRaw<any[]>`SELECT id,"entryId","accountId" FROM "AccountingMovement" WHERE id=${bank.movementId} AND "organizationId"=${actor.organizationId} FOR UPDATE`)[0];
 if(!m) throw new AccountingError("Không tìm thấy khoản thu/chi đã khớp.",404);
 await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "movementId"=NULL,"matchedBy"=NULL,"matchedAt"=NULL WHERE id=${bank.id} AND "organizationId"=${actor.organizationId}`;
 // Give back the account link only if the match itself had filled it in (never touch a value set some other way).
 const last=(await tx.$queryRaw<any[]>`SELECT detail FROM "AccountingBankHistory" WHERE "transactionId"=${bank.id} AND "organizationId"=${actor.organizationId} AND action='MATCH' ORDER BY "createdAt" DESC,id DESC LIMIT 1`)[0];
 const accountReset=Boolean(last?.detail?.movementId===m.id&&last?.detail?.accountSet&&m.accountId&&m.accountId===bank.accountId);
 if(accountReset) await tx.$executeRaw`UPDATE "AccountingMovement" SET "accountId"=NULL WHERE id=${m.id} AND "organizationId"=${actor.organizationId}`;
 await tx.$executeRaw`INSERT INTO "AccountingBankHistory" (id,"organizationId","transactionId","actorId",action,detail) VALUES (${randomUUID()},${actor.organizationId},${bank.id},${actor.id},'UNMATCH',${JSON.stringify({movementId:m.id,entryId:m.entryId,reason,matchedBy:bank.matchedBy,matchedAt:bank.matchedAt,...(accountReset?{accountReset:true}:{})})}::jsonb)`;
 await history(tx,actor,m.entryId,"BANK_UNMATCH",{transactionId:bank.id,reference:bank.reference,reason}); return {success:true};
}

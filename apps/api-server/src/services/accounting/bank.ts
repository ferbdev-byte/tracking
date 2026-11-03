import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, amount, actualDate, text, uuid } from "./rules";
import { Actor, history } from "./workflow";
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
 const rows=await tx.$queryRaw<any[]>`SELECT * FROM "AccountingBankTransaction" WHERE id=${uuid(id)} AND "organizationId"=${actor.organizationId} AND "visibility"='SHARED' AND "isSandbox"=FALSE FOR UPDATE`;
 if(!rows.length) throw new AccountingError("Không tìm thấy giao dịch.",404);
 const bank=rows[0]; if(bank.movementId) throw new AccountingError("Giao dịch đã được đối soát.");
 const movements=await tx.$queryRaw<any[]>`SELECT m.*,e.status FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e.id=m."entryId" AND e."organizationId"=m."organizationId" WHERE m.id=${uuid(input.movementId)} AND m."organizationId"=${actor.organizationId} FOR UPDATE OF m,e`;
 const m=movements[0]; if(!m) throw new AccountingError("Không tìm thấy khoản thu/chi.",404);
 const reversals=await tx.$queryRaw<any[]>`SELECT id FROM "AccountingMovement" WHERE "originalMovementId"=${m.id} AND "organizationId"=${actor.organizationId}`;
 if(m.method!=="BANK"||m.kind==="REVERSAL"||reversals.length||m.status!=="APPROVED"||String(m.amount)!==String(bank.amount)||m.direction!==bank.direction) throw new AccountingError("Khoản thu/chi phải được duyệt, chưa đảo và đúng chiều, đúng số tiền.");
 if(m.accountId&&bank.accountId&&m.accountId!==bank.accountId) throw new AccountingError("Khoản thu/chi này đã gắn với một tài khoản khác với tài khoản của giao dịch ngân hàng.",409,{code:"ACCOUNT_MISMATCH"});
 if(input.confirm!==true) throw new AccountingError("Xác nhận tài khoản nhận, nội dung và ngày trên sao kê.",400);
 const note=text(input.note,1000); if(!note) throw new AccountingError("Ghi căn cứ đối soát.",400);
 await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "movementId"=${m.id},"matchedBy"=${actor.id},"matchedAt"=NOW() WHERE id=${bank.id} AND "organizationId"=${actor.organizationId}`;
 // Confirming the match also records which physical account the money moved through, so the book balance knows (never overwrites an existing value).
 if(bank.accountId&&!m.accountId) await tx.$executeRaw`UPDATE "AccountingMovement" SET "accountId"=${bank.accountId} WHERE id=${m.id} AND "organizationId"=${actor.organizationId} AND "accountId" IS NULL`;
 await tx.$executeRaw`INSERT INTO "AccountingBankHistory" (id,"organizationId","transactionId","actorId",action,detail) VALUES (${randomUUID()},${actor.organizationId},${bank.id},${actor.id},'MATCH',${JSON.stringify({movementId:m.id,note})}::jsonb)`;
 await history(tx,actor,m.entryId,"BANK_MATCH",{transactionId:bank.id,reference:bank.reference,note}); return {success:true};
}

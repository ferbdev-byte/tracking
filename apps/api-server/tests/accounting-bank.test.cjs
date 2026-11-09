const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
(async()=>{const f=await require('./accounting-fixture.cjs')(true);try{
 const row={date:'2026-10-30',reference:'ACB-001',direction:'OUT',amount:'4000000',description:'MAU-NCC-001'};
 assert.equal((await f.run(f.bank.importStatement,f.actors.maker,{account:'ACB-DEMO',rows:[row]})).imported,1);
 assert.equal((await f.run(f.bank.importStatement,f.actors.maker,{account:'ACB-DEMO',rows:[row]})).duplicate,1);
 await assert.rejects(()=>f.run(f.bank.importStatement,f.actors.maker,{account:'ACB-DEMO',rows:[{...row,amount:'1'}]}));
 const bank=(await f.db.query('SELECT * FROM "AccountingBankTransaction"')).rows[0];
 const movement=(await f.db.query('SELECT id FROM "AccountingMovement" WHERE reference=$1',['MAU-NCC-001'])).rows[0].id;
 await assert.rejects(()=>f.run(f.bank.matchMovement,f.actors.outsider,bank.id,{movementId:movement,confirm:true,note:'test'}));
 await assert.rejects(()=>f.run(f.bank.matchMovement,f.actors.maker,bank.id,{movementId:movement,confirm:false,note:'test'}));
 await f.run(f.bank.matchMovement,f.actors.maker,bank.id,{movementId:movement,confirm:true,note:'Đã kiểm tra sao kê mẫu'});
 await assert.rejects(()=>f.run(f.bank.matchMovement,f.actors.maker,bank.id,{movementId:movement,confirm:true,note:'test'}));
 assert.equal((await f.db.query('SELECT count(*)::int AS n FROM "AccountingMovement" WHERE reference=$1',['MAU-NCC-001'])).rows[0].n,1);
 assert.equal((await f.db.query('SELECT count(*)::int AS n FROM "AccountingBankHistory"')).rows[0].n,2);
 const server=f.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 try{const url='http://127.0.0.1:'+server.address().port+'/api/v1/accounting/bank?month=2026-10';
 for(const role of ['admin','manager','user'])assert.equal((await fetch(url,{headers:{'X-Fixture-Actor':role}})).status,403);
 const response=await fetch(url,{headers:{'X-Fixture-Actor':'maker'}});assert.equal(response.status,200);assert.equal((await response.json()).rows.length,1);
 assert.equal((await (await fetch(url,{headers:{'X-Fixture-Actor':'outsider'}})).json()).rows.length,0);
 for(let i=0;i<205;i++)await f.db.query('INSERT INTO "AccountingBankTransaction" (id,"organizationId",account,reference,date,direction,amount,description,"importedBy") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',[randomUUID(),'org-a','ACB-DEMO','BULK-'+i,'2026-10-30','OUT',100,'Bulk fixture','maker']);
 const read=async params=>{const response=await fetch(url+params,{headers:{'X-Fixture-Actor':'maker'}});assert.equal(response.status,200);return response.json();};
 const first=await read('&page=0'),last=await read('&page=4');assert.equal(first.total,206);assert.equal(first.rows.length,50);assert.equal(first.summary.outgoing,'4020500');assert.equal(last.rows.length,6);assert.equal(last.hasMore,false);assert.equal(new Set([...first.rows,...last.rows].map(r=>r.id)).size,56);
 const pending=await read('&state=UNMATCHED');assert.equal(pending.total,205);assert.equal(pending.summary.matched,1);
 const exported=await read('&export=1');assert.equal(exported.rows.length,206);
 assert.equal((await read('&search=BULK-204')).total,1);
 assert.equal((await read('&from=2026-10-31&to=2026-10-31')).total,0);
 assert.equal((await fetch(url+'&state=INVALID',{headers:{'X-Fixture-Actor':'maker'}})).status,400);

 // Gỡ khớp (DECISIONS-2026-11-03 §5): match → unmatch (history) → match a different record; role, tenant and created-from-line guards.
 const api='http://127.0.0.1:'+server.address().port+'/api/v1/accounting';
 const post=(p,who,body)=>fetch(api+p,{method:'POST',headers:{'X-Fixture-Actor':who,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const lineOf=async id=>(await f.db.query('SELECT "movementId","matchedBy","matchedAt" FROM "AccountingBankTransaction" WHERE id=$1',[id])).rows[0];
 const undo={confirm:true,reason:'Khớp nhầm, đúng ra là khoản chi khác'};
 for(const role of ['admin','manager','user','it','maker'])assert.equal((await post('/bank/'+bank.id+'/unmatch',role,undo)).status,403,role);
 assert.equal((await post('/bank/'+bank.id+'/unmatch','outsiderOwner',undo)).status,404);
 await assert.rejects(()=>f.run(f.bank.unmatchMovement,f.actors.outsider,bank.id,undo),/Không tìm thấy/);
 assert.equal((await post('/bank/'+bank.id+'/unmatch','checker',{confirm:true,reason:'  '})).status,400);
 assert.equal((await post('/bank/'+bank.id+'/unmatch','checker',{reason:'thiếu xác nhận'})).status,400);
 assert.equal((await lineOf(bank.id)).movementId,movement,'refused attempts change nothing');
 assert.equal((await post('/bank/'+bank.id+'/unmatch','checker',undo)).status,200);
 assert.deepEqual(await lineOf(bank.id),{movementId:null,matchedBy:null,matchedAt:null});
 const unmatched=(await f.db.query(`SELECT "actorId","createdAt",detail FROM "AccountingBankHistory" WHERE "transactionId"=$1 AND action='UNMATCH'`,[bank.id])).rows;
 assert.equal(unmatched.length,1);assert.equal(unmatched[0].actorId,'checker');assert.ok(unmatched[0].createdAt);assert.equal(unmatched[0].detail.reason,undo.reason);assert.equal(unmatched[0].detail.movementId,movement);assert.equal(unmatched[0].detail.matchedBy,'maker');
 assert.equal((await f.db.query(`SELECT count(*)::int AS n FROM "AccountingHistory" WHERE "entryId"=$1 AND action='BANK_UNMATCH'`,[f.ids.debt])).rows[0].n,1);
 const again=await post('/bank/'+bank.id+'/unmatch','checker',undo);assert.equal(again.status,409);assert.equal((await again.json()).code,'NOT_MATCHED');
 assert.ok((await read('&state=ALL')).candidates.some(c=>c.id===movement),'the first record can be matched again');
 const other=await f.entry('EXPENSE','Chi vật tư khác (mẫu)','4000000',true);await f.payment(other,'4000000','MAU-KHAC-001');
 const otherMovement=(await f.db.query('SELECT id FROM "AccountingMovement" WHERE reference=$1',['MAU-KHAC-001'])).rows[0].id;
 assert.equal((await post('/bank/'+bank.id+'/match','checker',{movementId:otherMovement,confirm:true,note:'Đúng khoản sau khi kiểm tra lại'})).status,200);
 assert.equal((await lineOf(bank.id)).movementId,otherMovement);
 assert.equal((await f.db.query('SELECT count(*)::int AS n FROM "AccountingMovement" WHERE reference IN ($1,$2)',['MAU-NCC-001','MAU-KHAC-001'])).rows[0].n,2,'no money row created or deleted');

 // The account link a match filled in is given back on unmatch; a record created FROM the line cannot be unmatched (409).
 const acc=randomUUID();await f.db.query(`INSERT INTO "AccountingAccount" (id,"organizationId",name,"normalizedName","bookTreatment","createdBy") VALUES ($1,'org-a','TK công ty (mẫu)','tk cong ty mau','COMPANY','maker')`,[acc]);
 const incoming=randomUUID();await f.db.query(`INSERT INTO "AccountingBankTransaction" (id,"organizationId",account,reference,date,direction,amount,description,"importedBy","accountId") VALUES ($1,'org-a',$2,'ACB-ACC-1','2026-10-30','IN',2000000,'Khách trả (mẫu)','maker',$3)`,[incoming,'ID:'+acc,acc]);
 // Người giữ tài khoản (07/11/2026): the accountant may create a record from a line only on the account they keep.
 await f.db.query(`UPDATE "AccountingAccount" SET "keeperUserId"='maker' WHERE id=$1`,[acc]);
 const income=(await f.db.query('SELECT id FROM "AccountingMovement" WHERE reference=$1',['MAU-THU-001'])).rows[0].id;
 const accountOf=async id=>(await f.db.query('SELECT "accountId" FROM "AccountingMovement" WHERE id=$1',[id])).rows[0].accountId;
 {const refused=await post('/bank/'+incoming+'/match','checker',{movementId:income,confirm:true,note:'Khách chuyển khoản'});assert.equal(refused.status,409);assert.equal((await refused.json()).code,'ACCOUNT_MISMATCH','a record paid on another account is not matched to this account');}
 // A record paid before accounts existed carries none: the match fills it in and the unmatch gives it back.
 await f.db.query(`UPDATE "AccountingMovement" SET "accountId"=NULL WHERE id=$1`,[income]);
 assert.equal((await post('/bank/'+incoming+'/match','checker',{movementId:income,confirm:true,note:'Khách chuyển khoản'})).status,200);assert.equal(await accountOf(income),acc);
 assert.equal((await post('/bank/'+incoming+'/unmatch','checker',undo)).status,200);assert.equal(await accountOf(income),null);
 await f.db.exec(`CREATE TABLE IF NOT EXISTS "AuditLog" (id TEXT PRIMARY KEY,"organizationId" TEXT,"actorUserId" TEXT,action TEXT,"resourceType" TEXT,"resourceId" TEXT,metadata TEXT)`);
 const fromLine=randomUUID();await f.db.query(`INSERT INTO "AccountingBankTransaction" (id,"organizationId",account,reference,date,direction,amount,description,"importedBy","accountId",classification) VALUES ($1,'org-a',$2,'ACB-ACC-2','2026-10-30','OUT',900000,'Mua vật tư (mẫu)','maker',$3,'EXPENSE')`,[fromLine,'ID:'+acc,acc]);
 assert.equal((await post('/bank/'+fromLine+'/create-entry','maker',{id:randomUUID(),party:'Nhà cung cấp (mẫu)'})).status,201);
 const blocked=await post('/bank/'+fromLine+'/unmatch','checker',undo);assert.equal(blocked.status,409);const why=await blocked.json();assert.equal(why.code,'CREATED_FROM_LINE');assert.match(why.error,/tạo từ chính giao dịch này/);
 assert.ok((await lineOf(fromLine)).movementId,'the created record stays linked');

 }finally{await new Promise(resolve=>server.close(resolve));}
 console.log('PASS: bank import idempotency, conflicting source rollback, tenant isolation, explicit match, no duplicate cash and audit; unmatch with reason/history, re-match, role/tenant/created-from-line guards');
 }finally{await f.db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

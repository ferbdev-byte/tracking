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

 }finally{await new Promise(resolve=>server.close(resolve));}
 console.log('PASS: bank import idempotency, conflicting source rollback, tenant isolation, explicit match, no duplicate cash and audit');
 }finally{await f.db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

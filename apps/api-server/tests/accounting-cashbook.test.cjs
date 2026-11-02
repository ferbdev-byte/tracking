const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
(async()=>{const f=await require('./accounting-fixture.cjs')();try{
 const {maker,checker,outsider}=f.actors, range={from:'2026-10-01',to:'2026-10-31'};
 const pay=async(id,amount,reference,extra={})=>{const movement=randomUUID();await f.run(f.service.pay,maker,id,{id:movement,version:(await f.get(id)).version,amount,date:'2026-10-30',method:'BANK',reference,note:'Thanh toán mẫu',...extra});return movement;};
 const ledger=who=>f.run(tx=>f.cashbook.ledger(tx,who.organizationId,range),who);

 // Chưa đặt số dư đầu kỳ: không có sổ, không đoán số dư.
 assert.equal((await ledger(maker)).settings,null);
 await assert.rejects(()=>f.run(f.cashbook.saveSettings,maker,{account:'ACB Co-founder',openingBalance:'10000000',openingDate:'2026-10-01',note:'Mở sổ'}),e=>e.status===403);
 await assert.rejects(()=>f.run(f.cashbook.saveSettings,checker,{account:'ACB Co-founder',openingBalance:'10.000.000',openingDate:'2026-10-01',note:'Mở sổ'}),e=>e.status===400);
 await f.run(f.cashbook.saveSettings,checker,{account:'ACB Co-founder',openingBalance:'10000000',openingDate:'2026-10-01',note:'Mở sổ theo sao kê 01/10'});
 assert.equal((await f.db.query('SELECT count(*)::int AS n FROM "AccountingCashbookHistory"')).rows[0].n,1);

 // Chi chuyển khoản: số dư ngân hàng khớp, rồi một khoản lệch.
 const a=await f.entry('EXPENSE','Mua vật tư',  '2000000',true), b=await f.entry('EXPENSE','Xăng xe','500000',true), c=await f.entry('INCOME','Nạp quỹ','3000000',true);
 const ma=await pay(a,'2000000','ACB-1',{bankBalanceAfter:'8000000'});
 await pay(b,'500000','ACB-2',{bankBalanceAfter:'7400000'});
 await pay(c,'3000000','ACB-3');
 await assert.rejects(()=>pay(c,'1','ACB-4',{bankBalanceAfter:'1.000'}),e=>e.status===400);
 // Tiền mặt không vào sổ quỹ ngân hàng, kể cả khi gửi kèm số dư.
 const cash=await f.entry('EXPENSE','Tiền mặt lặt vặt','100000',true);
 await f.run(f.service.pay,maker,cash,{id:randomUUID(),version:(await f.get(cash)).version,amount:'100000',date:'2026-10-30',method:'CASH',reference:'PC-1',note:'',bankBalanceAfter:'1'});
 assert.equal((await f.db.query('SELECT "bankBalanceAfter" FROM "AccountingMovement" WHERE reference=$1',['PC-1'])).rows[0].bankBalanceAfter,null);

 let book=await ledger(maker);
 assert.deepEqual(book.rows.map(r=>[r.reference,r.balanceAfter,r.isMatched,r.mismatchAmount]),[['ACB-1','8000000',true,'0'],['ACB-2','7500000',false,'-100000'],['ACB-3','10500000',null,null]]);
 assert.equal(book.summary.openingBalance,'10000000');assert.equal(book.summary.closingBalance,'10500000');
 assert.equal(book.summary.totalOut,'2500000');assert.equal(book.summary.totalIn,'3000000');
 assert.equal(book.summary.mismatchCount,1);assert.equal(book.summary.missingBankCount,1);
 assert.deepEqual({...book.summary.lastBank},{date:'2026-10-30',bank:'7400000',system:'7500000',diff:'-100000'});
 assert.equal(await f.run(tx=>f.cashbook.currentBalance(tx,'org-a'),maker),'10500000');

 // Đảo khoản nhập sai: bỏ khỏi số dư, các dòng sau tự cân lại.
 const adjustment=randomUUID();
 await f.run(f.service.adjustment,maker,a,{id:adjustment,version:(await f.get(a)).version,targetType:'MOVEMENT',targetId:ma,reason:'Nhập sai số tiền'});
 await f.run(f.service.decideAdjustment,checker,a,{id:adjustment,version:(await f.get(a)).version,decision:'APPROVE',note:'Đồng ý đảo',date:'2026-10-31'});
 book=await ledger(maker);
 assert.equal(book.rows.find(r=>r.reference==='ACB-1').reversed,true);
 assert.equal(book.rows.find(r=>r.reference==='ACB-2').balanceAfter,'9500000');
 assert.equal(book.summary.closingBalance,'12500000');
 assert.equal(book.rows.some(r=>r.kind==='REVERSAL'),false);

 // Khoảng ngày: số đầu kỳ tính từ các dòng trước khoảng.
 const late=await f.run(tx=>f.cashbook.ledger(tx,'org-a',{from:'2026-10-31',to:'2026-10-31'}),maker);
 assert.equal(late.rows.length,0);assert.equal(late.summary.openingBalance,'12500000');
 // Cách ly tổ chức.
 assert.equal((await ledger(outsider)).settings,null);

 // Thông báo SUPER_ADMIN: chỉ người duyệt, không gửi cho người thao tác.
 await f.db.exec(`ALTER TABLE "User" ADD COLUMN role TEXT DEFAULT 'USER', ADD COLUMN "isActive" BOOLEAN DEFAULT TRUE, ADD COLUMN "roleId" TEXT; CREATE TABLE "Role"(id TEXT PRIMARY KEY,name TEXT); UPDATE "User" SET role='SUPER_ADMIN' WHERE id='checker';`);
 const sent=[],emitted=[],deliver={push:async(...args)=>{sent.push(args);},emit:(rooms,payload)=>emitted.push([rooms,payload])};
 const d=await f.entry('EXPENSE','Sửa máy','300000',true);
 const md=await pay(d,'300000','ACB-5',{bankBalanceAfter:'1'});
 await f.notify.afterAction(f.prisma,maker,'payments',d,{id:md},deliver);
 assert.equal(sent.length,1);assert.equal(sent[0][0],'checker');
 assert.match(sent[0][1],/^Biến động số dư: −300\.000đ$/);
 assert.match(sent[0][2],/Số dư còn 12\.200\.000đ · LỆCH ngân hàng -12\.199\.999đ/);
 assert.equal(sent[0][3].type,'ACCOUNTING_CASH');assert.deepEqual(emitted[0][0],['org:org-a:user:checker']);
 const e=await f.entry('EXPENSE','Chờ duyệt','900000');await f.transition(e,'SUBMIT',maker);
 await f.notify.afterAction(f.prisma,maker,'transition',e,{action:'SUBMIT'},deliver);
 assert.equal(sent[1][3].type,'ACCOUNTING_REVIEW');assert.match(sent[1][1],/900\.000đ/);
 await f.notify.afterAction(f.prisma,checker,'transition',e,{action:'APPROVE'},deliver);
 assert.equal(sent.length,2);
 // Lỗi gửi không làm hỏng thao tác gốc.
 await f.notify.afterAction(f.prisma,maker,'payments',d,{id:md},{push:async()=>{throw Error('push down');},emit:()=>{}});

 const server=f.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 try{const base='http://127.0.0.1:'+server.address().port+'/api/v1/accounting/cashbook';
  for(const role of ['admin','manager','user'])assert.equal((await fetch(base+'?from=2026-10-01&to=2026-10-31',{headers:{'X-Fixture-Actor':role}})).status,403);
  const response=await fetch(base+'?from=2026-10-01&to=2026-10-31',{headers:{'X-Fixture-Actor':'maker'}});assert.equal(response.status,200);
  assert.equal((await response.json()).summary.closingBalance,'12200000');
  assert.equal((await fetch(base+'?from=2026-10-31&to=2026-10-01',{headers:{'X-Fixture-Actor':'maker'}})).status,400);
  const put=body=>fetch(base+'/settings',{method:'PUT',headers:{'X-Fixture-Actor':body.who,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await put({who:'maker',account:'ACB',openingBalance:'0',openingDate:'2026-10-01',note:'x'})).status,403);
  assert.equal((await (await fetch(base+'/balance',{headers:{'X-Fixture-Actor':'it'}})).json()).balance,'12200000');
 }finally{await new Promise(resolve=>server.close(resolve));}
 console.log('PASS: cashbook opening balance, bank balance match/mismatch, cash excluded, reversal rebalance, range opening, tenant isolation, super-admin notify, role guard');
}finally{await f.db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

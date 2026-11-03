const assert = require('node:assert/strict'), { randomUUID } = require('node:crypto');
const fixture = require('./accounting-fixture.cjs');
(async () => {
  const f = await fixture(true), server = f.app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/accounting`;
  const call = (path, who = 'maker', method = 'GET', body) => fetch(base + path, { method, headers: { 'X-Fixture-Actor': who, ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) }, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
  try {
    for (const who of ['maker', 'checker']) assert.equal((await call('/context', who)).status, 200);
    // IT is technical support (financial-audit F01): denied like every other non-accounting role.
    for (const who of ['it', 'admin', 'manager', 'user']) {
      const before = f.probe.queries;
      for (const [method, path] of [['GET','/context'],['GET','/entries?month=2026-10'],['GET','/summary?month=2026-10'],['GET','/payroll-sources?month=2026-10'],['GET',`/entries/${f.ids.advance}`],['GET',`/entries/${f.ids.advance}/history`],['GET',`/documents/${randomUUID()}`],['POST','/entries'],['PUT',`/entries/${f.ids.advance}`],...['transition','payments','settlements','reconcile','adjustments','adjustment-decision','documents'].map(path=>['POST',`/entries/${f.ids.advance}/${path}`])]) assert.equal((await call(path,who,method,method==='GET'?undefined:{})).status,403,`${who} ${path}`);
      assert.equal(f.probe.queries, before, 'Forbidden role must not reach database or upload processing');
    }
    assert.equal((await call(`/entries/${f.ids.advance}`, 'outsider')).status,404);
    assert.equal((await call(`/entries/${f.ids.advance}/payments`,'outsider','POST',{id:randomUUID(),version:1,amount:'1',date:'2026-10-30',method:'BANK',reference:'wrong-org',note:''})).status,404);
    let res=await call('/entries?month=2026-10&module=debts&filter=PAYMENT');assert.equal(res.status,200);let data=await res.json();assert.equal(data.data.length,1);assert.equal(data.data[0].remaining,'6000000');
    res=await call('/entries?month=2026-09&module=advances&filter=SETTLEMENT');data=await res.json();assert.equal(data.scope,'ALL_OPEN_PERIODS');assert.equal(data.data[0].advanceBalance,'1300000');
    res=await call('/entries?month=2026-10&search=Ti%E1%BB%81n%20v%E1%BA%ADt');assert.equal(res.status,200,f.probe.lastError);data=await res.json();assert.equal(data.data.length,1);
    res=await call('/summary?month=2026-10');assert.equal(res.status,200);data=await res.json();assert.equal(data.open.payable,'6000000');assert.equal(data.open.advanceBalance,'1300000');assert.equal(data.cash.find(x=>x.direction==='OUT').amount,'6000000');
    res=await call('/payroll-sources?month=2026-10');assert.equal(res.status,200);assert.equal((await res.json()).data[0].amount,'5000000');
    let detail=await(await call(`/entries/${f.ids.expense}`)).json();
    const file=new FormData();file.append('version',String(detail.entry.version));file.append('file',new Blob(['%PDF-1.4\nfixture only'],{type:'application/pdf'}),'fixture.pdf');
    res=await call(`/entries/${f.ids.expense}/documents`,'maker','POST',file);assert.equal(res.status,201);
    detail=await(await call(`/entries/${f.ids.expense}`)).json();assert.equal(detail.documents.length,1);
    const doc=detail.documents[0];res=await call(`/documents/${doc.id}`);assert.equal(res.status,200);assert.equal(res.headers.get('x-content-type-options'),'nosniff');assert.ok(res.headers.get('content-disposition').startsWith('attachment'));assert.ok((await res.text()).startsWith('%PDF-'));
    assert.equal((await call(`/documents/${doc.id}`,'outsider')).status,404);
    const bad=new FormData();bad.append('version',String(detail.entry.version));bad.append('file',new Blob(['not a png'],{type:'image/png'}),'fake.png');assert.equal((await call(`/entries/${f.ids.expense}/documents`,'maker','POST',bad)).status,400);
    const id=randomUUID();f.probe.rejectHistory=true;res=await call('/entries','maker','POST',{id,kind:'INCOME',title:'Fixture rollback',party:'Fixture',amount:'100',date:'2026-10-30',note:''});assert.equal(res.status,503);f.probe.rejectHistory=false;assert.equal(await f.get(id),undefined,'If audit fails, business write must roll back');
    const history=await(await call(`/entries/${f.ids.expense}`)).json();assert.ok(history.history.some(x=>x.action==='DOCUMENT_VIEW'));
    await f.db.query("INSERT INTO \"AccountingHistory\" (id,\"entryId\",\"organizationId\",\"actorId\",action,detail) SELECT 'fixture-history-'||i,$1,'org-a','maker','FIXTURE','{}'::jsonb FROM generate_series(1,205) i",[f.ids.expense]);
    const fullHistory=await(await call(`/entries/${f.ids.expense}`)).json();assert.equal(fullHistory.history.length,200);assert.equal(fullHistory.historyHasMore,true);
    const older=await(await call(`/entries/${f.ids.expense}/history?offset=200`)).json();assert.ok(older.data.length>0);assert.ok(!older.data.some(row=>fullHistory.history.some(old=>old.id===row.id)));
    assert.equal((await call('/entries?month=invalid')).status,400);
    assert.equal((await call('/entries?month=2026-10&module=__proto__')).status,400);
    assert.equal((await call('/entries?month=2026-10&filter=toString')).status,400);
    assert.equal((await call(`/entries/${f.ids.expense}/history?offset=0`)).status,200);
    assert.equal((await call(`/entries/${f.ids.expense}/history?offset=0`,'outsider')).status,404);
    console.log('PASS: actual HTTP and PostgreSQL queries, all finance roles, denied roles before DB/upload, cross-tenant reads/writes/download, pagination/search scope, summary without double-counting, payroll source, file signatures and transactional audit rollback');
  } finally { server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await f.db.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});

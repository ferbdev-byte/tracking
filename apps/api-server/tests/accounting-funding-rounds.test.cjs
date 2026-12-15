// B116 GĐ1, đợt nạp: the money put on the accountant's ACB account, round by round: carried over + nạp + other in − spent − other out
// = còn lại, compared with the balance ACB reports. The accountant sees the round now running only; the owner every recent round.
// Real route on a schema built from the migrations (PGlite via accounting-fixture.cjs). Synthetic data only; no real database.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

(async () => {
  const f = await require('./accounting-fixture.cjs')(false);
  const { db } = f;
  const server = f.app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/accounting`;
  const call = async (who, path) => { const r = await fetch(base + path, { headers: { 'x-fixture-actor': who } }); return { status: r.status, body: await r.json() }; };
  try {
    const acc = (await db.query(`SELECT id FROM "AccountingAccount" WHERE "organizationId"='org-a' AND "bookTreatment"='COMPANY' LIMIT 1`)).rows[0].id;
    const line = async (date, direction, amount, classification, balance, extra = {}) => {
      const id = randomUUID();
      await db.query(`INSERT INTO "AccountingBankTransaction" (id,"organizationId","accountId",account,reference,date,direction,amount,description,"importedBy",classification,"balanceAfter") VALUES ($1,'org-a',$2,'ACB-DEMO',$3,$4,$5,$6,$7,'checker',$8,$9)`,
        [id, acc, 'REF-' + id.slice(0, 8), date, direction, amount, extra.description || 'CK mau', classification, balance]);
      if (extra.set) await db.query(`UPDATE "AccountingBankTransaction" SET ${extra.set} WHERE id=$1`, [id]);
      return id;
    };
    // before any transfer: money already on the account (no round)
    await line('2026-12-01', 'IN', 1000000, 'UNCLASSIFIED', 1000000);
    // round 1: two transfers before anything is spent are one round
    await line('2026-12-02', 'IN', 20000000, 'FUNDING', 21000000);
    await line('2026-12-02', 'IN', 5000000, 'FUNDING', 26000000);
    await line('2026-12-03', 'OUT', 3000000, 'EXPENSE', 23000000);
    await line('2026-12-03', 'OUT', 4000000, 'PURCHASE', 19000000);
    const unknown = await line('2026-12-04', 'OUT', 2000000, 'UNCLASSIFIED', 17000000, { description: 'CK khong ro (mau)' });
    // lines that never count: a test line and a private one
    await line('2026-12-04', 'OUT', 999000, 'EXPENSE', null, { set: `"isSandbox"=TRUE,"verification"='SANDBOX'` });
    await line('2026-12-04', 'OUT', 888000, 'EXPENSE', null, { set: `"visibility"='HELD'` });
    // round 2 (now running): one line has no balance, and ACB's last balance is 1.500.000 đ short of what the lines add up to
    await line('2026-12-05', 'IN', 10000000, 'FUNDING', 27000000);
    await line('2026-12-06', 'OUT', 1000000, 'EXPENSE', null);
    await line('2026-12-07', 'OUT', 500000, 'EXPENSE', 24000000);

    const owner = await call('checker', '/rounds');
    assert.equal(owner.status, 200);
    const [a] = owner.body.accounts;
    assert.equal(a.account.id, acc);
    const cur = a.current;
    assert.deepEqual([cur.from, cur.to, cur.carried, cur.funded, cur.spent, cur.remaining, cur.bank, cur.difference, cur.state],
      ['2026-12-05', '2026-12-07', '17000000', '10000000', '1500000', '25500000', '24000000', '-1500000', 'MISMATCH']);
    assert.equal(a.previous.length, 1);
    const r1 = a.previous[0];
    assert.deepEqual([r1.from, r1.carried, r1.funded, r1.fundLines, r1.spent, r1.otherOut, r1.remaining, r1.bank, r1.state],
      ['2026-12-02', '1000000', '25000000', 2, '7000000', '2000000', '17000000', '17000000', 'MATCH']);
    assert.deepEqual(r1.groups.map((g) => [g.label, g.amount]), [['Mua hàng', '4000000'], ['Chi phí vận hành', '3000000']]);
    assert.equal(r1.unexplained.count, 1); assert.equal(r1.unexplained.items[0].id, unknown);

    // the accountant: the running round only, the same figures, nothing older
    const acct = await call('maker', '/rounds');
    assert.equal(acct.status, 200);
    assert.equal(acct.body.accounts[0].current.remaining, '25500000');
    assert.deepEqual(acct.body.accounts[0].previous, []);
    assert.equal((await call('user', '/rounds')).status, 403, 'not an accounting role');

    // an account shared only in part: no balance is shown or compared
    await db.query(`INSERT INTO "BankConnection" (id,"organizationId","accountId",provider,environment,status,"shareScope","createdBy") VALUES ($1,'org-a',$2,'SANDBOX','SANDBOX','PENDING_OWNER_GRANT','HELD','checker')`, [randomUUID(), acc]);
    const part = (await call('checker', '/rounds')).body.accounts[0].current;
    assert.deepEqual([part.carried, part.bank, part.remaining, part.state], [null, null, null, 'UNKNOWN']);
    assert.match(part.reason, /chia sẻ một phần/);
    assert.equal(part.funded, '10000000', 'the amounts are still there');

    // another organisation sees none of it
    assert.deepEqual((await call('outsiderOwner', '/rounds')).body.accounts.filter((x) => x.current), []);
    console.log('PASS accounting-funding-rounds');
  } finally {
    server.close();
    await f.close?.();
  }
})().catch((e) => { console.error(e); process.exit(1); });

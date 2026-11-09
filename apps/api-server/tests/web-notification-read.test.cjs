const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const calls = [], records = new Map();
let fail = false;
const db = { notification: {
  findMany: async args => {
    calls.push(['find', args]);
    return [...records.values()].filter(r => r.userId === args.where.userId && r.organizationId === args.where.organizationId && (args.where.isRead ? r.isRead && args.where.OR.some(o => o.id.in.includes(r.id) && (typeof o.type === 'string' ? r.type === o.type : r.type !== o.type.not)) : r.type !== args.where.type.not)).map(r => args.select ? { id: r.id, type: r.type } : r);
  },
  updateMany: args => ({ kind: 'update', args }),
  createMany: args => ({ kind: 'create', args })
}, $transaction: async ops => {
  if (fail) throw Error('synthetic failure');
  for (const op of ops) {
    calls.push([op.kind, op.args]);
    if (op.kind === 'create') for (const r of op.args.data) { if (!records.has(r.id)) records.set(r.id, r); }
    else for (const r of records.values()) if (r.userId === op.args.where.userId && r.organizationId === op.args.where.organizationId && op.args.where.id.in.includes(r.id)) r.isRead = true;
  }
} };
const mod = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/controllers/notifications.ts'), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, { module: mod, exports: mod.exports, require: key => key === '../db' ? { prisma: db } : require(key), console, Set, Map });
const api = mod.exports;
const a = { id: 'a', organizationId: 'org-a' }, b = { id: 'b', organizationId: 'org-a' }, other = { id: 'a', organizationId: 'org-b' };
async function call(fn, authUser, keys) {
  const res = { code: 200, status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
  await api[fn]({ authUser, body: { keys } }, res); return res;
}
(async () => {
  assert.equal((await call('markWebNotificationsRead', null, ['leave_x'])).code, 401);
  for (const keys of [['invalid'], Array(101).fill('leave_x'), ['leave_' + 'x'.repeat(241)], ['stored_../secret']]) assert.equal((await call('markWebNotificationsRead', a, keys)).code, 400);
  await call('markWebNotificationsRead', a, ['leave_x', 'leave_x']);
  assert.equal(records.size, 1);
  assert.deepEqual(JSON.parse(JSON.stringify((await call('getWebNotificationReadState', a, ['leave_x'])).body.readKeys)), ['leave_x']);
  assert.equal((await call('getWebNotificationReadState', b, ['leave_x'])).body.readKeys.length, 0, 'Another user cannot inherit read state');
  assert.equal((await call('getWebNotificationReadState', other, ['leave_x'])).body.readKeys.length, 0, 'Organization boundary');
  await call('markWebNotificationsRead', a, ['leave_x']); assert.equal(records.size, 1, 'Idempotent poll/socket replay');
  records.set('private', { id: 'private', userId: 'b', organizationId: 'org-a', type: 'SALARY_SLIP', isRead: false });
  await call('markWebNotificationsRead', a, ['stored_private']); assert.equal(records.get('private').isRead, false);
  records.set('own', { id: 'own', userId: 'a', organizationId: 'org-a', type: 'SALARY_SLIP', isRead: false });
  await call('markWebNotificationsRead', a, ['stored_own']); assert.equal(records.get('own').isRead, true, 'Native and web share stored read flag');
  const list = await call('getMyNotifications', a); assert.equal(list.body.data.length, 1); assert.equal(list.body.data[0].id, 'own', 'Read receipts never appear on mobile');
  fail = true; assert.equal((await call('markWebNotificationsRead', a, ['report_error'])).code, 500); assert.ok(![...records.values()].some(r => r.body === 'report_error'));
  assert.ok(!calls.some(([kind]) => ['approve', 'payroll', 'leave'].includes(kind)), 'Reading never resolves business actions');
  console.log('PASS: auth, bounded validation, account/org scope, idempotency, shared native read flags, hidden receipts, transaction failure');
})().catch(error => { console.error(error); process.exitCode = 1; });

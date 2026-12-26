// B251 L4: the same fix delivered twice (same user, time and coordinates) is queued once; the real SQL runs on node:sqlite.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const { DatabaseSync } = require('node:sqlite');
const sqlite = new DatabaseSync(':memory:');
const schema = fs.readFileSync(path.join(__dirname, '../src/services/Database.ts'), 'utf8').match(/CREATE TABLE IF NOT EXISTS locations \([\s\S]*?\);/)[0];
sqlite.exec(schema);
sqlite.exec('CREATE INDEX IF NOT EXISTS idx_locations_user_time ON locations(userId, deviceTime)');
const db = {
  runAsync: async (sql, ...args) => { const r = sqlite.prepare(sql).run(...args); return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) }; },
  getAllAsync: async (sql, ...args) => sqlite.prepare(sql).all(...args),
};
const mocks = { './Database': { initDatabase: async () => db }, './ShiftPrivacy': { canCollectLocation: async () => true } };
const output = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/services/LocationQueue.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { module: output, exports: output.exports, require: id => { if (!mocks[id]) throw new Error(`unexpected import ${id}`); return mocks[id]; }, Date, Promise, console });
const { insertLocation } = output.exports;
const at = '2026-10-26T03:00:00.000Z';
(async () => {
  assert.notEqual(await insertLocation('e1', 'synthetic-user', 10.1, 106.2, 12, 1, 0, at), false);
  assert.equal(await insertLocation('e2', 'synthetic-user', 10.1, 106.2, 12, 1, 0, at), false, 'same fix again under a new eventId: not queued');
  assert.equal(await insertLocation('e3', 'synthetic-user', 10.1, 106.2, 12, 1, 0, at), false, 'a third copy: not queued');
  assert.notEqual(await insertLocation('e4', 'synthetic-user', 10.1, 106.2001, 12, 1, 0, at), false, 'other coordinates at the same time are kept');
  assert.notEqual(await insertLocation('e5', 'synthetic-user', 10.1, 106.2, 12, 1, 0, '2026-10-26T03:00:03.000Z'), false, 'same place a moment later is kept');
  assert.notEqual(await insertLocation('e6', 'other-user', 10.1, 106.2, 12, 1, 0, at), false, 'another account is never merged');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM locations').get().n, 4);
  assert.deepEqual(sqlite.prepare("SELECT eventId FROM locations WHERE userId = 'synthetic-user' ORDER BY id").all().map(r => r.eventId), ['e1', 'e4', 'e5']);
  console.log('PASS: one queued row per user + time + coordinates (B251 L4), other times, places and accounts kept');
})().catch(error => { console.error(error); process.exitCode = 1; });

/**
 * B266 phase 2: the files waiting to be checked on Hồ sơ và hợp đồng. Removing or saving the file on screen moves on to the
 * one after it; a file the server answers with a record already waiting is taken out (no twin); a later reading never
 * overwrites a field the person changed; the API shape becomes the screen's record.
 *   npx tsx tests/contracts-queue.test.ts
 */
import assert from 'node:assert/strict';
import { laterReading, queueReducer, rebase, sameScan, type Queue } from '../src/components/calm/contracts/contractsQueue';
import { toManaged, valuesOfRow, type ContractRow } from '../src/components/calm/contracts/contractsApi';
import { linkTarget, statusOf, type ContractScan } from '../src/components/calm/contracts/contractsLogic';

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const values = { title: 'HỢP ĐỒNG MẪU', number: '', party: 'CÔNG TY MẪU', signedDate: '2026-02-05', startDate: '', term: '', endDate: '2027-02-04', value: '120000000' };
const scan = (id: string, patch: Partial<ContractScan> = {}): ContractScan => ({ id, fileName: `${id}.pdf`, fileKind: 'PDF', pages: 0, values, unsure: [], ...patch });
const file = (id: string) => ({ id, ready: true, scan: scan(id) });
const ids = (q: Queue) => q.files.map((f) => f.id);

test('files dropped join the end; the first opens only when nothing is on screen; the same id twice is one file', () => {
  let q: Queue = { files: [], at: null };
  q = queueReducer(q, { t: 'add', files: [file('a'), file('b')], open: true });
  assert.deepEqual([ids(q), q.at], [['a', 'b'], 'a']);
  q = queueReducer(q, { t: 'add', files: [file('c'), file('a')], open: true });
  assert.deepEqual([ids(q), q.at], [['a', 'b', 'c'], 'a']);
  // the drafts loaded with the list wait without opening the check screen
  assert.equal(queueReducer({ files: [], at: null }, { t: 'add', files: [file('d')] }).at, null);
});
test('taking out the file on screen opens the one after it, then the first, then nothing', () => {
  let q: Queue = { files: [file('a'), file('b'), file('c')], at: 'b' };
  q = queueReducer(q, { t: 'set', id: 'b', to: null });
  assert.deepEqual([ids(q), q.at], [['a', 'c'], 'c']);
  q = queueReducer(q, { t: 'set', id: 'c', to: null });
  assert.deepEqual([ids(q), q.at], [['a'], 'a']);
  q = queueReducer(q, { t: 'set', id: 'a', to: null });
  assert.deepEqual([ids(q), q.at], [[], null]);
  assert.equal(queueReducer(q, { t: 'set', id: 'gone', to: null }), q, 'a file already gone changes nothing');
});
test('a file the server answers with another waiting record is taken out, and the screen moves to that record', () => {
  const q = queueReducer({ files: [file('a'), file('b')], at: 'b' }, { t: 'set', id: 'b', to: file('a') });
  assert.deepEqual([ids(q), q.at], [['a'], 'a']);
  const read = queueReducer({ files: [{ ...file('a'), ready: false }], at: 'a' }, { t: 'set', id: 'a', to: file('a') });
  assert.deepEqual([ids(read), read.files[0].ready], [['a'], true]);
});
test('a file that could not be saved comes back first and opens', () => {
  const q = queueReducer({ files: [file('b')], at: 'b' }, { t: 'add', files: [file('a')], open: true, front: true });
  assert.deepEqual([ids(q), q.at], [['a', 'b'], 'a']);
});
test('a later reading takes every field the person did not change; their fields stay and are no longer yellow', () => {
  const first = scan('a', { unsure: ['endDate'] });
  const checked = scan('a', { values: { ...values, endDate: '2027-02-05', party: 'CÔNG TY MẪU AN BÌNH' }, unsure: ['endDate', 'party'] });
  assert.deepEqual(laterReading(first, checked).values.party, 'CÔNG TY MẪU AN BÌNH', 'nobody typed: the check wins');
  const typed = { ...values, party: 'CÔNG TY MẪU (sửa tay)' };
  const merged = laterReading({ ...first, url: 'blob:x' }, checked, typed);
  assert.deepEqual([merged.values.party, merged.values.endDate, merged.unsure, merged.url], ['CÔNG TY MẪU (sửa tay)', '2027-02-05', ['endDate'], 'blob:x']);
  assert.equal(sameScan(first, scan('a', { unsure: ['endDate'] })), true);
  assert.equal(sameScan(first, checked), false);
});

test('reader on the Host: a field typed before the fast reading stays the person\'s through the check; the others take each reading', () => {
  const blank = scan('a', { values: Object.fromEntries(Object.keys(values).map((k) => [k, ''])) as typeof values, checking: true });
  const edits = new Map([['a', { ...blank.values, title: 'TÊN GÕ TAY' }]]);
  const owned = new Set<string>();
  const fast = laterReading(blank, scan('a', { values: { ...values, title: 'TÊN ĐỌC NHANH' }, checking: true }), edits.get('a'), owned);
  rebase(edits, 'a', fast);
  assert.deepEqual([fast.values.title, fast.values.party], ['TÊN GÕ TAY', values.party]);
  // nobody typed again before the check
  const checked = laterReading(fast, scan('a', { values: { ...values, title: 'TÊN KIỂM', party: 'ĐỐI TÁC KIỂM' }, checking: false }), edits.get('a'), owned);
  assert.deepEqual([checked.values.title, checked.values.party, checked.checking], ['TÊN GÕ TAY', 'ĐỐI TÁC KIỂM', false]);
});
test('the check coming back with the same values still counts: the greyed form opens and Lưu unlocks', () => {
  const waiting = scan('a', { checking: true });
  const done = scan('a', { checking: false });
  assert.equal(sameScan(waiting, done), false);
  assert.equal(laterReading(waiting, done).checking, false);
});
test('a record from the API: empty fields are "", a paper saved from Zalo and not confirmed reads Chưa xác nhận', () => {
  const row: ContractRow = {
    id: 'r1', status: 'SAVED', code: 'HS-2026-0001', title: 'HỢP ĐỒNG MẪU', number: '', party: 'CÔNG TY MẪU', signedDate: null, startDate: '2026-01-01', term: '12 tháng',
    endDate: '2027-06-01', value: null, endComputed: true, unsure: [], quotes: {}, readState: 'READ', checkState: 'DONE', confirmed: false, ended: false, reminded: 0,
    source: 'ZALO', uploadedByName: 'Người gửi (Zalo)', fileName: 'a.jpg', fileMime: 'image/jpeg', note: null, createdAt: '2026-12-31 08:00',
  };
  assert.deepEqual([valuesOfRow(row).signedDate, valuesOfRow(row).value], ['', '']);
  const c = toManaged(row);
  assert.deepEqual([c.fileKind, c.code, c.history], ['PHOTO', 'HS-2026-0001', []]);
  assert.equal(statusOf(c, '2026-12-31').label, 'Chưa xác nhận');
  assert.equal(statusOf({ ...c, confirmed: true }, '2026-12-31').label, 'Còn hạn');
});

test("the assistant's links: a draft to check, a request to approve, a saved contract by its code; a broken link opens nothing", () => {
  assert.deepEqual(linkTarget('#nhap-0b6f1c2e'), { draft: '0b6f1c2e' });
  assert.deepEqual(linkTarget('#de-xuat-7a9d'), { ask: '7a9d' });
  assert.deepEqual(linkTarget('#HS-2026-0007'), { code: 'HS-2026-0007' });
  assert.deepEqual(linkTarget(`#${encodeURIComponent('HĐ 12/2026')}`), { code: 'HĐ 12/2026' });
  assert.equal(linkTarget(''), null);
  assert.equal(linkTarget('#'), null);
  assert.equal(linkTarget('#%E0%A4%A'), null);
});

console.log(`\n${passed} passed (contracts queue)`);

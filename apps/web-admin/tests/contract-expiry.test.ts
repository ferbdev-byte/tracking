import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import {
  BUCKET_LABEL, CONTRACT_FIELDS, CONTRACT_ROLES, NO_NUMBER, NOT_ON_PAPER, SECTION_NAME, SOON_DAYS, addMonths, answerText, askWhichText, askedWords, bucketOf, byUrgency,
  confirmedText, correctedText, dayWord, daysBox, daysLeft, endContract, endFromTerm, endedText, fieldText, fileKindOf, lookupContracts, matches, nextRecordCode, notFoundText,
  parseDay, recordCode, reminderPlan, reminderText, renewContract, renewProblem, renewedText, reviewProblem, sameNumber, slotLabel, statusOf, suggestedRenewal, termFromDates, termMonths,
  timeLeftText, uploadSummaryText, valuesOf, whenLabel, type ManagedContract,
} from '../src/components/calm/contracts/contractsLogic';
import { DEMO_QUESTIONS, demoContracts, demoScans } from '../src/app/contracts/demoData';
import { NAV_ITEMS, filterNavItems } from '../src/config/navItems';

// B266 (demo 3): one line per contract (days box + one label), record codes, the 3-morning reminder plan, renew or end,
// the assistant's Zalo wording and its contract lookup (answers from saved data only), the demo-only menu entry, the term.
const TODAY = '2026-12-30';
const make = (patch: Partial<ManagedContract> = {}): ManagedContract => ({
  id: 'c1', code: 'HS-2026-0003', title: 'Thuê kho bãi', party: 'Công ty Kho Vận Mẫu', number: '12/2025/HĐTK', signedDate: '2025-12-20', startDate: '2026-01-01', term: '12 tháng', endDate: '2026-12-31', value: '480000000',
  source: 'ADMIN', uploadedBy: 'Quản trị viên', fileName: 'hop-dong.pdf', fileKind: 'PDF', pages: 2, unsure: [], ended: false, reminded: 0, history: [], ...patch,
});
const c = make();
const BANNED = /\bbot\b|sếp|co-founder|đồng sáng lập/i;

// 1. Days left and the four buckets
assert.equal(daysLeft('2026-12-31', TODAY), 1);
assert.equal(daysLeft('2027-03-01', '2027-02-28'), 1, 'across the end of February');
assert.equal(bucketOf(make({ endDate: '2026-12-29' }), TODAY), 'OVERDUE');
assert.equal(bucketOf(make({ endDate: TODAY }), TODAY), 'SOON', 'on the end date the contract is still in force');
assert.equal(bucketOf(make({ endDate: '2027-01-29' }), TODAY), 'SOON', `${SOON_DAYS} days left is still "soon"`);
assert.equal(bucketOf(make({ endDate: '2027-01-30' }), TODAY), 'ACTIVE');
assert.equal(bucketOf(make({ endDate: '' }), TODAY), 'ACTIVE', 'no end date');
assert.equal(bucketOf(make({ endDate: '2026-12-01', ended: true }), TODAY), 'CLOSED', 'ended closes it even when overdue');
assert.deepEqual(BUCKET_LABEL, { OVERDUE: 'Quá hạn', SOON: 'Sắp hết hạn', ACTIVE: 'Còn hạn', CLOSED: 'Đã kết thúc' });
console.log('PASS 1: days left; overdue / soon (30 days) / in force / ended');

// 2. One line per contract: the days box and exactly one status label
assert.deepEqual(daysBox(make({ endDate: '2026-12-28' }), TODAY), { text: 'Quá 2 ngày', tone: 'danger' });
assert.deepEqual(daysBox(make({ endDate: TODAY }), TODAY), { text: 'Hôm nay', tone: 'danger' });
assert.deepEqual(daysBox(make({ endDate: '2027-01-04' }), TODAY), { text: 'Còn 5 ngày', tone: 'warn' });
assert.deepEqual(daysBox(make({ endDate: '2027-01-29' }), TODAY), { text: 'Còn 30 ngày', tone: 'warn' });
assert.deepEqual(daysBox(make({ endDate: '2027-01-30' }), TODAY), { text: 'Còn 31 ngày', tone: 'ok' });
assert.deepEqual(daysBox(make({ endDate: '' }), TODAY), { text: 'Không hạn', tone: 'mute' });
assert.deepEqual(daysBox(make({ ended: true }), TODAY), { text: '', tone: 'mute' }, 'ended: nothing left to count');
assert.deepEqual(statusOf(make({ endDate: '2026-12-28' }), TODAY), { label: 'Quá hạn', tone: 'danger' });
assert.deepEqual(statusOf(make({ endDate: TODAY }), TODAY), { label: 'Hết hạn hôm nay', tone: 'danger' });
assert.deepEqual(statusOf(make({ endDate: '2027-01-04' }), TODAY), { label: 'Sắp hết hạn', tone: 'warn' });
assert.deepEqual(statusOf(make({ endDate: '2027-06-01' }), TODAY), { label: 'Còn hạn', tone: 'ok' });
assert.deepEqual(statusOf(make({ endDate: '' }), TODAY), { label: 'Còn hạn', tone: 'ok' });
assert.deepEqual(statusOf(make({ endDate: '2026-12-28', unsure: ['value'] }), TODAY), { label: 'Chưa xác nhận', tone: 'info' }, 'an unchecked reading takes the label; the box still says overdue');
assert.deepEqual(statusOf(make({ ended: true, unsure: ['value'] }), TODAY), { label: 'Đã kết thúc', tone: 'mute' });
assert.deepEqual(['2026-12-28', TODAY, '2027-01-04', ''].map((endDate) => timeLeftText(make({ endDate }), TODAY)), ['quá hạn 2 ngày', 'hết hạn hôm nay', 'còn 5 ngày', '']);
assert.equal(timeLeftText(make({ ended: true }), TODAY), 'đã kết thúc');
console.log('PASS 2: days box (overdue, today, N days, no end date, ended) and one label per row');

// 3. Reminders: 8:00 on the end date and the two mornings after; none once ended
assert.deepEqual(reminderPlan(c, TODAY), [
  { n: 1, day: '2026-12-31', state: 'PLANNED' }, { n: 2, day: '2027-01-01', state: 'PLANNED' }, { n: 3, day: '2027-01-02', state: 'PLANNED' },
], 'three mornings, across the new year');
assert.deepEqual(reminderPlan(make({ endDate: TODAY, reminded: 1 }), TODAY).map((s) => s.state), ['SENT', 'PLANNED', 'PLANNED']);
assert.deepEqual(reminderPlan(make({ endDate: '2026-12-29', reminded: 2, ended: true }), TODAY).map((s) => s.state), ['SENT', 'SENT', 'OFF'], 'ended within the 3 days: the rest is not sent');
assert.deepEqual(reminderPlan(make({ endDate: '2026-12-28', reminded: 3 }), TODAY).map((s) => s.state), ['SENT', 'SENT', 'SENT']);
assert.deepEqual(reminderPlan(make({ endDate: '2026-12-10' }), TODAY).map((s) => s.state), ['PAST', 'PAST', 'PAST'], 'uploaded after the 3 days: nothing is sent late');
assert.deepEqual(reminderPlan(make({ endDate: '' }), TODAY), [], 'no end date, no reminders');
assert.deepEqual([1, 2].map((n) => slotLabel({ n, day: TODAY, state: 'PLANNED' })), ['Sẽ gửi', 'Nếu chưa xong']);
assert.deepEqual((['SENT', 'OFF', 'PAST'] as const).map((state) => slotLabel({ n: 1, day: TODAY, state })), ['Đã gửi', 'Thôi nhắc', 'Không gửi']);
assert.deepEqual([slotLabel({ n: 1, day: TODAY, state: 'PLANNED' }, false), slotLabel({ n: 1, day: TODAY, state: 'SENT' }, false)], ['Chưa bật nhắc', 'Đã gửi'], 'reminders off: nothing is promised; what was sent stays sent');
assert.deepEqual([TODAY, '2026-12-31', '2026-12-29', '2027-01-15'].map((day) => dayWord(day, TODAY)), ['Hôm nay', 'Ngày mai', 'Hôm qua', 'Thứ Sáu, 15/01']);
assert.deepEqual(['2027-12-29', '2027-12-30', '2028-12-30'].map((day) => dayWord(day, TODAY)), ['Thứ Tư, 29/12', 'Thứ Năm, 30/12/2027', 'Thứ Bảy, 30/12/2028'], 'a year or more away: with the year');
console.log('PASS 3: three reminder mornings; sent / planned / off / past; no end date means no reminder');

// 4. Record code: issued by the system, counted within the year, never the number printed on the paper
assert.deepEqual([recordCode('2026', 1), recordCode('2026', 12345)], ['HS-2026-0001', 'HS-2026-12345']);
assert.equal(nextRecordCode([], TODAY), 'HS-2026-0001');
assert.equal(nextRecordCode([{ code: 'HS-2026-0002' }, { code: 'HS-2026-0011' }, { code: 'HS-2025-0090' }, { code: '' }], TODAY), 'HS-2026-0012', 'after the highest of this year; a gap is not handed out again');
assert.equal(nextRecordCode([{ code: 'HS-2026-0007' }], '2027-01-02'), 'HS-2027-0001', 'a new year starts again at 0001');
console.log('PASS 4: record code HS-year-0001, next free number of the year');

// 5. Handled: the contract runs on to a new end date, or it stops
assert.equal(suggestedRenewal(c), '2027-12-31', 'old end date + old term');
assert.deepEqual([suggestedRenewal(make({ term: '' })), suggestedRenewal(make({ endDate: '' })), suggestedRenewal(make({ term: 'theo vụ' }))], ['', '', '']);
assert.equal(renewProblem(c, '', TODAY), 'Nhập ngày kết thúc mới, ví dụ 15/02/2027.');
assert.equal(renewProblem(c, '2026-12-31', TODAY), 'Ngày mới phải sau ngày kết thúc cũ, 31/12/2026.');
assert.equal(renewProblem(make({ endDate: '2026-01-01' }), '2026-06-01', TODAY), 'Ngày kết thúc mới đã qua.');
assert.equal(renewProblem(c, '2027-12-31', TODAY), null);
assert.equal(renewProblem(make({ endDate: '' }), '2027-01-01', TODAY), null);
const late = make({ endDate: '2026-12-28', reminded: 3, unsure: ['endDate', 'value'], endComputed: true });
const renewed = renewContract(late, '2027-12-28', '2026-12-30 09:26', 'Quản trị viên');
assert.deepEqual([renewed.endDate, renewed.endComputed, renewed.unsure, renewed.reminded, renewed.ended], ['2027-12-28', false, ['value'], 0, false], 'a typed end date is no longer the assistant\'s guess');
assert.deepEqual(renewed.history, [{ at: '2026-12-30 09:26', text: 'Quản trị viên ghi gia hạn: ngày kết thúc 28/12/2026 đổi thành 28/12/2027.' }]);
assert.equal(bucketOf(renewed, TODAY), 'ACTIVE');
assert.deepEqual(reminderPlan(renewed, TODAY), [
  { n: 1, day: '2027-12-28', state: 'PLANNED' }, { n: 2, day: '2027-12-29', state: 'PLANNED' }, { n: 3, day: '2027-12-30', state: 'PLANNED' },
], 'the reminders start over for the new end date');
assert.deepEqual([late.endDate, late.reminded, late.history.length], ['2026-12-28', 3, 0], 'the contract passed in is left as it was');
assert.equal(renewContract(make({ endDate: '' }), '2027-06-30', '2026-12-30 10:00', 'Quản trị viên').history[0].text, 'Quản trị viên ghi gia hạn đến 30/06/2027.');
const stopped = endContract(make({ endDate: '2026-12-29', reminded: 2 }), '2026-12-30 15:10', 'Quản trị viên');
assert.deepEqual([stopped.ended, bucketOf(stopped, TODAY), daysBox(stopped, TODAY).text], [true, 'CLOSED', '']);
assert.deepEqual(stopped.history, [{ at: '2026-12-30 15:10', text: 'Quản trị viên ghi kết thúc. Trợ lý thôi nhắc.' }]);
assert.deepEqual(reminderPlan(stopped, TODAY).map((s) => s.state), ['SENT', 'SENT', 'OFF']);
console.log('PASS 5: renew (new end date, reminders start over) or end (no more reminders); both leave a history line');

// 6. Zalo wording: always "trợ lý"; names the contract, its record code, the partner and the date
const texts = [
  reminderText(c, 1), reminderText(c, 2), reminderText(c, 3), renewedText(c, '2027-12-31'), endedText(c), uploadSummaryText(make({ unsure: ['endDate', 'value'] })),
  correctedText(make({ unsure: ['value'] }), 'endDate'), confirmedText(c), confirmedText(make({ endDate: '' })), answerText(make({ number: '', value: '', unsure: ['endDate'] }), TODAY),
  askWhichText('hợp đồng thuê bãi', [c, make({ id: 'c2' })]), notFoundText('hợp đồng thuê xe cẩu', c), notFoundText('hợp đồng abc', null),
];
for (const text of texts) {
  assert.doesNotMatch(text, BANNED, `banned word in: ${text}`);
  assert.doesNotMatch(text, /undefined|null|NaN|—/, `broken value in: ${text}`);
}
assert.equal(reminderText(c, 1), 'Hôm nay 31/12/2026 hết hạn hợp đồng Thuê kho bãi (HS-2026-0003) với Công ty Kho Vận Mẫu.\nXong thì nhắn: gia hạn đến ngày nào, hoặc kết thúc. Chưa xong thì 8:00 sáng mai trợ lý nhắc lại.');
assert.equal(reminderText(c, 2), 'Nhắc lần 2: hợp đồng Thuê kho bãi (HS-2026-0003) với Công ty Kho Vận Mẫu hết hạn hôm qua, 31/12/2026.\nXong thì nhắn: gia hạn đến ngày nào, hoặc kết thúc.');
assert.equal(reminderText(c, 3), 'Nhắc lần 3, lần cuối: hợp đồng Thuê kho bãi (HS-2026-0003) với Công ty Kho Vận Mẫu hết hạn từ 31/12/2026.\nSau hôm nay trợ lý thôi nhắc. Hợp đồng vẫn mang nhãn Quá hạn trong mục Hồ sơ và hợp đồng trên admin.');
assert.equal(renewedText(c, '2027-12-31'), 'Đã ghi gia hạn hợp đồng Thuê kho bãi đến 31/12/2027. Trợ lý nhắc lại lúc 8:00 ngày đó.');
assert.equal(endedText(c), 'Đã ghi kết thúc hợp đồng Thuê kho bãi. Trợ lý thôi nhắc.');
assert.equal(uploadSummaryText(make({ unsure: ['endDate', 'value'] })), [
  'Đã lưu HS-2026-0003 vào mục Hồ sơ và hợp đồng trên admin: Thuê kho bãi',
  'Số hợp đồng: 12/2025/HĐTK', 'Đối tác: Công ty Kho Vận Mẫu', 'Ngày ký: 20/12/2025', 'Ngày hiệu lực: 01/01/2026',
  'Thời hạn: 12 tháng', 'Ngày kết thúc: 31/12/2026 (chưa chắc)', 'Giá trị: 480.000.000 đ (chưa chắc)',
  'Đúng thì nhắn: đúng. Sai ô nào thì nhắn ngắn, ví dụ: hết hạn 15/2/2027.',
].join('\n'));
const bare = uploadSummaryText(make({ value: '', number: '' }));
assert.match(bare, /\nSố hợp đồng: Không có số\n/, 'no number on the paper is said, not left out');
assert.match(bare, /\nGiá trị: Giấy không ghi\nSai ô nào thì nhắn ngắn/, 'nothing unsure: no need to answer "đúng"');
assert.equal(correctedText(make({ endDate: '2027-02-15', unsure: ['value'] }), 'endDate'), 'Đã sửa ngày kết thúc: 15/02/2027. Còn chưa chắc: giá trị.');
assert.equal(correctedText(make({ endDate: '2027-02-15' }), 'endDate'), 'Đã sửa ngày kết thúc: 15/02/2027.');
assert.equal(confirmedText(c), 'Đã xác nhận. Trợ lý sẽ nhắc lúc 8:00 ngày 31/12/2026.');
assert.equal(confirmedText(make({ endDate: '' })), 'Đã xác nhận. Hợp đồng không có ngày kết thúc nên trợ lý không nhắc.');
assert.deepEqual([fieldText(make({ number: '' }), 'number'), fieldText(make({ term: '' }), 'term'), fieldText(make({ endDate: '' }), 'endDate')], [NO_NUMBER, NOT_ON_PAPER, NOT_ON_PAPER]);
assert.deepEqual([NO_NUMBER, NOT_ON_PAPER], ['Không có số', 'Giấy không ghi']);
console.log('PASS 6: the three reminders, the renew and end replies, the upload summary (unsure fields say so, missing fields say so)');

// 7. Someone asks the assistant about a contract: it answers from saved contracts only
const kho = make({ id: 'kho', code: 'HS-2026-0003', title: 'Thuê kho bãi Tân Mẫu', number: '12/2024/HĐTK' });
const bai = make({ id: 'bai', code: 'HS-2025-0007', title: 'Thuê bãi tập kết Mẫu Hòa', party: 'Hộ kinh doanh Mẫu Hòa', number: '21/2025/HĐTB' });
const xe = make({ id: 'xe', code: 'HS-2026-0001', title: 'Thuê xe nâng 3 tấn', party: 'Công ty Thiết Bị Mẫu Đông Nam', number: '07/2025/HĐTX' });
const nhua = make({ id: 'nhua', code: 'HS-2026-0005', title: 'Mua phế liệu nhựa theo đợt', party: 'Công ty Nhựa Mẫu Việt', number: '', value: '', term: '', endDate: '' });
const baoHiem = make({ id: 'bh', code: 'HS-2026-0002', title: 'Bảo hiểm cháy nổ kho', party: 'Bảo hiểm Mẫu Phương Nam', number: 'BH-2291/2025' });
const saved = [xe, kho, bai, nhua, baoHiem];
const found = (query: string) => { const hit = lookupContracts(saved, query); return hit.kind === 'ONE' ? hit.contract.id : hit.kind === 'MANY' ? hit.contracts.map((x) => x.id) : `NONE ${hit.nearest?.id ?? '-'}`; };
assert.equal(found('hợp đồng thuê kho tân mẫu'), 'kho', 'by name');
assert.equal(found('HOP DONG THUE KHO TAN MAU'), 'kho', 'without accents, any case');
assert.equal(found('cho anh xem hợp đồng với Phương Nam'), 'bh', 'by partner');
assert.equal(found('bao hiem chai no'), 'bh', 'one wrong letter in a word');
assert.equal(found('bảo hiểm phươn nam'), 'bh', 'one missing letter in a word');
assert.equal(found('cho xem hđ 21/2025/HĐTB'), 'bai', 'by the number on the paper');
assert.equal(found('hd 21-2025-hdtb'), 'bai', 'number typed loosely');
assert.equal(found('HS-2026-0005'), 'nhua', 'by record code');
assert.equal(found('hồ sơ hs 2026 0005'), 'nhua');
assert.deepEqual(found('hợp đồng thuê bãi'), ['kho', 'bai'], 'two contracts fit: neither is picked');
assert.equal(found('hợp đồng thuê xe cẩu'), 'NONE xe', 'no contract has every word: the nearest one is only offered');
assert.equal(found('hợp đồng abc xyz'), 'NONE -');
assert.equal(found('cho xem hợp đồng'), 'NONE -', 'no word says which contract');
assert.deepEqual(lookupContracts([], 'thuê kho'), { kind: 'NONE', nearest: null });
assert.equal(found('hợp đồng ký ngày 05/2026'), 'NONE -', 'digits of a date are not a contract number');
assert.equal(lookupContracts([make({ number: '05' })], 'hợp đồng tháng 05').kind, 'NONE', 'a two-digit number is not matched inside the question');
assert.equal(askedWords('cho anh xem hợp đồng thuê bãi'), 'thuê bãi');
assert.equal(answerText(kho, TODAY), [
  'Thuê kho bãi Tân Mẫu (HS-2026-0003)', 'Số hợp đồng: 12/2024/HĐTK', 'Đối tác: Công ty Kho Vận Mẫu', 'Ngày ký: 20/12/2025', 'Ngày hiệu lực: 01/01/2026',
  'Thời hạn: 12 tháng', 'Ngày kết thúc: 31/12/2026, còn 1 ngày', 'Giá trị: 480.000.000 đ',
].join('\n'));
const doubted = answerText(make({ unsure: ['endDate', 'value'], endComputed: true }), TODAY);
assert.match(doubted, /\nNgày kết thúc: 31\/12\/2026, còn 1 ngày \(tự tính từ thời hạn, chưa xác nhận\)\nGiá trị: 480\.000\.000 đ \(chưa xác nhận\)$/, 'a field nobody confirmed says so');
assert.equal(answerText(nhua, TODAY), [
  'Mua phế liệu nhựa theo đợt (HS-2026-0005)', 'Số hợp đồng: Không có số', 'Đối tác: Công ty Nhựa Mẫu Việt', 'Ngày ký: 20/12/2025', 'Ngày hiệu lực: 01/01/2026',
  'Thời hạn: Giấy không ghi', 'Ngày kết thúc: Giấy không ghi', 'Giá trị: Giấy không ghi',
].join('\n'), 'what the paper does not give is said, never filled in');
assert.match(answerText(make({ ended: true }), TODAY), /\nNgày kết thúc: 31\/12\/2026, đã kết thúc\n/);
assert.equal(askWhichText('hợp đồng thuê bãi', [kho, bai]), 'Có 2 hợp đồng khớp “thuê bãi”:\n1. Thuê kho bãi Tân Mẫu, Công ty Kho Vận Mẫu\n2. Thuê bãi tập kết Mẫu Hòa, Hộ kinh doanh Mẫu Hòa\nNhắn số thứ tự, ví dụ: 1.');
assert.equal(notFoundText('hợp đồng thuê xe cẩu', xe), 'Không thấy hợp đồng nào khớp “thuê xe cẩu”.\nGần nhất: Thuê xe nâng 3 tấn (HS-2026-0001), Công ty Thiết Bị Mẫu Đông Nam. Cần hợp đồng này thì nhắn: có.');
assert.equal(notFoundText('hợp đồng abc xyz', null), 'Không thấy hợp đồng nào khớp “abc xyz”. Nhắn tên, số hợp đồng hoặc đối tác để trợ lý tìm lại.');
console.log('PASS 7: lookup by name, partner, number, record code, with one slip per word; one / several / none; unconfirmed and missing fields are said');

// 8. List order and search without accents
assert.deepEqual(byUrgency([
  make({ id: 'active', endDate: '2027-06-01' }), make({ id: 'closedOld', endDate: '2026-10-01', ended: true }), make({ id: 'soon', endDate: '2027-01-10' }),
  make({ id: 'noEnd', endDate: '' }), make({ id: 'overdue', endDate: '2026-12-20' }), make({ id: 'today', endDate: TODAY }), make({ id: 'closedNew', endDate: '2026-12-15', ended: true }),
], TODAY).map((x) => x.id), ['overdue', 'today', 'soon', 'active', 'noEnd', 'closedNew', 'closedOld']);
assert.deepEqual(['', 'kho van', 'THUÊ KHO', '12/2025', 'hs-2026-0003', 'bảo hiểm'].map((q) => matches(c, q)), [true, true, true, true, true, false]);
assert.equal(matches(make({ party: 'Công ty Đông Á' }), 'dong a'), true, 'đ/Đ');
console.log('PASS 8: most urgent first; search by name, partner, number, record code without accents');

// 9. Before saving: name, partner, date order; dates as typed; the same paper twice; which files are taken
assert.equal(reviewProblem(c), null);
assert.deepEqual(reviewProblem(make({ title: ' ' })), { field: 'title', text: 'Nhập tên hợp đồng.' });
assert.deepEqual(reviewProblem(make({ party: '' })), { field: 'party', text: 'Nhập tên đối tác.' });
assert.deepEqual(reviewProblem(make({ startDate: '2027-01-01', endDate: '2026-12-31' })), { field: 'endDate', text: 'Ngày kết thúc phải sau ngày hiệu lực.' });
assert.deepEqual(reviewProblem(make({ signedDate: '2027-02-01', startDate: '', endDate: '2026-12-31' })), { field: 'endDate', text: 'Ngày kết thúc phải sau ngày ký.' });
assert.equal(reviewProblem(make({ endDate: '', value: '', number: '', term: '' })), null, 'end date, value, number and term may be empty');
assert.deepEqual(['15/02/2027', '5/2/2027', '15-02-2027', '15.2.2027', ' 01/01/2027 ', '29/02/2028'].map(parseDay), ['2027-02-15', '2027-02-05', '2027-02-15', '2027-02-15', '2027-01-01', '2028-02-29']);
assert.deepEqual(['31/02/2027', '29/02/2027', '15/13/2027', '15/02/27', '2027-02-15', '', 'abc'].map(parseDay), [null, null, null, null, null, null, null], 'not a real day, or not day/month/year');
assert.equal(sameNumber(saved, '12/2024/hđtk')?.id, 'kho', 'same number, typed another way');
assert.equal(sameNumber(saved, '12-2024-HĐTK', 'kho'), null, 'the contract being checked again is not its own twin');
assert.deepEqual([sameNumber(saved, ''), sameNumber(saved, '   ')], [null, null], 'two papers without a number are not twins');
assert.deepEqual([fileKindOf('a.pdf'), fileKindOf('A.PDF'), fileKindOf('tep', 'application/pdf'), fileKindOf('anh.JPG'), fileKindOf('scan.png'), fileKindOf('anh', 'image/heic')], ['PDF', 'PDF', 'PDF', 'PHOTO', 'PHOTO', 'PHOTO']);
assert.deepEqual([fileKindOf('hop-dong.docx'), fileKindOf('bang.xlsx', 'application/vnd.ms-excel'), fileKindOf('khong-duoi')], [null, null, null], 'anything else is not taken');
assert.deepEqual(Object.keys(valuesOf(c)), [...CONTRACT_FIELDS]);
assert.deepEqual([whenLabel('2026-12-30 09:26'), whenLabel('2026-12-30 ')], ['30/12/2026 09:26', '30/12/2026']);
// nothing spins while a file is read, nor while the page comes up (demo 3: 68ab74e6, 19a96f5e)
const screens = join(__dirname, '..', 'src', 'components', 'calm', 'contracts');
for (const name of readdirSync(screens).filter((file) => /\.(tsx?|css)$/.test(file))) assert.doesNotMatch(readFileSync(join(screens, name), 'utf8'), /rotate\(360deg\)|ct-spin|spinner/i, `${name}: no spinner`);
const shell = readFileSync(join(__dirname, '..', 'src', 'components', 'AppShell.tsx'), 'utf8');
const waiting = shell.slice(shell.indexOf('if (!isClient || !isAuthed'), shell.indexOf('// Authenticated'));
assert.ok(waiting.includes('<StateBlock kind="loading"') && !/spin|Đang xác thực/.test(waiting), 'the admin frame before the sign-in is known: placeholder bars, nothing spins');
console.log('PASS 9: checks before saving; typed dates; same number twice; PDF and pictures only');

// 10. Term ("12 tháng", "2 năm"): a paper that gives a term and no end date ends on start date + term, and says so
assert.deepEqual(['12 tháng', '2 năm', '6 Tháng', ' 18 thang ', '1 năm'].map(termMonths), [12, 24, 6, 18, 12]);
assert.deepEqual(['', 'một năm', '0 tháng', '12', '90 ngày', '1 năm 6 tháng', 'không xác định'].map(termMonths), [null, null, null, null, null, null, null], 'written another way: nothing is worked out');
assert.equal(addMonths('2026-01-01', 12), '2027-01-01');
assert.equal(addMonths('2026-08-31', 6), '2027-02-28', 'February has no 31st: its last day');
assert.equal(addMonths('2027-11-30', 3), '2028-02-29', 'leap year');
assert.equal(addMonths('2028-02-29', 12), '2029-02-28', '29/02 a year on');
assert.equal(addMonths('2027-01-15', -12), '2026-01-15', 'backwards');
assert.equal(endFromTerm('2026-01-01', '12 tháng'), '2027-01-01', 'start date + term');
assert.equal(endFromTerm('2026-03-15', '2 năm'), '2028-03-15');
assert.deepEqual([endFromTerm('', '12 tháng'), endFromTerm('2026-01-01', ''), endFromTerm('2026-01-01', 'theo vụ')], ['', '', ''], 'no start date or no readable term: no end date');
// both dates and no term (owner 30/12 23:29): the term worked out the way the API does it
assert.deepEqual([termFromDates('2026-06-06', '2027-06-05'), termFromDates('2026-06-06', '2027-06-06'), termFromDates('2026-08-31', '2027-02-28'), termFromDates('2026-06-06', '2026-09-20')],
  ['12 tháng', '12 tháng', '6 tháng', '106 ngày'], 'term from the two dates: "đến hết" the day before counts, else days');
assert.deepEqual([termFromDates('', '2027-06-05'), termFromDates('2027-06-05', '2026-06-06')], ['', ''], 'one date missing or the end before the start: no term');
assert.match(uploadSummaryText(make({ unsure: ['endDate'], endComputed: true })), /\nThời hạn: 12 tháng\nNgày kết thúc: 31\/12\/2026 \(tự tính từ thời hạn, chưa chắc\)\n/);
assert.doesNotMatch(uploadSummaryText(make({ endComputed: true })), /tự tính|chưa chắc/, 'once a person has checked it the flag is gone');
assert.match(uploadSummaryText(make({ term: '' })), /\nThời hạn: Giấy không ghi\n/);
console.log('PASS 10: term in months; end date = start date + term with month ends; a worked-out end date is flagged');

// 11. The made-up data of the demo: always something overdue, due today and coming up; the three questions on the Zalo page
for (const day of [TODAY, '2026-12-31', '2027-07-15']) {
  const demo = demoContracts(day);
  assert.equal(new Set(demo.map((x) => x.id)).size, demo.length, 'ids are unique');
  assert.equal(new Set(demo.map((x) => x.code)).size, demo.length, 'record codes are unique');
  for (const x of demo) {
    assert.match(x.code, /^HS-\d{4}-\d{4}$/);
    assert.ok(x.party.includes('Mẫu'), `${x.party}: every partner is marked as made up`);
    assert.doesNotMatch(JSON.stringify(x), BANNED);
    for (const f of x.unsure) assert.ok(x.quotes?.[f], `${x.id}: the unsure field ${f} has its words from the paper`);
  }
  const count = (bucket: string) => demo.filter((x) => bucketOf(x, day) === bucket).length;
  assert.deepEqual([count('OVERDUE'), count('SOON'), count('ACTIVE'), count('CLOSED')], [1, 4, 5, 1], day);
  assert.equal(demo.filter((x) => x.endDate === day && !x.ended).length, 1, 'one contract ends today');
  assert.ok(demo.some((x) => x.number === '') && demo.some((x) => x.endDate === '') && demo.some((x) => x.source === 'ZALO' && x.unsure.length > 0));
  const one = lookupContracts(demo, DEMO_QUESTIONS.one);
  assert.ok(one.kind === 'ONE' && one.contract.title === 'Thuê kho bãi Tân Mẫu', 'the first question finds one contract');
  const none = lookupContracts(demo, DEMO_QUESTIONS.none);
  assert.ok(none.kind === 'NONE' && none.nearest?.title === 'Thuê xe nâng 3 tấn', 'the second finds none and offers the nearest');
  const which = lookupContracts(demo, DEMO_QUESTIONS.which);
  assert.ok(which.kind === 'MANY' && which.contracts.length === 2, 'the third fits two contracts');
  const scans = demoScans(day);
  for (const s of scans) for (const f of s.unsure) assert.ok(s.quotes?.[f], `${s.id}: the unsure field ${f} has its words from the paper`);
  const termOnly = scans.find((s) => s.endComputed);
  assert.ok(termOnly && termOnly.values.endDate === endFromTerm(termOnly.values.startDate, termOnly.values.term) && termOnly.unsure.includes('endDate'), 'term only: end date worked out and yellow');
  assert.ok(scans.some((s) => s.values.number === '' && s.values.value === ''), 'a paper with no number and no value');
  assert.ok(scans.some((s) => s.fileKind === 'PHOTO') && scans.filter((s) => s.fileKind === 'PDF').length >= 2);
}
const early = demoContracts(TODAY, '07:30');
const dueEarly = early.find((x) => x.endDate === TODAY && !x.ended)!;
assert.deepEqual([dueEarly.reminded, dueEarly.history.some((e) => e.at.startsWith(TODAY))], [0, false], 'before 8:00 nothing is listed as sent today');
assert.equal(demoContracts(TODAY, '08:00').find((x) => x.id === dueEarly.id)?.reminded, 1, 'from 8:00 the first reminder is listed');
assert.deepEqual(early.filter((x) => bucketOf(x, TODAY) === 'OVERDUE').map((x) => x.reminded), [2], 'overdue by 2 days before 8:00: two sent, the third still to come');
console.log('PASS 11: demo data on three different days; the three Zalo questions give one / none with the nearest / two; reminders follow the clock');

// 12. The menu entry is in every build for the four roles (Quản lý sees only it); no role's first four mobile tabs move
assert.deepEqual(CONTRACT_ROLES, ['SUPER_ADMIN', 'ADMIN', 'IT', 'MANAGER']);
const entry = NAV_ITEMS.find((item) => item.href === '/contracts')!;
assert.equal(SECTION_NAME, 'Hồ sơ và hợp đồng', 'the name the owner settled on 30/12/2026');
assert.deepEqual([entry.name, entry.palette?.title, entry.group, entry.roles, !!entry.devOnly], [SECTION_NAME, SECTION_NAME, 'Tổ chức', CONTRACT_ROLES, false]);
const menu = (role: string) => filterNavItems(NAV_ITEMS, role, false).map((item) => item.href);
assert.deepEqual(['SUPER_ADMIN', 'ADMIN', 'IT', 'MANAGER', 'ACCOUNTANT', 'EMPLOYEE'].map((role) => menu(role).includes('/contracts')), [true, true, true, true, false, false]);
assert.deepEqual(menu('MANAGER'), ['/contracts'], 'Quản lý has only this section on the web');
for (const role of ['SUPER_ADMIN', 'ADMIN', 'IT', 'ACCOUNTANT']) {
  assert.deepEqual(menu(role).slice(0, 4), menu(role).filter((href) => href !== '/contracts').slice(0, 4), `${role}: same first four mobile tabs`);
}
console.log('PASS 12: menu entry for the four roles, the accountant and others do not see it, Quản lý sees only it');

// 13. The real page reads the API; only the Zalo preview is a demo page behind the demo gate, and only it imports the made-up data
const src = join(__dirname, '..', 'src');
const folder = join(src, 'app', 'contracts');
assert.ok(readdirSync(folder).includes('page.tsx') && !readdirSync(folder).includes('page.demo.tsx'), 'contracts: the real page');
assert.ok(!readdirSync(folder).includes('layout.tsx'), 'contracts: no demo gate on the real page');
assert.match(readFileSync(join(folder, 'zalo', 'layout.tsx'), 'utf8'), /export \{ default \} from '@\/lib\/demoPages'/, 'the Zalo preview has the demo gate');
assert.deepEqual(readdirSync(join(folder, 'zalo')).filter((name) => /^page\./.test(name)), ['page.demo.tsx'], 'the Zalo preview: only page.demo.tsx');
const files: string[] = [];
const walk = (dir: string) => { for (const name of readdirSync(dir)) { const full = join(dir, name); if (statSync(full).isDirectory()) walk(full); else if (/\.(tsx?|jsx?)$/.test(name)) files.push(full); } };
walk(src);
const leaks = files
  .filter((file) => !relative(src, file).split(sep).join('/').startsWith('app/contracts/zalo/'))
  .filter((file) => /from\s+['"][^'"]*demoData['"]/.test(readFileSync(file, 'utf8')))
  .map((file) => relative(src, file));
assert.deepEqual(leaks, [], 'no real page imports the made-up data');
assert.ok(files.length > 100, `walked ${files.length} files`);
console.log(`PASS 13: the real page has no demo gate; ${files.length} source files checked, none but the Zalo preview imports the made-up data`);

console.log('PASS: contract-expiry');

/**
 * B266 phase 2: the contract reader's own rules, no reading service called. The checks that stop invented values (afterCheck),
 * the end date worked out from start date + term, the rules on a PDF's text, a field taken from JSON still arriving, comparing
 * two readings, and pulling the text out of a real PDF (a tiny one made here).
 *   npx tsx tests/contract-reader.test.ts
 */
import assert from 'node:assert/strict';
import { afterCheck, agree, cannotRead, costOf, crossCheck, endFromTerm, fieldInStream, fromHost, heicToJpeg, machineRules, pdfText, quoteOnPaper, readByMachine, readCheck, textRules, toReading, valueInWords, verify, wordsToNumber } from '../src/services/contracts/reader';

const T = (gia_tri: unknown, trich: string | null, do_chac = 'cao') => ({ gia_tri, trich, do_chac });
const empty = () => Object.fromEntries(['ten', 'so_hd', 'doi_tac', 'ngay_ky', 'ngay_hieu_luc', 'ngay_ket_thuc', 'thoi_han', 'gia_tri'].map((k) => [k, T(null, null)]));
const read = (o: Record<string, unknown>) => afterCheck({ loai: 'hop_dong', truong: { ...empty(), ...o } });
let n = 0;
const ok = (name: string, fn: () => void | Promise<void>) => Promise.resolve(fn()).then(() => { n++; console.log(`✅ PASS: ${name}`); });

(async () => {
  await ok('a value without the words it was read from is dropped; no number means "Không có số"', () => {
    const k = read({ so_hd: T('HD-99', null), gia_tri: T(500000000, '') });
    assert.equal(k.truong.so_hd.gia_tri, null);
    assert.equal(k.truong.gia_tri.gia_tri, null);
    assert.equal(k.khong_co_so, true);
  });
  await ok('a date not in its quote, or not a real day, is unsure or dropped', () => {
    assert.equal(read({ ngay_ky: T('2026-03-05', 'ngày 06 tháng 03 năm 2026') }).truong.ngay_ky.do_chac, 'thap');
    assert.equal(read({ ngay_ky: T('2026-02-31', 'ngày 31 tháng 02 năm 2026') }).truong.ngay_ky.gia_tri, null);
  });
  await ok('an amount not in its quote is unsure; written only in words it is at best "vua"', () => {
    assert.equal(read({ gia_tri: T(450000000, 'Tổng giá trị là 540.000.000 đồng') }).truong.gia_tri.do_chac, 'thap');
    assert.equal(read({ gia_tri: T(325000000, 'Ba trăm hai mươi lăm triệu đồng') }).truong.gia_tri.do_chac, 'vua');
  });
  await ok('a term only: end date = start + term, yellow; no start date: nothing worked out', () => {
    const k = read({ ngay_hieu_luc: T('2026-03-20', 'kể từ ngày ký 20/03/2026'), thoi_han: T({ so: 12, don_vi: 'thang' }, 'Thời hạn hợp đồng là 12 tháng') });
    assert.equal(k.truong.ngay_ket_thuc.gia_tri, '2027-03-20');
    assert.equal(k.ket_thuc_tu_tinh, true);
    const r = toReading([k]);
    assert.equal(r.values.endDate, '2027-03-20');
    assert.equal(r.values.term, '12 tháng');
    assert.ok(r.unsure.includes('endDate'));
    assert.equal(r.endComputed, true);
    // papers sent back by the reader on the Host go through the rules again and keep the worked-out end date (B266-2)
    assert.deepEqual(fromHost([k]), [k]);
    assert.throws(() => fromHost('x'));
    const none = read({ thoi_han: T({ so: 12, don_vi: 'thang' }, '12 tháng') });
    assert.equal(none.truong.ngay_ket_thuc.gia_tri, null);
    assert.ok(toReading([none]).unsure.includes('endDate'));
  });
  await ok('a term the paper does not write (worked out from two dates) is dropped; "1 năm 6 tháng" is 18 months', () => {
    assert.equal(read({ thoi_han: T({ so: 12, don_vi: 'thang' }, 'có hiệu lực kể từ ngày ký đến hết 04/11/2027.') }).truong.thoi_han.gia_tri, null);
    assert.deepEqual(read({ thoi_han: T({ so: 18, don_vi: 'thang' }, 'Thời hạn hợp đồng là 1 năm 6 tháng') }).truong.thoi_han.gia_tri, { so: 18, don_vi: 'thang' });
  });
  await ok('no term on the paper but both dates (owner 30/12 23:29): the rules work the term out, yellow, "Tự tính" (B266-2)', () => {
    const q = 'có hiệu lực từ ngày 06/06/2026 đến hết ngày 05/06/2027';
    const k = read({ ngay_hieu_luc: T('2026-06-06', q), ngay_ket_thuc: T('2027-06-05', q) });
    assert.deepEqual(k.truong.thoi_han.gia_tri, { so: 12, don_vi: 'thang' });
    assert.equal(k.truong.thoi_han.tu_tinh, true);
    assert.equal(k.ket_thuc_tu_tinh, false);
    const r = toReading([k]);
    assert.equal(r.values.term, '12 tháng');
    assert.equal(r.quotes.term, q);
    assert.ok(r.unsure.includes('term'));
    assert.equal(r.termComputed, true);
    assert.deepEqual(crossCheck(r.values, r.endComputed, r.quotes, q), []);
    // not whole months: days, as start + term gives the end date back
    assert.deepEqual(read({ ngay_hieu_luc: T('2026-06-06', 'từ 06/06/2026'), ngay_ket_thuc: T('2026-09-20', 'đến 20/09/2026') }).truong.thoi_han.gia_tri, { so: 106, don_vi: 'ngay' });
    // a worked-out term sent back by the Host is not taken as read off the paper: forged green with a number, it is worked out again
    const forged = { ...k, truong: { ...k.truong, thoi_han: { gia_tri: { so: 24, don_vi: 'thang' }, do_chac: 'cao', trich: '24 tháng', tu_tinh: true } } };
    assert.deepEqual(fromHost([forged])[0].truong.thoi_han, k.truong.thoi_han);
    // a term the paper writes stays the paper's, not worked out
    const written = read({ ngay_hieu_luc: T('2026-06-06', q), ngay_ket_thuc: T('2027-06-05', q), thoi_han: T({ so: 12, don_vi: 'thang' }, 'Thời hạn 12 tháng') });
    assert.equal(toReading([written]).termComputed, false);
  });
  await ok('a paper that is not a contract (an annex too) has every field empty', () => {
    const k = afterCheck({ loai: 'phu_luc', truong: { ...empty(), ten: T('PHỤ LỤC', 'PHỤ LỤC'), gia_tri: T(1500000, '1.500.000 đồng') } });
    assert.equal(k.loai, 'khac');
    const r = toReading([k]);
    assert.equal(r.notContract, true);
    assert.ok(Object.values(r.values).every((v) => v === ''));
  });
  await ok('month arithmetic: the 31st, leap years, days', () => {
    assert.equal(endFromTerm('2026-08-31', { so: 6, don_vi: 'thang' }), '2027-02-28');
    assert.equal(endFromTerm('2027-12-31', { so: 2, don_vi: 'nam' }), '2029-12-31');
    assert.equal(endFromTerm('2026-12-01', { so: 90, don_vi: 'ngay' }), '2027-03-01');
    assert.equal(endFromTerm('2026-12-01', { so: 0, don_vi: 'thang' }), null);
  });
  await ok('rules on a PDF text take the title, number, partner, dates and value; two titles is not one contract', () => {
    const text = ['CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 'HỢP ĐỒNG THUÊ KHO MẪU', 'Số: 07/2026/HĐTK', 'Hôm nay, ngày 05 tháng 02 năm 2026', 'BÊN A: CÔNG TY TNHH BẢO LONG SCRAP',
      'BÊN B: CÔNG TY MẪU AN BÌNH', 'Tổng giá trị hợp đồng là 120.000.000 đồng.', 'Hợp đồng có hiệu lực kể từ 05/02/2026 đến hết 04/02/2027.'].join('\n');
    const r = textRules(text)!;
    assert.equal(r.ten?.gia_tri, 'HỢP ĐỒNG THUÊ KHO MẪU');
    assert.equal(r.so_hd?.gia_tri, '07/2026/HĐTK');
    assert.equal(r.doi_tac?.gia_tri, 'CÔNG TY MẪU AN BÌNH');
    assert.equal(r.ngay_ky?.gia_tri, '2026-02-05');
    assert.equal(r.ngay_ket_thuc?.gia_tri, '2027-02-04');
    assert.equal(r.gia_tri?.gia_tri, 120000000);
    assert.equal(textRules(text + '\nHỢP ĐỒNG THỨ HAI'), null);
  });
  await ok('a field is taken from JSON still arriving only once its brackets close', () => {
    assert.equal(fieldInStream('{"ten":["HỢP ĐỒNG [A]","HỢP', 'ten'), undefined);
    assert.deepEqual(fieldInStream('{"ten":["HỢP ĐỒNG [A]","HỢP ĐỒNG [A]"],"so', 'ten'), ['HỢP ĐỒNG [A]', 'HỢP ĐỒNG [A]']);
  });
  await ok('two readings agree only with the same tone marks; case and spacing aside; a number keeps its signs', () => {
    assert.equal(agree('party', 'CÔNG TY MẪU THỬ', 'công  ty mẫu thử'), true);
    assert.equal(agree('party', 'CÔNG TY MẪU THỬ', 'CÔNG TY MẪU THỨ'), false);
    assert.equal(agree('title', 'HỢP ĐỒNG THUÊ MẶT BẰNG', 'Hợp đồng thuê mặt băng'), false);
    assert.equal(agree('number', '01/2026/HĐMB', '01/2026/HDMB'), false);
    assert.equal(agree('number', '01/2026/HĐMB', '01/2026/ HĐMB'), true);
    assert.equal(agree('value', '', ''), true);
  });
  await ok('a quote counts only when its words are on the paper as they are (spaces and signs aside, whole words)', () => {
    const paper = 'BÊN A: CÔNG TY TNHH MẪU THỬ\nĐịa chỉ: ...\nTổng giá trị hợp đồng là 120.000.000 đồng.';
    assert.equal(quoteOnPaper('BÊN A: CÔNG TY TNHH MẪU THỬ', paper), true);
    assert.equal(quoteOnPaper('Tổng giá trị hợp đồng là 120.000.000 đồng', paper), true);
    assert.equal(quoteOnPaper('BÊN A: CÔNG TY TNHH MẪU THỨ', paper), false);
    assert.equal(quoteOnPaper('MẪU TH', paper), false);
    assert.equal(quoteOnPaper('', paper), false);
    assert.equal(quoteOnPaper(undefined, paper), false);
  });
  await ok('the result is the first reading; yellow where the second reads otherwise, the quote is not on the paper, or the first was not sure', () => {
    const paper = 'HỢP ĐỒNG A\nSố: 07/HĐ\nBÊN B: CÔNG TY X THỬ\nngày 03/01/2026';
    const main = [read({ ten: T('HỢP ĐỒNG A', 'HỢP ĐỒNG A'), so_hd: T('07/HĐ', 'Số: 07/HĐ'), doi_tac: T('CÔNG TY X THỬ', 'BÊN B: CÔNG TY X THỬ'), ngay_ky: T('2026-01-03', 'ngày 03/01/2026') })];
    const second = [read({ ten: T('Hợp đồng A', 'Hợp đồng A'), so_hd: T('07/HĐ', 'Số: 07/HĐ'), doi_tac: T('CÔNG TY X THỨ', 'BÊN B: CÔNG TY X THỨ'), ngay_ky: T('2026-01-03', 'ngày 03/01/2026') })];
    const v = verify(main, second, paper);
    assert.equal(v.reading.values.party, 'CÔNG TY X THỬ');
    assert.deepEqual(v.differ, ['party']);
    assert.deepEqual(v.noQuote, []);
    // missing start and end dates were already yellow from the first reading
    assert.deepEqual(v.reading.unsure, ['party', 'startDate', 'endDate']);
    const off = verify(main, main, paper.replace('Số: 07/HĐ', 'Số: 07/HD'));
    assert.deepEqual(off.noQuote, ['number']);
    assert.ok(off.reading.unsure.includes('number'));
    assert.ok(!off.reading.unsure.includes('title'));
  });
  await ok('a PDF with text read once: no second reading, nothing differs, the quotes are still looked for in its text', () => {
    const paper = 'HỢP ĐỒNG A\nSố: 07/HĐ\nBÊN B: CÔNG TY X THỬ\nngày 03/01/2026';
    const main = [read({ ten: T('HỢP ĐỒNG A', 'HỢP ĐỒNG A'), so_hd: T('07/HĐ', 'Số: 07/HĐ'), doi_tac: T('CÔNG TY X THỬ', 'BÊN B: CÔNG TY X THỨ') })];
    const v = verify(main, null, paper);
    assert.deepEqual(v.differ, []);
    assert.deepEqual(v.noQuote, ['party']);
    assert.ok(!v.reading.unsure.includes('title') && v.reading.unsure.includes('party'));
  });
  await ok('what a reading costs: Haiku, Sonnet and Opus prices; cache writes 1.25x, cache reads 0.1x; no usage costs nothing', () => {
    const u = { input_tokens: 1e6, output_tokens: 1e5, cache_read_input_tokens: 1e6, cache_creation_input_tokens: 1e6 };
    assert.equal(costOf('claude-sonnet-5-5', u).toFixed(4), (2 + 1 + 0.2 + 2.5).toFixed(4));
    assert.equal(costOf('claude-opus-5-5', u).toFixed(4), (4 + 2 + 0.4 + 5).toFixed(4));
    assert.equal(costOf('claude-haiku-5-5', { input_tokens: 1e6, output_tokens: 1e6 }).toFixed(4), '0.6000');
    assert.equal(costOf('claude-sonnet-5-5', undefined), 0);
  });
  await ok('a different count of contracts in the file leaves every field yellow', () => {
    const one = read({ ten: T('HỢP ĐỒNG A', 'HỢP ĐỒNG A') });
    const v = verify([one], [one, one], 'HỢP ĐỒNG A');
    assert.equal(v.differ.length, 8);
    assert.equal(v.reading.unsure.length, 8);
  });
  await ok('an amount in Vietnamese words becomes its number; a word that is not a number word gives nothing', () => {
    assert.equal(wordsToNumber('Ba trăm hai mươi lăm triệu đồng'), 325000000);
    assert.equal(wordsToNumber('Tám mươi sáu triệu bốn trăm nghìn đồng chẵn'), 86400000);
    assert.equal(wordsToNumber('Hai tỷ không trăm năm mươi triệu đồng'), 2050000000);
    assert.equal(wordsToNumber('Một triệu không trăm linh năm nghìn đồng'), 1005000);
    assert.equal(wordsToNumber('Mười lăm triệu đồng'), 15000000);
    assert.equal(wordsToNumber('Hai mươi mốt nghìn'), 21000);
    assert.equal(wordsToNumber('xem phụ lục'), null);
  });
  await ok('fields that do not fit together turn yellow: start after end, end not start + term, figures not the words, signed long after the start', () => {
    const v = { title: 'HỢP ĐỒNG A', number: '', party: 'X', signedDate: '2026-01-10', startDate: '2026-01-15', term: '12 tháng', endDate: '2027-01-14', value: '325000000' };
    const text = 'Tổng giá trị hợp đồng là 325.000.000 đồng (Bằng chữ: Ba trăm hai mươi lăm\ntriệu đồng).';
    assert.deepEqual(crossCheck(v, false, {}, text), [], 'end the day before start + 12 months is right ("đến hết")');
    assert.deepEqual(crossCheck({ ...v, endDate: '2027-01-15' }, false, {}, text), [], 'end on start + 12 months is right too');
    // owner 31/12 12:58: "HĐ" read as "HD" (or the look-alike Ð) is always yellow; the real "HĐ" is not
    for (const n of ['23/HD-2026', '23/hd-2026', '23/HÐ-2026', 'HD 07/2026']) assert.deepEqual(crossCheck({ ...v, number: n }, false, {}, text), ['number'], n);
    assert.deepEqual(crossCheck({ ...v, number: '23/HĐ-2026' }, false, {}, text), []);
    assert.deepEqual(crossCheck({ ...v, endDate: '2027-03-14' }, false, {}, text), ['term', 'endDate']);
    assert.deepEqual(crossCheck({ ...v, endDate: '2027-03-14' }, true, {}, text), [], 'a worked-out end date is already yellow');
    assert.deepEqual(crossCheck({ ...v, startDate: '2027-02-01', term: '' }, false, {}, text), ['startDate', 'endDate']);
    assert.deepEqual(crossCheck({ ...v, value: '352000000' }, false, {}, text.replace('325.000.000', '352.000.000')), ['value']);
    assert.deepEqual(crossCheck({ ...v, value: '352000000' }, false, { value: 'là 352.000.000 đồng (Bằng chữ: Ba trăm hai mươi lăm triệu đồng)' }, ''), ['value']);
    assert.deepEqual(crossCheck({ ...v, signedDate: '2026-03-01' }, false, {}, text), ['signedDate']);
    assert.equal(valueInWords('120000000', undefined, 'Tổng giá trị 120.000.000 đồng.'), null, 'no words on the paper: nothing to compare');
  });
  await ok('a file that is not a HEIC photo is not turned into a JPEG', async () => {
    assert.equal(await heicToJpeg(Buffer.from('not a picture')), null);
  });
  await ok('what the reader refuses before calling anything', () => {
    const key = process.env.ANTHROPIC_API_KEY;
    process.env.ANTHROPIC_API_KEY = 'k'.repeat(30);
    assert.equal(cannotRead(Buffer.from('hello world')), 'TYPE');
    assert.equal(cannotRead(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(20)])), 'HEIC');
    assert.equal(cannotRead(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(6 * 1024 * 1024)])), 'TOO_BIG');
    assert.equal(cannotRead(Buffer.from('%PDF-1.4 ...')), null);
    delete process.env.ANTHROPIC_API_KEY;
    assert.equal(cannotRead(Buffer.from('%PDF-1.4 ...')), 'OFF');
    if (key) process.env.ANTHROPIC_API_KEY = key;
  });
  await ok('the text of a real PDF comes out line by line, top to bottom; a broken file gives no text', async () => {
    const stream = 'BT /F1 12 Tf 72 700 Td (Line one left) Tj ET BT /F1 12 Tf 300 700 Td (right) Tj ET BT /F1 12 Tf 72 680 Td (Line two) Tj ET';
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
    let out = '%PDF-1.4\n';
    const at: number[] = [];
    objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    assert.equal((await pdfText(Buffer.from(out, 'latin1'))).replace(/ +/g, ' '), 'Line one left right\nLine two');
    assert.equal(await pdfText(Buffer.from('%PDF-1.4 broken')), '');
  });
  await ok('the check reading gets a PDF with text as that text, not page pictures; a photo or a very long text as the file', async () => {
    const real = globalThis.fetch;
    const key = process.env.ANTHROPIC_API_KEY;
    const sent: string[] = [];
    process.env.ANTHROPIC_API_KEY = 'khoa-gia-lap';
    globalThis.fetch = (async (_u: unknown, init: any) => {
      sent.push(JSON.parse(init.body).messages[0].content[0].type);
      return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ loai: 'hop_dong', truong: empty() }) }], usage: {} }), { status: 200 });
    }) as typeof fetch;
    try {
      const words = 'Hợp đồng thuê kho số 12/2026/HĐ giữa hai bên. '.repeat(20);
      await readCheck(Buffer.from('%PDF-1.4'), 'application/pdf', undefined, words);
      await readCheck(Buffer.from('%PDF-1.4'), 'application/pdf', undefined, words.repeat(70));
      await readCheck(Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg', undefined, words);
      await readCheck(Buffer.from('%PDF-1.4'), 'application/pdf');
      assert.deepEqual(sent, ['text', 'document', 'image', 'document']);
    } finally {
      globalThis.fetch = real;
      if (key === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = key;
    }
  });
  await ok('B (machine, no API): the words of a photo as OCR gives them (made-up paper hd16) fill the fields; a broken year is left empty', () => {
    const ocr = [
      'CỌNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 'HỢP ĐÒNG MUA BÁN PHÊ LIỆU GIẦY', 'Số: 23/HĐ-2026',
      'Hôm nay, ngày 06. tháng 06 năm 2026, tại Long Xuyên, chúng tôi gồm:', 'lBỀN A: CÔNG TY TNHH BAO BÌ MIỄN TÂY THỪ -',
      'lBỀN B: CÔNG TY. TNHH BẢO LONG SCRAP', 'Điều 2. Giá trị và thanh toán. Tổng giá trị hợp đồng là 325.000.000. đồng (Bằng chữ: Ba trăm',
      'Điều 3. Thời hạn. Hợp đồng có hiệu lực kế từ 06/06/2026 đền hết 05/06/202 v',
    ].join('\n');
    const r = toReading([afterCheck({ loai: 'hop_dong', truong: machineRules(ocr) })]).values;
    assert.deepEqual([r.title, r.number, r.party, r.signedDate, r.value, r.endDate], ['HỢP ĐỒNG MUA BÁN PHÊ LIỆU GIẦY', '23/HĐ-2026', 'CÔNG TY TNHH BAO BÌ MIỄN TÂY THỪ', '2026-06-06', '325000000', '']);
    // "lôm nay" for "Hôm nay", "đán, hết", a term counted from the start day
    const m = machineRules('lôm nay, ngày 20 tháng 07 năm 2026\nThời hạn hợp đồng là 24 tháng, tính từ ngày hợp đồng có hiệu lực là 01/08/2026.\nHợp đồng có hiệu lự kể từ 01/09/2026 đán, hết 31/08/2027');
    assert.deepEqual([m.ngay_ky?.gia_tri, m.thoi_han?.gia_tri, m.ngay_hieu_luc?.gia_tri, m.ngay_ket_thuc?.gia_tri], ['2026-07-20', { so: 24, don_vi: 'thang' }, '2026-09-01', '2027-08-31']);
  });
  await ok('B on a PDF with text and on a photo the engine cannot open: every field it fills is yellow; a broken file reads empty, nothing thrown', async () => {
    const pdf = await readByMachine(Buffer.from('%PDF-1.4'), 'application/pdf', 'HỢP ĐỒNG THUÊ KHO\nSố: 12/2026\nBÊN A: CÔNG TY BẢO LONG SCRAP\nBÊN B: CÔNG TY MẪU\n' + 'Nội dung mẫu. '.repeat(40));
    assert.deepEqual([pdf.reading.values.title, pdf.reading.values.number, pdf.reading.values.party], ['HỢP ĐỒNG THUÊ KHO', '12/2026', 'CÔNG TY MẪU']);
    assert.ok(['title', 'number', 'party'].every((f) => pdf.reading.unsure.includes(f as any)));
    const bad = await readByMachine(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), 'image/jpeg');
    assert.deepEqual([bad.text, bad.reading.values.title], ['', '']);
  });
  console.log(`\n${n}/24 passed`);
  process.exit(n === 24 ? 0 : 1);
})().catch((e) => { console.log('❌ FAIL:', e); process.exit(1); });

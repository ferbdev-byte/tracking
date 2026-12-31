import React from 'react';
import { dateLabel, money } from '@/components/accounting/types';
import { addDaysToDateString } from '@/lib/dateUtils';
import {
  addMonths, endContract, endFromTerm, recordCode, renewContract, termMonths,
  type ContractEvent, type ContractField, type ContractScan, type ContractValues, type ManagedContract,
} from '@/components/calm/contracts/contractsLogic';

// B266 demo only. Every contract and partner here is made up (each partner name carries "Mẫu"); dates are offsets from
// today so the list always has something overdue, due today and coming up.
// A stand-in name: the real display name of the company's Zalo account stays out of this public repo.
export const DEMO_ASSISTANT = 'Trợ lý Bảo Long Scrap';
export const DEMO_RECIPIENT = 'Quản trị cấp cao';
/** Shown in the assistant's link to a contract; the page behind it needs a sign-in. */
export const DEMO_ADMIN_HOST = 'admin.baolongscrap.vn';
/** Asked on the Zalo preview page: one contract by name, a name nobody saved, words that fit two contracts. */
export const DEMO_QUESTIONS = { one: 'hợp đồng thuê kho tân mẫu', none: 'hợp đồng thuê xe cẩu', which: 'hợp đồng thuê bãi' };

/** The words on the sample paper a field is read from; SamplePaper prints the same words. */
function paperQuote(v: ContractValues, field: ContractField, endComputed?: boolean): string {
  if (field === 'endDate') return endComputed ? `Hợp đồng có thời hạn ${v.term}, kể từ ngày ${dateLabel(v.startDate)}` : `đến hết ngày ${dateLabel(v.endDate)}`;
  return field === 'value' ? `Tổng giá trị hợp đồng: ${money(v.value)}` : v[field];
}
const quotesFor = (v: ContractValues, unsure: ContractField[], endComputed?: boolean) => Object.fromEntries(unsure.map((f) => [f, paperQuote(v, f, endComputed)]));

type Draft = Omit<ManagedContract, 'code'>;
type Base = Pick<Draft, 'source' | 'uploadedBy' | 'fileKind' | 'pages' | 'unsure' | 'ended' | 'reminded'>;
const BASE: Base = { source: 'ADMIN', uploadedBy: 'Quản trị viên', fileKind: 'PDF', pages: 2, unsure: [], ended: false, reminded: 0 };
const UPLOADED = 'Quản trị viên tải lên từ admin, kiểm và lưu.';

/** Record codes in the order the papers came in, counted from 0001 within each year. */
function withCodes(list: Draft[]): ManagedContract[] {
  const seq: Record<string, number> = {};
  const codes = new Map<string, string>();
  for (const c of [...list].sort((a, b) => a.history[0].at.localeCompare(b.history[0].at))) {
    const year = c.history[0].at.slice(0, 4);
    seq[year] = (seq[year] ?? 0) + 1;
    codes.set(c.id, recordCode(year, seq[year]));
  }
  return list.map((c) => ({ ...c, code: codes.get(c.id) ?? '' }));
}

/** The time in Vietnam now, HH:MM. */
export const demoTime = (): string => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

/** `time` (HH:MM): a reminder is listed as sent only once its 8:00 has passed, so the list never claims a message from later today. */
export function demoContracts(today: string, time = '23:59'): ManagedContract[] {
  const d = (offset: number) => addDaysToDateString(today, offset);
  const reminders = (endOffset: number, times: number) => Array.from({ length: times }, (_, i) => ({ at: `${d(endOffset + i)} 08:00`, text: `Trợ lý nhắc lần ${i + 1} trên Zalo.` }))
    .filter((e) => e.at <= `${today} ${time}`);
  // A contract of this term ending about `endOffset` days from today: in force from that day minus the term, signed the day
  // before, uploaded on its first day. End date = start date + term, the rule the screen itself uses. YYYY = the year signed.
  const made = (endOffset: number, term: string, number: string, time: string, more: ContractEvent[] = []) => {
    const months = termMonths(term) ?? 0;
    const startDate = addMonths(d(endOffset), -months);
    const signedDate = addDaysToDateString(startDate, -1);
    return { term, startDate, signedDate, endDate: addMonths(startDate, months), number: number.replace('YYYY', signedDate.slice(0, 4)), history: [{ at: `${startDate} ${time}`, text: UPLOADED }, ...more] };
  };
  // sent on Zalo; the paper gives the term only, so the end date is the assistant's own sum and still unchecked
  const zaloPhoto = { ...made(16, '12 tháng', '33/YYYY/HĐVC', ''), title: 'Vận chuyển phế liệu tuyến Mẫu Tân', party: 'Hợp tác xã Vận Tải Mẫu', value: '215000000' };
  const list: Draft[] = [
    { ...BASE, ...made(-2, '12 tháng', '07/YYYY/HĐTX', '09:15', reminders(-2, 3)), id: 'c01', title: 'Thuê xe nâng 3 tấn', party: 'Công ty Thiết Bị Mẫu Đông Nam', value: '96000000',
      fileName: 'hd-thue-xe-nang.pdf', reminded: reminders(-2, 3).length },
    { ...BASE, ...made(0, '12 tháng', 'BH-2291/YYYY', '10:02', reminders(0, 1)), id: 'c02', title: 'Bảo hiểm cháy nổ kho', party: 'Bảo hiểm Mẫu Phương Nam', value: '38500000',
      fileName: 'bao-hiem-chay-no-kho.pdf', reminded: reminders(0, 1).length },
    { ...BASE, ...made(5, '3 năm', '12/YYYY/HĐTK', '14:20'), id: 'c03', title: 'Thuê kho bãi Tân Mẫu', party: 'Công ty Kho Vận Mẫu', value: '480000000',
      fileName: 'hd-thue-kho-bai.pdf' },
    { ...BASE, ...zaloPhoto, id: 'c04', source: 'ZALO', uploadedBy: DEMO_RECIPIENT, fileKind: 'PHOTO', pages: 1, fileName: 'anh-zalo-hop-dong.jpg',
      unsure: ['endDate', 'value'], endComputed: true, quotes: quotesFor(zaloPhoto, ['endDate', 'value'], true),
      history: [{ at: `${d(-1)} 19:42`, text: `${DEMO_RECIPIENT} gửi ảnh qua Zalo. Trợ lý tự lưu và nhắn lại tóm tắt.` }, { at: `${d(-1)} 19:43`, text: 'Chưa có trả lời trên Zalo. Hợp đồng mang nhãn Chưa xác nhận.' }] },
    { ...BASE, ...made(27, '12 tháng', '05/YYYY/HĐ-UBND', '08:40'), id: 'c05', title: 'Thu gom bao gói thuốc BVTV', party: 'UBND xã Mẫu Tân', value: '312000000',
      fileName: 'hd-thu-gom-bvtv.pdf' },
    // no number and no value on the paper: both stay empty
    { ...BASE, ...made(74, '6 tháng', '', '11:05'), id: 'c06', title: 'Mua phế liệu nhựa theo đợt', party: 'Công ty Nhựa Mẫu Việt', value: '',
      fileName: 'hd-mua-phe-lieu-nhua.pdf' },
    { ...BASE, ...made(161, '2 năm', '02/YYYY/HĐTVP', '15:30'), id: 'c07', title: 'Thuê văn phòng', party: 'Công ty Bất Động Sản Mẫu', value: '264000000',
      fileName: 'hd-thue-van-phong.pdf' },
    { ...BASE, ...made(300, '12 tháng', 'BT-14/YYYY', ''), id: 'c08', title: 'Bảo trì cân điện tử', party: 'Cơ sở Cân Mẫu Hòa', value: '18000000',
      source: 'ZALO', uploadedBy: DEMO_RECIPIENT, pages: 1, fileName: 'bao-tri-can.pdf',
      history: [{ at: `${d(-65)} 16:05`, text: `${DEMO_RECIPIENT} gửi PDF qua Zalo. Trợ lý tự lưu và nhắn lại tóm tắt.` }, { at: `${d(-65)} 16:07`, text: `${DEMO_RECIPIENT} trả lời trợ lý: đúng. Đã xác nhận.` }] },
    { ...BASE, id: 'c09', title: 'Nguyên tắc mua bán phế liệu', party: 'Công ty Thép Mẫu Long An', number: `HĐNT-03/${d(-420).slice(0, 4)}`, signedDate: d(-420), startDate: d(-420), term: '', endDate: '', value: '',
      fileName: 'hd-nguyen-tac-mua-ban.pdf', history: [{ at: `${d(-419)} 09:50`, text: UPLOADED }] },
    // ran out 12 days ago, renewed the next morning by a Zalo reply: it runs on for another 12 months
    renewContract(
      { ...BASE, ...made(-12, '12 tháng', '21/YYYY/HĐTB', '13:10', reminders(-12, 2)), id: 'c10', title: 'Thuê bãi tập kết Mẫu Hòa', party: 'Hộ kinh doanh Mẫu Hòa', value: '72000000', fileName: 'hd-thue-bai-tap-ket.pdf', code: '' },
      addMonths(d(-12), 12), `${d(-11)} 09:26`, `${DEMO_RECIPIENT} trả lời trợ lý trên Zalo, trợ lý`,
    ),
    endContract(
      { ...BASE, ...made(-40, '12 tháng', '15/YYYY/HĐTM', '10:45', reminders(-40, 1)), id: 'c11', title: 'Thuê máy ép kiện', party: 'Công ty Cơ Khí Mẫu', value: '54000000', fileName: 'hd-thue-may-ep-kien.pdf', reminded: 1, code: '' },
      `${d(-40)} 15:10`, 'Quản trị viên',
    ),
  ];
  return withCodes(list);
}

/**
 * What the assistant "reads" in the demo: the n-th picture dropped gets the n-th PHOTO here, the n-th PDF the n-th PDF (then
 * round again). A phone photo with two smudged spots, a PDF that gives the term only, a clean PDF, a PDF with no number.
 */
export function demoScans(today: string): ContractScan[] {
  const d = (offset: number) => addDaysToDateString(today, offset);
  const year = today.slice(0, 4);
  const scan = (id: string, fileName: string, fileKind: 'PDF' | 'PHOTO', pages: number, values: ContractValues, unsure: ContractField[] = [], endComputed = false): ContractScan => (
    { id, fileName, fileKind, pages, values, unsure, endComputed, quotes: quotesFor(values, unsure, endComputed) }
  );
  return [
    scan('s-photo', 'anh-chup-hop-dong.jpg', 'PHOTO', 1,
      { title: 'Cung cấp bao jumbo', number: `09/${year}/HĐCC`, party: 'Cơ sở Bao Bì Mẫu Thịnh', signedDate: d(-10), startDate: d(-9), term: '6 tháng', endDate: addMonths(d(-9), 6), value: '86400000' },
      ['endDate', 'value']),
    scan('s-term', 'hd-thue-xe-tai.pdf', 'PDF', 3,
      { title: 'Thuê xe tải 8 tấn', number: `27/${year}/HĐTX`, party: 'Công ty Vận Tải Mẫu Bình', signedDate: d(-2), startDate: d(0), term: '2 năm', endDate: endFromTerm(d(0), '2 năm'), value: '432000000' },
      ['endDate'], true),
    scan('s-pdf', 'hd-xu-ly-chat-thai.pdf', 'PDF', 2,
      { title: 'Xử lý chất thải công nghiệp', number: `41/${year}/HĐXL`, party: 'Công ty Môi Trường Mẫu Xanh', signedDate: d(-3), startDate: d(0), term: '12 tháng', endDate: addMonths(d(0), 12), value: '150000000' }),
    scan('s-nonum', 'thoa-thuan-thu-mua-giay-vun.pdf', 'PDF', 1,
      { title: 'Thu mua giấy vụn theo tháng', number: '', party: 'Cơ sở Giấy Mẫu An', signedDate: d(-6), startDate: d(-5), term: '12 tháng', endDate: addMonths(d(-5), 12), value: '' }),
  ];
}

const longDate = (iso: string) => (iso ? `${iso.slice(8)} tháng ${iso.slice(5, 7)} năm ${iso.slice(0, 4)}` : '…… tháng …… năm ……');

/**
 * Stand-in for the scanned paper: a made-up contract page stamped "MẪU". Underlined = where a field was read; yellow = not sure.
 * `endComputed`: this paper prints the term and no end date, so the term is the spot the end date came from.
 */
export function SamplePaper({ values, unsure, kind, endComputed }: { values: ContractValues; unsure: ContractField[]; kind: 'PDF' | 'PHOTO'; endComputed?: boolean }) {
  const mark = (field: ContractField, text: string, also?: ContractField) => (
    <mark data-field={field} data-also={also} className={`ct-mark${unsure.includes(also ?? field) ? ' ct-mark--unsure' : ''}`}>{text}</mark>
  );
  const from = <>từ ngày {mark('startDate', dateLabel(values.startDate))}</>;
  const term = values.term ? <>Hợp đồng có thời hạn {mark('term', values.term, endComputed ? 'endDate' : undefined)}</> : null;
  return (
    <div className={`ct-paper${kind === 'PHOTO' ? ' ct-paper--photo' : ''}`}>
      <span className="ct-paper-stamp" aria-hidden="true">MẪU</span>
      <p className="ct-paper-center"><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br />Độc lập - Tự do - Hạnh phúc</p>
      <h3 className="ct-paper-title">HỢP ĐỒNG {mark('title', values.title.toUpperCase())}</h3>
      {values.number && <p className="ct-paper-center">Số: {mark('number', values.number)}</p>}
      <p>Hôm nay, ngày {mark('signedDate', longDate(values.signedDate))}, hai bên gồm:</p>
      <p><b>Bên A:</b> Đơn vị sử dụng dịch vụ (mẫu).</p>
      <p><b>Bên B:</b> {mark('party', values.party)}.</p>
      <p><b>Điều 1. Nội dung.</b> Hai bên thống nhất ký hợp đồng {values.title.toLowerCase()} theo các điều khoản dưới đây.</p>
      <p><b>Điều 2. Thời hạn.</b> {endComputed || !values.endDate
        ? (term ? <>{term}, kể {from}.</> : <>Hợp đồng có hiệu lực {from} và không xác định thời hạn.</>)
        : <>{term ? <>{term}, có hiệu lực</> : 'Hợp đồng có hiệu lực'} {from} đến hết ngày {mark('endDate', dateLabel(values.endDate))}.</>}</p>
      <p><b>Điều 3. Giá trị.</b> {values.value
        ? <>Tổng giá trị hợp đồng: {mark('value', money(values.value))}.</>
        : <>Thanh toán theo khối lượng thực tế từng đợt giao nhận.</>}</p>
      <div className="ct-paper-sign"><span>ĐẠI DIỆN BÊN A</span><span>ĐẠI DIỆN BÊN B</span></div>
    </div>
  );
}

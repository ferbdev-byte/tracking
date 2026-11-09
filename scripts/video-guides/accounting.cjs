// Video hướng dẫn Kế toán: chữ từng bước + thao tác thật. Quay bằng scripts/video-guides/record.cjs trên database e2e mới seed.
// Các bài nối tiếp nhau theo thứ tự dưới đây (bài 1 tạo "ACB kế toán", bài 3 giao người giữ, trước bài 4 nạp biến động mẫu…).
// Chữ ở "text" hiện trong video và trên trang Hướng dẫn: viết đúng tên nút trên màn hình.
const { randomUUID } = require('node:crypto');

const vnToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const mondayOf = (d) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));

const tab =(h, name) => h.page.getByRole('navigation', { name: 'Kế toán' }).locator('a,button').filter({ hasText: name }).first();
const dialog = (h) => h.page.getByRole('dialog');
const card = (h, listName, title) => h.page.getByRole('list', { name: listName }).getByRole('listitem').filter({ has: h.page.getByRole('heading', { name: title, exact: true }) });

/** The accountant's ACB account (lesson 1), found through the local API. */
async function keToanAccount(api) {
  const r = await api('GET', '/accounting/accounts');
  const list = r.data || r.accounts || r;
  const a = list.find((x) => x.name === 'ACB kế toán');
  if (!a) throw new Error('chưa có "ACB kế toán" (quay bài them-tk-ke-toan trước)');
  return a;
}

/** Sample ACB movements like SePay brings them: last week fully recorded, this week three waiting (one the machine knows). */
async function seedMovements({ owner, accountant }) {
  const acct = await keToanAccount(owner);
  const feed0 = await accountant('GET', '/accounting/bank/feed');
  if ((feed0.lines || []).some((l) => (l.description || '').includes('LE THANH DUY CHUYEN TIEN'))) return; // already there
  const thisMon = mondayOf(vnToday()), lastMon = addDays(thisMon, -7);
  let n = 0;
  const imp = (rows) => owner('POST', '/accounting/bank/import', { accountId: acct.id, rows: rows.map((r) => ({ reference: `VG-${++n}`, ...r })) });
  await imp([
    { date: lastMon, direction: 'IN', amount: '100000000', balanceAfter: '110000000', description: 'LE THANH DUY CHUYEN TIEN TUAN 45' },
    { date: addDays(lastMon, 1), direction: 'OUT', amount: '20000000', balanceAfter: '90000000', description: 'CK MUA HANG CO SO BEN A' },
    { date: addDays(lastMon, 3), direction: 'OUT', amount: '3500000', balanceAfter: '86500000', description: 'THANH TOAN PHI XU LY LO DOT T11' },
  ]);
  const today = vnToday();
  await imp([
    { date: today, direction: 'OUT', amount: '1200000', balanceAfter: '85300000', description: 'CK CAY XANG LONG XUYEN DAU XE 67C' },
    { date: today, direction: 'OUT', amount: '11000', balanceAfter: '85289000', description: 'PHI SMS BANKING T11' },
    { date: today, direction: 'IN', amount: '18500000', balanceAfter: '103789000', description: 'UBND XA BINH HOA THANH TOAN THU GOM DOT 2' },
  ]);
  const feed = await accountant('GET', '/accounting/bank/feed');
  const byText = (t) => feed.lines.find((l) => (l.description || '').includes(t));
  const confirm = (l, body) => accountant('POST', `/accounting/bank/${l.id}/confirm`, { id: randomUUID(), ...body });
  await confirm(byText('LE THANH DUY'), { classification: 'FUNDING' });
  const benA = (await owner('POST', '/accounting/parties', { name: 'Cơ sở Bên A' })).data.id;
  await confirm(byText('BEN A'), { classification: 'PURCHASE', partyId: benA });
  await confirm(byText('LO DOT'), { classification: 'EXPENSE', category: 'Xử lý chất thải', noParty: true });
  // bank fees: a saved rule, so this week's SMS fee arrives already recognised ("Máy đã nhận")
  await accountant('POST', '/accounting/bank/rules', { id: randomUUID(), accountId: acct.id, direction: 'OUT', pattern: 'phi sms banking', classification: 'EXPENSE', category: 'Phí ngân hàng' });
}

module.exports = {
  out: 'apps/web-admin/src/components/accounting/videoGuides.json',
  // the phone's copy (Kế toán › Video hướng dẫn plays the same videos from the web)
  outApp: 'apps/mobile/src/accounting/videoGuides.json',
  comment: 'Tạo bởi scripts/video-guides/record.cjs từ scripts/video-guides/accounting.cjs. Sửa chữ ở accounting.cjs rồi quay lại, không sửa tay file này.',
  lessons: [
    {
      id: 'them-tk-ke-toan', who: 'owner', whoLabel: 'Chủ · thiết lập lần đầu', as: 'superadmin', sections: ['settings'],
      title: 'Thêm tài khoản ACB của kế toán',
      summary: 'Khai báo tài khoản ACB đứng tên kế toán nhưng giữ tiền công ty.',
      result: 'Tài khoản đã có trong danh sách. Bước tiếp theo: thêm tài khoản cấp tiền, rồi giao tài khoản cho kế toán giữ.',
      start: '/accounting',
      steps: [
        { text: 'Vào Kế toán, bấm “Thiết lập”. Mục này chỉ SUPER_ADMIN thấy; kế toán không vào được.', run: async (h) => { await h.click(tab(h, 'Thiết lập'), 1500); await h.page.getByRole('heading', { name: 'Tài khoản & quỹ tiền' }).waitFor(); } },
        { text: 'Bấm “Thêm tài khoản”.', run: async (h) => { await h.click(h.page.getByRole('button', { name: 'Thêm tài khoản' })); await dialog(h).waitFor(); } },
        { text: 'Gõ tên dễ nhớ, ngân hàng ACB và chỉ 4 số cuối. Không nhập số tài khoản đầy đủ.', run: async (h) => {
          const d = dialog(h);
          await h.type(d.getByLabel('Tên gọi dễ nhớ'), 'ACB kế toán');
          await h.type(d.getByLabel('Ngân hàng (tùy chọn)'), 'ACB');
          await h.type(d.getByLabel('4 số cuối tài khoản (tùy chọn)'), '4321');
        } },
        { text: 'Chủ tài khoản: chọn “Cá nhân” và ghi tên người đứng tên. Mục này chỉ ghi ai đứng tên, không biến giao dịch thành tiền riêng.', run: async (h) => {
          const d = dialog(h);
          await h.select(d.getByLabel('Chủ tài khoản (theo khai báo)'), 'Cá nhân (theo khai báo)');
          await h.type(d.getByLabel('Ghi chú chủ tài khoản (tùy chọn)'), 'Lê Kế Toán đứng tên');
        } },
        { text: 'Cách tính vào sổ công ty: chọn “Dùng thu/chi hộ công ty (tài khoản kế toán)”. Mọi khoản ra vào ở đây sẽ được theo dõi và đối chiếu.', run: async (h) => {
          await h.select(dialog(h).getByLabel('Cách tính vào sổ công ty'), 'Dùng thu/chi hộ công ty (tài khoản kế toán)');
        } },
        { text: 'Số dư đầu để trống: khai sau ở “Tiền công ty”. Bấm “Lưu tài khoản”.', run: async (h) => {
          await h.click(dialog(h).getByRole('button', { name: 'Lưu tài khoản' }), 1500);
          await card(h, 'Danh mục tài khoản', 'ACB kế toán').waitFor();
        } },
        { text: 'Tài khoản mới hiện trong danh sách, ghi rõ chủ tài khoản và cách tính vào sổ.', run: async (h) => { await h.point(card(h, 'Danh mục tài khoản', 'ACB kế toán')); } },
      ],
    },
    {
      id: 'them-tk-cap-tien', who: 'owner', whoLabel: 'Chủ · thiết lập lần đầu', as: 'superadmin', sections: ['settings'],
      title: 'Thêm tài khoản của người cấp tiền',
      summary: 'Khai báo tài khoản ACB của Lê Thanh Duy là nguồn cấp tiền cho kế toán.',
      result: 'Tiền từ tài khoản này chuyển sang kế toán sẽ được ghi là tiền cấp, không phải doanh thu.',
      start: '/accounting/accounts',
      steps: [
        { text: 'Ở Thiết lập, bấm “Thêm tài khoản”.', run: async (h) => { await h.click(h.page.getByRole('button', { name: 'Thêm tài khoản' })); await dialog(h).waitFor(); } },
        { text: 'Gõ tên dễ nhớ, ngân hàng ACB và 4 số cuối tài khoản của người cấp tiền.', run: async (h) => {
          const d = dialog(h);
          await h.type(d.getByLabel('Tên gọi dễ nhớ'), 'ACB Lê Thanh Duy');
          await h.type(d.getByLabel('Ngân hàng (tùy chọn)'), 'ACB');
          await h.type(d.getByLabel('4 số cuối tài khoản (tùy chọn)'), '8765');
        } },
        { text: 'Chủ tài khoản: chọn “Cá nhân” và ghi tên người đứng tên.', run: async (h) => {
          const d = dialog(h);
          await h.select(d.getByLabel('Chủ tài khoản (theo khai báo)'), 'Cá nhân (theo khai báo)');
          await h.type(d.getByLabel('Ghi chú chủ tài khoản (tùy chọn)'), 'Lê Thanh Duy');
        } },
        { text: 'Cách tính vào sổ công ty: chọn “Nguồn cấp tiền”. Tiền từ đây chuyển sang kế toán là tiền cấp, không phải doanh thu.', run: async (h) => {
          await h.select(dialog(h).getByLabel('Cách tính vào sổ công ty'), 'Nguồn cấp tiền (không phải thu/chi công ty)');
        } },
        { text: 'Bấm “Lưu tài khoản”. Tài khoản hiện trong danh sách với cách tính “Nguồn cấp tiền”.', run: async (h) => {
          await h.click(dialog(h).getByRole('button', { name: 'Lưu tài khoản' }), 1500);
          await h.point(card(h, 'Danh mục tài khoản', 'ACB Lê Thanh Duy'));
        } },
      ],
    },
    {
      id: 'giao-nguoi-giu', who: 'owner', whoLabel: 'Chủ · thiết lập lần đầu', as: 'superadmin', sections: ['settings'],
      title: 'Giao tài khoản cho kế toán giữ',
      summary: 'Chọn kế toán giữ tài khoản ACB kế toán. Khi kế toán nghỉ thì bấm Thôi giao.',
      result: 'Kế toán được giao sẽ thấy và xác nhận biến động của tài khoản này ở “Biến động ACB”, và nhận lời nhắc khi có khoản chờ.',
      start: '/accounting/accounts',
      steps: [
        { text: 'Ở Thiết lập, bấm “Người giữ & nối tự động”.', run: async (h) => { await h.click(h.page.getByRole('navigation', { name: 'Mục Thiết lập' }).getByRole('link', { name: 'Người giữ & nối tự động' }), 1200); } },
        { text: 'Ở thẻ “ACB kế toán”, bấm “Giao cho…”.', run: async (h) => { await h.click(card(h, 'Tài khoản ngân hàng của công ty', 'ACB kế toán').getByRole('button', { name: 'Giao cho…' })); } },
        { text: 'Chọn kế toán sẽ giữ tài khoản này, rồi bấm “Giao”.', run: async (h) => {
          const g = h.page.getByRole('group', { name: 'Giao tài khoản ACB kế toán' });
          await h.select(g.getByLabel('Kế toán sẽ giữ tài khoản'), 'Lê Kế Toán');
          await h.click(g.getByRole('button', { name: 'Giao', exact: true }), 1500);
          await h.page.getByText('Đã giao tài khoản “ACB kế toán” cho Lê Kế Toán').waitFor({ timeout: 20000 });
        } },
        { text: 'Thẻ ghi “Người giữ: Lê Kế Toán”. Từ giờ người này thấy và xác nhận biến động của tài khoản.', run: async (h) => { await h.point(card(h, 'Tài khoản ngân hàng của công ty', 'ACB kế toán').getByText('Người giữ:')); } },
        { text: 'Khi kế toán nghỉ: bấm “Thôi giao” và ghi lý do. Người cũ mất quyền ngay; hồ sơ và lịch sử vẫn ở lại công ty.', run: async (h) => { await h.point(card(h, 'Tài khoản ngân hàng của công ty', 'ACB kế toán').getByRole('button', { name: 'Thôi giao' })); } },
      ],
    },
    {
      id: 'so-du-dau', who: 'owner', whoLabel: 'Chủ · thiết lập lần đầu', as: 'superadmin', sections: ['money'],
      title: 'Khai số dư đầu',
      summary: 'Nhập số dư ACB lúc bắt đầu theo dõi, để hệ thống tính được tiền công ty.',
      result: 'Số dư đầu đã lưu, có ghi ai khai và lúc nào. Từ đây hệ thống đối chiếu từng tuần, và tính tiền công ty khi mọi biến động đã được xác nhận.',
      start: '/accounting',
      before: seedMovements,
      steps: [
        { text: 'Vào Kế toán, bấm “Tiền công ty”. Mỗi ô là một tài khoản đang giữ tiền công ty.', run: async (h) => { await h.click(tab(h, 'Tiền công ty'), 1500); await moneyBox(h).waitFor(); } },
        { text: 'Ở ô “tài khoản của Lê Kế Toán” (ACB kế toán), bấm “Khai số dư đầu”.', run: async (h) => { await h.click(moneyBox(h).getByRole('button', { name: 'Khai số dư đầu' })); } },
        { text: 'Chọn ngày bắt đầu theo dõi.', run: async (h) => { await h.fill(openingForm(h).getByLabel('Ngày bắt đầu theo dõi'), mondayOf(addDays(vnToday(), -7))); } },
        { text: 'Mở app ACB, xem số dư lúc đầu ngày đó (trước giao dịch đầu tiên của ngày) rồi gõ vào đây.', run: async (h) => { await h.type(openingForm(h).getByLabel('Số dư ACB đầu ngày'), '10000000'); } },
        { text: '“Trong đó tiền công ty” tự điền bằng số dư. Bớt đi nếu trong tài khoản có tiền riêng của chủ tài khoản.', run: async (h) => { await h.point(openingForm(h).getByLabel('Trong đó tiền công ty')); } },
        { text: 'Bấm “Lưu số dư đầu”. Ô không còn báo “Chưa khai số dư đầu”. Tiền công ty theo sổ tính được khi kế toán đã xác nhận hết biến động.', run: async (h) => {
          await h.click(openingForm(h).getByRole('button', { name: 'Lưu số dư đầu' }), 2000);
          await openingForm(h).waitFor({ state: 'detached', timeout: 20000 });
          await h.point(moneyBox(h).getByText('Tiền công ty theo sổ'));
        } },
      ],
    },
    {
      id: 'doi-chieu-tuan', who: 'owner', whoLabel: 'Chủ · mỗi tuần', as: 'superadmin', sections: ['money'],
      title: 'Đối chiếu tuần: sổ có khớp ngân hàng không',
      summary: 'Mỗi tuần xem một ô: số dư phải có theo sổ so với số dư ACB thật.',
      result: 'Mỗi tuần chỉ cần nhìn một chữ: Khớp hay Lệch. Lệch thì biết ngay khoản nào chưa có hồ sơ.',
      start: '/accounting/money',
      ready: 'text=Đối chiếu tuần',
      steps: [
        { text: 'Ở “Tiền công ty”, xem phần “Đối chiếu tuần” trong ô tài khoản của kế toán.', run: async (h) => { await h.point(weekBox(h)); } },
        { text: 'Đọc từ trên xuống: số dư đầu tuần, cộng tiền vào đã ghi sổ, trừ tiền ra đã ghi sổ, ra “Số dư phải có”.', run: async (h) => { await h.point(weekBox(h).getByText('= Số dư phải có')); } },
        { text: 'So với số dư ACB cuối tuần. Bằng nhau là “Khớp”; khác nhau là “Lệch” kèm số tiền lệch.', run: async (h) => { await h.point(weekBox(h).getByText('Số dư ACB cuối tuần')); await h.point(weekBox(h).getByText(/^Lệch|^Khớp/).first()); } },
        { text: 'Lệch thì xem “Biến động chưa có hồ sơ”: đây là các khoản kế toán chưa xác nhận.', run: async (h) => { await h.point(weekBox(h).getByText('Biến động chưa có hồ sơ').first()); } },
        { text: 'Bấm “Mở Biến động ACB để xác nhận” để xem hoặc nhắc kế toán xác nhận các khoản đó.', run: async (h) => { await h.point(weekBox(h).getByRole('link', { name: 'Mở Biến động ACB để xác nhận' })); } },
        { text: 'Các tuần trước hiện bên dưới. Tuần trước đã ghi đủ nên “Khớp”.', run: async (h) => { await h.point(moneyBox(h).getByRole('list', { name: 'Các tuần trước' })); } },
      ],
    },
    {
      id: 'hom-nay', who: 'accountant', whoLabel: 'Kế toán · mỗi ngày', as: 'accountant', sections: ['overview'],
      title: 'Mỗi ngày bắt đầu ở “Hôm nay”',
      summary: 'Trang đầu của Kế toán cho biết hôm nay cần làm gì và bấm vào đâu.',
      result: 'Mỗi sáng mở “Hôm nay”, làm các việc từ trên xuống. Việc xong tự ẩn.',
      start: '/accounting',
      ready: '[aria-label="Việc chính hôm nay"]',
      steps: [
        { text: 'Mở Kế toán: trang đầu là “Hôm nay”, cho biết hôm nay có bao nhiêu việc đang chờ.', run: async (h) => { await h.point(h.page.getByRole('heading', { level: 1 })); } },
        { text: 'Các ô lớn là việc chính: biến động chờ xác nhận, khoản thiếu hóa đơn, ứng chưa quyết toán, công nợ đến hạn.', run: async (h) => { await h.point(h.page.getByRole('region', { name: 'Việc chính hôm nay' })); } },
        { text: '“Việc cần xử lý”: làm từ trên xuống. Mỗi dòng có một nút đưa đến đúng chỗ làm.', run: async (h) => { await h.point(h.page.getByRole('region', { name: /^Việc cần xử lý/ })); } },
        { text: 'Cần ghi một khoản mới: dùng các nút ở “Bắt đầu một việc”.', run: async (h) => { await h.point(h.page.getByRole('region', { name: 'Bắt đầu một việc' })); } },
        { text: 'Cột bên trái là các mục, mỗi mục một màu và một dòng nói mục đó dùng để làm gì.', run: async (h) => { await h.point(h.page.getByRole('navigation', { name: 'Kế toán' })); } },
        { text: 'Bấm ô “Biến động chờ xác nhận” để làm việc đầu tiên trong ngày.', run: async (h) => {
          await h.click(h.page.getByRole('region', { name: 'Việc chính hôm nay' }).getByRole('button', { name: /Biến động chờ xác nhận/ }), 1800);
          await h.page.getByRole('heading', { name: 'Biến động ACB', level: 1 }).waitFor();
        } },
      ],
    },
    {
      id: 'xac-nhan-bien-dong', who: 'accountant', whoLabel: 'Kế toán · mỗi ngày', as: 'accountant', sections: ['feed'],
      title: 'Xác nhận biến động ACB',
      summary: 'Tiền ra vào tài khoản ACB tự về. Kế toán chỉ cho biết đây là khoản gì rồi bấm Xác nhận.',
      result: 'Mỗi khoản xác nhận một lần là có hồ sơ. Bấm hai lần, hoặc mất mạng rồi bấm lại, vẫn chỉ có một hồ sơ.',
      start: '/accounting',
      before: async ({ owner }) => {
        for (const name of ['Cây xăng Long Xuyên', 'UBND xã Bình Hòa']) {
          const found = await owner('GET', `/accounting/parties?limit=20&q=${encodeURIComponent(name)}`);
          if (!(found.data || []).some((p) => p.name === name)) await owner('POST', '/accounting/parties', { name });
        }
      },
      steps: [
        { text: 'Vào Kế toán, bấm “Biến động ACB”. Giao dịch của tài khoản bạn giữ tự về từ ngân hàng, không cần gõ lại.', run: async (h) => { await h.click(tab(h, 'Biến động ACB'), 1800); await feedGroup(h, 'Chờ xác nhận').waitFor(); } },
        { text: 'Nhóm “Chờ xác nhận”: máy chưa biết đây là khoản gì. Mỗi khoản chỉ cần chọn một lần.', run: async (h) => { await h.point(feedGroup(h, 'Chờ xác nhận').getByRole('heading')); } },
        { text: 'Khoản 1.200.000 đ đổ dầu xe: bấm “Chi phí”.', run: async (h) => { await h.click(h.page.getByRole('group', { name: 'Đây là khoản gì: −1.200.000 đ' }).getByRole('button', { name: 'Chi phí' }), 700); } },
        { text: 'Người nhận tiền: máy gợi ý theo nội dung chuyển khoản. Sai thì bấm “Bỏ chọn”, gõ vài chữ của tên rồi chọn lại.', run: async (h) => {
          await pickParty(h, feedRow(h, 'CK CAY XANG'), 'Người nhận tiền', 'cây xăng', 'Cây xăng Long Xuyên');
        } },
        { text: 'Để nguyên dấu “Lần sau tự nhận…”: lần sau máy tự nhận khoản giống vậy. Bấm “Xác nhận”.', run: async (h) => {
          const row = feedRow(h, 'CK CAY XANG');
          await h.point(row.locator('label.acct-check'));
          await h.click(row.getByRole('button', { name: 'Xác nhận' }), 2000);
          await feedGroup(h, 'Đã ghi').getByText('CK CAY XANG LONG XUYEN DAU XE 67C').first().waitFor({ timeout: 20000 });
        } },
        { text: 'Khoản tiền vào 18.500.000 đ của UBND xã: bấm “Tiền thu”, xem người trả tiền rồi bấm “Xác nhận”.', run: async (h) => {
          const row = feedRow(h, 'UBND XA BINH HOA');
          await h.click(h.page.getByRole('group', { name: 'Đây là khoản gì: +18.500.000 đ' }).getByRole('button', { name: 'Tiền thu' }), 700);
          await pickParty(h, row, 'Người trả tiền', 'bình hòa', 'UBND xã Bình Hòa');
          await h.click(row.getByRole('button', { name: 'Xác nhận' }), 2000);
          await feedGroup(h, 'Đã ghi').getByText('UBND XA BINH HOA THANH TOAN THU GOM DOT 2').first().waitFor({ timeout: 20000 });
        } },
        { text: 'Nhóm “Máy đã nhận”: máy nhận theo cách đã nhớ. Xem lại, đúng thì bấm “Xác nhận tất cả”; sai thì bấm “Đổi”.', run: async (h) => {
          await h.click(feedGroup(h, 'Máy đã nhận').getByRole('button', { name: /^Xác nhận tất cả/ }), 2200);
          await feedGroup(h, 'Đã ghi').getByText('PHI SMS BANKING T11').first().waitFor({ timeout: 20000 });
        } },
        { text: 'Khoản đã xác nhận nằm ở “Đã ghi”. Có hóa đơn thì bấm “Gắn hóa đơn”; chưa có thì gắn sau.', run: async (h) => { await h.point(feedGroup(h, 'Đã ghi').getByText('Gắn hóa đơn').first()); } },
      ],
    },
    {
      id: 'ghi-khoan-chi', who: 'accountant', whoLabel: 'Kế toán · mỗi ngày', as: 'accountant', sections: ['cash'],
      title: 'Ghi một khoản chi tiền mặt',
      summary: 'Khoản trả bằng tiền mặt (hoặc tài khoản chưa nối tự động) thì ghi tay ở Thu chi, trên một màn hình.',
      result: 'Khoản chi đã vào sổ với trạng thái thật. Khoản chuyển khoản qua ACB đã nối thì xác nhận ở “Biến động ACB”, không ghi tay lại.',
      start: '/accounting',
      ready: '[aria-label="Việc chính hôm nay"]',
      steps: [
        { text: 'Vào “Thu chi”, bấm “Ghi khoản chi”. Mọi thứ nằm trên một màn hình.', run: async (h) => {
          await h.click(tab(h, 'Thu chi'), 1500);
          await h.click(h.page.getByRole('button', { name: 'Ghi khoản chi', exact: true }).first(), 1200);
          await dialog(h).waitFor();
        } },
        { text: 'Người nhận tiền: gõ tên rồi bấm chọn trong danh sách.', run: async (h) => {
          const d = dialog(h);
          await h.type(d.getByRole('textbox', { name: /^Người hoặc đơn vị nhận tiền/ }), 'minh phát');
          await h.click(d.getByRole('list', { name: 'Kết quả tìm' }).getByRole('button', { name: /Minh Phát/ }), 700);
        } },
        { text: 'Gõ số tiền (dấu chấm tự thêm) và nội dung.', run: async (h) => {
          const d = dialog(h);
          await h.type(d.getByLabel('Số tiền (đồng)'), '850000');
          await h.type(d.getByLabel('Nội dung'), 'Mua dây đai và bao jumbo');
        } },
        { text: 'Tiền đã đưa thì chọn “Đã chi”, rồi chọn trả bằng tiền mặt hay chuyển khoản.', run: async (h) => {
          const d = dialog(h);
          await h.check(d.getByRole('radio', { name: /^Đã chi/ }));
          await h.check(d.getByRole('group', { name: 'Tiền đi bằng' }).getByRole('radio', { name: 'Tiền mặt' }));
        } },
        { text: 'Có chứng từ thì chọn ảnh hoặc PDF. Chưa có vẫn ghi được: hồ sơ ghi “thiếu chứng từ”, bổ sung sau.', run: async (h) => { await h.point(dialog(h).getByRole('button', { name: /^Chứng từ/ })); } },
        { text: 'Bấm nút Ghi ở cuối màn hình. Hệ thống hiện từng bước máy chủ đã xác nhận.', run: async (h) => { await h.click(dialog(h).getByRole('button', { name: /^Ghi khoản chi/ }).last(), 1500); await saved(h); } },
        { text: 'Hồ sơ mở với trạng thái thật: “Đã ghi nhận” và “Đã chi đủ”. Thiếu chứng từ thì bổ sung ở tab Chứng từ của hồ sơ.', run: async (h) => { await h.point(dialog(h).getByText('Trạng thái hồ sơ').locator('..')); } },
      ],
    },
    {
      id: 'ghi-nhanh', who: 'accountant', whoLabel: 'Kế toán · mỗi ngày', as: 'accountant', sections: ['cash', 'overview'],
      title: 'Ghi nhanh bằng một câu',
      summary: 'Gõ một câu như khi nói, hệ thống tự điền số tiền, nội dung và cách trả.',
      result: 'Khoản đã được ghi như khi dùng biểu mẫu thường. Cần thêm chi tiết thì bấm “Thêm chi tiết” trước khi Ghi.',
      start: '/accounting',
      ready: '[aria-label="Việc chính hôm nay"]',
      steps: [
        { text: 'Ở “Hôm nay” hoặc “Thu chi” có ô “Ghi nhanh”. Gõ như khi nói.', run: async (h) => { await h.point(h.page.getByRole('region', { name: 'Ghi nhanh' })); } },
        { text: 'Ví dụ: “chi 350k mua dầu máy cắt sắt tiền mặt”.', run: async (h) => { await h.type(h.page.getByRole('textbox', { name: 'Ghi nhanh một khoản' }), 'chi 350k mua dầu máy cắt sắt tiền mặt'); } },
        { text: 'Xem lại phần hệ thống đã hiểu: loại khoản, số tiền, nội dung, tiền mặt. Sai thì sửa câu.', run: async (h) => { await h.point(h.page.getByRole('region', { name: 'Ghi nhanh' }).locator('.acct-quickline-card')); } },
        { text: 'Đúng rồi thì bấm “Ghi”. Chưa có chứng từ thì khoản hiện “thiếu chứng từ”, bổ sung sau.', run: async (h) => { await h.click(h.page.getByRole('region', { name: 'Ghi nhanh' }).getByRole('button', { name: /^Ghi 350/ }), 1500); await saved(h); } },
      ],
    },
    {
      id: 'ung-tien', who: 'accountant', whoLabel: 'Kế toán · khi có việc', as: 'accountant', sections: ['advances'],
      title: 'Ứng tiền công việc và quyết toán',
      summary: 'Đưa trước tiền cho nhân viên đi mua vật tư, đi công tác; khi họ nộp biên nhận thì quyết toán.',
      result: 'Số còn treo tự tính lại. Quyết toán chi phí không tạo thêm một lần chi. Khoản còn treo hiện ở “Hôm nay” đến khi quyết toán xong.',
      start: '/accounting',
      ready: '[aria-label="Việc chính hôm nay"]',
      steps: [
        { text: 'Vào “Ứng và công nợ”, chọn “Ứng tiền” rồi “Ứng tiền công việc”. Ứng lương có màn riêng, tự trừ vào lương.', run: async (h) => {
          await h.click(tab(h, 'Ứng và công nợ'), 1500);
          await h.click(h.page.getByRole('navigation', { name: 'Ứng tiền' }).getByRole('button', { name: 'Ứng tiền công việc' }), 1500);
        } },
        { text: 'Bấm “Ứng tiền công việc”, chọn nhân viên nhận tiền ứng.', run: async (h) => {
          await h.click(h.page.getByRole('button', { name: 'Ứng tiền công việc', exact: true }).first(), 1200);
          await h.select(dialog(h).getByLabel('Nhân viên nhận tiền ứng'), 'Lê Văn Cường · E2E-NV03 · Lái xe');
        } },
        { text: 'Gõ số tiền và mục đích ứng.', run: async (h) => {
          await h.type(dialog(h).getByLabel('Số tiền (đồng)'), '2000000');
          await h.type(dialog(h).getByLabel('Mục đích ứng tiền'), 'Dầu xe và vé cầu chuyến Châu Đốc');
        } },
        { text: 'Tiền đã đưa thì chọn “Đã đưa”, rồi chọn tiền mặt hay chuyển khoản.', run: async (h) => {
          await h.check(dialog(h).getByRole('radio', { name: /^Đã đưa/ }));
          await h.check(dialog(h).getByRole('group', { name: 'Tiền đi bằng' }).getByRole('radio', { name: 'Tiền mặt' }));
        } },
        { text: 'Bấm “Ghi ứng tiền”. Khoản ứng nằm trong danh sách “Ứng chưa quyết toán”.', run: async (h) => {
          await h.click(dialog(h).getByRole('button', { name: /^Ghi ứng tiền/ }).last(), 1500);
          await saved(h);
          await h.click(dialog(h).getByRole('button', { name: 'Đóng hồ sơ' }), 1500);
        } },
        { text: 'Khi người nhận nộp biên nhận: bấm “Quyết toán” ở khoản đó.', run: async (h) => {
          await h.click(h.page.getByRole('button', { name: /^Quyết toán: Dầu xe và vé cầu/ }), 2000);
          await dialog(h).waitFor();
        } },
        { text: 'Bấm “Quyết toán / hoàn ứng”, chọn “Quyết toán chi phí đã sử dụng” và nhập số tiền đã chi thật.', run: async (h) => {
          await h.click(dialog(h).getByRole('button', { name: 'Quyết toán / hoàn ứng' }).last(), 1200);
          await h.select(dialog(h).getByLabel('Loại xử lý'), 'Quyết toán chi phí đã sử dụng');
          await h.type(dialog(h).getByLabel('Số tiền thực tế (VND)'), '1850000');
        } },
        { text: 'Chưa có biên nhận trong hồ sơ thì ghi lý do. Ghi nội dung đã kiểm tra.', run: async (h) => {
          await h.type(dialog(h).getByLabel(/^Chưa có chứng từ chi phí/), 'Biên nhận giấy, sẽ chụp bổ sung');
          await h.type(dialog(h).getByLabel('Nội dung kiểm tra / lý do / chứng từ liên quan'), 'Dầu 1.500.000 đ, vé cầu 350.000 đ');
        } },
        { text: 'Đánh dấu đã kiểm tra rồi bấm “Xác nhận”. Tiền thừa trả lại thì làm thêm một lần, chọn “Đã nhận hoàn tiền”.', run: async (h) => { await submitAction(h); } },
      ],
    },
    {
      id: 'cong-no', who: 'accountant', whoLabel: 'Kế toán · khi có việc', as: 'accountant', sections: ['debts'],
      title: 'Ghi công nợ và ghi đã trả',
      summary: 'Ghi khoản công ty còn nợ (hoặc khách còn nợ), có hạn thanh toán; trả nhiều lần được.',
      result: 'Số còn nợ tự tính sau mỗi lần trả. Khoản đến hạn hoặc quá hạn hiện ở “Hôm nay”.',
      start: '/accounting',
      ready: '[aria-label="Việc chính hôm nay"]',
      steps: [
        { text: 'Vào “Ứng và công nợ”, chọn “Công nợ”.', run: async (h) => {
          await h.click(tab(h, 'Ứng và công nợ'), 1500);
          await h.click(h.page.getByRole('navigation', { name: 'Ứng và công nợ' }).getByRole('button', { name: 'Công nợ' }), 1500);
        } },
        { text: 'Công ty còn nợ nhà cung cấp: bấm “Ghi khoản phải trả”. Khách còn nợ công ty: bấm “Ghi khoản phải thu”.', run: async (h) => {
          await h.click(h.page.getByRole('button', { name: 'Ghi khoản phải trả', exact: true }).first(), 1200);
          await dialog(h).waitFor();
        } },
        { text: 'Chọn người được trả, gõ số tiền và nội dung.', run: async (h) => {
          const d = dialog(h);
          await h.type(d.getByRole('textbox', { name: /^Người hoặc đơn vị/ }), 'nhà xe');
          await h.click(d.getByRole('list', { name: 'Kết quả tìm' }).getByRole('button', { name: /Nhà xe Thành Công/ }), 700);
          await h.type(d.getByLabel('Số tiền (đồng)'), '4500000');
          await h.type(d.getByLabel('Nội dung'), 'Thuê xe chở bao bì đợt 3');
        } },
        { text: 'Chọn hạn thanh toán. Khoản đến hạn sẽ hiện ở “Hôm nay”.', run: async (h) => { await h.fill(dialog(h).getByLabel('Hạn thanh toán'), addDays(vnToday(), 10)); } },
        { text: 'Chưa trả ngay thì chọn “Chưa”, rồi bấm “Ghi khoản phải trả”.', run: async (h) => {
          await h.check(dialog(h).getByRole('radio', { name: /^Chưa/ }));
          await h.click(dialog(h).getByRole('button', { name: /^Ghi khoản phải trả/ }).last(), 1500);
          await saved(h);
          await h.click(dialog(h).getByRole('button', { name: 'Đóng hồ sơ' }), 1500);
        } },
        { text: 'Khi trả tiền: bấm “Ghi đã trả” ở khoản nợ đó, rồi bấm “Ghi đã trả” trong hồ sơ.', run: async (h) => {
          await h.click(h.page.getByRole('button', { name: /^Ghi đã trả: Thuê xe chở bao bì/ }).first(), 2000);
          await h.click(dialog(h).getByRole('button', { name: 'Ghi đã trả', exact: true }).last(), 1200);
        } },
        { text: 'Nhập số tiền trả lần này (trả nhiều lần được) và cách trả.', run: async (h) => {
          await h.type(dialog(h).getByLabel('Số tiền thực tế (VND)'), '2000000');
          await h.select(dialog(h).getByLabel('Phương thức'), 'Tiền mặt');
        } },
        { text: 'Đánh dấu đã kiểm tra rồi bấm “Xác nhận”. Số còn nợ hệ thống tự tính.', run: async (h) => { await submitAction(h); } },
      ],
    },
  ],
};

/** A form save is shown only once the server answered: the confirmation box of the opened record. */
async function saved(h) { await h.page.getByText(/Đã lưu và ghi nhận/).first().waitFor({ timeout: 20000 }); }
/** Payment / settlement form: tick the check, press Xác nhận, and wait until the form has closed (the server took it). */
async function submitAction(h) {
  const d = dialog(h);
  await h.check(d.getByRole('checkbox', { name: /^Tôi đã kiểm tra/ }));
  const btn = d.getByRole('button', { name: /^Xác nhận ·/ });
  await h.click(btn, 1500);
  await btn.waitFor({ state: 'detached', timeout: 20000 });
}
function feedGroup(h, title) { return h.page.getByRole('region', { name: new RegExp(`^${title} \\(`) }); }
function feedRow(h, text) { return h.page.getByRole('listitem').filter({ hasText: text }); }
/** The feed pre-picks the party it recognises in the bank text; show that pick, or search and pick when there is none. */
async function pickParty(h, row, label, query, name) {
  const picked = row.getByRole('button', { name: `Bỏ chọn ${name}` });
  if (await picked.isVisible().catch(() => false)) { await h.point(row.getByText(name, { exact: true })); return; }
  await h.type(row.getByLabel(label), query);
  await h.click(row.getByRole('button', { name, exact: true }), 600);
}
function moneyBox(h) { return h.page.getByRole('region', { name: 'Tiền công ty đang ở tài khoản của Lê Kế Toán' }); }
function openingForm(h) { return h.page.locator('form.acct-opening'); }
function weekBox(h) { return moneyBox(h).locator('.acct-week').first(); }

// Video hướng dẫn cho IT: nối tài khoản ACB của kế toán vào SePay, để biến động ACB tự về Tracking.
// Quay: node scripts/video-guides/record.cjs --set=it-sepay   (API thử nghiệm phải chạy với BANK_LIVE_ENABLED=true, chỉ để hiện
// nút "Nối tự động (SePay)"; trong video không bấm nối thật, mã API là mã mẫu).
// Bước có "detail" là việc làm NGOÀI Tracking (SePay, Render, app ACB): video hiện một thẻ minh họa liệt kê chỗ bấm, theo tài liệu
// chính thức của SePay đọc ngày 09/11/2026 (nguồn ở "sources"). Bước không có "detail" là thao tác thật trên Tracking thử nghiệm.
// Chữ ở "text" và "detail" hiện trong video và trên trang Hướng dẫn kỹ thuật: viết đúng tên nút trên màn hình.
const { randomUUID } = require('node:crypto');

const vnToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const tab = (h, name) => h.page.getByRole('navigation', { name: 'Kế toán' }).locator('a,button').filter({ hasText: name }).first();
const keeperCard = (h) => h.page.getByRole('list', { name: 'Tài khoản ngân hàng của công ty' }).getByRole('listitem')
  .filter({ has: h.page.getByRole('heading', { name: 'ACB kế toán', exact: true }) });
const connectForm = (h) => h.page.getByRole('form', { name: 'Nối tự động tài khoản ACB kế toán' });
const SAMPLE = 'CHUYEN THU 1000 KIEM TRA NOI SEPAY';

/** Test data: "ACB kế toán" kept by the accountant, and one sample 1.000 đ line (as SePay would bring it). Safe to run twice. */
async function prepareData({ owner, accountant }) {
  const conns = await owner('GET', '/bank-integration/connections');
  if (!conns.liveEnabled) throw new Error('API thử nghiệm phải chạy với BANK_LIVE_ENABLED=true để hiện nút "Nối tự động (SePay)"');
  const list = async () => { const r = await owner('GET', '/accounting/accounts'); return r.data || r.accounts || r; };
  let acct = (await list()).find((a) => a.name === 'ACB kế toán');
  if (!acct) {
    await owner('POST', '/accounting/accounts', { id: randomUUID(), name: 'ACB kế toán', type: 'BANK', bankName: 'ACB', accountLast4: '4321', holderType: 'PERSONAL', holderNote: 'Lê Kế Toán đứng tên', bookTreatment: 'COMPANY' });
    acct = (await list()).find((a) => a.name === 'ACB kế toán');
  }
  if (!acct.keeperUserId) {
    const me = await accountant('GET', '/auth/me');
    const userId = me.id || (me.user && me.user.id) || (me.data && me.data.id);
    await owner('POST', `/accounting/accounts/${acct.id}/keeper`, { userId, version: acct.version });
  }
  const feed = await accountant('GET', '/accounting/bank/feed');
  if (!(feed.lines || []).some((l) => (l.description || '').includes(SAMPLE))) {
    await owner('POST', '/accounting/bank/import', { accountId: acct.id, rows: [{ reference: 'VG-SEPAY-1000', date: vnToday(), direction: 'IN', amount: '1000', description: SAMPLE }] });
  }
}

const SEPAY = 'Trên my.sepay.vn';
const RENDER = 'Trên Render (máy chủ API)';
const ACB = 'Ngoài Tracking';

module.exports = {
  out: 'apps/api-server/assets/it-guides/guides.json',
  // served by the API to the IT role only (GET /api/v1/it-guides/:id/video|poster), never from the web's public folder
  outDir: 'apps/api-server/assets/it-guides',
  fileUrl: (id, kind) => `/it-guides/${id}/${kind}`,
  comment: 'Tạo bởi scripts/video-guides/record.cjs --set=it-sepay từ scripts/video-guides/it-sepay.cjs. Sửa chữ ở it-sepay.cjs rồi quay lại, không sửa tay file này.',
  lessons: [
    {
      id: 'noi-acb-sepay', who: 'it', whoLabel: 'IT · hướng dẫn chủ và kế toán', as: 'superadmin', sections: [],
      title: 'Nối ACB của kế toán vào SePay',
      summary: 'Từ lúc tạo tài khoản SePay đến khi biến động ACB của kế toán tự về Tracking. IT chỉ hướng dẫn: chủ và kế toán tự làm, IT không giữ mật khẩu, OTP hay mã API.',
      result: 'Biến động ACB của kế toán tự về Tracking. Kế toán xác nhận từng khoản ở “Biến động ACB”; chủ xem “Đối chiếu tuần”.',
      start: '/accounting/accounts',
      before: prepareData,
      parts: [
        { id: 'sepay', title: 'Trên SePay', who: 'Chủ làm; kế toán đọc mã OTP' },
        { id: 'render', title: 'Trên Render', who: 'Chủ làm, một lần' },
        { id: 'tracking', title: 'Trên Tracking', who: 'SUPER_ADMIN làm' },
        { id: 'test', title: 'Thử và kiểm tra', who: 'Chủ và kế toán' },
        { id: 'leave', title: 'Khi kế toán nghỉ', who: 'Chủ làm' },
      ],
      notes: [
        'IT chỉ hướng dẫn. IT không đăng nhập SePay, Render hay ACB thay chủ và kế toán, và không nhận mật khẩu, mã OTP hay mã API qua Zalo, email hay chat.',
        'Phần SePay và Render trong video là hình minh họa theo tài liệu chính thức của SePay (đọc ngày 09/11/2026); màn hình thật có thể khác. Phần Tracking là thao tác thật trên bản thử, dữ liệu mẫu, mã API mẫu, và video dừng trước khi bấm nối.',
        'Nếu Render báo khóa BANK_SECRETS_KEY sai: chủ tự tạo khóa trên máy mình bằng lệnh node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))" rồi dán thẳng vào Render. Không gửi khóa này cho ai.',
        'Máy chủ Render gói Free ngủ khi không ai dùng. Lúc đó Tracking chưa hỏi SePay, nên biến động về chậm hơn khoảng 1 phút thường thấy.',
        'Chưa kiểm: bảng giá các gói SePay; SePay có bắt chủ tài khoản SePay trùng tên chủ tài khoản ACB không; ACB qua SePay có báo số dư sau từng giao dịch không (biết được ở khoản thử 1.000 đ).',
      ],
      sources: [
        { title: 'SePay: Hướng dẫn kết nối tài khoản ACB cá nhân vào SePay', href: 'https://docs.sepay.vn/ket-noi-acb.html', read: '09/11/2026' },
        { title: 'SePay: Hướng dẫn tạo API Token', href: 'https://docs.sepay.vn/tao-api-token.html', read: '09/11/2026' },
      ],
      steps: [
        { part: 'sepay', where: SEPAY, text: 'Chủ đăng ký tài khoản SePay bằng email của công ty, không dùng email riêng của kế toán.', detail: [
          'Mở my.sepay.vn, đăng ký tài khoản mới.',
          'Dùng email công ty mà chủ giữ mật khẩu.',
          'Vì sao: mã API nằm trong tài khoản SePay. Tài khoản đứng tên công ty thì kế toán nghỉ cũng không mất mã.',
        ] },
        { part: 'sepay', where: SEPAY, text: 'Nếu SePay đang bật Test Mode thì tắt đi trước khi làm tiếp.', detail: [
          'Test Mode là chế độ thử của SePay, giao dịch trong đó là giả.',
          'Mã API tạo lúc bật Test Mode chỉ dùng được cho bản thử. Tracking đọc giao dịch thật nên không dùng được mã đó.',
        ] },
        { part: 'sepay', where: SEPAY, text: 'Vào menu “Ngân hàng”, bấm “Kết nối thêm”, chọn ngân hàng ACB.', detail: [
          'Menu “Ngân hàng” › “Kết nối thêm” › chọn ACB.',
          'Loại tài khoản: chọn “Cá nhân” › “Tiếp theo”.',
          'ACB doanh nghiệp đi luồng khác và cần tên đăng nhập ACB ONE BIZ; công ty đang dùng ACB cá nhân của kế toán.',
        ] },
        { part: 'sepay', where: SEPAY, text: 'Chọn “Đã có tài khoản”, bấm “Kết nối ngay”, rồi nhập 3 thông tin của tài khoản ACB kế toán.', detail: [
          'Số tài khoản ACB cá nhân của kế toán.',
          'Tên chủ tài khoản, đúng như trên ACB.',
          'Số điện thoại kế toán đã đăng ký với ACB.',
          'Bấm “Tiếp tục”: SePay gửi yêu cầu liên kết sang ACB.',
        ] },
        { part: 'sepay', where: SEPAY, text: 'ACB gửi mã OTP về điện thoại của kế toán. Kế toán đọc mã, nhập vào và bấm “Liên kết API”.', detail: [
          'Không nhận được OTP: xem OTP SafeKey trong app ACB ONE, hoặc bấm “Gửi lại mã”.',
          'SePay không hỏi mật khẩu ngân hàng. Không ai được hỏi mật khẩu hay mã PIN của kế toán.',
          'Kế toán chỉ làm bước này một lần.',
        ] },
        { part: 'sepay', where: SEPAY, text: 'Tạo mã API: vào “Cấu hình Công ty” › “API Access”, bấm “+ Thêm API”.', detail: [
          'Tên: Tracking. Trạng thái: “Hoạt động”. Bấm “Thêm”.',
          'Mã hiện trong danh sách API Access.',
          'Mã này có toàn quyền trên tài khoản SePay, vì SePay chưa có mã chỉ đọc. Giữ như mật khẩu.',
          'Không gửi mã qua Zalo, email hay chat. Chủ tự dán thẳng vào Tracking ở bước sau.',
        ] },
        { part: 'render', where: RENDER, text: 'Bật kết nối thật trên máy chủ: thêm 2 biến trong “Environment” của dịch vụ tracking, rồi deploy lại. Chủ tự làm vì đây là khóa bí mật.', detail: [
          'BANK_LIVE_ENABLED = true',
          'BANK_SECRETS_KEY: bấm “Generate”. Tracking dùng khóa này để mã hóa mã API trước khi lưu.',
          '“Save Changes”, rồi “Manual Deploy” › “Deploy latest commit”. Chỉ làm một lần.',
          'Chưa có hai biến này thì Tracking ghi: “Máy chủ chưa bật kết nối thật — cần thêm BANK_LIVE_ENABLED trên Render.”',
        ] },
        { part: 'tracking', text: 'Đăng nhập Tracking bằng tài khoản SUPER_ADMIN, vào Kế toán › “Thiết lập”, bấm “Người giữ & nối tự động”.', run: async (h) => {
          await h.click(h.page.getByRole('navigation', { name: 'Mục Thiết lập' }).getByRole('link', { name: 'Người giữ & nối tự động' }), 1200);
          await keeperCard(h).waitFor();
        } },
        { part: 'tracking', text: 'Thẻ “ACB kế toán” phải có người giữ là kế toán. Chưa có thì bấm “Giao cho…” (xem video “Giao tài khoản cho kế toán giữ”).', run: async (h) => {
          await h.point(keeperCard(h).getByText('Người giữ:'));
        } },
        { part: 'tracking', text: 'Bấm “Nối tự động (SePay)”.', run: async (h) => {
          await h.click(keeperCard(h).getByRole('button', { name: 'Nối tự động (SePay)' }));
          await connectForm(h).waitFor();
        } },
        { part: 'tracking', text: 'Dán mã API vừa tạo trên SePay vào ô “Mã API của SePay”. Ô này che chữ; trong video là mã mẫu.', run: async (h) => {
          await h.type(connectForm(h).getByLabel('Mã API của SePay'), 'MA-MAU-KHONG-PHAI-MA-THAT');
        } },
        { part: 'tracking', text: 'Đánh dấu “Chủ tài khoản đã tự liên kết tài khoản trên SePay”. Ô “Ghi lại” tự điền; sửa cho đúng ai liên kết, ngày nào.', run: async (h) => {
          await h.check(connectForm(h).getByLabel('Chủ tài khoản đã tự liên kết tài khoản trên SePay'));
          await h.point(connectForm(h).getByLabel('Ghi lại (ai liên kết, ngày nào)'));
        } },
        { part: 'tracking', text: 'Bấm “Nối tự động”. Tracking hỏi SePay, tìm đúng tài khoản theo 4 số cuối rồi lưu mã đã mã hóa. Thành công thì thẻ hiện “Tự động”.', run: async (h) => {
          await h.point(connectForm(h).getByRole('button', { name: 'Nối tự động', exact: true }));
        } },
        { part: 'tracking', text: 'Video không bấm nối vì đang dùng mã mẫu. Sau khi nối, vào “Tiền công ty” › “Khai số dư đầu” (xem video “Khai số dư đầu”).', run: async (h) => {
          await h.click(connectForm(h).getByRole('button', { name: 'Thôi' }), 600);
          await h.click(tab(h, 'Tiền công ty'), 1500);
          await h.point(h.page.getByRole('button', { name: 'Khai số dư đầu' }));
        } },
        { part: 'test', where: ACB, text: 'Chuyển thử 1.000 đ vào tài khoản ACB của kế toán, từ bất kỳ tài khoản nào.', detail: [
          'Chuyển 1.000 đ vào số tài khoản ACB vừa liên kết.',
          'Trên my.sepay.vn, khoản này hiện ở danh sách giao dịch.',
          'Ghi lại khoản này có kèm số dư sau giao dịch không: biết được ACB qua SePay có báo số dư hay không.',
        ] },
        { part: 'test', text: 'Khoảng 1 phút sau, khoản đó hiện ở Kế toán › “Biến động ACB”. Thấy là đã nối xong. Trong video là dòng mẫu.', run: async (h) => {
          await h.click(tab(h, 'Biến động ACB'), 1800);
          await h.point(h.page.getByText(SAMPLE).first());
        } },
        { part: 'test', where: ACB, text: 'Sau 5 phút vẫn chưa thấy thì kiểm lần lượt các chỗ sau.', detail: [
          'Mở Tracking để đánh thức máy chủ Render (gói Free ngủ khi không ai dùng).',
          'Mã API được tạo lúc Test Mode đã tắt, và đang ở trạng thái “Hoạt động”.',
          'Tài khoản ACB trên SePay đang ở trạng thái đã liên kết.',
          '4 số cuối khai trên Tracking trùng với tài khoản ACB đã liên kết.',
          'Thẻ tài khoản ở “Người giữ & nối tự động” báo lỗi gì thì chụp màn hình gửi IT (không chụp mã API).',
        ] },
        { part: 'leave', where: 'Khi kế toán nghỉ việc', text: 'Kế toán nghỉ: chủ thu hồi quyền trên Tracking và gỡ ACB của người cũ khỏi SePay. Không phải xin lại mã từ người cũ.', detail: [
          'Tracking › “Thiết lập” › “Người giữ & nối tự động”: bấm “Thôi giao”, ghi lý do. Người cũ mất quyền ngay.',
          'Ở “Nâng cao” bên dưới: ngắt kết nối SePay của tài khoản đó. Tracking xóa mã API đã lưu.',
          'Trên SePay: gỡ ACB của người cũ, liên kết ACB của người mới (OTP của người mới), tạo mã API mới.',
          'Trước ngày nghỉ: người cũ chuyển trả tiền công ty còn trong tài khoản. Ngân hàng chỉ nhận lệnh của người đứng tên.',
        ] },
      ],
    },
  ],
};

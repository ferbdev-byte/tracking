/**
 * B116 app cho người mới: what each screen is for ("Màn này để …") and its "Xem cách làm" steps, plus the one-minute tour
 * pages by role. Plain words for older and new staff. A name in “ ” is a real button, tab or row on that screen
 * (app-nguoi-moi.test.cjs checks each one exists in the app's source).
 */
import { gonTabs, roleGroups, teamRoute } from '../navigation/roleGroups';
import { UI_GON } from '../navigation/uiGon';

export interface ScreenGuide { title: string; purpose: string; steps: string[] }

export const SCREEN_GUIDES = {
  Home: { title: 'Hôm nay', purpose: 'xem nhanh việc hôm nay và bắt đầu ca làm', steps: [
    'Trượt nút “Trượt để vào ca” để bắt đầu ca.',
    'Đang trong ca, bấm “Check-in ảnh” để chụp ảnh tại điểm làm việc.',
    'Việc cần làm ngay nằm trong thẻ Việc hôm nay, việc gấp ở trên cùng.',
  ] },
  Tracking: { title: 'Ca làm', purpose: 'vào ca, chụp ảnh tại điểm làm việc và kết thúc ca', steps: [
    'Trượt nút “Trượt để vào ca” khi bạn sẵn sàng.',
    'Đến điểm làm việc, bấm “Check-in ảnh” rồi bấm “Chụp ảnh”.',
    'Cần ra ngoài thì bấm “Tạm rời ca”, quay lại bấm “Tiếp tục làm việc”.',
    'Hết giờ làm thì bấm “Kết thúc ca”.',
  ] },
  Tasks: { title: 'Công việc', purpose: 'xem các việc được giao cho bạn', steps: [
    'Chạm vào một việc để xem chi tiết.',
    'Chạm “Chờ xử lý” hoặc “Hoàn thành” để lọc việc.',
    'Người giao việc: bấm “Giao việc” để giao việc mới, xem lại ở “Đã giao”.',
  ] },
  TaskDetail: { title: 'Chi tiết công việc', purpose: 'làm từng bước một việc được giao và báo đã xong', steps: [
    'Bấm “Bắt đầu làm” khi bắt tay vào việc.',
    'Tới mỗi điểm, bấm “Đánh dấu đã đến”. Cần đường đi thì bấm “Chỉ đường”.',
    'Làm xong bấm “Hoàn thành việc”, chụp ảnh nếu cần, rồi bấm “Báo xong”.',
  ] },
  AssignTask: { title: 'Giao việc mới', purpose: 'giao việc mới cho người trong đội', steps: [
    'Gõ việc cần làm, rồi chạm tên người nhận.',
    'Chọn hạn “Hôm nay”, “Ngày mai” hoặc “Không có hạn”.',
    'Cần đến nơi nào thì bấm “Chọn trên bản đồ”.',
    'Bấm “Giao việc” để gửi.',
  ] },
  MapPick: { title: 'Chọn điểm cần đến', purpose: 'chọn trên bản đồ nơi người làm cần đến', steps: [
    'Chạm lên bản đồ để đặt điểm.',
    'Gõ tên điểm, ví dụ tên cửa hàng.',
    'Bấm “Dùng điểm này” để quay lại giao việc.',
  ] },
  TeamMap: { title: 'Bản đồ đội', purpose: 'xem người trong đội đang ở đâu trên bản đồ', steps: [
    'Chạm vào tên một người trên bản đồ để xem chi tiết.',
    'Bấm nút làm mới ở góc trên để cập nhật ngay.',
  ] },
  Team: { title: 'Đội', purpose: 'xem ai đang làm và ai cần gọi trong đội', steps: [
    'Ai cần gọi thì bấm “Gọi” cạnh tên người đó.',
    'Bấm “Bản đồ đội” để xem mọi người trên bản đồ.',
    'Chạm một nhóm, rồi chạm tên người để xem chi tiết.',
    'Chọn “Danh bạ” để tìm số điện thoại.',
  ] },
  Staff: { title: 'Danh bạ nhân sự', purpose: 'tìm người trong công ty và gọi điện', steps: [
    'Gõ tên, mã nhân viên hoặc số điện thoại vào ô tìm.',
    'Bấm nút hình điện thoại cạnh tên để gọi.',
  ] },
  Leave: { title: 'Nghỉ phép', purpose: 'xin nghỉ phép và theo dõi đơn của bạn', steps: [
    'Bấm nút dấu cộng ở góc trên để tạo đơn.',
    'Chọn loại nghỉ, ngày nghỉ và ghi lý do, rồi bấm “Gửi đơn xin nghỉ”.',
    'Đổi ý thì bấm “Hủy đơn xin nghỉ” khi đơn còn chờ duyệt.',
    'Người duyệt: mở đơn chờ duyệt, bấm “Duyệt” hoặc “Từ chối”.',
  ] },
  Report: { title: 'Báo cáo ngày', purpose: 'gửi báo cáo công việc mỗi ngày', steps: [
    'Gõ việc đã làm và kết quả hôm nay vào ô.',
    'Bấm “Lưu báo cáo hôm nay”.',
    'Trong ngày vẫn sửa được: sửa chữ rồi bấm lưu lại.',
    'Người quản lý chọn “Của đội” để xem báo cáo của đội.',
  ] },
  MyTimesheet: { title: 'Ngày công của tôi', purpose: 'xem từng ngày đi làm, đi trễ và tăng ca của bạn', steps: [
    'Bấm mũi tên trái hoặc phải để đổi tháng.',
    'Chạm vào một ngày để xem giờ vào và giờ ra.',
  ] },
  CheckinHistory: { title: 'Lịch sử chấm công', purpose: 'xem lại ảnh chấm công và giờ vào ca từng ngày', steps: [
    'Kéo xuống để xem các ngày trước.',
    'Chạm một dòng để xem ảnh lớn và vị trí.',
  ] },
  Notifications: { title: 'Thông báo', purpose: 'đọc tin báo về lương, nghỉ phép và công việc', steps: [
    'Chạm một tin để mở đúng chỗ cần xem.',
    'Chọn “Chưa đọc” để chỉ xem tin mới.',
    'Bấm “Đọc hết” để đánh dấu đã đọc tất cả.',
  ] },
  Profile: { title: 'Tôi', purpose: 'xem thông tin của bạn, phiếu lương và cài đặt', steps: [
    'Bấm “Phiếu lương của tôi” để xem lương.',
    'Chữ nhỏ quá thì bấm “Cỡ chữ” và chọn chữ lớn hơn.',
    'Bấm “Xem lại hướng dẫn” để xem lại hướng dẫn 1 phút.',
    'Muốn thoát thì bấm “Đăng xuất khỏi thiết bị”.',
  ] },
  SalaryList: { title: 'Lương', purpose: 'xem phiếu lương, bảng công và tiền ứng của bạn', steps: [
    'Chọn “Phiếu lương”, “Bảng công” hoặc “Ứng lương” ở trên.',
    'Bấm hình con mắt để hiện số tiền.',
    'Bấm “Xem chi tiết phiếu” để xem đủ các khoản.',
  ] },
  SalaryDetail: { title: 'Phiếu lương', purpose: 'xem đủ các khoản trong phiếu lương một tháng', steps: [
    'Kéo xuống xem từng khoản cộng và trừ.',
    'Có tệp gốc thì bấm “Xem file PDF” hoặc “Xem file ảnh”.',
    'Báo liên kết hết hạn thì bấm “Lấy liên kết mới”.',
  ] },
  PayrollList: { title: 'Bảng công', purpose: 'xem bảng công từng tháng do kế toán gửi', steps: [
    'Chạm “Xem chi tiết” ở một tháng để mở bảng công.',
    'Kéo màn xuống để tải lại.',
  ] },
  PayrollDetail: { title: 'Bảng công tháng', purpose: 'xem ngày công, ngày nghỉ và tăng ca trong một tháng', steps: [
    'Kéo xuống xem số công, giờ làm và ngày nghỉ.',
    'Kéo màn xuống để tải lại số mới.',
  ] },
  Finance: { title: 'Kế toán', purpose: 'ghi thu chi, ứng lương và giữ hóa đơn', steps: [
    'Bấm “Ghi khoản” rồi chọn việc cần ghi.',
    'Xem tiền ra vào ngân hàng: bấm “Mở Biến động ACB”.',
    'Thêm hóa đơn: bấm “Chụp và gắn chứng từ”.',
    'Chưa rõ cách làm thì bấm “Xem video hướng dẫn”.',
  ] },
  QuickEntry: { title: 'Ghi khoản', purpose: 'ghi một khoản tiền chi ra hoặc thu vào', steps: [
    'Chọn “Khoản chi” hoặc “Khoản thu”, gõ số tiền và nội dung.',
    'Đã trả thì chọn “Tiền mặt” hoặc “Chuyển khoản”.',
    'Bấm “Chụp ảnh” để chụp hóa đơn.',
    'Bấm nút ghi ở cuối màn để lưu.',
  ] },
  EntryDetail: { title: 'Hồ sơ', purpose: 'xem một khoản đã ghi và thêm hóa đơn cho khoản đó', steps: [
    'Xem số tiền, ngày và tình trạng của khoản.',
    'Bấm “Chụp chứng từ” hoặc “Chọn ảnh” để thêm hóa đơn.',
  ] },
  AdvancePay: { title: 'Ứng lương', purpose: 'ghi tiền ứng lương cho nhân viên', steps: [
    'Tìm tên người cần ứng, gõ số tiền vào ô cạnh tên.',
    'Bấm nút “Xác nhận ứng lương” ở dưới.',
    'Chuyển tiền xong thì bấm “Đã chuyển khoản” ở danh sách dưới.',
  ] },
  CashMove: { title: 'Nộp, rút tiền mặt', purpose: 'ghi lần nộp hoặc rút tiền mặt ở ngân hàng', steps: [
    'Gõ đúng số tiền trên giấy nộp hoặc phiếu rút.',
    'Ngày khác hôm nay thì bấm “Đổi ngày”.',
    'Bấm “Ghi lần nộp” hoặc “Ghi lần rút” để lưu.',
  ] },
  BankFeed: { title: 'Biến động ACB', purpose: 'xác nhận tiền ra vào tài khoản ngân hàng ACB', steps: [
    'Xem từng khoản ở phần “Chờ xác nhận”.',
    'Chọn khoản này là gì, chọn người nếu cần.',
    'Bấm “Xác nhận” để ghi sổ.',
    'Có hóa đơn thì bấm “Chụp hóa đơn”.',
  ] },
  Documents: { title: 'Chụp chứng từ', purpose: 'chụp hóa đơn và gắn vào khoản đã ghi', steps: [
    'Bấm “Chụp ảnh” để chụp hóa đơn.',
    'Chạm chọn khoản cần gắn ở mục 2.',
    'Bấm “Gửi chứng từ”.',
    'Chưa biết gắn vào đâu thì bấm “Lưu chờ gắn sau”.',
  ] },
  ReceiptCapture: { title: 'Chụp hóa đơn', purpose: 'chụp hóa đơn. Máy tự đọc số tiền và tìm dòng ACB khớp', steps: [
    'Bấm “Chụp tờ 1”. Hóa đơn nhiều tờ thì chụp tiếp từng tờ.',
    'Chụp hết thì bấm “Xong, gửi”.',
    'Đúng khoản thì bấm “Đúng, lưu”, sai thì bấm “Không phải”.',
    'Không khớp khoản nào thì bấm “Để vào Chờ ghép”.',
  ] },
  SendDocument: { title: 'Gửi giấy tờ', purpose: 'gửi ảnh giấy tờ cho kế toán', steps: [
    'Bấm “Chụp giấy tờ”. Ảnh đã chụp sẵn thì bấm “Chọn ảnh”.',
    'Xem ảnh có rõ chữ không. Mờ thì bấm “Chụp lại”.',
    'Bấm “Gửi cho kế toán”.',
  ] },
  VideoGuide: { title: 'Video hướng dẫn', purpose: 'xem video chỉ cách làm việc kế toán', steps: [
    'Bấm vào khung video để xem.',
    'Chạm một bước bên dưới để tua video tới đó.',
    'Xem tiếp video khác ở cuối màn.',
  ] },
  CashFlow: { title: 'Dòng tiền', purpose: 'xem tiền vào ra trong ngày và phân loại từng dòng', steps: [
    'Bấm “Chưa phân loại” để xem các dòng chưa gắn loại.',
    'Chạm một dòng rồi chọn loại khoản.',
    'Bấm “Thu” hoặc “Chi” để chỉ xem tiền vào hoặc tiền ra.',
  ] },
  Write: { title: 'Ghi', purpose: 'ghi một khoản tiền hoặc gửi ảnh vào hộp giấy tờ', steps: [
    'Có giấy tờ thì bấm “Chụp giấy tờ”, chụp rồi gửi vào hộp giấy tờ.',
    'Khoản không có giấy thì bấm “Ghi nhanh 1 dòng”.',
  ] },
  ScanPaper: { title: 'Chụp giấy tờ', purpose: 'chụp giấy tờ để máy đọc và xếp vào hồ sơ', steps: [
    'Chụp rõ cả tờ giấy.',
    'Xem các ô máy đã điền. Ô vàng là máy chưa chắc, chạm để sửa.',
    'Đúng thì bấm “Đúng, lưu”. Mất mạng thì máy giữ giấy và tự gửi sau.',
  ] },
  ConfirmPapers: { title: 'Xác nhận giấy tờ', purpose: 'xem lại giấy tờ máy đã đọc rồi lưu', steps: [
    'Xem ảnh và các ô bên cạnh. Ô vàng là máy chưa chắc.',
    'Đúng thì bấm “Đúng, lưu”. Sai ô nào thì chạm ô đó để sửa.',
    'Nhiều tờ máy đọc chắc chắn thì bấm “Lưu luôn” một lần.',
  ] },
} satisfies Record<string, ScreenGuide>;
export type GuideKey = keyof typeof SCREEN_GUIDES;

export interface GuidePage { title: string; lines: string[] }
/** The one-minute tour: Hôm nay, Ca làm, the person's own tabs (merged when they hold several roles), where help is. */
export function guidePages(role?: string | null): GuidePage[] {
  const g = roleGroups(role);
  // Đề xuất B240f: the slimmed app draws no "Xem cách làm" (every role), so this tour is the only help left
  const help = { title: 'Cần giúp thì xem ở đâu', lines: UI_GON
    ? ['Vào Tôi, chọn “Cài đặt & tài khoản”, bấm “Xem lại hướng dẫn”.', 'Chữ nhỏ quá thì bấm “Cỡ chữ” ở cùng chỗ đó.']
    : ['Mỗi màn có nút “Xem cách làm”.', 'Chữ nhỏ quá thì vào Tôi, bấm “Cỡ chữ”.'] };
  // and staff and the accountant get other tabs, with the shift button on Hôm nay
  if (UI_GON && gonTabs(role)) return [
    { title: 'Mở app là vào Hôm nay', lines: ['Ca làm và việc cần làm ngay nằm ở đây.', 'Mỗi việc có một nút chính.'] },
    { title: 'Vào ca ngay trên Hôm nay', lines: ['Đến chỗ làm, giữ nút “Giữ để vào ca”.', 'Hết giờ làm thì giữ nút “Giữ để kết thúc ca”.'] },
    { title: 'Việc của bạn', lines: [
      ...(g.includes('accounting') ? ['Tab Dòng tiền: tiền vào ra, phân loại từng dòng.', 'Tab Ghi: chụp giấy tờ hoặc ghi nhanh 1 dòng.']
        : ['Tab Việc: việc được giao cho bạn.']),
      ...(g.includes('office') ? ['Giấy tờ: bấm “Chụp giấy tờ” trên Hôm nay, chụp rồi gửi cho kế toán.'] : []),
      'Tab Tôi: lương, xin nghỉ, ứng lương, thông báo.',
    ] },
    help,
  ];
  const own: string[] = [];
  if (g.includes('field')) own.push('Tab Công việc: việc được giao cho bạn.', 'Tab Lương: phiếu lương, bảng công, ứng lương.');
  if (g.includes('office')) own.push('Gửi giấy tờ: bấm “Gửi giấy tờ” trên Hôm nay, chụp rồi gửi cho kế toán.');
  if (g.includes('accounting')) own.push('Tab Kế toán: chụp hóa đơn, ghi khoản, xem tiền ra vào.');
  if (g.includes('boss')) own.push(teamRoute(role) === 'Team' ? 'Đội: bấm “Mở Đội” trên Hôm nay để xem ai đang làm.' : 'Tab Đội: ai đang làm, ai cần gọi.');
  if (!g.includes('field')) own.push(g.includes('boss') ? 'Tab Công việc: việc được giao và việc bạn giao.' : 'Tab Công việc: việc được giao cho bạn.');
  return [
    { title: 'Mở app là vào Hôm nay', lines: ['Việc cần làm ngay nằm ở đây.', 'Việc gấp nằm trên cùng.'] },
    { title: 'Chấm công ở Ca làm', lines: ['Đến chỗ làm, trượt nút “Trượt để vào ca”.', 'Hết giờ làm thì bấm “Kết thúc ca”.'] },
    { title: 'Việc của bạn', lines: own },
    help,
  ];
}

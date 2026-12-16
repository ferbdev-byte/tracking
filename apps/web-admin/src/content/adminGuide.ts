/**
 * Tài liệu Hướng dẫn Quản trị Hệ thống FieldPulse
 * Hướng dẫn thao tác; quyền và kết quả thực tế do server quyết định.
 * Không chứa thông tin kỹ thuật nhạy cảm (không URL server, không token, không endpoint, không DB credentials).
 */

export interface GuideSectionItem {
  id: string;
  title: string;
  summary: string;
  steps?: { title: string; desc: string }[];
  paragraphs?: string[];
  notes?: string[];
  warnings?: string[];
  tables?: {
    headers: string[];
    rows: string[][];
  };
}

export interface GuideChapter {
  id: string;
  title: string;
  iconName: string;
  badge?: string;
  sections: GuideSectionItem[];
}

export const ADMIN_GUIDE_DATA: GuideChapter[] = [
  {
    id: 'gioi-thieu',
    title: '1. Giới thiệu & Phân quyền',
    iconName: 'ShieldCheck',
    sections: [
      {
        id: 'tong-quan-he-thong',
        title: '1.1. Tổng quan hệ thống FieldPulse',
        summary: 'FieldPulse là nền tảng quản trị chấm công hiện trường và giám sát định vị thông minh dành cho doanh nghiệp có nhân sự làm việc tại công trình, chi nhánh hoặc ngoài thị trường.',
        paragraphs: [
          'Hệ thống kết hợp giữa ứng dụng di động dành cho nhân viên (chấm công qua GPS và ảnh chụp xác thực) và bảng điều khiển quản trị web dành cho Quản lý & Ban Giám đốc.',
          'Mọi dữ liệu chấm công, tọa độ di chuyển và ảnh hiện trường đều được đồng bộ hóa tức thời về trung tâm quản trị qua kết nối trực tiếp.'
        ]
      },
      {
        id: 'vai-tro-nguoi-dung',
        title: '1.2. Các vai trò & Phạm vi phân quyền',
        summary: 'Hệ thống thiết lập 5 vai trò người dùng chuẩn trong mô hình phân quyền RBAC:',
        tables: {
          headers: ['Vai trò', 'Mã vai trò', 'Nền tảng hoạt động & Quyền hạn nghiệp vụ'],
          rows: [
            ['Quản trị cấp cao', 'SUPER_ADMIN', 'Đăng nhập Web-Admin: Toàn quyền toàn hệ thống. Quản lý cơ cấu tổ chức, mọi tài khoản, xem toàn bộ phòng ban, tra cứu nhật ký và cấu hình hệ thống.'],
            ['Quản trị viên', 'ADMIN', 'Đăng nhập Web-Admin: Quản trị nghiệp vụ tổ chức. Duyệt đơn xin phép, xuất bảng công Excel, xem bản đồ toàn công ty, quản lý phòng ban và tài khoản được phân công.'],
            ['Kỹ thuật viên IT', 'IT', 'Đăng nhập Web-Admin: Độc quyền quản trị kỹ thuật. Quản lý phiên làm việc trực tiếp (/sessions), cưỡng chế thu hồi phiên đăng xuất tức thời, giám sát tài nguyên máy chủ (/system-health), xem toàn bộ nhật ký kiểm toán hệ thống (/audit-log).'],
            ['Quản lý đội nhóm', 'MANAGER', 'Chỉ dùng ở Backend / Mobile: Quan sát và quản trị trong phạm vi Phòng ban hoặc Đội nhóm được phân công phụ trách. Duyệt đơn nghỉ phép và xem báo cáo của nhân viên cấp dưới (bị từ chối khi đăng nhập Cổng Web-Admin).'],
            ['Nhân viên hiện trường', 'EMPLOYEE', 'Chỉ dùng trên Ứng dụng Di động: Sử dụng điện thoại để vào ca, chụp ảnh check-in tại điểm, nộp đơn xin phép và gửi báo cáo công việc. Chỉ xem thông tin của chính mình (bị từ chối khi đăng nhập Cổng Web-Admin).']
          ]
        },
        notes: [
          'Cổng quản trị Web-Admin chỉ cho phép 3 vai trò đăng nhập: SUPER_ADMIN, ADMIN và IT. Các tài khoản MANAGER và EMPLOYEE chỉ sử dụng ứng dụng di động hoặc định danh quản lý.',
          'Tài khoản Quản trị viên (ADMIN và SUPER_ADMIN) được hệ thống tự động loại trừ khỏi nhóm cần chấm công hàng ngày và không bị tính trong các cảnh báo đi trễ hay vắng mặt.'
        ]
      }
    ]
  },
  {
    id: 'tai-khoan-bao-mat',
    title: '2. Đăng nhập & Bảo mật',
    iconName: 'KeyRound',
    sections: [
      {
        id: 'dang-nhap-dang-xuat',
        title: '2.1. Đăng nhập và Đăng xuất',
        summary: 'Hướng dẫn truy cập và thoát phiên làm việc an toàn trên cổng quản trị web.',
        steps: [
          {
            title: 'Bước 1: Truy cập cổng quản trị',
            desc: 'Mở trình duyệt web (Google Chrome, Microsoft Edge) và truy cập đường dẫn trang quản trị.'
          },
          {
            title: 'Bước 2: Nhập thông tin tài khoản',
            desc: 'Điền Tên đăng nhập và Mật khẩu được cấp bởi quản trị viên tổ chức, sau đó nhấn "Đăng nhập". Hệ thống lưu trữ phiên làm việc an toàn tại trình duyệt.'
          },
          {
            title: 'Bước 3: Đăng xuất an toàn',
            desc: 'Khi kết thúc phiên làm việc, nhấn nút "Đăng xuất" ở cuối thanh menu bên trái để đóng phiên làm việc an toàn và trở về màn hình đăng nhập.'
          }
        ],
        warnings: [
          'Không chia sẻ tài khoản quản trị cho người khác. Nếu nghi ngờ lộ mật khẩu, hãy liên hệ IT hoặc quản trị viên cấp cao để thu hồi phiên và đổi mật khẩu ngay lập tức.'
        ]
      },
      {
        id: 'doi-mat-khau',
        title: '2.2. Đổi mật khẩu tài khoản & Quy định độ dài',
        summary: 'Người dùng có thể đổi mật khẩu định kỳ để bảo đảm an toàn dữ liệu:',
        steps: [
          {
            title: 'Bước 1: Tự đổi mật khẩu cá nhân',
            desc: 'Người dùng tự đổi mật khẩu qua chức năng đổi mật khẩu cá nhân. Mật khẩu mới bắt buộc phải có ít nhất 8 ký tự, phải khác mật khẩu hiện tại, và bị giới hạn tối đa 5 lần thử trong vòng 10 phút.'
          },
          {
            title: 'Bước 2: Quản trị viên đặt lại mật khẩu cho nhân viên',
            desc: 'Quản trị viên có thẩm quyền vào trang "Tài khoản", bấm biểu tượng chìa khóa để cấp mật khẩu mới cho nhân viên. Vai trò Quản trị cấp cao (SUPER_ADMIN) và Kỹ thuật viên IT có thể đặt lại mật khẩu cho bất kỳ tài khoản nào; các vai trò quản trị khác chỉ được phép đặt lại mật khẩu cho tài khoản do chính mình tạo ra.'
          }
        ],
        notes: [
          'Quy định bảo mật: Mật khẩu mới bắt buộc phải có độ dài tối thiểu 8 ký tự.',
          'Cơ chế giới hạn: Giới hạn 5 lần thử đổi mật khẩu trong 10 phút được lưu trữ tạm thời trong bộ nhớ (RAM) của máy chủ; bộ đếm này sẽ tự động được đặt lại (reset) khi tiến trình máy chủ khởi động lại.'
        ]
      }
    ]
  },
  {
    id: 'bang-dieu-khien',
    title: '3. Bảng điều khiển (Dashboard)',
    iconName: 'LayoutDashboard',
    sections: [
      {
        id: 'bon-o-kpi',
        title: '3.1. Ý nghĩa 4 ô số liệu & Ngưỡng thời gian kỹ thuật',
        summary: 'Bốn ô KPI đầu trang hiển thị tình hình làm việc của nhân sự theo thời gian thực:',
        tables: {
          headers: ['Ô số liệu', 'Ý nghĩa nghiệp vụ', 'Ngưỡng thời gian và điều kiện kích hoạt'],
          rows: [
            ['Vào ca (CHECKED_IN)', 'Tổng số nhân viên hiện đang có ca làm việc mở hôm nay.', 'Nhân viên đã bấm bắt đầu ca và chưa kết thúc ca.'],
            ['Trực tuyến (LIVE)', 'Nhân viên đang trong ca và thiết bị vừa gửi định vị GPS mới nhất.', 'GPS nhận được cách hiện tại trong vòng 300 giây (5 phút), bao gồm trạng thái Trực tuyến (trong vòng 60 giây) và Vừa cập nhật (từ 61 đến 300 giây).'],
            ['Trễ tín hiệu (STALE)', 'Nhân viên đang trong ca nhưng tín hiệu GPS bị chậm hoặc tạm thời gián đoạn.', 'Đang trong ca làm việc và rơi vào 1 trong 3 trường hợp:\n1. Chưa có mốc GPS: Đã vào ca nhưng thiết bị chưa gửi được tọa độ GPS nào.\n2. Nhịp tim mạng gần đây: GPS cách hiện tại quá 300 giây nhưng vẫn có tín hiệu nhịp tim mạng trong vòng 180 giây (3 phút) -> Hiển thị "Đợi GPS (có tín hiệu)".\n3. Trễ tín hiệu thông thường: Không có nhịp tim mạng gần đây và GPS cách hiện tại từ 301 đến 900 giây (5 đến 15 phút).'],
            ['Ngoại tuyến (OFFLINE)', 'Nhân viên chưa vào ca, đã kết thúc ca, hoặc mất tín hiệu hoàn toàn trong ca.', 'Bao gồm 2 trường hợp cụ thể:\n1. Ngoài ca làm việc: Chưa bắt đầu ca (hiển thị "Chưa vào ca") hoặc ca làm việc đã đóng (hiển thị "Đã kết thúc ca").\n2. Đang trong ca: Mất tín hiệu GPS quá 900 giây (15 phút) và không nhận được nhịp tim mạng trong vòng 180 giây gần nhất -> Hiển thị "Mất tín hiệu".']
          ]
        },
        notes: [
          'Bạn có thể bấm trực tiếp vào từng ô KPI để lọc danh sách nhân viên tương ứng trên bản đồ và thanh danh sách bên trái.'
        ]
      },
      {
        id: 'ban-do-va-marker',
        title: '3.2. Bản đồ vệ tinh & 4 màu trạng thái định vị chuẩn (60s/300s/900s & Nhịp tim)',
        summary: 'Bản đồ sử dụng lớp ảnh vệ tinh kết hợp dữ liệu đường phố giúp giám sát trực quan vị trí nhân sự:',
        tables: {
          headers: ['Màu sắc điểm', 'Mã màu', 'Trạng thái & Ngưỡng thời gian nhận diện'],
          rows: [
            ['Xanh lá (LIVE)', '#22c55e', 'Trực tuyến: Thiết bị gửi tọa độ GPS cách hiện tại trong vòng 60 giây.'],
            ['Xanh dương (RECENT)', '#3b82f6', 'Vừa cập nhật: Tọa độ GPS nhận được cách hiện tại từ 61 đến 300 giây (1–5 phút).'],
            ['Vàng cam (STALE)', '#eab308', 'Trễ tín hiệu / Đợi GPS (gồm 3 phân nhánh):\n- Chưa có mốc GPS: Đang trong ca nhưng chưa ghi nhận mốc GPS nào.\n- Đợi GPS (có tín hiệu): GPS quá 300 giây nhưng có tín hiệu nhịp tim mạng trong vòng 180 giây gần nhất.\n- Trễ tín hiệu: Không có tín hiệu mạng gần đây và GPS cách hiện tại từ 301 đến 900 giây (5–15 phút).'],
            ['Đỏ (OFFLINE)', '#ef4444', 'Ngoại tuyến / Mất tín hiệu (gồm 2 trường hợp):\n- Ngoài ca: Chưa vào ca ("Chưa vào ca") hoặc ca đã đóng ("Đã kết thúc ca").\n- Trong ca: Mất GPS quá 900 giây (> 15 phút) và không nhận được tín hiệu mạng trong 180 giây gần nhất -> "Mất tín hiệu".']
          ]
        },
        paragraphs: [
          'Khi bấm vào điểm của nhân viên, hệ thống sẽ mở bảng chi tiết hiển thị: thời gian gửi GPS gần nhất, độ chính xác (mét), số lượt check-in trong ngày, lịch sử ca và nút gọi điện thoại nhanh.'
        ]
      },
      {
        id: 'danh-sach-va-theo-diem',
        title: '3.3. Danh sách nhân sự & Chế độ "Theo điểm"',
        summary: 'Thanh bên trái hỗ trợ 2 chế độ hiển thị linh hoạt:',
        steps: [
          {
            title: 'Chế độ "Danh sách"',
            desc: 'Liệt kê toàn bộ nhân viên kèm trạng thái, phòng ban, thời gian hoạt động gần nhất. Nhóm "Cần chú ý" (trễ tín hiệu, check-in ngoài vùng) được tự động đưa lên đầu bảng danh sách.'
          },
          {
            title: 'Chế độ "Theo điểm"',
            desc: 'Tự động gom nhóm nhân viên theo từng công trình/vùng Geofence. Giúp quản lý biết ngay tại Điểm A, Điểm B hiện đang có bao nhiêu nhân viên có mặt.'
          }
        ]
      },
      {
        id: 'tro-ly-canh-bao',
        title: '3.4. Bảng cảnh báo Trợ lý thông minh (Đúng 7 loại cảnh báo)',
        summary: 'Khối Trợ lý tự động quét và phân tích dữ liệu mỗi 30 giây để phát hiện ngay 7 loại cảnh báo sau:',
        tables: {
          headers: ['Loại cảnh báo', 'Mã loại', 'Mức độ', 'Điều kiện kích hoạt nghiệp vụ'],
          rows: [
            ['Chưa vào ca sau 08:15', 'LATE_OR_ABSENT', 'MEDIUM', 'Sau 08:15 sáng (giờ VN), nhân viên chưa bắt đầu ca làm việc và không có đơn xin nghỉ phép đã được phê duyệt hôm nay.'],
            ['Mất tín hiệu > 15 phút', 'LOST_HEARTBEAT', 'HIGH', 'Đang trong ca làm việc nhưng thiết bị mất kết nối GPS và nhịp tim mạng quá 15 phút.'],
            ['Check-in ngoài vùng', 'GEOFENCE_VIOLATION', 'HIGH', 'Lượt check-in mới nhất của nhân viên có tọa độ nằm ngoài toàn bộ các vùng làm việc đã được cấu hình trong hệ thống.'],
            ['Quên kết thúc ca sau 17:30', 'FORGOT_END_SHIFT', 'HIGH', 'Đã quá 17:30 chiều mà ca làm việc thường (bắt đầu trước 17:30) vẫn chưa được bấm kết thúc.'],
            ['Đơn nghỉ phép chờ duyệt', 'PENDING_LEAVE', 'MEDIUM', 'Có đơn nghỉ phép của nhân viên đang ở trạng thái chờ duyệt. Bấm vào cảnh báo sẽ chuyển thẳng tới trang Duyệt đơn.'],
            ['Chưa nộp báo cáo ngày', 'MISSING_DAILY_REPORT', 'MEDIUM', 'Đã qua 17:30 chiều mà nhân viên đã vào ca hoặc đã kết thúc ca nhưng chưa gửi báo cáo ngày hôm nay.'],
            ['Đang tăng ca', 'OVERTIME', 'LOW', 'Nhân viên vẫn đang duy trì làm việc trong ca sau 17:30 chiều.']
          ]
        },
        notes: [
          'Tài khoản Quản trị viên (ADMIN và SUPER_ADMIN) được hệ thống loại trừ khỏi 7 cảnh báo chấm công này.'
        ]
      },
      {
        id: 'luu-luong-checkin',
        title: '3.5. Khối Hoạt động & Biểu đồ lưu lượng Check-in',
        summary: 'Cập nhật trực tiếp mọi biến động trong ngày:',
        paragraphs: [
          '• Hoạt động gần đây: Dòng sự kiện thời gian thực khi nhân viên Bắt đầu ca, Kết thúc ca hoặc Check-in. Hiển thị họ tên và mã nhân viên, kèm tên điểm công trình hoặc nhãn "Ngoài vùng" (màu vàng cam) nếu check-in ngoài ranh giới.',
          '• Biểu đồ Lưu lượng Check-in: Thống kê số lượt check-in theo từng khung giờ trong ngày theo giờ Việt Nam (06:00 đến 18:00). Khi chưa có lượt check-in nào, biểu đồ hiển thị trạng thái trống rõ ràng.'
        ]
      }
    ]
  },
  {
    id: 'geofence',
    title: '4. Vùng Geofence & Điểm Check-in',
    iconName: 'MapPin',
    sections: [
      {
        id: 'khai-niem-geofence',
        title: '4.1. Khái niệm Vùng Geofence',
        summary: 'Geofence là ranh giới địa lý ảo (hình đa giác hoặc hình tròn bán kính mét) được thiết lập quanh công trình, văn phòng hoặc dự án.',
        paragraphs: [
          'Mục đích của Geofence là xác thực xem nhân viên khi bấm check-in có thực sự đang có mặt tại địa điểm công tác hợp lệ hay không.',
          'Nếu nhân viên check-in ngoài phạm vi của mọi vùng Geofence đã đăng ký, hệ thống sẽ gắn nhãn "Ngoài vùng" và phát cảnh báo đến cấp quản lý.'
        ]
      },
      {
        id: 'thao-tac-geofence',
        title: '4.2. Cách tạo, sửa và xóa Geofence',
        summary: 'Các bước quản lý vùng địa lý trên hệ thống:',
        steps: [
          {
            title: 'Bước 1: Bật chế độ vẽ trên bản đồ',
            desc: 'Tại bản đồ chính, sử dụng công cụ vẽ vùng (hình đa giác hoặc vòng tròn) tại khu vực công trình.'
          },
          {
            title: 'Bước 2: Đặt tên và cấu hình thông số',
            desc: 'Đặt tên điểm rõ ràng (ví dụ: "Công trình Nhà máy A", "Văn phòng Chi nhánh 1") và xác nhận lưu vào hệ thống.'
          },
          {
            title: 'Bước 3: Chỉnh sửa hoặc xóa điểm',
            desc: 'Bấm vào ranh giới vùng trên bản đồ để thay đổi bán kính, kéo điểm mốc hoặc bấm "Xóa" khi công trình đã hoàn thành.'
          }
        ]
      }
    ]
  },
  {
    id: 'doi-soat-cham-cong',
    title: '5. Công & Lương · Kiểm tra công',
    iconName: 'Clock',
    sections: [
      {
        id: 'cach-doc-bang-doi-soat',
        title: '5.1. Chọn kỳ và kiểm tra công tháng',
        summary: 'Mở Công & Lương. Ba tab dùng chung kỳ tháng: Bảng công tháng, Cần kiểm tra, Lương & Phát hành.',
        steps: [
          {
            title: 'Bước 1: Chọn tháng',
            desc: 'Chọn Kỳ làm việc. Kỳ được giữ khi chuyển giữa ba tab. Tìm nhân viên theo tên, mã NV hoặc phòng ban.'
          },
          {
            title: 'Bước 2: Xem chi tiết ngày',
            desc: 'Trong Bảng công tháng, bấm một ô để xem ca, giờ làm, nghỉ phép và ghi chú. Mở Lộ trình & check-in để đối chiếu khi cần. Công hệ thống chưa phải công Excel đã duyệt.'
          },
          {
            title: 'Bước 3: Rà mục Cần kiểm tra',
            desc: 'Xem cờ đi trễ/quên kết thúc ca; mở từng ngày để kiểm tra bằng chứng. Tra cứu ca / số lần check-in từng ngày mở bảng chi tiết theo ngày. Không có GPS không đồng nghĩa nghỉ làm.'
          }
        ]
      },
      {
        id: 'trang-thai-doi-soat',
        title: '5.2. Các trạng thái trong bảng đối soát',
        summary: 'Hệ thống tự động phân loại từng dòng đối soát theo tiến độ ca làm việc:',
        tables: {
          headers: ['Trạng thái', 'Huy hiệu', 'Mô tả chi tiết nghiệp vụ'],
          rows: [
            ['Đang làm việc', 'Xanh lá', 'Nhân viên đã bấm bắt đầu ca và ca chưa kết thúc.'],
            ['Đã kết thúc', 'Xanh dương', 'Nhân viên đã hoàn thành ca làm việc (đã có cả giờ vào ca và giờ ra ca).'],
            ['Chỉ Check-in', 'Vàng', 'Nhân viên có gửi ảnh check-in nhưng chưa bấm nút "Bắt đầu ca" trên ứng dụng di động.'],
            ['Chưa bắt đầu', 'Xám', 'Nhân viên hoàn toàn không có hoạt động vào ca hay check-in nào trong ngày.']
          ]
        }
      }
    ]
  },
  {
    id: 'xuat-excel',
    title: '6. Công & Lương · Excel và phát hành',
    iconName: 'FileSpreadsheet',
    sections: [
      {
        id: 'quy-trinh-xuat-excel',
        title: '6.1. Quy trình xuất bảng công',
        summary: 'Xuất dữ liệu công hệ thống để đối chiếu; nhập Excel đã kiểm tra và lập phiếu trong Lương & Phát hành. Hai nguồn dữ liệu cần được phân biệt.',
        steps: [
          {
            title: 'Bước 1: Xuất công hệ thống',
            desc: 'Tại Bảng công tháng, chọn đúng tháng rồi bấm Xuất công hệ thống toàn kỳ. File xuất gồm toàn kỳ, không chỉ các dòng đang tìm kiếm.'
          },
          {
            title: 'Bước 2: Nhập Excel đã đối chiếu',
            desc: 'Mở Lương & Phát hành, chọn hoặc tạo kỳ nháp theo quyền được cấp. Nhập file Excel; kiểm tra tháng/năm, mã NV và các dòng không khớp trước khi áp dụng. Một ngày chuẩn là 8 giờ; công chuẩn tháng là 28.'
          },
          {
            title: 'Bước 3: Kiểm tra và phát hành riêng từng loại',
            desc: 'Kiểm tra hồ sơ lương, khoản tăng ca/thưởng/khấu trừ do kế toán nhập duyệt và thực lãnh từng người. Phát hành bảng công và phiếu lương là hai thao tác riêng. Phát hành không chuyển tiền ngân hàng. Bấm Hướng dẫn tại từng tab để xem các bước có hình ảnh.'
          }
        ]
      },
      {
        id: 'y-nghia-hai-sheet',
        title: '6.2. Cấu trúc 2 Sheet trong tệp Excel',
        summary: 'Tệp Excel được phân chia rõ ràng thành 2 bảng tính riêng biệt:',
        paragraphs: [
          '• Sheet 1 - Tổng Hợp Công Tháng: Tổng hợp theo từng nhân viên gồm: Họ tên, Mã nhân viên, Phòng ban, Số ngày đi làm thực tế, Tổng giờ làm việc tiêu chuẩn, Tổng giờ tăng ca (OT), Số lần đi trễ, Số ngày nghỉ phép (P), Số ngày vắng không phép, Số ngày quên kết thúc ca.',
          '• Sheet 2 - Chi Tiết Từng Ngày: Liệt kê chi tiết từng ngày công của từng nhân viên: Ngày làm, Giờ vào ca, Giờ kết thúc ca, Giờ làm việc tiêu chuẩn (tính theo công thức ca sáng + ca chiều), Giờ tăng ca phát sinh sau 17:30, Tên điểm check-in (hoặc "Ngoài điểm"), Loại nghỉ phép, và Ghi chú bất thường.'
        ]
      },
      {
        id: 'cong-thuc-tinh-cong',
        title: '6.3. Công thức tính giờ làm chuẩn trong hệ thống',
        summary: 'Toàn bộ công thức tính công được thiết lập theo quy chuẩn hành chính:',
        tables: {
          headers: ['Khoản mục', 'Quy tắc và công thức tính'],
          rows: [
            ['Ca sáng (Morning)', 'Từ 08:00 đến 11:30: Tính tối đa 3.5 giờ làm việc.'],
            ['Nghỉ trưa', 'Từ 11:30 đến 13:00: Khoảng nghỉ 1.5 giờ giữa ca được tự động loại trừ, không tính vào giờ làm việc.'],
            ['Ca chiều (Afternoon)', 'Từ 13:00 đến 17:30: Tính tối đa 4.5 giờ làm việc.'],
            ['Tổng giờ làm chuẩn', 'Tổng giờ làm ca sáng và ca chiều, chuẩn tối đa 8.0 giờ/ngày cho ca hành chính thường.'],
            ['Ngưỡng tính đi trễ', 'Bắt đầu ca sau 08:15 sáng (giờ VN) tính là 01 lần đi trễ. Ca bắt đầu từ 17:30 trở đi (ca tăng ca riêng) được miễn tính trễ.'],
            ['Giờ tăng ca (OT)', 'Thời gian làm việc phát sinh sau mốc 17:30 chiều được tính là giờ tăng ca.'],
            ['Quên kết thúc ca', 'Nếu ca chưa có giờ kết thúc vào cuối ngày, giờ làm việc được ước tính chốt tối đa ở mốc 17:30.'],
            ['Vắng không phép', 'Ngày thường (thứ Hai đến thứ Bảy) không có hoạt động vào ca hay check-in và không có đơn nghỉ phép được duyệt.'],
            ['Nghỉ phép (P)', 'Ngày có đơn xin nghỉ phép hợp lệ được phê duyệt.'],
            ['Ngày nghỉ lễ', 'Quy định công ty: Danh sách ngày lễ chưa tự động loại trừ; kế toán đối soát theo lịch nghỉ lễ thực tế khi chốt bảng lương.']
          ]
        }
      }
    ]
  },
  {
    id: 'quy-tac-gio-lam',
    title: '7. Quy tắc giờ làm việc & Cron tự động',
    iconName: 'CalendarClock',
    sections: [
      {
        id: 'lich-trinh-ca-lam',
        title: '7.1. Lịch trình ca làm việc tiêu chuẩn',
        summary: 'Hệ thống vận hành theo quy chuẩn giờ Việt Nam (Asia/Ho_Chi_Minh - GMT+7):',
        paragraphs: [
          '• 08:00: Mốc bắt đầu tính giờ ca sáng.',
          '• 08:15: Mốc ngưỡng tính trễ. Vào ca sau 08:15 sẽ bị ghi nhận trễ và kích hoạt cảnh báo Trợ lý.',
          '• 11:30 - 13:00: Giờ nghỉ trưa. Ứng dụng di động hiển thị thông báo "Nghỉ trưa 11:30 - 13:00: GPS và chấm công tạm nghỉ".',
          '• 17:30: Mốc kết thúc ca hành chính. Sau 17:30, làm việc tiếp được tính vào giờ tăng ca (Overtime).',
          '• 17:30 Tự động kết thúc ca: Máy chủ chạy tiến trình tự động mỗi ngày lúc 17:30 để rà soát và tự động kết thúc tất cả các ca hành chính còn đang mở mà nhân viên quên bấm kết thúc.'
        ]
      }
    ]
  },
  {
    id: 'xin-phep',
    title: '8. Quản lý Đơn xin phép (/leaves)',
    iconName: 'CalendarCheck',
    sections: [
      {
        id: 'luong-duyet-don',
        title: '8.1. Quy trình xét duyệt đơn',
        summary: 'Nhân viên nộp đơn từ ứng dụng di động, cấp quản trị viên xử lý trên trang Quản lý đơn (/leaves):',
        steps: [
          {
            title: 'Bước 1: Tiếp nhận đơn mới',
            desc: 'Khi có đơn mới, menu "Xin phép" trên thanh bên hiển thị huy hiệu số lượng màu đỏ. Cảnh báo đơn chờ duyệt cũng xuất hiện trên khối Trợ lý Dashboard.'
          },
          {
            title: 'Bước 2: Xem chi tiết lý do và thời gian',
            desc: 'Kiểm tra người nộp, loại phép (Nghỉ ốm, Phép năm, Nghỉ không lương, Khác), khoảng ngày xin nghỉ và lý do nhân viên trình bày.'
          },
          {
            title: 'Bước 3: Duyệt đơn',
            desc: 'Bấm nút "Duyệt". Đơn chuyển trạng thái đã duyệt, nhân viên được miễn trừ cảnh báo vắng mặt trên Dashboard trong các ngày đã duyệt.'
          },
          {
            title: 'Bước 4: Từ chối đơn',
            desc: 'Bấm nút "Từ chối". Hệ thống mở hộp thoại bắt buộc nhập lý do từ chối để phản hồi minh bạch lại cho nhân viên.'
          },
          {
            title: 'Bước 5: Thao tác hàng loạt',
            desc: 'Quản trị viên có thể chọn nhiều đơn cùng lúc qua ô tích chọn đầu bảng và nhấn "Duyệt đã chọn" hoặc "Từ chối đã chọn" để xử lý nhanh.'
          }
        ]
      }
    ]
  },
  {
    id: 'bao-cao-ngay',
    title: '9. Báo cáo công việc hàng ngày (/reports)',
    iconName: 'FileText',
    sections: [
      {
        id: 'xem-bao-cao-ngay',
        title: '9.1. Quản lý báo cáo cuối ngày',
        summary: 'Theo dõi báo cáo tiến độ công việc được nhân viên gửi về từ ứng dụng di động (/reports):',
        paragraphs: [
          '• Cấu trúc dữ liệu báo cáo: Báo cáo ngày bao gồm: Người nộp, Ngày báo cáo (định dạng theo giờ Việt Nam), Thời gian gửi/cập nhật và Nội dung văn bản chi tiết.',
          '• Cơ chế một báo cáo/ngày: Mỗi nhân viên chỉ có tối đa 1 báo cáo trong ngày; nếu nộp lại, nội dung mới sẽ cập nhật ghi đè lên báo cáo cũ của ngày đó.',
          '• Định dạng nội dung: Phân hệ Báo cáo ngày hiện tại quản lý nội dung dạng văn bản tiến độ công việc.',
          '• Tìm kiếm & Bộ lọc trên web: Trang Báo cáo hỗ trợ lọc danh sách theo Ngày (mặc định hôm nay) và tìm kiếm nhanh theo Tên nhân viên hoặc Mã nhân viên.'
        ]
      }
    ]
  },
  {
    id: 'to-chuc-phong-ban',
    title: '10. Cơ cấu Tổ chức & Phòng ban (/organization)',
    iconName: 'Building2',
    sections: [
      {
        id: 'co-cau-to-chuc',
        title: '10.1. Quản lý Cơ cấu tổ chức',
        summary: 'Trang "Tổ chức" (/organization) cho phép thiết lập mô hình doanh nghiệp:',
        paragraphs: [
          '• Đổi tên công ty/tổ chức hiển thị trên toàn hệ thống.',
          '• Quản lý Phòng ban: Tạo mới phòng ban, đổi tên hoặc xóa phòng ban.',
          '• Quản lý Đội nhóm: Tạo các tổ/đội trực thuộc từng phòng ban cụ thể.',
          '• Người phụ trách: Gán phạm vi quản lý phòng ban hoặc đội nhóm. Việc gán người phụ trách không tự cấp role hệ thống; chỉ SUPER_ADMIN được cấp role tại mục Tài khoản.'
        ]
      }
    ]
  },
  {
    id: 'tai-khoan-nhan-su',
    title: '11. Quản lý Tài khoản (/accounts)',
    iconName: 'Users',
    sections: [
      {
        id: 'quan-ly-tai-khoan',
        title: '11.1. Quản lý Tài khoản nhân sự',
        summary: 'Trang "Tài khoản" (/accounts) hỗ trợ toàn bộ vòng đời tài khoản người dùng:',
        steps: [
          {
            title: 'Tạo tài khoản mới',
            desc: 'Điền tên đăng nhập, mật khẩu, họ tên, mã nhân viên, số điện thoại, email, chức vụ, phòng ban và đội nhóm.'
          },
          {
            title: 'Khóa / Kích hoạt tài khoản',
            desc: 'Tạm khóa quyền truy cập khi nhân sự nghỉ việc hoặc đình chỉ công tác mà vẫn giữ nguyên lịch sử chấm công.'
          },
          {
            title: 'Đặt lại mật khẩu',
            desc: 'Quản trị viên có thẩm quyền có thể đặt lại mật khẩu mới cho nhân viên. Vai trò Quản trị cấp cao (SUPER_ADMIN) và Kỹ thuật viên IT có quyền đặt lại mật khẩu cho mọi tài khoản; người quản lý khác chỉ được đặt lại mật khẩu cho tài khoản do chính mình tạo ra.'
          }
        ]
      }
    ]
  },
  {
    id: 'thu-vien-anh',
    title: '12. Thư viện ảnh hiện trường (/gallery)',
    iconName: 'ImageIcon',
    sections: [
      {
        id: 'tra-cuu-anh-hien-truong',
        title: '12.1. Thư viện ảnh check-in thực tế',
        summary: 'Menu "Thư viện ảnh" (/gallery) lưu trữ toàn bộ hình ảnh check-in thực tế của nhân viên:',
        paragraphs: [
          '• Xem danh sách ảnh chụp hiện trường theo bộ lọc ngày, nhân viên hoặc công trình.',
          '• Bấm vào ảnh để phóng to, kiểm tra vị trí tọa độ GPS và mốc thời gian chụp ảnh chính xác.'
        ]
      }
    ]
  },
  {
    id: 'it-operations',
    title: '13. Chuyên mục Kỹ thuật IT (IT Exclusive)',
    iconName: 'ShieldAlert',
    badge: 'IT & SUPER_ADMIN',
    sections: [
      {
        id: 'quan-ly-phien-sessions',
        title: '13.1. Quản lý phiên đăng nhập & Buộc đăng xuất (/sessions)',
        summary: 'Trang Quản lý phiên (/sessions) dành riêng cho vai trò Kỹ thuật IT, cho phép giám sát kết nối thời gian thực và thực thi quyền thu hồi phiên tức thời:',
        steps: [
          {
            title: 'Bước 1: Giám sát kết nối thời gian thực',
            desc: 'Mỗi tài khoản hiển thị rõ tình trạng kết nối (Trực tuyến kèm số kết nối đang mở, hoặc Ngoại tuyến), ca làm việc (thời gian vào ca, mốc tín hiệu gần nhất) và vị trí tọa độ GPS mới nhất.'
          },
          {
            title: 'Bước 2: Tìm kiếm và lọc phiên',
            desc: 'Sử dụng thanh công cụ để tìm kiếm theo tên, tên tài khoản, mã nhân viên, phòng ban hoặc bấm lọc theo Trực tuyến / Đang trong ca.'
          },
          {
            title: 'Bước 3: Buộc đăng xuất (Thu hồi phiên làm việc)',
            desc: 'Khi cần chấm dứt quyền truy cập khẩn cấp (thiết bị thất lạc, nghi ngờ lộ tài khoản), bấm nút "Buộc đăng xuất" bên cạnh tài khoản.'
          },
          {
            title: 'Bước 4: Nhập lý do và xác nhận thu hồi',
            desc: 'Hộp thoại xác nhận yêu cầu nhập lý do thu hồi (tùy chọn, tối đa 200 ký tự). Nhấn "Xác nhận thu hồi" để gửi yêu cầu xử lý.'
          }
        ],
        tables: {
          headers: ['Hậu quả kỹ thuật khi thu hồi phiên', 'Cơ chế hoạt động của hệ thống'],
          rows: [
            ['Vô hiệu hóa phiên làm việc', 'Cập nhật mốc thời gian thu hồi phiên của tài khoản. Mọi phiên đăng nhập phát hành trước thời điểm này đều bị từ chối truy cập ngay lập tức.'],
            ['Ngắt kết nối tức thời', 'Hệ thống tự động ngắt toàn bộ kết nối trực tiếp đang hoạt động của người dùng tương ứng.'],
            ['Đưa về màn hình đăng nhập', 'Ứng dụng di động hoặc cổng web của đối tượng sẽ nhận thông báo phiên bị thu hồi và quay trở lại màn hình đăng nhập.'],
            ['Ghi nhận Nhật ký kiểm toán', 'Thao tác thu hồi kèm lý do và địa chỉ IP người thực hiện được tự động lưu vào Nhật ký kiểm toán với hành động Thu hồi phiên làm việc.']
          ]
        },
        warnings: [
          'Quy tắc an toàn hệ thống: Quản trị viên IT KHÔNG THỂ tự buộc đăng xuất chính mình (hiển thị nhãn "Chính mình") và KHÔNG ĐƯỢC PHÉP tác động lên tài khoản của thành viên IT khác (hiển thị nhãn "Tài khoản IT").'
        ]
      },
      {
        id: 'nhat-ky-kiem-toan-audit',
        title: '13.2. Nhật ký kiểm toán 3 cấp độ (/audit-log)',
        summary: 'Trang Nhật ký (/audit-log) lưu trữ mọi thao tác nhạy cảm của người dùng theo mô hình phân quyền 3 tầng nghiêm ngặt:',
        tables: {
          headers: ['Cấp độ người dùng', 'Phạm vi quan sát nhật ký trong hệ thống'],
          rows: [
            ['Kỹ thuật viên IT', 'Toàn quyền quan sát 100% nhật ký hệ thống: Xem mọi hành động nghiệp vụ, quản lý tài khoản, thu hồi phiên làm việc và thao tác cấu hình máy chủ.'],
            ['Quản trị cấp cao (SUPER_ADMIN)', 'Quan sát nhật ký nghiệp vụ và quản lý tài khoản thông thường. Tự động ẩn các thao tác nội bộ IT và thao tác thu hồi phiên kỹ thuật.'],
            ['Quản trị viên (ADMIN)', 'Chỉ được phép xem các thao tác nghiệp vụ hàng ngày (duyệt đơn, chấm công, xuất báo cáo).' ]
          ]
        },
        steps: [
          {
            title: 'Bước 1: Tra cứu và lọc nhật ký',
            desc: 'Lọc theo khoảng ngày, người thực hiện, hoặc danh mục hành động: Xác thực (đăng nhập/đổi mật khẩu), Phiên làm việc (thu hồi phiên), Đơn từ (duyệt/từ chối đơn), Tài khoản (tạo/khóa tài khoản), Tổ chức (phòng ban/đội ngũ), Hệ thống (cấu hình).'
          },
          {
            title: 'Bước 2: Mở xem chi tiết',
            desc: 'Bấm nút "Chi tiết" ở cuối dòng để mở ngăn kéo chi tiết. Hiển thị địa chỉ IP, trình duyệt truy cập, mốc thời gian chính xác tới từng giây và khối so sánh dữ liệu trước/sau thao tác.'
          }
        ]
      },
      {
        id: 'giam-sat-ha-tang-health',
        title: '13.3. Giám sát Sức khỏe Hạ tầng (/system-health)',
        summary: 'Trang Sức khỏe hệ thống (/system-health) cung cấp thông số đo lường thời gian thực hạ tầng máy chủ dành riêng cho IT:',
        tables: {
          headers: ['Chỉ số hạ tầng', 'Ý nghĩa và phương thức đo đạc thực tế'],
          rows: [
            ['Tải vi xử lý (CPU Load)', 'Đo lường trung bình tải vi xử lý trong 1 phút, 5 phút, 15 phút và tổng số nhân vi xử lý của máy chủ.'],
            ['Bộ nhớ RAM hệ thống', 'Đo đạc dung lượng bộ nhớ RAM mà tiến trình máy chủ đang sử dụng và phần trăm bộ nhớ RAM toàn hệ thống.'],
            ['Độ trễ Cơ sở dữ liệu', 'Thực hiện truy vấn kiểm tra định kỳ để đo thời gian phản hồi của cơ sở dữ liệu (tính bằng mili-giây) và trạng thái kết nối.'],
            ['Thời gian hoạt động & Phiên bản', 'Thời gian máy chủ duy trì hoạt động liên tục, mã định danh bản cập nhật, phiên bản nền tảng và hệ điều hành.'],
            ['Biểu đồ diễn biến thời gian thực', 'Biểu đồ trực quan vẽ đường dao động tải CPU, RAM và độ trễ cơ sở dữ liệu được làm mới tự động theo chu kỳ 30 giây (có nút bật/tắt tự động làm mới).']
          ]
        }
      }
    ]
  },
  {
    id: 'cai-dat-he-thong',
    title: '14. Cài đặt hệ thống & Trạng thái tính năng',
    iconName: 'Sliders',
    sections: [
      {
        id: 'kiem-toan-cai-dat',
        title: '14.1. Hiện trạng các mục trong hộp thoại Cài đặt',
        summary: 'Chi tiết hiện trạng hoạt động thực tế của từng tính năng trong hộp thoại Cài đặt:',
        tables: {
          headers: ['Mục cài đặt (Tab)', 'Hiện trạng hoạt động', 'Mô tả tác động nghiệp vụ'],
          rows: [
            ['Tên Công Ty (Cơ bản)', 'Lưu cấu hình hệ thống', 'Lưu trữ tên công ty hiển thị trong phần mềm, không tác động đến logic chấm công hay máy chủ.'],
            ['Múi giờ hệ thống (Cơ bản)', 'Cố định (Chỉ đọc)', 'Cố định múi giờ Asia/Ho_Chi_Minh (GMT+7), không cho phép chỉnh sửa vì các quy tắc chấm công được gắn chặt theo giờ Việt Nam.'],
            ['Bật cảnh báo Geofence Real-time (Bản đồ)', 'Lưu cấu hình hệ thống', 'Lưu tùy chọn bật/tắt thông báo khi nhân viên ra ngoài vùng công trình.'],
            ['Provider Bản đồ (Bản đồ)', 'Cố định', 'Mặc định hiển thị bản đồ kết hợp ảnh vệ tinh, chưa có tùy chọn chuyển đổi nhà cung cấp bản đồ khác.'],
            ['Thông báo đẩy di động (Thông báo)', 'Hoạt động', 'Gửi thông báo đẩy trực tiếp đến thiết bị di động của nhân viên khi có thông báo mới.'],
            ['Email Báo Cáo Tuần (Thông báo)', 'Sắp ra mắt', 'Tính năng đang trong quá trình phát triển (hiển thị nhãn Sắp ra mắt).'],
            ['Mã hai lớp (menu tài khoản)', 'Đang dùng', 'Mỗi người tự bật bằng ứng dụng xác thực, nhận 8 mã khôi phục. Quản trị cao nhất và Kế toán đã bật thì không tắt được; chưa bật thì được nhắc khi đăng nhập.'],
            ['Đăng xuất tất cả (Bảo mật)', 'Sắp ra mắt trong modal', 'Nút bấm trong hộp thoại cài đặt hiển thị nhãn sắp ra mắt; tính năng thu hồi theo từng phiên cụ thể đã hoạt động chính thức tại trang Quản lý phiên (/sessions).'],
            ['Giám sát Máy chủ (Máy chủ)', 'Hoạt động', 'Hiển thị dữ liệu đo lường trực tiếp: Tải CPU, RAM, độ trễ cơ sở dữ liệu, thời gian hoạt động và lịch sử tiến trình tự động checkout lúc 17:30. Tự động thăm dò mỗi 10 giây khi mở tab Máy chủ. Yêu cầu quyền quản lý hệ thống.']
          ]
        }
      }
    ]
  },
  {
    id: 'app-di-dong',
    title: '15. Hướng dẫn Ứng dụng di động (Cho nhân viên)',
    iconName: 'Smartphone',
    sections: [
      {
        id: 'cac-nut-thao-tac-mobile',
        title: '15.1. Các nút và thao tác trên ứng dụng di động',
        summary: 'Chi tiết các nút bấm và quy trình thao tác trên màn hình Hiện trường của nhân viên:',
        steps: [
          {
            title: 'Nút "BẮT ĐẦU CA LÀM" (Khi chưa vào ca)',
            desc: 'Hiển thị khi nhân viên chưa có ca làm việc hôm nay. Bấm vào sẽ kiểm tra quyền định vị GPS, ghi nhận sự kiện bắt đầu ca và đồng bộ về máy chủ.'
          },
          {
            title: 'Nút "Check In" (Khi đang trong ca)',
            desc: 'Hiển thị nút Check In khi đang trong ca. Cho phép bấm trong khung giờ làm việc tiêu chuẩn (08:00 - 11:30 và 13:00 - 17:30). Bấm vào để mở camera chụp ảnh hiện trường.'
          },
          {
            title: 'Nút "Tăng Ca" (Khi đang trong ca)',
            desc: 'Hiển thị nút Tăng Ca cho phép nhân viên chụp ảnh check-in xác nhận làm ca tăng ca ngoài giờ.'
          },
          {
            title: 'Nút "Kết Thúc Ca" (Khi đang trong ca)',
            desc: 'Bấm để chốt ca làm việc trong ngày. Lưu ý: Nếu đã qua 17:30, nút sẽ thông báo ca đã kết thúc và khóa lại do hệ thống đã tự động kết thúc ca.'
          },
          {
            title: 'Nút "Đồng bộ thủ công"',
            desc: 'Biểu tượng xoay tròn tại góc thông tin định vị cho phép nhân viên chủ động đẩy dữ liệu ngoại tuyến còn lưu trên điện thoại lên máy chủ khi có mạng.'
          }
        ]
      },
      {
        id: 'che-do-offline',
        title: '15.2. Chế độ hoạt động khi mất kết nối mạng',
        summary: 'Ứng dụng di động được trang bị cơ chế tự bảo vệ dữ liệu khi làm việc ở vùng sóng yếu:',
        paragraphs: [
          '• Khi mất kết nối Internet, ảnh chụp và tọa độ GPS check-in sẽ được lưu trữ an toàn trong hàng đợi ngoại tuyến trên điện thoại.',
          '• Ngay khi điện thoại có kết nối mạng trở lại, tiến trình đồng bộ tự động sẽ đẩy các lượt check-in đang chờ lên máy chủ mà không làm gián đoạn công việc của nhân viên.'
        ]
      }
    ]
  },
  {
    id: 'su-co-va-faq',
    title: '16. Xử lý sự cố & Thuật ngữ',
    iconName: 'HelpCircle',
    sections: [
      {
        id: 'faq-list',
        title: '16.1. Các tình huống thường gặp & Cách xử lý',
        summary: 'Cẩm nang khắc phục sự cố nhanh dành cho quản trị viên:',
        tables: {
          headers: ['Tình huống / Hiện tượng', 'Nguyên nhân thực tế', 'Cách xử lý khuyến nghị'],
          rows: [
            [
              'Hệ thống phản hồi chậm ở lần truy cập đầu tiên sau thời gian dài không sử dụng',
              'Máy chủ tự động đưa dịch vụ vào trạng thái tạm nghỉ khi không phát sinh lưu lượng nhằm tiết kiệm tài nguyên.',
              'Chờ máy chủ kích hoạt lại tiến trình xử lý. Các thao tác ngay sau đó sẽ phản hồi nhanh chóng bình thường.'
            ],
            [
              'Nhân viên bị cảnh báo "Mất tín hiệu"',
              'Điện thoại tắt GPS, hết pin, bật chế độ tiết kiệm pin ngắt ứng dụng ngầm, hoặc đang trong vùng mất sóng quá 15 phút.',
              'Nhắc nhở nhân viên mở lại ứng dụng, kiểm tra kết nối mạng và tắt tính năng tiết kiệm pin ngắt ứng dụng chạy ngầm.'
            ],
            [
              'Check-in hiện nhãn "Ngoài vùng"',
              'Tọa độ thực tế lúc chụp ảnh nằm ngoài bán kính hoặc đa giác Geofence đã đăng ký cho điểm đó.',
              'Kiểm tra lại xem nhân viên có đứng đúng công trình không, hoặc mở màn hình Geofence để nới rộng bán kính vùng nếu công trình rộng lớn.'
            ],
            [
              'Nhân viên quên bấm "Kết thúc ca"',
              'Hết giờ làm việc nhân viên về thẳng mà không mở app bấm kết thúc.',
              'Hệ thống tự động chốt giờ kết thúc ca lúc 17:30. Quản lý có thể xem giờ check-in cuối cùng trên bảng Đối soát để xác minh.'
            ],
            [
              'Không thấy mục Quản lý Tài khoản, Tổ chức hoặc Phiên',
              'Tài khoản đang đăng nhập không có vai trò phù hợp (MANAGER, EMPLOYEE không thấy Tài khoản/Tổ chức; chỉ IT mới thấy Phiên đăng nhập).',
              'Đăng nhập bằng tài khoản có vai trò ADMIN, SUPER_ADMIN hoặc IT tương ứng.'
            ],
            [
              'Ảnh check-in không tải lên được',
              'Đường truyền mạng tại hiện trường chập chờn hoặc hết dung lượng 4G.',
              'Ảnh sẽ được lưu trong hàng đợi ngoại tuyến của điện thoại. Nhân viên chỉ cần giữ nguyên ứng dụng và di chuyển đến nơi có sóng tốt hơn để tự động đồng bộ.'
            ]
          ]
        }
      },
      {
        id: 'danh-sach-thuat-ngu',
        title: '16.2. Giải thích các thuật ngữ chuyên môn',
        summary: 'Định nghĩa ngắn gọn các khái niệm thường gặp:',
        tables: {
          headers: ['Thuật ngữ', 'Ý nghĩa nghiệp vụ trong hệ thống'],
          rows: [
            ['Geofence', 'Hàng rào địa lý ảo (đa giác hoặc hình tròn) xác định ranh giới điểm làm việc cho phép nhân viên check-in.'],
            ['Check-in', 'Hành động chụp ảnh kèm tọa độ thực tế tại hiện trường để chứng minh sự có mặt.'],
            ['Vào ca (Start Shift)', 'Hành động kích hoạt ca làm việc trong ngày trên ứng dụng di động.'],
            ['Kết thúc ca (End Shift)', 'Hành động chốt lại thời gian làm việc để tính tổng giờ công.'],
            ['Trực tuyến (LIVE)', 'Thiết bị gửi tọa độ GPS cách hiện tại trong vòng 60 giây.'],
            ['Vừa cập nhật (RECENT)', 'Thiết bị gửi tọa độ GPS cách hiện tại từ 61 đến 300 giây (1-5 phút).'],
            ['Trễ tín hiệu (STALE)', 'Thiết bị không cập nhật tọa độ mới trong khoảng từ 301 đến 900 giây (5-15 phút), hoặc có tín hiệu mạng trong 180 giây gần nhất nhưng chưa có GPS.'],
            ['Mất tín hiệu (OFFLINE)', 'Thiết bị mất tín hiệu trên 900 giây (15 phút) khi đang trong ca hoặc chưa vào ca / đã kết thúc ca.'],
            ['Tăng ca (OT)', 'Thời gian làm việc tăng ca phát sinh sau khung giờ 17:30 chiều.'],
            ['Tự động chốt ca (Auto-checkout)', 'Quy trình máy chủ chạy tự động lúc 17:30 để kết thúc ca cho những người quên chốt ca.'],
            ['Thu hồi phiên (Revoke)', 'Hành động cưỡng chế chấm dứt phiên làm việc và ngắt kết nối của tài khoản ngay lập tức (dành riêng cho Kỹ thuật viên IT).'],
            ['RBAC', 'Mô hình phân quyền dựa trên vai trò gồm: SUPER_ADMIN, ADMIN, IT, MANAGER, EMPLOYEE.']
          ]
        }
      }
    ]
  }
];

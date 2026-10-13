/**
 * Tài liệu Hướng dẫn Quản trị Hệ thống FieldPulse
 * Nội dung phản ánh chính xác 100% logic mã nguồn thực tế của hệ thống.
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
          'Mọi dữ liệu chấm công, tọa độ di chuyển và ảnh hiện trường đều được đồng bộ hóa tức thời về trung tâm quản trị qua Socket và API.'
        ]
      },
      {
        id: 'vai-tro-nguoi-dung',
        title: '1.2. Các vai trò & Phạm vi phân quyền',
        summary: 'Hệ thống thiết lập 5 vai trò người dùng chuẩn trong cơ sở dữ liệu RBAC (Role-Based Access Control):',
        tables: {
          headers: ['Vai trò', 'Mã vai trò', 'Quyền hạn & Phạm vi quan sát trong mã nguồn'],
          rows: [
            ['Quản trị cấp cao', 'SUPER_ADMIN', 'Toàn quyền toàn hệ thống. Quản lý cơ cấu tổ chức, mọi tài khoản, xem toàn bộ phòng ban, tra cứu nhật ký và cấu hình hệ thống (authorization.ts:48, admin.ts:830).'],
            ['Quản trị viên', 'ADMIN', 'Quản trị nghiệp vụ tổ chức: Duyệt đơn xin phép, xuất bảng công Excel, xem bản đồ toàn công ty, quản lý phòng ban và tài khoản do mình quản lý (admin.ts:41, leave.ts:79).'],
            ['Kỹ thuật viên IT', 'IT', 'Độc quyền quản trị kỹ thuật: Quản lý phiên làm việc trực tiếp (/sessions), cưỡng chế thu hồi token đăng xuất tức thời, giám sát tài nguyên máy chủ (/system-health), xem toàn bộ nhật ký kiểm toán tầng cao nhất (/audit-log).'],
            ['Quản lý đội nhóm', 'MANAGER', 'Quan sát và quản trị trong phạm vi Phòng ban hoặc Đội nhóm được phân công phụ trách. Duyệt đơn nghỉ phép và xem báo cáo của nhân viên cấp dưới (leave.ts:79, managers.ts).'],
            ['Nhân viên hiện trường', 'EMPLOYEE', 'Sử dụng ứng dụng di động để vào ca, chụp ảnh check-in tại điểm, nộp đơn xin phép và gửi báo cáo công việc. Chỉ xem thông tin của chính mình (leave.ts:79, AppNavigator.tsx:112).']
          ]
        },
        notes: [
          'Tài khoản Quản trị viên (ADMIN và SUPER_ADMIN) được hệ thống tự động loại trừ khỏi nhóm cần chấm công hàng ngày và không bị tính trong các cảnh báo đi trễ hay vắng mặt (AlertAssistant.tsx:161-163, trackingStatusUtils.ts:23-35).'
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
            desc: 'Điền Tên đăng nhập và Mật khẩu được cấp bởi quản trị viên tổ chức, sau đó nhấn "Đăng nhập". Hệ thống lưu trữ JWT an toàn tại client (auth.ts:2-19).'
          },
          {
            title: 'Bước 3: Đăng xuất an toàn',
            desc: 'Khi kết thúc phiên làm việc, nhấn nút "Đăng xuất" ở cuối thanh menu bên trái để xóa token phiên và phát sự kiện auth-logout trở về màn hình đăng nhập (AppShell.tsx:26-31, auth.ts:21-26).'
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
            desc: 'Người dùng tự đổi mật khẩu qua chức năng đổi mật khẩu cá nhân. Mật khẩu mới bắt buộc phải có ÍT NHẤT 8 KÝ TỰ, phải khác mật khẩu hiện tại, và bị giới hạn tối đa 5 lần thử trong 10 phút (auth.ts:233-247).'
          },
          {
            title: 'Bước 2: Quản trị viên đặt lại mật khẩu cho nhân viên',
            desc: 'Quản trị viên có quyền "users.manage" vào trang "Tài khoản", bấm biểu tượng chìa khóa để cấp mật khẩu mới cho nhân viên. Người không phải SUPER_ADMIN chỉ được phép đặt lại mật khẩu cho tài khoản do chính mình tạo ra (admin.ts:905-935).'
          }
        ],
        notes: [
          'Hệ thống yêu cầu độ dài mật khẩu mới tối thiểu là 8 ký tự theo đúng mã nguồn kiểm tra tại auth.ts:233.'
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
        title: '3.1. Ý nghĩa 4 ô số liệu & Ngưỡng thời gian kỹ thuật chính xác',
        summary: 'Bốn ô KPI đầu trang hiển thị tình hình làm việc của nhân sự theo thời gian thực (trackingStatusUtils.ts:117-175):',
        tables: {
          headers: ['Ô số liệu', 'Ý nghĩa nghiệp vụ', 'Ngưỡng thời gian kỹ thuật chính xác trong mã nguồn (trackingStatusUtils.ts:60-175)'],
          rows: [
            ['Vào ca (CHECKED_IN)', 'Tổng số nhân viên hiện đang có ca làm việc mở hôm nay.', 'Trạng thái ca shift.status === "WORKING" (dòng 63-64, 190).'],
            ['Trực tuyến (LIVE)', 'Nhân viên đang trong ca và thiết bị vừa gửi định vị GPS mới nhất.', 'GPS nhận được cách hiện tại <= 300 giây (5 phút), gồm <= 60s [LIVE - "Trực tuyến"] và 61s-300s [RECENT - "Vừa cập nhật"] (dòng 117-139).'],
            ['Trễ tín hiệu (STALE)', 'Nhân viên đang trong ca nhưng tín hiệu GPS bị chậm hoặc tạm thời gián đoạn.', 'Đang trong ca (isWorking) và rơi vào 1 trong 3 nhánh STALE (dòng 103-163):\n1. [NOT_TRACKING] Chưa có mốc GPS: secondsSinceGps == null && !gpsTimeMs -> Nhãn "Chưa có tín hiệu GPS" (dòng 103-113).\n2. [GPS_STALE_HEARTBEAT_RECENT] Nhịp tim mạng gần đây: GPS > 300s nhưng heartbeat <= 180s (3 phút) -> Nhãn "Đợi GPS (có tín hiệu)", kích hoạt ngay lập tức mà hoàn toàn không phụ thuộc mốc 900s (dòng 141-151).\n3. [STALE] Trễ tín hiệu thường: Không có heartbeat gần đây và GPS cách hiện tại từ 301s đến 900s (dòng 153-163).'],
            ['Ngoại tuyến (OFFLINE)', 'Nhân viên chưa vào ca, đã kết thúc ca, hoặc mất tín hiệu hoàn toàn trong ca.', 'Gồm 2 trường hợp cụ thể (dòng 90-100, 166-174):\n1. Ngoài ca (!isWorking): Chưa bắt đầu ca (shiftStatus !== "WORKING" && shiftStatus !== "ENDED" -> Nhãn "Chưa vào ca") hoặc đã kết thúc ca (shiftStatus === "ENDED" -> Nhãn "Đã kết thúc ca") (dòng 90-100).\n2. Trong ca (isWorking): Quá 900 giây (15 phút) không có GPS VÀ không có heartbeat trong 180s -> Nhãn "Mất tín hiệu", category OFFLINE (dòng 166-174).']
          ]
        },
        notes: [
          'Bạn có thể bấm trực tiếp vào từng ô KPI để lọc danh sách nhân viên tương ứng trên bản đồ và thanh danh sách bên trái (page.tsx:216).'
        ]
      },
      {
        id: 'ban-do-va-marker',
        title: '3.2. Bản đồ vệ tinh & 4 màu trạng thái định vị chuẩn (60s/300s/900s & Nhịp tim)',
        summary: 'Bản đồ sử dụng lớp ảnh vệ tinh ArcGIS World Imagery kết hợp OpenStreetMap giúp giám sát trực quan nhân sự (trackingStatusUtils.ts:60-175):',
        tables: {
          headers: ['Màu sắc điểm', 'Mã màu', 'Trạng thái & Ngưỡng kích hoạt trong trackingStatusUtils.ts'],
          rows: [
            ['Xanh lá (LIVE)', '#22c55e', 'Trực tuyến: Thiết bị gửi tọa độ GPS cách hiện tại <= 60 giây (dòng 117-127).'],
            ['Xanh dương (RECENT)', '#3b82f6', 'Vừa cập nhật: Tọa độ GPS nhận được cách hiện tại từ 61 đến 300 giây (1–5 phút) (dòng 129-139).'],
            ['Vàng cam (STALE)', '#eab308', 'Trễ tín hiệu / Đợi GPS (gồm 3 phân nhánh):\n- NOT_TRACKING: Đang trong ca nhưng chưa có mốc GPS nào (dòng 103-113).\n- GPS_STALE_HEARTBEAT_RECENT: GPS > 300s nhưng có nhịp tim heartbeat <= 180s -> "Đợi GPS (có tín hiệu)", không phụ thuộc 900s (dòng 141-151).\n- STALE: Không có heartbeat gần đây và GPS cách từ 301 đến 900 giây (dòng 153-163).'],
            ['Đỏ (OFFLINE)', '#ef4444', 'Ngoại tuyến / Mất tín hiệu (gồm 2 trường hợp):\n- Ngoài ca: Chưa vào ca ("Chưa vào ca") hoặc ca đã đóng ("Đã kết thúc ca") (dòng 90-100).\n- Trong ca: Mất GPS quá 900s (> 15 phút) VÀ không có heartbeat trong 180s gần nhất -> "Mất tín hiệu" (dòng 166-174).']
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
            desc: 'Liệt kê toàn bộ nhân viên kèm trạng thái, phòng ban, thời gian hoạt động gần nhất. Nhóm "Cần chú ý" (trễ tín hiệu, check-in ngoài vùng) được tự động đưa lên đầu (isEmployeeNeedsAttention trong trackingStatusUtils.ts:182).'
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
        summary: 'Khối Trợ lý (AlertAssistant.tsx:160-315) tự động quét và phân tích dữ liệu mỗi 30 giây để phát hiện ngay 7 loại cảnh báo sau:',
        tables: {
          headers: ['Loại cảnh báo', 'Mã loại', 'Mức độ', 'Điều kiện kích hoạt trong mã nguồn (AlertAssistant.tsx)'],
          rows: [
            ['Chưa vào ca sau 08:15', 'LATE_OR_ABSENT', 'MEDIUM', 'Sau 08:15 sáng (giờ VN), nhân viên chưa bắt đầu ca (shift.status === "NOT_STARTED") và không có đơn xin nghỉ phép đã được duyệt hôm nay (dòng 191-203).'],
            ['Mất tín hiệu > 15 phút', 'LOST_HEARTBEAT', 'HIGH', 'Đang trong ca làm việc nhưng thiết bị mất kết nối GPS/heartbeat quá 15 phút (HEARTBEAT_STALE_MINUTES = 15, dòng 206-226).'],
            ['Check-in ngoài vùng', 'GEOFENCE_VIOLATION', 'HIGH', 'Lượt check-in mới nhất của nhân viên có tọa độ nằm ngoài toàn bộ các vùng geofence đã được cấu hình trong hệ thống (dòng 230-249).'],
            ['Quên kết thúc ca sau 17:30', 'FORGOT_END_SHIFT', 'HIGH', 'Đã quá 17:30 chiều mà ca thường (bắt đầu trước 17:30) vẫn chưa được bấm kết thúc (dòng 251-269).'],
            ['Đơn nghỉ phép chờ duyệt', 'PENDING_LEAVE', 'MEDIUM', 'Có đơn nghỉ phép của nhân viên đang ở trạng thái PENDING chờ quản lý phê duyệt. Bấm vào chuyển thẳng tới trang /leaves (dòng 305-316).'],
            ['Chưa nộp báo cáo ngày', 'MISSING_DAILY_REPORT', 'MEDIUM', 'Đã qua 17:30 chiều mà nhân viên đã vào ca hoặc đã kết thúc ca nhưng chưa nộp báo cáo ngày hôm nay (dòng 271-286).'],
            ['Đang tăng ca', 'OVERTIME', 'LOW', 'Nhân viên vẫn đang làm việc (isWorking) sau 17:30 chiều (dòng 288-301).']
          ]
        },
        notes: [
          'Tài khoản Quản trị viên (ADMIN và SUPER_ADMIN) được mã nguồn loại trừ tuyệt đối khỏi 7 cảnh báo chấm công này (AlertAssistant.tsx:161: if (isAdminRole(emp.role, emp.roleName)) continue;).'
        ]
      },
      {
        id: 'luu-luong-checkin',
        title: '3.5. Khối Hoạt động & Biểu đồ lưu lượng Check-in',
        summary: 'Cập nhật trực tiếp mọi biến động trong ngày:',
        paragraphs: [
          '• Hoạt động gần đây: Dòng sự kiện thời gian thực khi nhân viên Bắt đầu ca, Kết thúc ca hoặc Check-in. Hiển thị tên thật và mã nhân viên, kèm tên điểm công trình hoặc dòng chữ "Ngoài vùng" (màu vàng cam) nếu check-in ngoài ranh giới.',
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
        summary: 'Geofence là ranh giới địa lý ảo (hình đa giác hoặc hình tròn bán kính mét) được thiết lập quanh công trình, văn phòng hoặc dự án (schema.prisma: Geofence).',
        paragraphs: [
          'Mục đích của Geofence là xác thực xem nhân viên khi bấm check-in có thực sự đang có mặt tại địa điểm công tác hợp lệ hay không.',
          'Nếu nhân viên check-in ngoài phạm vi của mọi vùng Geofence đã đăng ký, hệ thống sẽ gắn nhãn "Ngoài vùng" và phát cảnh báo GEOFENCE_VIOLATION đến cấp quản lý (AlertAssistant.tsx:230-249).'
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
    title: '5. Đối soát & Chấm công',
    iconName: 'Clock',
    sections: [
      {
        id: 'cach-doc-bang-doi-soat',
        title: '5.1. Cách đọc bảng đối soát hàng ngày',
        summary: 'Trang Đối soát cung cấp dữ liệu chấm công chi tiết theo từng ngày cụ thể (reconciliation/page.tsx):',
        steps: [
          {
            title: 'Bước 1: Chọn ngày cần kiểm tra',
            desc: 'Dùng bộ chọn lịch hoặc các nút tiến/lùi ngày để chọn ngày cần kiểm tra dữ liệu.'
          },
          {
            title: 'Bước 2: Quan sát 4 chỉ số tổng quan',
            desc: 'Tổng số nhân viên, Số người đã hoạt động trong ngày, Số người chưa hoạt động, và Tổng số lượt ảnh check-in đã gửi.'
          },
          {
            title: 'Bước 3: Tra cứu bảng chi tiết',
            desc: 'Bảng hiển thị Giờ bắt đầu ca, Giờ kết thúc ca, Tổng số check-in, Giờ check-in đầu tiên và cuối cùng của từng người.'
          }
        ]
      },
      {
        id: 'trang-thai-doi-soat',
        title: '5.2. Các trạng thái trong bảng đối soát',
        summary: 'Hệ thống tự động phân loại từng dòng đối soát (reconciliation/page.tsx:22-27):',
        tables: {
          headers: ['Trạng thái', 'Huy hiệu', 'Mô tả chi tiết trong code'],
          rows: [
            ['Đang làm việc', 'badge-live (Xanh lá)', 'Nhân viên đã bấm bắt đầu ca (shiftStart !== null) và ca chưa kết thúc (shiftEnd === null).'],
            ['Đã kết thúc', 'badge-recent (Xanh dương)', 'Nhân viên đã hoàn thành ca làm việc (đã có cả shiftStart và shiftEnd).'],
            ['Chỉ Check-in', 'badge-stale (Vàng)', 'Nhân viên có gửi ảnh check-in (checkinCount > 0) nhưng chưa bấm nút "Bắt đầu ca" trên app.'],
            ['Chưa bắt đầu', 'badge-nogps (Xám)', 'Nhân viên hoàn toàn không có hoạt động vào ca hay check-in nào trong ngày.']
          ]
        }
      }
    ]
  },
  {
    id: 'xuat-excel',
    title: '6. Xuất bảng công Excel',
    iconName: 'FileSpreadsheet',
    sections: [
      {
        id: 'quy-trinh-xuat-excel',
        title: '6.1. Quy trình xuất bảng công',
        summary: 'Hệ thống cho phép xuất file Excel định dạng .xlsx hoàn chỉnh phục vụ tính lương (TimesheetExportModal.tsx, admin.ts:1098):',
        steps: [
          {
            title: 'Bước 1: Mở hộp thoại xuất bảng công',
            desc: 'Tại trang Đối soát, bấm nút "Xuất bảng công Excel" ở góc phải màn hình.'
          },
          {
            title: 'Bước 2: Chọn khoảng thời gian & bộ lọc',
            desc: 'Chọn chế độ theo Tháng hoặc Khoảng ngày tùy chỉnh (tối đa 31 ngày, admin.ts:1119). Có thể lọc theo Phòng ban hoặc Nhân viên cụ thể.'
          },
          {
            title: 'Bước 3: Tải file về máy',
            desc: 'Bấm "Tải file Excel". Hệ thống sẽ tạo và tải tệp Bang_Cham_Cong_...xlsx về máy tính của bạn.'
          }
        ]
      },
      {
        id: 'y-nghia-hai-sheet',
        title: '6.2. Cấu trúc 2 Sheet trong tệp Excel',
        summary: 'Tệp Excel được phân chia chuyên nghiệp thành 2 bảng tính riêng biệt (timesheetExporter.ts):',
        paragraphs: [
          '• Sheet 1 - Tổng Hợp Công Tháng: Tổng hợp theo từng nhân viên gồm: Họ tên, Mã nhân viên, Phòng ban, Số ngày đi làm thực tế, Tổng giờ làm việc tiêu chuẩn, Tổng giờ tăng ca (OT), Số lần đi trễ, Số ngày nghỉ phép (P), Số ngày vắng không phép, Số ngày quên kết thúc ca.',
          '• Sheet 2 - Chi Tiết Từng Ngày: Liệt kê chi tiết từng ngày công của từng nhân viên: Ngày làm, Giờ vào ca, Giờ kết thúc ca, Giờ làm việc tiêu chuẩn (tính theo công thức ca sáng + ca chiều), Giờ tăng ca phát sinh sau 17:30, Tên điểm check-in (hoặc "Ngoài điểm"), Loại nghỉ phép, và Ghi chú bất thường.'
        ]
      },
      {
        id: 'cong-thuc-tinh-cong',
        title: '6.3. Công thức tính giờ làm chuẩn trong mã nguồn',
        summary: 'Toàn bộ công thức được lập trình chính xác tại controller getTimesheetRange (admin.ts:1434-1485):',
        tables: {
          headers: ['Khoản mục', 'Công thức tính chính xác trong code (admin.ts:1452-1485)'],
          rows: [
            ['Ca sáng (Morning)', 'Từ 08:00 (480m) đến 11:30 (690m): morningMin = max(0, min(endMin, 690) - max(startMin, 480)). Tối đa 3.5 giờ.'],
            ['Nghỉ trưa', 'Từ 11:30 đến 13:00: Khoảng nghỉ 1.5 giờ giữa ca được tự động loại trừ, không tính vào giờ làm việc.'],
            ['Ca chiều (Afternoon)', 'Từ 13:00 (780m) đến 17:30 (1050m): afternoonMin = max(0, min(endMin, 1050) - max(startMin, 780)). Tối đa 4.5 giờ.'],
            ['Tổng giờ làm chuẩn', 'dayWorkHours = (morningMin + afternoonMin) / 60. Chuẩn tối đa 8.0 giờ/ngày cho ca hành chính thường.'],
            ['Ngưỡng tính đi trễ', 'startMin > 495 phút (sau 08:15 sáng giờ VN) tính là 01 lần đi trễ. Ca bắt đầu từ 17:30 trở đi (ca tăng ca) được miễn tính trễ.'],
            ['Giờ tăng ca (OT)', 'Nếu ca bắt đầu sau 17:30: dayOvertimeHours = (endMin - startMin) / 60. Nếu ca thường kéo dài qua 17:30: dayOvertimeHours = (endMin - 1050) / 60.'],
            ['Quên kết thúc ca', 'Nếu ca chưa có shiftEnd vào cuối ngày, giờ làm việc được ước tính chốt tối đa ở mốc 17:30 (Math.min(1050, ...)).'],
            ['Vắng không phép', 'Ngày thường (khác Chủ nhật) <= hôm nay, không có dữ liệu vào ca hay check-in và không có đơn phép APPROVED.'],
            ['Nghỉ phép (P)', 'Ngày có đơn xin nghỉ phép được duyệt (status === "APPROVED") bao phủ ngày đó (admin.ts:1366-1371).'],
            ['Ngày nghỉ lễ', 'Lưu ý: Hiện tại danh sách ngày lễ chưa được tự động loại trừ do hệ thống chưa có bảng cấu hình ngày lễ riêng. Kế toán cần kiểm tra lại ngày lễ khi chốt bảng lương.']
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
          '• 08:15: Mốc ngưỡng tính trễ. Vào ca sau 08:15 sẽ bị ghi nhận trễ và kích hoạt cảnh báo Trợ lý (AlertAssistant.tsx:33).',
          '• 11:30 - 13:00: Giờ nghỉ trưa. Ứng dụng di động hiển thị thông báo "Nghỉ trưa 11:30 - 13:00: GPS và chấm công tạm nghỉ" (TrackingScreen.tsx:1848).',
          '• 17:30: Mốc kết thúc ca hành chính. Sau 17:30, làm việc tiếp được tính vào giờ tăng ca (Overtime).',
          '• 17:30 Cron tự động kết thúc ca: Máy chủ chạy tiến trình tự động mỗi ngày lúc 17:30 để rà soát và tự động kết thúc tất cả các ca hành chính còn đang mở mà nhân viên quên bấm kết thúc (SettingsModal.tsx:515-520).'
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
        summary: 'Nhân viên nộp đơn từ ứng dụng di động, cấp quản trị viên xử lý trên web (/leaves):',
        steps: [
          {
            title: 'Bước 1: Tiếp nhận đơn mới',
            desc: 'Khi có đơn mới, menu "Xin phép" trên thanh bên hiển thị huy hiệu số lượng màu đỏ (badge). Cảnh báo PENDING_LEAVE cũng xuất hiện trên khối Trợ lý Dashboard (AlertAssistant.tsx:305).'
          },
          {
            title: 'Bước 2: Xem chi tiết lý do và thời gian',
            desc: 'Kiểm tra người nộp, loại phép (Nghỉ ốm, Phép năm, Nghỉ không lương, Khác), khoảng ngày xin nghỉ và lý do nhân viên trình bày.'
          },
          {
            title: 'Bước 3: Duyệt đơn',
            desc: 'Bấm nút "Duyệt". Đơn chuyển trạng thái "APPROVED", nhân viên được miễn trừ cảnh báo vắng mặt trên Dashboard trong các ngày đã duyệt.'
          },
          {
            title: 'Bước 4: Từ chối đơn',
            desc: 'Bấm nút "Từ chối". Hệ thống mở hộp thoại BẮT BUỘC nhập lý do từ chối để phản hồi minh bạch lại cho nhân viên (schema.prisma: LeaveRequest rejectionReason).'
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
        summary: 'Theo dõi báo cáo tiến độ công việc được nhân viên gửi về từ ứng dụng di động (/reports, ReportController.ts):',
        paragraphs: [
          '• Cấu trúc dữ liệu báo cáo: Theo đúng mã nguồn (ReportController.ts:13-58), báo cáo ngày bao gồm: Người nộp (User), Ngày báo cáo (date YYYY-MM-DD theo giờ VN), Thời gian gửi/cập nhật và Nội dung văn bản (content).',
          '• Cơ chế một báo cáo/ngày: Hệ thống sử dụng cơ chế upsert theo [userId, date]. Mỗi nhân viên chỉ có tối đa 1 báo cáo trong ngày; nếu nộp lại, nội dung mới sẽ cập nhật ghi đè lên báo cáo cũ của ngày đó (ReportController.ts:36-52).',
          '• Chưa hỗ trợ ảnh đính kèm: Mô hình DailyReport hiện tại chỉ lưu trữ nội dung văn bản (content), chưa có trường lưu trữ ảnh đính kèm hay biểu mẫu số liệu.',
          '• Tìm kiếm & Bộ lọc trên web: Trang /reports hỗ trợ lọc danh sách báo cáo theo Ngày (mặc định hôm nay) và tìm kiếm theo Tên nhân viên hoặc Mã nhân viên (reports/page.tsx:89-99).'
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
          '• Quản lý Phòng ban (Departments): Tạo mới phòng ban, đổi tên hoặc xóa phòng ban.',
          '• Quản lý Đội nhóm (Teams): Tạo các tổ/đội trực thuộc từng phòng ban cụ thể.',
          '• Phân quyền Quản lý (Managers): Gán tài khoản quản lý phụ trách từng phòng ban hoặc đội nhóm để phân cấp dữ liệu.'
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
            desc: 'Điền tên đăng nhập, mật khẩu, họ tên, mã nhân viên, số điện thoại, email, chức vụ, phòng ban và đội nhóm (accounts/page.tsx:109-149).'
          },
          {
            title: 'Khóa / Kích hoạt tài khoản',
            desc: 'Tạm khóa quyền truy cập khi nhân sự nghỉ việc hoặc đình chỉ công tác mà vẫn giữ nguyên lịch sử chấm công (accounts/page.tsx:152-179).'
          },
          {
            title: 'Đặt lại mật khẩu',
            desc: 'Quản trị viên có thể đặt lại mật khẩu mới cho nhân viên. Người không phải SUPER_ADMIN chỉ được đổi mật khẩu cho tài khoản do mình tạo (admin.ts:905-935).'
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
        summary: 'Trang Quản lý phiên (/sessions) dành riêng cho vai trò IT, cho phép giám sát kết nối Socket và quyền lực cưỡng chế thu hồi token tức thời:',
        steps: [
          {
            title: 'Bước 1: Giám sát kết nối Socket thời gian thực',
            desc: 'Mỗi tài khoản hiển thị rõ tình trạng Socket (Trực tuyến kèm số kết nối đang mở, hoặc Ngoại tuyến), ca làm việc (thời gian vào ca, mốc heartbeat gần nhất) và vị trí tọa độ GPS mới nhất.'
          },
          {
            title: 'Bước 2: Tìm kiếm và lọc phiên',
            desc: 'Sử dụng thanh công cụ để tìm kiếm theo tên, @username, mã NV, phòng ban hoặc bấm lọc theo Trực tuyến / Đang trong ca.'
          },
          {
            title: 'Bước 3: Buộc đăng xuất (Cưỡng chế thu hồi token)',
            desc: 'Khi cần chấm dứt quyền truy cập khẩn cấp (thiết bị thất lạc, nghi ngờ lộ tài khoản), bấm nút "Buộc đăng xuất" bên cạnh tài khoản.'
          },
          {
            title: 'Bước 4: Nhập lý do và xác nhận thu hồi',
            desc: 'Hộp thoại xác nhận yêu cầu nhập lý do thu hồi (tùy chọn, tối đa 200 ký tự). Nhấn "Xác nhận thu hồi" để gửi yêu cầu POST /api/v1/admin/sessions/:id/revoke.'
          }
        ],
        tables: {
          headers: ['Hậu quả kỹ thuật khi thu hồi phiên', 'Cơ chế hoạt động trong mã nguồn backend'],
          rows: [
            ['Vô hiệu hóa Token JWT', 'Cập nhật trường sessionsRevokedAt = new Date() trong cơ sở dữ liệu User. Mọi token JWT phát hành trước thời điểm này đều bị từ chối ở tầng middleware auth.'],
            ['Ngắt Socket tức thời', 'Tiến trình máy chủ SocketService tự động ngắt toàn bộ socket connection của người dùng tương ứng.'],
            ['Đẩy về màn hình đăng nhập', 'Ứng dụng di động hoặc web admin của đối tượng sẽ lập tức nhận mã lỗi 401/SessionRevoked và đẩy về màn hình đăng nhập.'],
            ['Ghi nhận Audit Log', 'Thao tác thu hồi kèm lý do và IP người thực hiện được tự động ghi nhận vào bảng AuditLog với hành động REVOKE_SESSION.']
          ]
        },
        warnings: [
          'Quy tắc an toàn hệ thống: Quản trị viên IT KHÔNG THỂ tự buộc đăng xuất chính mình (hiển thị nhãn "Chính mình") và KHÔNG ĐƯỢC PHÉP tác động lên tài khoản của thành viên IT khác (hiển thị nhãn "Tài khoản IT").'
        ]
      },
      {
        id: 'nhat-ky-kiem-toan-audit',
        title: '13.2. Nhật ký kiểm toán 3 cấp độ (/audit-log)',
        summary: 'Trang Nhật ký (/audit-log) lưu trữ mọi thao tác nhạy cảm của người dùng theo mô hình phân quyền 3 tầng nghiêm ngặt (audit.ts:203):',
        tables: {
          headers: ['Cấp độ người dùng', 'Phạm vi quan sát nhật ký trong mã nguồn'],
          rows: [
            ['Kỹ thuật viên IT', 'Toàn quyền quan sát 100% nhật ký hệ thống: Xem mọi hành động nghiệp vụ, quản lý tài khoản, thu hồi phiên làm việc và thao tác cấu hình máy chủ.'],
            ['Quản trị cấp cao (SUPER_ADMIN)', 'Quan sát nhật ký nghiệp vụ và quản lý tài khoản thông thường. Tự động ẩn các thao tác nội bộ IT và thao tác thu hồi phiên kỹ thuật.'],
            ['Quản trị viên (ADMIN)', 'Chỉ được phép xem các thao tác nghiệp vụ hàng ngày (duyệt đơn, chấm công, xuất báo cáo).' ]
          ]
        },
        steps: [
          {
            title: 'Bước 1: Tra cứu và lọc nhật ký',
            desc: 'Lọc theo khoảng ngày, người thực hiện, hoặc danh mục hành động: AUTH (đăng nhập/đổi mật khẩu), SESSIONS (thu hồi phiên), LEAVES (duyệt/từ chối đơn), ACCOUNTS (tạo/khóa tài khoản), ORGANIZATION (phòng ban/đội ngũ), SYSTEM (cấu hình).'
          },
          {
            title: 'Bước 2: Mở Drawer xem chi tiết',
            desc: 'Bấm nút "Chi tiết" ở cuối dòng để mở ngăn kéo bên phải. Hiển thị địa chỉ IP, User-Agent trình duyệt, mốc thời gian chính xác tới từng giây và khối JSON so sánh dữ liệu trước/sau thao tác.'
          }
        ]
      },
      {
        id: 'giam-sat-ha-tang-health',
        title: '13.3. Giám sát Sức khỏe Hạ tầng (/system-health)',
        summary: 'Trang Sức khỏe hệ thống (/system-health) cung cấp telemetry đo lường thời gian thực hạ tầng máy chủ dành riêng cho IT:',
        tables: {
          headers: ['Chỉ số hạ tầng', 'Nguồn dữ liệu đo đạc thực tế trong mã nguồn (/api/v1/admin/system/health)'],
          rows: [
            ['Tải vi xử lý (CPU Load)', 'Đo lường trung bình tải trong 1 phút, 5 phút, 15 phút và tổng số nhân vi xử lý (os.loadavg(), os.cpus().length).'],
            ['Bộ nhớ RAM tiến trình & Hệ thống', 'Đo đạc chính xác heapUsed, heapTotal, RSS của tiến trình Node.js và phần trăm bộ nhớ RAM toàn hệ điều hành.'],
            ['Độ trễ Cơ sở dữ liệu (Database Probe)', 'Thực hiện truy vấn thăm dò "SELECT 1" định kỳ để đo độ trễ đáp ứng của cơ sở dữ liệu (latencyMs) và trạng thái kết nối (healthy/degraded/unhealthy).'],
            ['Uptime & Thông tin bản dựng', 'Thời gian máy chủ duy trì hoạt động liên tục (uptimeSeconds), Commit Git hash hiện tại, phiên bản Node.js và hệ điều hành.'],
            ['Biểu đồ diễn biến thời gian thực', 'Biểu đồ Recharts vẽ đường dao động tải CPU, RAM và độ trễ Database theo chu kỳ 10 giây qua useVisibilityInterval.']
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
        title: '14.1. Hiện trạng các mục trong hộp thoại Cài đặt (SettingsModal.tsx)',
        summary: 'Đối chiếu chính xác giữa giao diện Cài đặt và mã nguồn thực tế:',
        tables: {
          headers: ['Mục cài đặt (Tab)', 'Hiện trạng trong code', 'Bằng chứng mã nguồn & Khả năng tác động'],
          rows: [
            ['Tên Công Ty (Cơ bản)', 'Chỉ lưu cấu hình DB', 'Lưu vào bảng SystemSetting settings["company.name"], không ảnh hưởng logic chấm công hay máy chủ (SettingsModal.tsx:241).'],
            ['Múi giờ hệ thống (Cơ bản)', 'Chỉ đọc (Cố định)', 'Hiển thị nhãn cố định Asia/Ho_Chi_Minh (GMT+7), input ở chế độ readOnly không cho sửa vì quy tắc tính công gắn chặt vào giờ VN (SettingsModal.tsx:254-260).'],
            ['Bật cảnh báo Geofence Real-time (Bản đồ)', 'Chưa điều khiển', 'Có công tắc lưu giá trị maps.geofenceAlerts vào DB, nhưng mã nguồn backend hiện chưa kiểm tra toggle này để bật/tắt gửi cảnh báo (SettingsModal.tsx:282).'],
            ['Provider Bản đồ (Bản đồ)', 'Cố định (Chưa có tác dụng)', 'Hiển thị nhãn tĩnh "ArcGIS / OSM (Mặc định)", không có dropdown chọn provider và chưa có logic đổi provider khác (SettingsModal.tsx:295).'],
            ['Push Notifications (Thông báo)', 'Hoạt động thật', 'Hệ thống gửi push notification thật qua Expo push token của thiết bị di động (SettingsModal.tsx:319, schema.prisma: pushToken).'],
            ['Email Báo Cáo Tuần (Thông báo)', 'Sắp ra mắt', 'Công tắc bị vô hiệu hóa (disabled), hiển thị huy hiệu "Sắp ra mắt" vì đang chờ cấu hình dịch vụ SMTP gửi mail tự động (SettingsModal.tsx:340).'],
            ['Bắt buộc Xác thực 2 Lớp - 2FA (Bảo mật)', 'Sắp ra mắt', 'Công tắc bị vô hiệu hóa (disabled), hiển thị huy hiệu "Sắp ra mắt" để tránh rủi ro khóa nhầm tài khoản (SettingsModal.tsx:373).'],
            ['Force Logout All (Bảo mật)', 'Sắp ra mắt', 'Nút bấm trong modal cài đặt bị vô hiệu hóa; tính năng thu hồi theo từng phiên cụ thể đã hoạt động chính thức tại trang /sessions (SettingsModal.tsx:393, sessions/page.tsx).'],
            ['Giám sát Máy chủ (Máy chủ)', 'Đo đạc thật 100%', 'Đo thật từ API /api/v1/admin/system/health: CPU load/cores, RAM heap/system, độ trễ Database latencyMs (qua query SELECT 1), Uptime, và lịch sử Cron tự động checkout 17:30 (SettingsModal.tsx:441-520). Cần quyền system.manage.']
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
        title: '15.1. Các nút và thao tác có thật trên ứng dụng di động',
        summary: 'Chi tiết các nút bấm và quy trình thao tác trên màn hình Hiện trường (TrackingScreen.tsx):',
        steps: [
          {
            title: 'Nút "BẮT ĐẦU CA LÀM" (Khi chưa vào ca)',
            desc: 'Hiển thị khi shiftStatus === "NO_SHIFT". Bấm vào sẽ kiểm tra quyền định vị GPS, ghi nhận sự kiện START vào SQLite và đồng bộ về máy chủ (TrackingScreen.tsx:1567).'
          },
          {
            title: 'Nút "Check In" (Khi đang trong ca)',
            desc: 'Hiển thị nút gradient xanh Check In kèm icon CheckCircle2. Chỉ cho phép bấm khi trong khung giờ làm việc tiêu chuẩn (08:00 - 11:30 và 13:00 - 17:30). Bấm vào để mở camera chụp ảnh hiện trường (TrackingScreen.tsx:1887).'
          },
          {
            title: 'Nút "Tăng Ca" (Khi đang trong ca)',
            desc: 'Hiển thị nút gradient cam Tăng Ca kèm icon Clock. Cho phép nhân viên chụp ảnh check-in xác nhận làm ca tăng ca ngoài giờ (TrackingScreen.tsx:1901).'
          },
          {
            title: 'Nút "Kết Thúc Ca" (Khi đang trong ca)',
            desc: 'Bấm để chốt ca làm việc trong ngày. Lưu ý: Nếu đã qua 17:30, nút hiển thị "Ca đã kết thúc lúc 17:30" và bị vô hiệu hóa vì hệ thống đã tự động kết thúc ca (TrackingScreen.tsx:1938).'
          },
          {
            title: 'Nút "Đồng bộ thủ công" (RefreshCw)',
            desc: 'Nút xoay tròn ở góc phải hộp GPS cho phép chủ động đẩy dữ liệu ngoại tuyến còn lưu trên máy lên máy chủ ngay khi có mạng (TrackingScreen.tsx:1630).'
          }
        ]
      },
      {
        id: 'che-do-offline',
        title: '15.2. Chế độ hoạt động khi mất kết nối mạng (Offline Queue)',
        summary: 'Ứng dụng di động được trang bị cơ chế tự bảo vệ dữ liệu khi làm việc ở vùng sóng yếu (CheckinQueue.ts, AttendanceQueue.ts):',
        paragraphs: [
          '• Khi mất kết nối Internet, ảnh chụp và tọa độ GPS check-in sẽ được lưu trữ an toàn trong hàng đợi cơ sở dữ liệu SQLite trên máy điện thoại với trạng thái synced = 0.',
          '• Ngay khi điện thoại có kết nối 4G/Wifi trở lại, tiến trình SyncService sẽ tự động đồng bộ ngầm các lượt check-in đang chờ lên máy chủ mà không làm mất dữ liệu của nhân viên.'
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
              'Ảnh sẽ được lưu trong hàng đợi bộ nhớ điện thoại SQLite. Nhân viên chỉ cần giữ nguyên app và di chuyển đến nơi có sóng tốt hơn để app tự đồng bộ.'
            ]
          ]
        }
      },
      {
        id: 'danh-sach-thuat-ngu',
        title: '16.2. Giải thích các thuật ngữ chuyên môn',
        summary: 'Định nghĩa ngắn gọn các khái niệm thường gặp:',
        tables: {
          headers: ['Thuật ngữ', 'Ý nghĩa chuẩn theo mã nguồn'],
          rows: [
            ['Geofence', 'Hàng rào địa lý ảo (đa giác hoặc hình tròn) xác định ranh giới điểm làm việc cho phép nhân viên check-in.'],
            ['Check-in', 'Hành động chụp ảnh kèm tọa độ thực tế tại hiện trường để chứng minh sự có mặt.'],
            ['Vào ca (Start Shift)', 'Hành động kích hoạt ca làm việc trong ngày trên ứng dụng di động.'],
            ['Kết thúc ca (End Shift)', 'Hành động chốt lại thời gian làm việc để tính tổng giờ công.'],
            ['Trực tuyến (LIVE)', 'Thiết bị gửi tọa độ GPS cách hiện tại <= 60 giây.'],
            ['Vừa cập nhật (RECENT)', 'Thiết bị gửi tọa độ GPS cách hiện tại từ 61 đến 300 giây (1-5 phút).'],
            ['Trễ tín hiệu (STALE)', 'Thiết bị không cập nhật tọa độ mới trong khoảng từ 301 đến 900 giây (5-15 phút), hoặc có heartbeat trong 180s nhưng chưa có GPS.'],
            ['Mất tín hiệu (OFFLINE)', 'Thiết bị ngắt kết nối hoàn toàn trên 900 giây (15 phút) khi đang trong ca hoặc chưa vào ca / đã kết thúc ca.'],
            ['Tăng ca (OT)', 'Thời gian làm việc tăng ca phát sinh sau khung giờ 17:30 chiều.'],
            ['Auto-checkout', 'Quy trình máy chủ chạy tự động lúc 17:30 để kết thúc ca cho những người quên chốt ca.'],
            ['Thu hồi phiên (Revoke)', 'Hành động cưỡng chế chấm dứt token và ngắt socket của tài khoản ngay lập tức (IT Exclusive).'],
            ['RBAC', 'Mô hình phân quyền dựa trên vai trò (Role-Based Access Control) gồm: SUPER_ADMIN, ADMIN, IT, MANAGER, EMPLOYEE.']
          ]
        }
      }
    ]
  }
];

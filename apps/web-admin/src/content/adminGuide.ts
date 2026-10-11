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
          'Mọi dữ liệu chấm công, tọa độ di chuyển và ảnh hiện trường đều được đồng bộ hóa tức thời về trung tâm quản trị.'
        ]
      },
      {
        id: 'vai-tro-nguoi-dung',
        title: '1.2. Các vai trò & Phạm vi phân quyền',
        summary: 'Hệ thống thiết lập 3 nhóm vai trò người dùng cốt lõi với phạm vi dữ liệu rõ ràng:',
        tables: {
          headers: ['Vai trò', 'Mã vai trò', 'Quyền hạn & Phạm vi quan sát'],
          rows: [
            ['Quản trị cấp cao / IT', 'SUPER_ADMIN / IT', 'Toàn quyền toàn hệ thống. Quản lý cấu trúc tổ chức, tài khoản mọi cấp, xem mọi phòng ban, cấu hình hệ thống máy chủ.'],
            ['Quản trị viên', 'ADMIN', 'Quản lý toàn bộ tổ chức: Duyệt đơn xin phép, xuất bảng công Excel, xem bản đồ toàn công ty, quản lý phòng ban và đội nhóm.'],
            ['Quản lý đội nhóm', 'MANAGER', 'Quan sát và quản trị trong phạm vi Phòng ban hoặc Đội nhóm được phân công phụ trách. Duyệt đơn nghỉ phép và xem báo cáo của nhân viên cấp dưới.'],
            ['Nhân viên hiện trường', 'EMPLOYEE', 'Sử dụng ứng dụng di động để vào ca, chụp ảnh check-in tại điểm, nộp đơn xin phép và gửi báo cáo công việc. Chỉ xem thông tin của chính mình.']
          ]
        },
        notes: [
          'Tài khoản Quản trị viên (ADMIN và SUPER_ADMIN) được hệ thống tự động miễn trừ khỏi nhóm cần chấm công hàng ngày.'
        ]
      }
    ]
  },
  {
    id: 'tai-khoan',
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
            desc: 'Mở trình duyệt web (khuyến nghị Google Chrome hoặc Microsoft Edge) và truy cập đường dẫn trang quản trị.'
          },
          {
            title: 'Bước 2: Nhập thông tin tài khoản',
            desc: 'Điền Tên đăng nhập và Mật khẩu được cấp bởi quản trị viên tổ chức, sau đó nhấn "Đăng nhập".'
          },
          {
            title: 'Bước 3: Đăng xuất an toàn',
            desc: 'Khi kết thúc phiên làm việc, nhấn nút "Đăng xuất" ở cuối thanh menu bên trái để đóng phiên truy cập.'
          }
        ],
        warnings: [
          'Không chia sẻ tài khoản quản trị cho người khác. Nếu phát hiện nghi vấn, hãy thực hiện đổi mật khẩu ngay lập tức.'
        ]
      },
      {
        id: 'doi-mat-khau',
        title: '2.2. Đổi mật khẩu tài khoản',
        summary: 'Người dùng có thể đổi mật khẩu định kỳ để bảo đảm an toàn dữ liệu.',
        steps: [
          {
            title: 'Bước 1: Mở mục Tài khoản',
            desc: 'Truy cập menu "Tài khoản" từ thanh điều hướng bên trái.'
          },
          {
            title: 'Bước 2: Chọn tài khoản cần đặt lại',
            desc: 'Nhấn vào biểu tượng chìa khóa "Đặt lại mật khẩu" tại dòng tài khoản tương ứng.'
          },
          {
            title: 'Bước 3: Xác nhận mật khẩu mới',
            desc: 'Nhập mật khẩu mới (tối thiểu 6 ký tự) và bấm "Xác nhận".'
          }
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
        title: '3.1. Ý nghĩa 4 ô số liệu & Ngưỡng thời gian',
        summary: 'Bốn ô KPI đầu trang hiển thị bức tranh tổng thể về tình hình làm việc của toàn bộ nhân sự theo thời gian thực:',
        tables: {
          headers: ['Ô số liệu', 'Ý nghĩa nghiệp vụ', 'Ngưỡng thời gian kỹ thuật chính xác'],
          rows: [
            ['Vào ca', 'Tổng số nhân viên hiện đang có ca làm việc mở (đã bắt đầu ca và chưa kết thúc ca).', 'Đang trong ca làm việc hôm nay.'],
            ['Trực tuyến', 'Nhân viên đang trong ca và thiết bị vừa gửi định vị GPS mới nhất.', 'Thời gian nhận tín hiệu GPS cách hiện tại <= 60 giây (hoặc <= 5 phút).'],
            ['Trễ tín hiệu', 'Nhân viên đang trong ca nhưng tín hiệu GPS bị gián đoạn hoặc quá cũ.', 'GPS ngắt từ 5 đến 15 phút, hoặc thiết bị chỉ gửi nhịp tim mà không có tọa độ GPS mới.'],
            ['Ngoại tuyến', 'Nhân viên chưa vào ca, đã kết thúc ca, hoặc mất tín hiệu hoàn toàn.', 'Chưa bắt đầu ca, đã kết thúc ca, hoặc mất toàn bộ tín hiệu trên 15 phút.']
          ]
        },
        notes: [
          'Bạn có thể bấm trực tiếp vào từng ô KPI để lọc nhanh danh sách nhân viên tương ứng trên bản đồ và danh sách bên trái.'
        ]
      },
      {
        id: 'ban-do-va-marker',
        title: '3.2. Bản đồ vệ tinh & Màu sắc điểm định vị',
        summary: 'Bản đồ kết hợp lớp ảnh vệ tinh và đường phố giúp giám sát trực quan vị trí nhân sự.',
        paragraphs: [
          'Mỗi nhân viên đang hoạt động được thể hiện bằng một vòng tròn định vị kèm ảnh đại diện hoặc tên viết tắt:',
          '• Màu Xanh lá (Hiệu ứng nhấp nháy): Nhân sự đang Trực tuyến, GPS gửi đều đặn.',
          '• Màu Vàng cam: Nhân sự đang bị Trễ tín hiệu hoặc đang chờ GPS.',
          '• Màu Xám / Đỏ: Mất tín hiệu kết nối hoặc đang Ngoại tuyến.',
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
            desc: 'Liệt kê toàn bộ nhân viên kèm trạng thái, phòng ban, thời gian hoạt động gần nhất. Nhóm "Cần chú ý" (trễ tín hiệu, check-in ngoài vùng) được tự động đưa lên đầu.'
          },
          {
            title: 'Chế độ "Theo điểm"',
            desc: 'Tự động gom nhóm nhân viên theo từng công trình/vùng Geofence. Giúp quản lý biết ngay tại Điểm A, Điểm B hiện đang có bao nhiêu nhân viên có mặt.'
          }
        ]
      },
      {
        id: 'tro-ly-canh-bao',
        title: '3.4. Bảng cảnh báo Trợ lý thông minh',
        summary: 'Khối Trợ lý (góc trên bên trái) liên tục quét và phân tích dữ liệu để phát hiện ngay các bất thường:',
        tables: {
          headers: ['Loại cảnh báo', 'Mức độ', 'Điều kiện kích hoạt & Cách xử lý'],
          rows: [
            ['Chưa vào ca sau 08:15', 'Trung bình', 'Đã qua 08:15 mà nhân viên chưa bắt đầu ca và chưa có đơn nghỉ phép đã duyệt. Quản lý cần liên hệ nhắc nhở.'],
            ['Mất tín hiệu > 15 phút', 'Cao', 'Đang trong ca làm việc nhưng thiết bị ngắt kết nối quá 15 phút. Có thể do tắt định vị, hết pin hoặc mất sóng.'],
            ['Check-in ngoài vùng', 'Cao', 'Nhân viên thực hiện check-in nhưng tọa độ thực tế nằm ngoài ranh giới vùng quy định.'],
            ['Quên kết thúc ca sau 17:30', 'Cao', 'Đã quá 17:30 mà ca thường chưa được bấm kết thúc. Hệ thống sẽ tự động chốt vào lúc 17:30.'],
            ['Đơn nghỉ phép chờ duyệt', 'Trung bình', 'Có đơn nghỉ phép mới từ nhân viên chưa được xử lý. Bấm vào cảnh báo để chuyển sang trang duyệt đơn.'],
            ['Chưa nộp báo cáo ngày', 'Thấp', 'Sau 17:30 nhân viên chưa nộp báo cáo tổng kết ngày. Nhắc nhở nhân viên hoàn thiện trên ứng dụng.']
          ]
        }
      },
      {
        id: 'luu-luong-checkin',
        title: '3.5. Khối Hoạt động & Biểu đồ lưu lượng Check-in',
        summary: 'Cập nhật trực tiếp mọi biến động trong ngày:',
        paragraphs: [
          '• Hoạt động gần đây: Dòng sự kiện thời gian thực khi nhân viên Bắt đầu ca, Kết thúc ca hoặc Check-in. Dòng check-in thể hiện rõ Tên điểm (nếu trong vùng) hoặc dòng chữ "Ngoài vùng" (màu vàng cam nổi bật) nếu check-in ngoài ranh giới.',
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
        summary: 'Geofence là ranh giới địa lý ảo (hình đa giác hoặc hình tròn bán kính) được thiết lập quanh công trình, văn phòng hoặc dự án.',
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
            desc: 'Đặt tên điểm rõ ràng (ví dụ: "Công trình Nhà máy A", "Văn phòng Chi nhánh 1") và xác nhận lưu.'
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
    iconName: 'ClipboardList',
    sections: [
      {
        id: 'cach-doc-bang-doi-soat',
        title: '5.1. Cách đọc bảng đối soát hàng ngày',
        summary: 'Trang Đối soát cung cấp báo cáo chi tiết theo từng ngày cụ thể cho toàn bộ nhân sự.',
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
        summary: 'Hệ thống tự động phân loại từng dòng đối soát:',
        tables: {
          headers: ['Trạng thái', 'Huy hiệu', 'Mô tả chi tiết'],
          rows: [
            ['Đang làm việc', 'Xanh lá', 'Nhân viên đã bấm bắt đầu ca và ca đang tiếp diễn.'],
            ['Đã kết thúc', 'Xanh dương', 'Nhân viên đã hoàn thành ca làm việc (đã có giờ bắt đầu và kết thúc).'],
            ['Chỉ Check-in', 'Vàng cam', 'Nhân viên có gửi ảnh check-in nhưng quên không bấm nút "Bắt đầu ca" trên app.'],
            ['Chưa bắt đầu', 'Xám', 'Nhân viên hoàn toàn không có hoạt động vào ca hay check-in trong ngày.']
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
        summary: 'Hệ thống cho phép xuất file Excel định dạng .xlsx hoàn chỉnh phục vụ tính lương.',
        steps: [
          {
            title: 'Bước 1: Mở hộp thoại xuất bảng công',
            desc: 'Tại trang Đối soát, bấm nút "Xuất bảng công Excel" ở góc phải màn hình.'
          },
          {
            title: 'Bước 2: Chọn khoảng thời gian & bộ lọc',
            desc: 'Chọn chế độ theo Tháng (ví dụ tháng hiện tại) hoặc Khoảng ngày tùy chỉnh (tối đa 31 ngày). Có thể lọc theo Phòng ban hoặc Nhân viên cụ thể.'
          },
          {
            title: 'Bước 3: Tải file về máy',
            desc: 'Bấm "Tải file Excel". Hệ thống sẽ xử lý và tải tệp Bang_Cham_Cong_...xlsx về máy tính của bạn.'
          }
        ]
      },
      {
        id: 'y-nghia-hai-sheet',
        title: '6.2. Cấu trúc 2 Sheet trong tệp Excel',
        summary: 'Tệp Excel được phân chia chuyên nghiệp thành 2 bảng tính riêng biệt:',
        paragraphs: [
          '• Sheet 1: Tổng Hợp Công Tháng: Tổng hợp theo từng nhân viên gồm: Họ tên, Mã nhân viên, Phòng ban, Số ngày đi làm thực tế, Tổng giờ làm việc tiêu chuẩn, Tổng giờ tăng ca (OT), Số lần đi trễ, Số ngày vắng.',
          '• Sheet 2: Chi Tiết Từng Ngày: Liệt kê chi tiết từng ngày công của từng nhân viên: Ngày làm, Giờ bắt đầu ca, Giờ kết thúc ca, Giờ làm tiêu chuẩn (tối đa 8.0h/ngày sau khi trừ 1.5h nghỉ trưa), Giờ tăng ca phát sinh sau 17:30, và Ghi chú bất thường.'
        ]
      },
      {
        id: 'cong-thuc-tinh-cong',
        title: '6.3. Công thức tính giờ làm & Quy tắc nghiệp vụ chuẩn',
        summary: 'Toàn bộ công thức được lập trình nhất quán theo quy chuẩn doanh nghiệp:',
        tables: {
          headers: ['Khoản mục', 'Quy tắc & Công thức tính'],
          rows: [
            ['Khung giờ ca sáng', '08:00 - 11:30 (Tối đa 3.5 giờ làm việc).'],
            ['Nghỉ trưa', '11:30 - 13:00 (1.5 giờ nghỉ giữa ca, không tính vào giờ làm việc).'],
            ['Khung giờ ca chiều', '13:00 - 17:30 (Tối đa 4.5 giờ làm việc).'],
            ['Chuẩn ngày công', 'Chuẩn tối đa 8.0 giờ/ngày cho ca hành chính thường.'],
            ['Ngưỡng tính đi trễ', 'Bắt đầu ca sau 08:15 sáng tính là 01 lần đi trễ. Ca tăng ca bắt đầu ngoài giờ không tính trễ.'],
            ['Giờ tăng ca (Overtime)', 'Thời gian làm việc phát sinh sau 17:30 chiều được tính toàn bộ vào giờ tăng ca.'],
            ['Quên kết thúc ca', 'Ca làm việc quên kết thúc sẽ được hệ thống tự động chốt lúc 17:30 chiều.'],
            ['Ngày nghỉ lễ', 'Lưu ý: Hiện tại danh sách ngày lễ chưa được tự động loại trừ khỏi ngày công do chưa có bảng cấu hình ngày lễ riêng trong hệ thống.']
          ]
        }
      }
    ]
  },
  {
    id: 'quy-tac-gio-lam',
    title: '7. Quy tắc giờ làm việc & Cron tự động',
    iconName: 'Clock',
    sections: [
      {
        id: 'lich-trinh-ca-lam',
        title: '7.1. Lịch trình ca làm việc tiêu chuẩn',
        summary: 'Hệ thống vận hành theo quy chuẩn giờ Việt Nam (Asia/Ho_Chi_Minh - GMT+7):',
        paragraphs: [
          '• 08:00: Bắt đầu ca làm việc buổi sáng.',
          '• 08:15: Mốc ngưỡng tính trễ. Nhân viên vào ca sau mốc này sẽ bị ghi nhận trễ và kích hoạt cảnh báo.',
          '• 11:30 - 13:00: Giờ nghỉ trưa. GPS và định vị tạm nghỉ để tiết kiệm pin thiết bị.',
          '• 17:30: Kết thúc ca hành chính. Sau 17:30 nhân viên có thể kết thúc ca hoặc tiếp tục làm việc dưới dạng ca tăng ca.',
          '• 17:30 Cron tự động: Tiến trình máy chủ chạy tự động mỗi ngày lúc 17:30 để rà soát và tự động kết thúc tất cả các ca hành chính còn đang mở mà nhân viên quên bấm kết thúc.'
        ]
      }
    ]
  },
  {
    id: 'xin-phep',
    title: '8. Quản lý Đơn xin phép',
    iconName: 'CalendarDays',
    sections: [
      {
        id: 'luong-duyet-don',
        title: '8.1. Quy trình xét duyệt đơn',
        summary: 'Nhân viên nộp đơn từ ứng dụng di động, cấp quản trị viên xử lý trên web:',
        steps: [
          {
            title: 'Bước 1: Tiếp nhận đơn mới',
            desc: 'Khi có đơn mới, menu "Xin phép" trên thanh bên hiển thị huy hiệu số lượng màu đỏ (badge). Bấm vào menu để xem danh sách đơn Chờ duyệt.'
          },
          {
            title: 'Bước 2: Xem chi tiết lý do và thời gian',
            desc: 'Kiểm tra người nộp, loại phép (Nghỉ ốm, Phép năm, Nghỉ không lương, Khác), khoảng ngày xin nghỉ và lý do nhân viên trình bày.'
          },
          {
            title: 'Bước 3: Duyệt đơn',
            desc: 'Bấm nút "Duyệt". Đơn chuyển trạng thái "Đã duyệt", nhân viên được miễn trừ cảnh báo vắng mặt trên Dashboard trong các ngày đã duyệt.'
          },
          {
            title: 'Bước 4: Từ chối đơn',
            desc: 'Bấm nút "Từ chối". Hệ thống mở hộp thoại BẮT BUỘC nhập lý do từ chối để gửi phản hồi minh bạch lại cho nhân viên.'
          }
        ]
      }
    ]
  },
  {
    id: 'bao-cao-ngay',
    title: '9. Báo cáo công việc hàng ngày',
    iconName: 'BarChart2',
    sections: [
      {
        id: 'xem-bao-cao-ngay',
        title: '9.1. Quản lý báo cáo cuối ngày',
        summary: 'Theo dõi báo cáo tiến độ công việc được nhân viên gửi về sau mỗi ngày làm việc:',
        paragraphs: [
          '• Truy cập menu "Báo cáo" để xem danh sách báo cáo theo ngày được chọn.',
          '• Hỗ trợ tìm kiếm nhanh theo tên nhân viên, mã nhân viên hoặc nội dung báo cáo.',
          '• Giúp cấp quản lý nắm bắt khối lượng công việc hoàn thành và các vướng mắc phát sinh tại hiện trường mà không cần họp giao ban.'
        ]
      }
    ]
  },
  {
    id: 'to-chuc-tai-khoan',
    title: '10. Tổ chức, Tài khoản & Thư viện ảnh',
    iconName: 'Building2',
    sections: [
      {
        id: 'co-cau-to-chuc',
        title: '10.1. Quản lý Cơ cấu tổ chức',
        summary: 'Trang "Tổ chức" cho phép thiết lập mô hình doanh nghiệp:',
        paragraphs: [
          '• Đổi tên công ty/tổ chức hiển thị trên toàn hệ thống.',
          '• Quản lý Phòng ban (Departments): Tạo mới phòng ban, đổi tên hoặc xóa phòng ban.',
          '• Quản lý Đội nhóm (Teams): Tạo các tổ/đội trực thuộc từng phòng ban cụ thể.',
          '• Phân quyền Quản lý (Managers): Gán tài khoản quản lý phụ trách từng phòng ban hoặc đội nhóm để phân cấp quản trị dữ liệu.'
        ]
      },
      {
        id: 'quan-ly-tai-khoan',
        title: '10.2. Quản lý Tài khoản nhân sự',
        summary: 'Trang "Tài khoản" hỗ trợ toàn bộ vòng đời tài khoản người dùng:',
        steps: [
          {
            title: 'Tạo tài khoản mới',
            desc: 'Điền tên đăng nhập, mật khẩu khởi tạo, họ tên, mã nhân viên, số điện thoại, email, chức vụ, phòng ban và đội nhóm.'
          },
          {
            title: 'Khóa / Kích hoạt tài khoản',
            desc: 'Tạm khóa quyền truy cập khi nhân sự nghỉ việc hoặc đình chỉ công tác mà vẫn giữ nguyên lịch sử chấm công.'
          },
          {
            title: 'Đặt lại mật khẩu',
            desc: 'Hỗ trợ cấp lại mật khẩu mới khi nhân viên quên mật khẩu đăng nhập ứng dụng di động.'
          }
        ]
      },
      {
        id: 'thu-vien-anh',
        title: '10.3. Thư viện ảnh hiện trường',
        summary: 'Menu "Thư viện ảnh" lưu trữ toàn bộ hình ảnh check-in thực tế của nhân viên:',
        paragraphs: [
          '• Xem danh sách ảnh chụp hiện trường theo bộ lọc ngày, nhân viên hoặc công trình.',
          '• Bấm vào ảnh để phóng to, kiểm tra vị trí tọa độ GPS và mốc thời gian chụp ảnh chính xác.'
        ]
      }
    ]
  },
  {
    id: 'cai-dat-he-thong',
    title: '11. Cài đặt hệ thống & Trạng thái tính năng',
    iconName: 'Settings',
    sections: [
      {
        id: 'tinh-nang-hoat-dong-that',
        title: '11.1. Các mục đang hoạt động thật',
        summary: 'Các mục cấu hình có hiệu lực trực tiếp trong hệ thống:',
        tables: {
          headers: ['Mục cài đặt', 'Trạng thái hoạt động', 'Ghi chú kỹ thuật'],
          rows: [
            ['Tên Công Ty / Tổ Chức', 'Hoạt động thật', 'Lưu và hiển thị tên nhận diện tổ chức.'],
            ['Múi giờ hệ thống', 'Cố định nghiệp vụ', 'Cố định Asia/Ho_Chi_Minh (GMT+7) cho toàn bộ quy tắc tính công.'],
            ['Bản đồ tích hợp', 'Hoạt động thật', 'Sử dụng lớp vệ tinh ArcGIS World Imagery và OpenStreetMap.'],
            ['Giám sát Máy chủ', 'Đo đạc thật', 'Hiển thị tải CPU thật, RAM heap thật, độ trễ Database (ms), Uptime và thời điểm Cron tự động checkout gần nhất.']
          ]
        }
      },
      {
        id: 'tinh-nang-sap-ra-mat',
        title: '11.2. Các mục đang ở trạng thái "Sắp ra mắt"',
        summary: 'Các tính năng được vô hiệu hóa công tắc và gắn nhãn "Sắp ra mắt" để bảo đảm an toàn:',
        paragraphs: [
          '• Bắt buộc Xác thực 2 Lớp (2FA): Đang trong giai đoạn phát triển mã TOTP/Authenticator. Hiện được vô hiệu hóa để tránh khóa nhầm tài khoản người dùng.',
          '• Email Báo Cáo Tuần: Đang chờ kết nối dịch vụ gửi thư SMTP tự động.',
          '• Đăng xuất hàng loạt (Force Logout All): Đang chờ bổ sung bảng quản lý phiên (Session Store) để thu hồi token tức thời.'
        ]
      }
    ]
  },
  {
    id: 'app-di-dong',
    title: '12. Hướng dẫn Ứng dụng di động (Cho nhân viên)',
    iconName: 'Smartphone',
    sections: [
      {
        id: 'cac-buoc-chinh-app',
        title: '12.1. Tóm tắt các thao tác chính trên điện thoại',
        summary: 'Quản trị viên có thể sử dụng hướng dẫn này để đào tạo cho nhân viên mới:',
        steps: [
          {
            title: 'Bước 1: Đăng nhập',
            desc: 'Mở app FieldPulse trên điện thoại Android/iOS, đăng nhập bằng tài khoản và mật khẩu được cấp.'
          },
          {
            title: 'Bước 2: Cấp quyền Định vị & Camera',
            desc: 'Bắt buộc chọn "Luôn cho phép" (Allow all the time) quyền vị trí và cho phép truy cập Camera để có thể gửi dữ liệu định vị nền.'
          },
          {
            title: 'Bước 3: Bắt đầu ca làm việc',
            desc: 'Đến điểm công trình, mở app và bấm "Bắt đầu ca". Hệ thống sẽ ghi nhận giờ vào ca và kích hoạt tiến trình GPS.'
          },
          {
            title: 'Bước 4: Chụp ảnh Check-in',
            desc: 'Tại từng mốc công việc, bấm "Chụp ảnh check-in", chụp ảnh rõ khuôn mặt hoặc hiện trường công trình rồi bấm "Tải lên".'
          },
          {
            title: 'Bước 5: Kết thúc ca làm việc',
            desc: 'Hết giờ làm việc, bấm nút "Kết thúc ca" để đóng ca làm việc trong ngày.'
          }
        ]
      },
      {
        id: 'che-do-offline',
        title: '12.2. Chế độ hoạt động khi mất kết nối mạng (Offline)',
        summary: 'Ứng dụng di động được trang bị cơ chế tự bảo vệ dữ liệu khi làm việc ở vùng sóng yếu:',
        paragraphs: [
          '• Khi mất kết nối Internet, ảnh chụp và tọa độ GPS check-in sẽ được lưu trữ an toàn trong hàng đợi cơ sở dữ liệu trên bộ nhớ máy điện thoại.',
          '• Ngay khi điện thoại có kết nối 4G/Wifi trở lại, ứng dụng sẽ tự động đồng bộ ngầm các lượt check-in đang chờ lên máy chủ mà không làm mất dữ liệu của nhân viên.'
        ]
      }
    ]
  },
  {
    id: 'su-co-va-faq',
    title: '13. Câu hỏi thường gặp & Xử lý sự cố',
    iconName: 'HelpCircle',
    sections: [
      {
        id: 'faq-list',
        title: '13.1. Các tình huống thường gặp & Cách xử lý',
        summary: 'Cẩm nang khắc phục sự cố nhanh dành cho quản trị viên:',
        tables: {
          headers: ['Tình huống / Hiện tượng', 'Nguyên nhân thực tế', 'Cách xử lý khuyến nghị'],
          rows: [
            [
              'Hệ thống phản hồi chậm 30 - 50 giây ở lần truy cập đầu tiên',
              'Máy chủ đám mây tự động đưa tiến trình vào trạng thái ngủ đông khi không có yêu cầu để tối ưu chi phí (Render Free Tier).',
              'Chờ khoảng 30-50 giây để máy chủ khởi động lại tiến trình. Các thao tác tiếp theo sẽ diễn ra bình thường.'
            ],
            [
              'Nhân viên bị cảnh báo "Mất tín hiệu"',
              'Điện thoại tắt GPS, hết pin, bật chế độ tiết kiệm pin ngắt ứng dụng ngầm, hoặc đang trong vùng mất sóng.',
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
              'Không thấy mục Quản lý Tài khoản hoặc Tổ chức',
              'Tài khoản đang đăng nhập có vai trò Quản lý (MANAGER) hoặc Nhân viên, không phải ADMIN.',
              'Liên hệ tài khoản ADMIN hoặc SUPER_ADMIN nếu cần nâng quyền truy cập.'
            ],
            [
              'Ảnh check-in không tải lên được',
              'Đường truyền mạng tại hiện trường chập chờn hoặc hết dung lượng 4G.',
              'Ảnh sẽ được lưu trong hàng đợi bộ nhớ điện thoại. Nhân viên chỉ cần giữ nguyên app và di chuyển đến nơi có sóng tốt hơn để app tự đồng bộ.'
            ]
          ]
        }
      }
    ]
  },
  {
    id: 'thuat-ngu',
    title: '14. Bảng thuật ngữ hệ thống',
    iconName: 'BookMarked',
    sections: [
      {
        id: 'danh-sach-thuat-ngu',
        title: '14.1. Giải thích các thuật ngữ chuyên môn',
        summary: 'Định nghĩa ngắn gọn các khái niệm thường gặp:',
        tables: {
          headers: ['Thuật ngữ', 'Ý nghĩa'],
          rows: [
            ['Geofence', 'Hàng rào địa lý ảo xác định ranh giới cho phép nhân viên chấm công.'],
            ['Check-in', 'Hành động chụp ảnh kèm tọa độ thực tế tại hiện trường để chứng minh sự có mặt.'],
            ['Vào ca (Start Shift)', 'Hành động chính thức kích hoạt ca làm việc trong ngày.'],
            ['Kết thúc ca (End Shift)', 'Hành động chốt lại thời gian làm việc để tính tổng giờ công.'],
            ['Trễ tín hiệu (Stale)', 'Trạng thái thiết bị không cập nhật tọa độ mới trong khoảng từ 5 đến 15 phút.'],
            ['Offline', 'Trạng thái thiết bị ngắt kết nối hoàn toàn trên 15 phút hoặc đã kết thúc ca.'],
            ['OT (Overtime)', 'Thời gian làm việc tăng ca phát sinh sau khung giờ 17:30 chiều.'],
            ['Auto-checkout', 'Quy trình máy chủ tự động kết thúc ca làm việc lúc 17:30 cho người quên chốt ca.']
          ]
        }
      }
    ]
  }
];

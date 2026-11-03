# Bản đồ thiết kế mới (Target IA) — FieldPulse web-admin, Calm Enterprise

Ngày: 2026-11-03. Đây là **bản đề xuất để ánh xạ Feature Parity Matrix**, chưa phải thiết kế đã duyệt. Mọi dòng kiểm kê (`docs/ui-redesign/inventory/0*.md`) phải trỏ về đúng một mã vị trí ở đây. Không mã nào có nghĩa là "bỏ".

## 0. Nguyên tắc bất biến
1. **URL không đổi.** Mọi route hiện có (`/`, `/timesheets`, `/payroll/[id]`, `/reconciliation`, `/accounting/*`, `/leaves`, `/reports`, `/organization`, `/accounts`, `/audit-log`, `/sessions`, `/system-health`, `/dev`, `/gallery`, `/help`, `/employees/[id]`, `/login`) giữ nguyên, kể cả query/hash đang dùng (`?tab=`, `?date=`, `?employee=`). Deep link từ thông báo, bảng lệnh, mobile, test đều còn hiệu lực.
2. **Không đổi API, RBAC, business logic.** Lệch quyền FE/BE phát hiện trong kiểm kê được **ghi nhận**, không tự sửa; nếu cần sửa sẽ là quyết định riêng.
3. **Mỗi màn hình một mục tiêu; chi tiết vào drawer.** Chi tiết/bản ghi/hành động phụ nằm trong drawer phải (desktop) hoặc bottom sheet (mobile), **không mất** hành động nào.
4. **Ít hơn trên màn chính, nhưng vẫn tới được.** Bộ lọc nâng cao, cột phụ, cài đặt, hướng dẫn chuyển vào "Thêm"/drawer/trang con có đường vào rõ ràng.
5. **Vai trò:** hiển thị đúng những gì backend cho phép; chỗ FE đang hiện mà BE từ chối thì **giữ nguyên hành vi hiện tại** và đánh dấu để quyết định.
6. **Trạng thái đầy đủ:** loading / rỗng / lỗi / không có quyền / đang đồng bộ trên mọi màn hình.

## 1. Khung chung (SH)
| Mã | Thành phần | Ghi chú |
|---|---|---|
| `SH-RAIL` | Thanh điều hướng trái (desktop), nhóm theo mục 2 | thay `LucianSideRail`; cùng danh sách `NAV_ITEMS`, cùng quy tắc vai trò |
| `SH-TAB` | Thanh tab dưới (mobile, 4 tab + "Thêm") | thay `LucianBottomTabBar`; "Thêm" chứa phần còn lại + Đăng xuất |
| `SH-HEAD` | Header: tiêu đề trang, chuông thông báo, menu tài khoản (Cài đặt, Hỗ trợ, Thiết bị & phiên, Đăng xuất) | |
| `SH-CMD` | Bảng lệnh Ctrl/Cmd+K | giữ mọi lệnh; lệnh đang hỏng đánh dấu |
| `SH-NOTI` | Ngăn thông báo (tab Thông báo / Hệ thống, nhóm, đánh dấu đã đọc, deep link) | |
| `SH-SET` | Modal Cài đặt (các tab hiện có) | |
| `SH-SUP` | Modal Hỗ trợ, dialog Thiết bị & phiên, ConfirmModal, toast/undo | |
| `SH-LOGIN` | `/login` | |
| `SH-HELP` | `/help` | |
| `SH-GAL` | `/gallery` | |
| `SH-GFX` | Tùy chọn đồ họa/chuyển động, overlay chào | |

## 2. Nhóm điều hướng và màn hình
### 2.1 Bảng điều khiển (`/`) — mã `DB`
| Mã | Vùng |
|---|---|
| `DB-MAP` | Bản đồ trực tiếp (Leaflet mặc định; MapLibre theo cờ) + geofence |
| `DB-LIST` | Panel trái: tab Danh sách / Theo điểm / Hoạt động, tìm kiếm, bộ lọc |
| `DB-KPI` | Dải KPI (4 thẻ lọc) — giảm nhấn mạnh, vẫn lọc được |
| `DB-ALERT` | Trợ lý cảnh báo (card + modal) |
| `DB-HERO` | Banner 3D "KHÔNG GIAN MẠNG LƯỚI…" → chuyển thành tùy chọn (giữ, mặc định gọn) |
| `DB-DRW` | Drawer nhân viên (EmployeeDetailModal) |
| `DB-PHOTO` | Modal ảnh check-in |
| `EMP` | `/employees/[id]`: lịch sử, timeline, phát lại tuyến, bảng tọa độ, hồ sơ nhân sự |

### 2.2 Công & Lương (`/timesheets`, `/payroll`, `/payroll/[id]`, `/reconciliation`) — mã `PY`
| Mã | Vùng |
|---|---|
| `PY-WS` | Khung workspace + tab Kiểm tra chấm công / Lập & gửi lương (giữ quy tắc vai trò hiện tại) |
| `PY-DR` | Đối soát ngày + modal Xuất bảng công |
| `PY-PER` | Danh sách kỳ lương; tạo/xóa/phát hành/thu hồi/mở lại |
| `PY-DET` | Chi tiết kỳ `/payroll/[id]`: bảng phiếu, khoản, tệp đính kèm, hướng dẫn |
| `PY-IMP` | Import bảng công Excel, import hồ sơ lương, mẫu tải về |
| `PY-ADJ` | **Điều chỉnh lương** (nơi mới cho 6 endpoint chưa có UI; SUPER_ADMIN duyệt) — `CHƯA CÓ UI` |
| `PY-GUIDE` | Hướng dẫn hình ảnh |

### 2.3 Kế toán (`/accounting/*`) — mã `KT`
| Mã | Màn hình mới | Route giữ nguyên | Gộp từ |
|---|---|---|---|
| `KT-TQ` | Tổng quan: "Cần xử lý hôm nay" + 3 số tiền cấp + (SUPER_ADMIN) "Cần bạn duyệt" | `/accounting` (tab Tổng quan) + `/accounting/cofounder` | TaskInbox, Số liệu tổng hợp, CofounderDashboard |
| `KT-CXL` | Cần xử lý: hàng đợi việc (giao dịch ngân hàng chưa phân loại, hồ sơ chờ, tạm ứng tới hạn, điều chỉnh lương) | `/accounting/worklist` | BankWorklist, TaskInbox |
| `KT-DT` | Dòng tiền: bảng giao dịch + drawer phân loại/ghi nhận; trạng thái đồng bộ; Đồng bộ ngay | `/accounting/cashflow` | CashflowLive, một phần BankWorklist |
| `KT-HS` | Hồ sơ: một bảng, bộ lọc loại (Thu / Chi / Tạm ứng / Công nợ / Lương), Kỳ tra cứu; drawer chi tiết (tab Thông tin / Chứng từ / Tiền / Điều chỉnh / Lịch sử / Thao tác tiếp theo); wizard tạo/sửa 4 bước | `/accounting?tab=…` | AccountingWorkspace các tab, EntryWizard, HistoryTrail, FourStatusBar |
| `KT-DS` | Đối soát: hàng đợi + hồ sơ gợi ý + Khớp/Tạo mới/Để sau; import sao kê | `/accounting/bank` | BankReconciliation, StatementImportPanel |
| `KT-BC` | Báo cáo: xuất Excel giao dịch, số liệu kỳ, số dư sổ (chỉ khi đủ dữ liệu) | `/accounting/bank` (xuất), `/accounting/cofounder` (số) | AC-189 xuất Excel, bookBalances |
| `KT-TL` | Thiết lập: Tài khoản & quỹ (bookTreatment, kích hoạt), Kết nối ngân hàng (token/HMAC/polling/sync/pause), Hướng dẫn | `/accounting/accounts`, `/accounting/guide` | AccountCatalog, BankConnectionsPanel, GuidePanel |

### 2.4 Nhân sự — mã `HR`
| Mã | Màn hình | Route |
|---|---|---|
| `HR-LV` | Đơn nghỉ phép: danh sách, bộ lọc, duyệt/từ chối đơn lẻ & hàng loạt, lịch | `/leaves` |
| `HR-RP` | Báo cáo: tab Tổng quan hoạt động / Báo cáo công việc, kỳ, xuất | `/reports` |

### 2.5 Tổ chức — mã `ORG`
| Mã | Màn hình | Route |
|---|---|---|
| `ORG-ST` | Phòng ban & Đội nhóm: tab Cấu trúc / Người phụ trách, đồ thị 3D (tùy chọn), geofence | `/organization` |
| `ORG-ACC` | Tài khoản: danh sách + hành động dòng, tạo tài khoản, Ma trận quyền (tài liệu), Lịch ca & Giờ rảnh, Lưu trữ dữ liệu (khóa) | `/accounts` |

### 2.6 Hệ thống — mã `SYS`
| Mã | Màn hình | Route |
|---|---|---|
| `SYS-AUD` | Nhật ký: bộ lọc, drawer chi tiết | `/audit-log` |
| `SYS-SES` | Phiên đăng nhập (developer) | `/sessions` |
| `SYS-HLT` | Sức khỏe hệ thống (developer) | `/system-health` |
| `SYS-DEV` | Dev (developer) | `/dev` |

## 3. Thứ tự thanh điều hướng (đề xuất, cùng quy tắc vai trò hiện tại)
Bảng điều khiển · Kế toán (ACCOUNTANT, SUPER_ADMIN) · Công & Lương · Đơn nghỉ phép · Báo cáo · Phòng ban & Đội nhóm · Tài khoản · Nhật ký · Thư viện ảnh · Hướng dẫn · [Dev · Hệ thống · Phiên đăng nhập khi `isDeveloper`]. Mobile: 4 tab đầu theo vai trò + "Thêm".

## 4. Quy ước cột ma trận
`ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test`
- **ID** = ID dòng kiểm kê gốc (SH-/DB-/LR-/OA-/SY-/PY-/AC-/RB-).
- **Vị trí** = mã ở trên + vùng cụ thể, ví dụ `KT-HS › drawer › tab Tiền › nút "Ghi tiền"`.
- **Trạng thái bảo toàn** (chỉ dùng các giá trị này):
  - `GIỮ NGUYÊN` cùng chỗ, cùng hành vi;
  - `ĐỔI CHỖ` chuyển vị trí, hành vi y nguyên;
  - `GỘP` dùng chung một control/màn với mục khác, không mất khả năng;
  - `ẨN THEO QUYỀN` giữ nguyên, chỉ hiện theo vai trò như hôm nay;
  - `ĐANG HỎNG` hiện đang 404/chết/không tác dụng — giữ ý định, cần quyết định sửa;
  - `CHƯA CÓ UI` backend có, UI chưa — đề xuất chỗ mới;
  - `CẦN LÀM RÕ` nghiệp vụ chưa rõ (kèm câu hỏi).
  Không có giá trị "BỎ".
- **Test** = tên file test hiện có bao phủ dòng này, hoặc `CHƯA CÓ → <loại test đề xuất>`.

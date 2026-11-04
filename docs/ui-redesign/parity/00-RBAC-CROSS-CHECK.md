# 00 — Đối chiếu phân quyền tổng hợp (web-admin ↔ backend)

Ngày: 2026-11-03. Tổng hợp từ `inventory/01…08`, chỉ đọc source, không chạy. Mã dòng (SH-/DB-/LR-/OA-/SY-/PY-/AC-/RB-) trỏ về file kiểm kê tương ứng. **Không sửa gì**; mọi lệch quyền là quyết định riêng của chủ sản phẩm, redesign giữ nguyên hành vi hiện tại.

## 1. Mô hình vai trò thực tế (backend)
| Vai trò | Nguồn tạo | Quyền backend | Đăng nhập web |
|---|---|---|---|
| SUPER_ADMIN | cột legacy `User.role`; không cần `rbacRole` | bỏ qua mọi `requirePermission`; phạm vi toàn tổ chức; duy nhất: tạo tài khoản, đổi vai trò, GPS ngoài ca, kết nối ngân hàng, `bookTreatment`, duyệt/từ chối điều chỉnh lương, tạo/xóa/phát hành/thu hồi/mở lại kỳ lương (RB-001) | Có |
| ADMIN | seed `seed-and-backfill.js` | theo `RolePermission`; chỉ khóa/xóa/đặt lại mật khẩu tài khoản **do mình tạo**; không chạm IT/SUPER_ADMIN; `system.manage` **không được seed** nên Phòng ban/Geofence/Cài đặt có thể 403 (RB-002, RB-023, RB-286, RB-287) | Có |
| MANAGER | seed | phạm vi phòng ban/đội được gán; mobile có dashboard quản lý | **Không** — `login/page.tsx:104`, `lib/auth.ts:35` từ chối (RB-283) |
| ACCOUNTANT | **không seed** (tạo tay) | vào `/accounting`, `/bank-integration`, payroll (ACCOUNTING_ROLES); **`resolveScope` default-deny** → mọi đọc có phạm vi (`/admin/employees`, `/admin/dashboard`, `/admin/timesheet-range`, `/leaves`…) trả rỗng/403 (RB-007, RB-051); không đọc được audit log | Có |
| IT | **không seed** | **bỏ qua mọi `requirePermission`** (như SUPER_ADMIN) trừ các kiểm tra inline: bị chặn khỏi kế toán/lương/ngân hàng; quản lý tài khoản không đặc quyền; chủ `/admin/system/*`, `/admin/sessions/*` (RB-008) | Có |
| EMPLOYEE (hiện là `USER` trên UI) | seed | tự phục vụ (mobile) | Không |
| Cờ developer | tính toán: `DEV_TOOLS_ENABLED` + IT + username `vongoccuong` + id ∈ `DEV_USER_IDS` | mở `/dev/*`, `/admin/system/*`, `/admin/sessions/active`, tab Cài đặt "Máy chủ" (RB-010) | n/a |

## 2. Những gì mỗi vai trò thấy trên web hôm nay (nav thật = `LucianSideRail.NAV_ITEMS`)
| Vai trò | Thanh điều hướng | Vào được thêm bằng URL / thông báo | Bị chặn dù nav hiện |
|---|---|---|---|
| SUPER_ADMIN | 10 mục (không Dev/Hệ thống/Phiên) | — | tab Cài đặt "Máy chủ" (chỉ developer) |
| ADMIN | 8 mục | `/help` (ẩn nav nhưng link từ Hỗ trợ) | Phòng ban/Geofence/Cài đặt nếu thiếu `system.manage`; nút reset/khóa/xóa trên mọi dòng tài khoản (BE chỉ cho tài khoản mình tạo) (OA-xx, RB-287) |
| ACCOUNTANT | 4 mục: Bảng điều khiển, Công & Lương, Kế toán, Thư viện ảnh; **không có nút "Thêm" trên mobile** → không có Đăng xuất ở thanh dưới (SH §3.3) | `/leaves`, `/reports`, `/organization`, `/accounts` render nhưng API 403/rỗng | Bảng điều khiển hiện số 0/khung trống; tab "Kiểm tra chấm công" rỗng (RB-288, PY §9.2 #6) |
| IT (không developer) | 5 mục | **`/leaves`, `/reports`, `/organization`, `/accounts`, `/employees/*` đầy đủ chức năng** dù nav ẩn (RB-284); có thể duyệt nghỉ phép qua click thông báo | Kế toán/Lương 403 (đúng); `/sessions`, `/system-health`, `/dev` chỉ developer |
| IT + developer | 8 mục | — | — |
| MANAGER, EMPLOYEE | không vào được | — | nav/palette/NotificationCenter vẫn mô hình hóa MANAGER (code chết về thực tế) |

## 3. Lệch FE/BE phải được đưa vào ma trận (không tự sửa)
| # | Lệch | Mã | Hướng | Ghi vào ma trận |
|---|---|---|---|---|
| 1 | Web chặn MANAGER/EMPLOYEE ở màn đăng nhập dù server cấp token và backend/mobile hỗ trợ MANAGER | SH-040, RB-283 | UI chặn, BE cho | `CẦN LÀM RÕ` RB-366 |
| 2 | IT vượt mọi permission: duyệt nghỉ phép, sửa tổ chức/cài đặt/geofence, xóa dữ liệu GPS, qua URL | RB-284, LR §9, OA §9 | BE cho, UI ẩn | `CẦN LÀM RÕ` RB-367 |
| 3 | ACCOUNTANT bị `resolveScope` default-deny; nav vẫn đưa tới Bảng điều khiển/Chấm công/Thư viện ảnh | RB-288, PY-C01, DB §9 | UI hiện, BE rỗng | `CẦN LÀM RÕ` RB-364 |
| 4 | ADMIN: `system.manage` không seed; nút hành động dòng tài khoản hiện cho mọi dòng | RB-286, RB-287 | UI hiện, BE 403 | giữ nguyên + ghi chú |
| 5 | `POST /admin/sessions/:userId/revoke` chỉ cần IT, không cần developer, không bị `DEV_TOOLS_ENABLED` chặn | SY §9, RB-289 | BE rộng hơn UI | `CẦN LÀM RÕ` |
| 6 | `DELETE /admin/data/retention` sống, chỉ cần `users.manage`, **không ghi audit**; UI khóa | RB-301 | BE rộng hơn UI | `ẨN THEO QUYỀN` + câu hỏi |
| 7 | Audit log: SUPER_ADMIN không thấy `USER_FORCE_LOGOUT`, `USER_ATTENDANCE_MODE_CHANGE`, `ACCOUNTING_BANK_CREATE_ENTRY`…; UI không lọc được các action tài chính | RB-290, RB-291 | BE giàu hơn UI | `CẦN LÀM RÕ` RB-382 |
| 8 | Ma trận quyền trên `/accounts` là tài liệu tĩnh, sai với code (IT NONE/VIEW; không có cột ACCOUNTANT) | RB-292 | UI mô tả sai | giữ, ghi chú "không phải nguồn sự thật" |
| 9 | Web bỏ qua socket `force_logout`; `settings:updated` gửi sai phòng | RB-293, RB-300 | sự kiện không tới | `ĐANG HỎNG` |
| 10 | Payroll: text nói IT được cấp quyền, logic từ chối; test cũ còn kỳ vọng IT xem lương; `payrollRun` (chưa mount) cho IT | RB-285, PY-C09, RB-370 | copy/test lệch | `CẦN LÀM RÕ` |
| 11 | Kế toán: `/accounting/bank`, `/accounting/guide` không có gate client; 3 component trả `null` trắng trang cho vai trò bị cấm | AC §9 #1-2 | UI không nhất quán | `ĐANG HỎNG` (trạng thái không-có-quyền) |
| 12 | `canApproveNow` hard-code `true`, `selfApproval:false` trong context (D-01…D-04 chờ) | RB-386 | quy tắc chưa chốt | `CẦN LÀM RÕ` |
| 13 | Roster/chấm công lọc theo cột legacy `role IN (USER,STAFF,ADMIN,SUPER_ADMIN[,IT])` → MANAGER/ACCOUNTANT không bao giờ là dòng | RB-295 | BE | `CẦN LÀM RÕ` RB-378 |
| 14 | Avatar upload ghi file trước khi kiểm quyền; reset mật khẩu không thu hồi phiên 365 ngày | RB-305, RB-304 | BE | `CẦN LÀM RÕ` (bảo mật, ngoài phạm vi redesign) |

## 4. Quy tắc áp dụng cho thiết kế mới (từ bảng trên)
1. Danh sách mục nav và mảng `roles` **giữ nguyên** như `NAV_ITEMS` hôm nay (kể cả MANAGER trong mảng) cho tới khi câu hỏi #1 được trả lời.
2. Mọi màn hình có vai trò bị backend từ chối phải hiện **trạng thái "Không có quyền"** rõ ràng thay vì trang trắng hay số 0 (sửa #11, không đổi RBAC).
3. Nút mà backend sẽ 403 (ADMIN trên tài khoản không do mình tạo) **vẫn hiện** như hôm nay; chỉ thêm thông báo lỗi dễ hiểu — trừ khi chủ sản phẩm quyết định khác.
4. Không thêm đường vào UI cho năng lực backend ẩn (xóa dữ liệu GPS, thu hồi phiên) ngoài những gì đã có; chỉ đề xuất chỗ trong ma trận (`CHƯA CÓ UI`).
5. Payroll: duyệt độc lập, người lập ≠ người duyệt, SUPER_ADMIN duy nhất duyệt điều chỉnh — **không đổi**.

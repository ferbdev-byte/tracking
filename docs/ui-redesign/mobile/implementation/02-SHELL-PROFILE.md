# 02 — Khung, đăng nhập, Tôi, hệ thống, developer (prefix `MS`)

Ngày 2026-11-03 · nhánh `feat/calm-enterprise-redesign` · không commit. Artboard: `MobileLogin`, `MobileSystem`, `MobileProfile`, `MobileDev`. Nguồn: `parity/01-shell-login-profile.md`, `prototype/coverage-02-home-tracking.md` (M-LOGIN/M-SYS/M-NOTI), `prototype/coverage-04-pay-profile.md` (M-PROFILE/M-DEV).

File đã sửa: `App.tsx`, `src/screens/{LoginScreen,ProfileScreen,EditProfileModal,SupportModal,ExemptDaysModal}.tsx`, `src/components/login/{LoginCard,LoginHeader,RegistrationPanel}.tsx`, `src/components/{TermsGate,AccountSessionsSheet,AppUpdateNotice,AppReleaseInfo,BatteryOptimizationGuard,DeveloperLab,DiagnosticModal,VietnamClock}.tsx`, `src/services/{TokenStorage,PushNotifications}.ts`. Test: sửa `terms-consent`, `token-session-hardening`, `update-notice-ui`, `push-notifications`; **mới** `tests/shell-profile.test.cjs`. Không đụng `ParticleNetwork`, `PushNotificationsBridge`, `TermsService`, `UpdateService`, `SecurityService`, `MobileIdentity` (không cần).

Viết tắt test: `SP` = `shell-profile.test.cjs` (mới), `TC` = `terms-consent`, `TSH` = `token-session-hardening`, `UNU` = `update-notice-ui`, `PN` = `push-notifications`, `FND` = `mobile-foundation` (nhóm Nền). "GIỮ — không đổi" = hành vi và code không chạm trong mảng này.

## 1. Bảng ID

### A. Khởi động & khung app
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-001 | GIỮ — không đổi | `index.ts` | `background-service-lifecycle` | |
| MS-002 | GIỮ | `App.tsx` header axios | — | |
| MS-003 | GIỮ — restyle | `App.tsx` màn chờ: nền `canvas`, vòng chờ `navy`, nhãn "Đang khởi động FieldPulse…" | tsc | Splash giữ như cũ |
| MS-004 | GIỮ | `App.tsx` `ensureMigrated` | `background-*` | |
| MS-005 | GIỮ — restyle | `App.tsx` "Khởi tạo ứng dụng thất bại" (dangerText) + "Lỗi: …" (mono, sunken) + `ui/Button` "Thử lại" | tsc | |
| MS-006 | GIỮ | `App.tsx` `cleanOldData` | `gap004` (hỏng sẵn) | |
| MS-007 | GIỮ | `App.tsx` Alert "Lưu ý hệ thống" | — | |
| MS-008 | GIỮ + SỬA §5.4 | `App.tsx initializeApp`: `/auth/me` như cũ; **trước đó** `launchSessionDecision(countPendingSync)` → `endSessionOnLaunch()` khi kết quả là `logout` | `TSH` | xem MS-061 |
| MS-009 | GIỮ | `App.tsx` + `SecurityService` không đổi | — | |
| MS-010…MS-016 | GIỮ — không đổi | `App.tsx`, `SyncService`, `SocketClient` | như ma trận | |
| MS-017 | ĐỔI theo IA §0.2 — xong | `App.tsx` `<StatusBar style="dark" />` (cả màn chờ/lỗi) | `TSH` (static: không còn `style="auto"`) | Calm chỉ có giao diện sáng → chữ thanh trạng thái tối, kể cả máy để Dark |

### B. Điều hướng & tab (nhóm Nền làm, xem `01-FOUNDATION.md`)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-018…MS-029 | Nền — xong | `AppNavigator.tsx` | `FND` | Không sửa ở mảng này |
| MS-030, MS-031 | GIỮ — không đổi | `AppNavigator` | như ma trận | |
| MS-032 | GIỮ | `ConsentedTabs` | `TC` | |
| MS-033 | CHƯA CÓ UI → xong | `ProfileScreen` "Việc của tôi › Lịch sử check-in" → `navigate('CheckinHistory')` | `SP` | |
| MS-034 | CẦN LÀM RÕ → xong theo §5.1 | `ProfileScreen` "Nghỉ phép" → `LeaveScreen`, "Báo cáo ngày" → `ReportScreen` (mọi vai trò), "Danh bạ nhân sự" → `StaffScreen` khi role ∈ `DIRECTORY_ROLES` (MANAGER, ADMIN, SUPER_ADMIN, IT, ACCOUNTANT — các vai trò có `users.view`) | `SP` | Lối tắt ở Hôm nay/Đội do nhóm màn khác |
| MS-035 | GIỮ | file `.backup` | — | |

### C. Thông báo đẩy & deep link
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-036…MS-045 | GIỮ — không đổi | `PushNotificationsBridge.tsx`, `PushNotifications.ts` | `PN` | Thêm hàm đọc quyền (MS-091), không đổi đăng ký/huỷ/deep link |

### D. Cầu nối riêng tư
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-046…MS-048 | GIỮ — không đổi | `ShiftPrivacyBridge` | `shift-privacy`, `developer-gps-privacy` | Ngoài phạm vi file |

### E. Cổng điều khoản
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-049 | ĐANG HỎNG → xong (§5.4, backend đã mount) | `TermsService.loadTerms` (không đổi, khớp shape `GET /auth/terms`) + `TermsGate` trạng thái "Đang tải điều khoản…" (skeleton) | `TC` | Không còn khoá app vĩnh viễn do 404 |
| MS-050 | GIỮ — restyle | `TermsGate`: thẻ Calm, khiên navy, "FIELDPULSE / QUYỀN RIÊNG TƯ", "Minh bạch trước.\nĐồng hành sau.", các mục, "Phiên bản …" | `TC` | |
| MS-051 | GIỮ — restyle | ô chọn 22 px, vùng chạm 44 | `TC` | |
| MS-052 | ĐANG HỎNG → xong | "Đồng ý và tiếp tục" → `POST /auth/terms/accept {accepted:true, version}`; khoá tới khi tích; "Đang lưu xác nhận…"; lỗi lưu nội tuyến | `TC` | |
| MS-053 | GIỮ + thêm thông điệp | Lỗi: "Chưa tải được điều khoản…" (mạng/5xx/404) hoặc "Phiên đăng nhập không còn hiệu lực…" (401/403/không có tài khoản) + "Thử tải lại điều khoản" | `TC` (3 kịch bản lỗi + thử lại) | |
| MS-054 | GIỮ — restyle | "Không đồng ý · Đăng xuất" (nút viền danger) | `TC` | |
| MS-055 | GIỮ | `pauseUntilConsent` | `TC` | |
| MS-056 | GIỮ | biên nhận cache chỉ khi mạng/≥ 500 | `TC` | |

### F. Đăng nhập & đăng ký
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-057 | GIỮ | `LoginScreen` effect `remember_me` | `SP` | |
| MS-058 | GIỮ — restyle | `LoginHeader`: logo + "FieldPulse", "KHÔNG GIAN LÀM VIỆC CỦA BẠN", "Chào ngày mới." 28/36, câu phụ | `mobile-presentation` | |
| MS-059 | GIỮ — restyle | `LoginCard` ô "Tài khoản" có nhãn; ghi chú khi có "@" | `SP` | |
| MS-060 | GIỮ | ô "Mật khẩu" + nút 44 "Hiện/Ẩn mật khẩu" | — | |
| MS-061 | ĐANG HỎNG → xong (§5.4) | `TokenStorage.launchSessionDecision()` → `keep`/`logout`/`defer`: đọc `remember_me` (khoá giữ nguyên), cờ OTA `session_in_app_reload`, trạng thái ca `attendance_shift_status` (chỉ đọc; ACTIVE/ON_BREAK/BREAK/OVERTIME = ca mở) và số mục chờ (`countPendingSync` trong `App.tsx`: `getGpsDatabaseFullCounts` + `getUnsyncedLocations/Checkins/Attendances`, chỉ đọc). Ca mở hoặc còn mục chờ → giữ phiên + đặt `logout_after_shift_pending`; lần mở app đầu tiên khi ca đã đóng và hàng đợi trống → đăng xuất. `endSessionOnLaunch()` đăng xuất cục bộ ngay (xoá token, dừng GPS nền, xoá `user`), thu hồi phiên server + huỷ push chạy nền | `TSH` (ca mở ×3 trạng thái → giữ; đóng + 3 mục chờ → giữ; đóng + trống → đăng xuất; lỗi đọc hàng đợi/preference → giữ; OTA reload → giữ, cờ dùng 1 lần; mọi lần đăng xuất xoá cờ hoãn; boot không `await` thu hồi server) | Gợi ý dưới ô chọn nói rõ giữ phiên khi đang có ca/dữ liệu chờ |
| MS-062 | GIỮ — restyle | `ui/Button` lg "Đăng nhập" / "ĐANG XÁC THỰC..." | `TSH` (static), `SP` | |
| MS-063 | GIỮ, Alert → lỗi tại chỗ (artboard) | `LoginCard` `NoticeBox` "Vui lòng nhập đầy đủ thông tin." + rung | `SP` | |
| MS-064 | GIỮ, Alert → tại chỗ | "Đăng nhập thất bại" + thông điệp theo 401/403/5xx/timeout/email/Google | `SP` (401, 403) | Gõ lại xoá lỗi |
| MS-065 | GIỮ | hộp cảnh báo vàng sau 5 s | — | |
| MS-066 | GIỮ | `acceptSession` không đổi; hộp "ĐĂNG NHẬP THÀNH CÔNG" | `SP`, `TSH` | |
| MS-067, MS-068 | GIỮ | email Firebase / "Tiếp tục bằng Google" (nút secondary) | `mobile-identity` (hỏng sẵn) | Lỗi Google hiện tại chỗ |
| MS-069 | GIỮ | "Chưa có tài khoản? Đăng ký" (link 44) | — | |
| MS-070 | GỘP | "Gửi lại email xác minh" (khi có "@"), kết quả tại chỗ | — | |
| MS-071…MS-073 | GIỮ — restyle | `RegistrationPanel`: thẻ Calm, nút X 44 "Đóng đăng ký", ô có nhãn, lỗi tại chỗ, "Kiểm tra email của bạn" / "Đã xác minh · Về đăng nhập" / "Gửi lại email xác minh"; back Android đóng | tsc | |
| MS-074 | GIỮ | chạm ngoài ẩn bàn phím, iOS padding | — | |
| MS-075 | CẦN LÀM RÕ — giữ hành vi | rung gọi trực tiếp như cũ; lắc form tắt khi Reduce Motion | — | Đề xuất gắn rung theo Reduce Motion chưa quyết |

### G. Hồ sơ cá nhân (Tôi)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-076 | GIỮ — restyle | thẻ hồ sơ: avatar 64 (ảnh hoặc chữ đầu+cuối), họ tên, "MÃ: …" | `SP` | |
| MS-077 | ĐANG HỎNG → xong | `roleLabel()` (chữ hoa, chấp nhận chữ thường cũ): Nhân viên / Quản lý / Quản trị viên / Quản trị cấp cao / Kỹ thuật viên IT / Kế toán; chip "developer" | `SP` | |
| MS-078 | GIỮ + trạng thái | `/auth/me` như cũ; lỗi ≠ 401 → `StateView` "Chưa tải được hồ sơ mới nhất" + Thử lại, giữ hồ sơ trên máy; lần đầu chưa có gì → skeleton | `SP` | |
| MS-079 | GIỮ | chip "MỚI" + nhãn đọc ", có mục mới" | `SP` | |
| MS-080…MS-082 | GIỮ — restyle | "Tài khoản & bảo mật"; sheet "Đổi mật khẩu" 3 ô có nhãn, "Cập nhật mật khẩu" (câu thường), quy tắc | tsc | Logic/Alert đổi mật khẩu giữ nguyên |
| MS-083 | GIỮ | "Thông tin liên hệ" | `SP` | |
| MS-084, MS-085 | GIỮ | nhóm "Lương" → `SalaryList` / `PayrollList`; vai trò không có tab Lương thấy "Vai trò X không có tab Lương — xem phiếu của chính bạn tại đây." | `SP` | dùng `tabsForRole` |
| MS-086 | GIỮ | "Thông tin công việc" | `SP` | |
| MS-087, MS-088 | THEO QUYỀN — giữ | EXEMPT: "Giờ làm việc", hàng "Ngày nghỉ … (chạm để xem)" + chip "Chỉ xem" | `SP` | |
| MS-089 | CẦN LÀM RÕ — giữ | NORMAL: khu vực/lịch chữ cứng như cũ; "Giờ tiêu chuẩn" theo quy tắc thật (07:30–08:15, 11:30–13:00, 17:30; tăng ca 22:00) | `SP` | Thay "08:00 - 17:30" sai |
| MS-090 | GIỮ | "Thiết bị & phiên đăng nhập" → sheet | `SP` | |
| MS-091 | CẦN LÀM RÕ → xong §5.4 | `readPushPermission()` (OS thật; đọc lại khi focus/active) → chip "Đang bật"/"Đã tắt"/"Không xác định"; khi tắt: "Mở cài đặt thông báo của máy" (`Linking.openSettings`) | `PN`, `SP` | |
| MS-092 | CẦN LÀM RÕ — làm theo artboard | sheet "Quyền riêng tư": khung giờ + "Đọc lại điều khoản quyền riêng tư" (tải `/auth/terms`, hiện các mục, ngày đã đồng ý) | tsc | Nội dung là đề xuất trình bày |
| MS-093 | GỘP | `AppReleaseInfo` (thẻ "Phiên bản & cập nhật") | tsc | |
| MS-094 | GIỮ | `AppUpdateAction` (FieldButton) 4 nhãn | `UNU` | |
| MS-095 | THEO QUYỀN | "Dành riêng cho IT › Phòng kỹ thuật" | `SP` | |
| MS-096 | GIỮ, Alert → sheet (artboard) | sheet "Đăng xuất" [Hủy] [Đăng xuất] | `SP` | |
| MS-097 | GIỮ | `SyncService.logout` + xoá `remember_me` + reset Login; 2 Alert cảnh báo giữ | `SP`, `account-sessions` | |
| MS-098 | ĐỔI CHỖ — xong | dòng "OTA: … \| Runtime: …" chuyển vào `DeveloperLab` › "Thông tin bản cài" | tsc | |
| MS-099 | ĐANG HỎNG → xong | `ProfileScreen` bọc `ui/ScreenReveal` (tắt khi Reduce Motion); bỏ Animated 600 ms riêng | `mobile-motion` (ScreenReveal) | |

### H. Cập nhật hồ sơ
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-100…MS-102 | GIỮ — restyle | `EditProfileModal` → `ui/Sheet` "Cập nhật hồ sơ": hàng ảnh đại diện + "Tải ảnh lên", ô có nhãn, "Lưu thay đổi" (a11y "Lưu thay đổi hồ sơ") | tsc | PUT rồi upload như cũ; lỗi PUT hiện tại chỗ (sheet không đóng); Alert thành công/lỗi ảnh giữ |
| MS-103 | ĐANG HỎNG → xong | nút đóng `Sheet` (ink trên surface, 44, "Đóng cập nhật hồ sơ"); back Android đóng (`Modal.onRequestClose`) | tsc | |
| MS-104 | CẦN LÀM RÕ — giữ | ghi đè `role` thô + `isDeveloper:false` như cũ; `reloadProfile` ngay sau đó sửa lại | — | |

### I. Ngày nghỉ (EXEMPT, chỉ xem)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-105 | THEO QUYỀN — restyle | `ExemptDaysModal` → `ui/Sheet` "Ngày nghỉ" + "Nghỉ 4 Chủ nhật đầu tháng" | `SP` | |
| MS-106 | THEO QUYỀN | ‹ "Tháng M / YYYY" › (nút 44 có nhãn) + "Công chuẩn: N công" từ API | `SP` | Bỏ dữ liệu tháng cũ khi đổi tháng; chặn phản hồi trễ |
| MS-107…MS-109 | THEO QUYỀN | băng quy tắc; "Ngày nghỉ đã chọn (n)" (tháng cũ); "Chủ nhật nghỉ (4)" / "Ngày nghỉ bù tự động" dạng lưới 2 cột | `SP` | |
| MS-110 | THEO QUYỀN, Alert → tại chỗ | `StateView` loading / error "Không thể tải danh sách ngày nghỉ" + Thử lại | `SP` | |
| MS-111 | CHƯA CÓ UI (cố ý) | không có nút chọn/xoá; ghi "Chỉ xem: … (đã đóng từ 11/2026)" | `SP` (chỉ còn 2 nút tháng) | |

### J. Thiết bị & phiên
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-112 | GIỮ — restyle | `AccountSessionsSheet`: giới thiệu, skeleton, trống, lỗi (gồm 503) | `SP`, `account-sessions` | |
| MS-113 | GIỮ | "Tải lại danh sách" (44) | — | |
| MS-114 | GIỮ | thẻ phiên "· Máy này", Ghi nhận, Hoạt động gần nhất | `SP` | |
| MS-115 | GIỮ, Alert → xác nhận nội tuyến | "Đăng xuất phiên này?" + nhãn thiết bị; máy này: "bạn sẽ về màn Đăng nhập" | `SP` | |
| MS-116 | GIỮ | `X-Device-Label` | `account-sessions` | |

### K. Cập nhật ứng dụng
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-117…MS-121 | GIỮ — restyle | `AppUpdateNotice` sheet Calm: tiêu đề/mô tả, progressbar + "Đã tải N%", cảnh báo ca (warning tint), "Giữ đăng nhập và dữ liệu chờ đồng bộ.", [Để sau][Cập nhật ngay] / Thử lại / Đã hiểu / Tiếp tục sử dụng | `UNU` (+ cờ reload) | |
| MS-122 | GỘP — xong | ghi chú phát hành + bản cài/bản cập nhật/ngày nằm ở thẻ Tôi (`AppReleaseInfo`, mở/thu "Ghi chú phát hành"); bỏ khỏi sheet | tsc | |

### L. Cảnh báo hệ thống
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-123 | ĐỔI CHỖ — restyle | `BatteryOptimizationGuard` → `ui/Sheet` "Cần tắt tiết kiệm pin": 3 bước, cảnh báo, "Mở cài đặt Pin", "Bỏ qua, không nhắc lại"; X/scrim/back = nhắc lại lần sau | tsc | Props, khoá `battery_opt_prompt_dismissed`, intent không đổi |

### M. Developer / chẩn đoán
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-124 | THEO QUYỀN | `useDeveloperAccess` không đổi; mục chỉ hiện khi developer | `developer-access` | |
| MS-125 | THEO QUYỀN — restyle | `DiagnosticModal` = màn "Phòng kỹ thuật" (nút "Quay lại Tôi") với 2 tab "Phòng kỹ thuật" · "Chẩn đoán"; thẻ "Thông số & kiểm tra kỹ thuật", làm mới (44), tự làm mới 60 s, giờ đọc | `diagnostic-report`, `UNU` (static log) | Skeleton chỉ lần đầu; lần làm mới không thay cả màn bằng vòng chờ (trước đây xoá kết quả phép thử) |
| MS-126…MS-130 | THEO QUYỀN — restyle | 5 thẻ kv (chip trạng thái), nhật ký 50 dòng/bộ đệm, cuộn lồng 250 | `diagnostic-*` | |
| MS-131, MS-132 | THEO QUYỀN | "Sao chép / Chia sẻ" (handleCopy không đổi), "Xóa log" (Alert xác nhận giữ) | `diagnostic-report` | |
| MS-133, MS-134 | THEO QUYỀN — restyle | `DeveloperLab` thẻ "GPS riêng tư": chip trạng thái, "Dừng GPS và ẩn trên bản đồ"/"Bật lại GPS", "Xác nhận lại trạng thái GPS", thông điệp | `developer-gps-privacy` | |
| MS-135 | THEO QUYỀN | thẻ "Thông tin bản cài" (thiết bị, cấu hình/build, runtime·kênh, OTA) | tsc | |
| MS-136…MS-141 | THEO QUYỀN | "Phép thử (chỉ đọc)" 6 nút + "Đo lúc …" + lỗi | `developer-tools` (hỏng sẵn), `developer-device-probe` | |
| MS-142, MS-145 | THEO QUYỀN — không đổi | | như ma trận | |
| MS-143, MS-144 | CẦN LÀM RÕ — không làm | | | RB-266 chưa quyết |

### N, O, P. Lưu trữ, chuyển động/theme, cấu hình native
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-146 | GIỮ + mở rộng | `TokenStorage` không đổi logic token; thêm `REMEMBER_ME_KEY`, `markInAppReload`, `launchSessionDecision`, `LOGOUT_AFTER_SHIFT_KEY` (xoá trong `removeAuthToken`, lỗi xoá không ảnh hưởng kết quả) | `TSH` | Khoá token/`auth_session_blocked` giữ |
| MS-147, MS-148 | GIỮ — không đổi | | | |
| MS-149, MS-150 | GIỮ — không đổi | | `motion-preference` | MS-150 CẦN LÀM RÕ như cũ |
| MS-151…MS-161, MS-165 | Nền — xong | `ui/*`, `Field*` | xem `01-FOUNDATION.md` | Mảng này chỉ dùng lại |
| MS-162 | GIỮ | `FieldPulseLogo` trong `LoginHeader` | `mobile-presentation` | |
| MS-163 | GIỮ — không đổi | `DatePickerModal` | | Thuộc M-LEAVE |
| MS-164 | GIỮ (không dùng) — token hoá | `VietnamClock`: bỏ màu rời (navyTint/ink) | tsc | |
| MS-166 | CẦN LÀM RÕ → xong (backend có endpoint) | `ProfileScreen` "Hỗ trợ & báo lỗi" → `SupportModal` (Sheet): chọn loại BUG (mặc định)/FEEDBACK/ACCOUNT/OTHER, thông tin máy gửi kèm, ô mô tả ≤ 2000 + đếm, `POST /api/v1/support/report {category, message, appVersion ≤100, platform ≤50}`; 201 → "Đã gửi báo cáo"; 429 → "Tạm dừng gửi báo cáo" + câu của máy chủ; 400 → quy tắc ô; mạng/503 → lỗi; không giả lập thành công | `SP` | Bỏ nhãn ĐỀ XUẤT |
| MS-167…MS-173 | GIỮ — không đổi | `app.config.js`, `plugins/` không sửa | như ma trận | |

## 2. Thay đổi hành vi (chỉ mục đã quyết)
- **"Duy trì đăng nhập" (MS-061, §5.4):** tắt → lần mở app sau (khởi động lạnh) đăng xuất cục bộ ngay trước khi chọn màn đầu (xoá token, dừng GPS nền, xoá `user`/`attendance_shift_status`, **giữ** hàng đợi SQLite); thu hồi phiên server và huỷ push token chạy nền, khởi động không chờ mạng. **Không** đăng xuất khi ca đang mở hoặc còn điểm GPS/check-in/chấm công chờ gửi (hoặc không đọc được): giữ phiên, đặt `logout_after_shift_pending`, đăng xuất ở lần mở đầu tiên sau khi ca đóng và hàng đợi trống. "Cập nhật ngay" (OTA reload) không tính là mở lại. Khoá cũ giữ; khoá mới: `session_in_app_reload` (dùng một lần), `logout_after_shift_pending` (xoá khi đăng xuất bất kỳ).
- **Thanh trạng thái (MS-017):** `style="dark"` cố định.
- **Cổng điều khoản (MS-049/052/053):** chạy với `/auth/terms*` thật; 401/403/thiếu tài khoản nói "Phiên đăng nhập không còn hiệu lực…".
- **Nhãn vai trò (MS-077)**, **lối vào Nghỉ phép/Báo cáo/Lịch sử/Danh bạ/Lương từ Tôi (MS-033/034, §5.1)**, **thông báo đẩy theo quyền thật (MS-091)**, **Hỗ trợ gửi thật (MS-166)**, **Reduce Motion ở Tôi (MS-099)**, **nút đóng sửa hồ sơ (MS-103)**.
- Theo artboard: lỗi đăng nhập/đăng ký, lỗi tải ngày nghỉ, xác nhận đăng xuất và thu hồi phiên chuyển từ Alert sang hiển thị tại chỗ / sheet (cùng câu chữ). Ghi chú phát hành chuyển từ sheet cập nhật sang thẻ "Phiên bản & cập nhật".

## 3. Kiểm bằng mắt (bản web Expo / máy)
- [ ] Đăng nhập: nền `#F6F7F9`, thẻ trắng; bấm "Đăng nhập" khi trống → hộp đỏ "Vui lòng nhập đầy đủ thông tin."; sai mật khẩu → "Đăng nhập thất bại" tại chỗ; gợi ý dưới "Duy trì đăng nhập" đổi theo ô chọn.
- [ ] Tắt "Duy trì đăng nhập", đăng nhập, vuốt tắt app, mở lại → về Đăng nhập; bật → vào thẳng. Đang trong ca (hoặc offline có điểm chờ) → mở lại vẫn vào app, kết thúc ca + đồng bộ xong rồi mở lại → về Đăng nhập. "Cập nhật ngay" không đăng xuất.
- [ ] Thanh trạng thái chữ tối khi máy để Dark mode.
- [ ] Tài khoản chưa đồng ý điều khoản → cổng Calm, tải được nội dung, tích → "Đồng ý và tiếp tục" mở tab.
- [ ] Tôi (USER): Nghỉ phép/Báo cáo ngày/Lịch sử check-in mở đúng màn; không có Danh bạ; nhãn "Nhân viên". MANAGER: "Quản lý", có Danh bạ, dòng "không có tab Lương".
- [ ] Tắt thông báo của app trong Cài đặt máy → quay lại Tôi thấy "Đã tắt" + nút mở cài đặt.
- [ ] Hỗ trợ: chọn loại, gửi → "Đã gửi báo cáo"; gửi 6 lần trong 10 phút → hộp vàng "Bạn đã gửi quá nhiều báo cáo…".
- [ ] Ngày nghỉ (EXEMPT): sheet, 4 Chủ nhật, đổi tháng; không có nút chọn/xoá.
- [ ] Phòng kỹ thuật (developer): 2 tab, chẩn đoán làm mới không xoá kết quả phép thử.
- [ ] Bật Giảm chuyển động: Tôi vào màn không trượt; sheet mở tức thì.

## 4. Kết quả
- `npx tsc --noEmit`: 0 lỗi.
- `node tests/*.cjs`: 26/26 pass (gồm `shell-profile` mới và `home-shift` của nhóm Ca làm).
- `npx tsx tests/*.ts`: 8 pass; 7 hỏng sẵn như mốc (`developer-tools`, `gap001-mobile-sqlite-ownership`, `gap002b-sync-403-quarantine`, `gap004-retention-and-retry`, `mobile-identity`, `syncLocationsOnly`, `watchdog`). Không thêm fail.
- Không chạy được kiểm bằng mắt: không có bản web Expo đang chạy (cổng 4720 là canvas thiết kế), quy tắc không cho tự `expo start`.

## 5. Bỏ qua & rủi ro
- Bỏ qua: chip "2 chờ duyệt" cạnh Nghỉ phép (MANAGER) và trạng thái "Ngoại tuyến / N mục chờ" + "Cần mạng" ở Tôi (cần đếm hàng đợi/mạng — không có nguồn sẵn ở màn này); màn "Hệ thống & quyền" của `MobileSystem` là catalog prototype, không có route — các hộp của nó nằm đúng nơi (cập nhật, pin, điều khoản, thông báo ở Tôi).
- Rủi ro: (1) "Ca mở" đọc từ `attendance_shift_status` trên máy; nếu máy mất trạng thái này (xoá dữ liệu) mà server còn ca mở và hàng đợi trống thì vẫn đăng xuất — `syncShiftFromServer` chỉ chạy sau đăng nhập. Điểm chờ của tài khoản khác trên cùng máy (đếm toàn bảng `locations`) cũng làm hoãn đăng xuất — chọn hướng an toàn. Hệ điều hành tự giết app ngoài ca vẫn tính là mở lại. (2) Danh bạ hiện theo vai trò (`DIRECTORY_ROLES`), máy chủ vẫn quyết `users.view`; vai trò RBAC tuỳ chỉnh sẽ không thấy lối vào. (3) Sheet sửa hồ sơ/hỗ trợ có ô nhập trong `Modal` trong suốt — trên Android cần xem bàn phím không che nút (cùng cách "Đổi mật khẩu" đã dùng).

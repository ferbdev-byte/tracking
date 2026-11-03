# 03 — Hôm nay, Ca làm & GPS, tăng ca, lịch sử (mảng 02, `MT`)

Ngày: 2026-11-03 · Nhánh `feat/calm-enterprise-redesign` · không commit. Căn cứ: `_RULES.md`, `01-FOUNDATION.md`, `00-BACKEND.md`, `MOBILE-TARGET-IA.md` §5, `parity/02-home-tracking.md`, `prototype/coverage-02-home-tracking.md`, artboard `MobileHome`, `MobileShift`, `MobileHistory`.

File đã sửa (đường dẫn dưới `apps/mobile/`): `src/screens/{HomeScreen,TrackingScreen,CheckinHistoryScreen}.tsx`, `src/components/home/{HomeDashboard,WeatherCard}.tsx`, `src/components/tracking/{ShiftStartPanel,TrackingInstrument}.tsx`, **mới** `src/components/tracking/ShiftStatusChips.tsx`, `src/components/ShiftPrivacyBridge.tsx`, `src/services/{ShiftPrivacy,BackgroundTasks,AttendanceQueue}.ts`, `plugins/withGpsPrivacyDeadline.js` (bắt buộc cho tăng ca trên Android — xem §2), test `tests/{mobile-presentation,shift-privacy,background-gps-reliability,background-service-lifecycle,native-privacy-deadline}.test.cjs`, **mới** `tests/home-shift.test.cjs`.
Không đổi: schema SQLite, khóa AsyncStorage/SecureStore, cơ chế retry/cách ly, socket, heartbeat (mã), `ShiftRestore`, `SocketClient`, `Weather`, `LocationQueue`, `LocationKalmanFilter`, `CheckinQueue`, `SyncService`, `utils/trackingPolicy.ts`, `app.config.js`.

## 1. Bảng ID

| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MT-001 | GIỮ (nhóm Nền) | `AppNavigator` tab `HomeTab` "Hôm nay" | `mobile-foundation` | Đã làm ở 01 |
| MT-002 | GIỮ — restyle | `HomeDashboard` đầu trang: logo + "FieldPulse" + nút avatar 44 "Mở hồ sơ cá nhân" → `ProfileTab` | `mobile-presentation` | |
| MT-003 | GIỮ — restyle | `HomeDashboard` "Chào {tên}," + tiêu đề theo ca + "Thứ…, dd/mm/yyyy" | `mobile-presentation` (không emoji) | Bỏ 👋 (coverage C8) |
| MT-004 | GIỮ + mở rộng | `HomeDashboard` thẻ "Ca làm hôm nay" + `Chip` Chưa vào ca / Trong ca / Tạm nghỉ / Tăng ca / Đã kết thúc | `mobile-presentation` | ENDED: "Đã kết thúc", gợi ý "Ca gần nhất đã kết thúc" (không biết ngày của ENDED trên máy) |
| MT-005 | GIỮ | `HomeScreen.elapsedLabel()` (chặn 17:30, tăng ca 22:00, trừ tạm rời) | `home-shift` (6 ca) | Tăng ca xét cả mốc `attendance_shift_overtime_start` (khi tạm rời trong tăng ca vẫn chặn 22:00, như backend) |
| MT-006 | GIỮ | `HomeDashboard` dòng gợi ý theo trạng thái | `mobile-presentation` | |
| MT-007 | SỬA theo §5.4 — xong | Hôm nay "Bắt đầu ca" → `navigate('TrackingTab', { startShift })` → `TrackingScreen` effect chạy **đúng** `handleStartShift` (quyền → GPS → API → lưu/hàng đợi); khoá ngoài 07:30–08:15 (IT không), "Mở Ca làm"/"Mở Ca làm để tiếp tục" khi trong ca, "Xem lịch sử check-in & ca" khi ENDED | `home-shift` (nhận 1 lần, xoá param, không chạy khi ca mở/yêu cầu cũ >60 s/chưa có user), `mobile-presentation` (khoá + cảnh báo) | Bỏ hiệu ứng giả |
| MT-008 | GIỮ — restyle | `HomeDashboard` dòng đồng bộ trong thẻ ca + banner offline đầu trang | `mobile-presentation` | |
| MT-009 | GIỮ | `HomeDashboard` cảnh báo quyền vị trí (chỉ kiểm, không hỏi) | `mobile-presentation` | |
| MT-010 | GIỮ | Lối tắt "Phiếu lương" + chấm, nhãn đọc "…, có phiếu mới chưa xem" | `mobile-presentation` | |
| MT-011 | GIỮ | Lối tắt "Bảng công" + chấm | `mobile-presentation` | |
| MT-012 | GIỮ | Lối tắt "Xin phép" → `LeaveScreen` | `mobile-foundation` (route) | |
| MT-013 | GIỮ | Lối tắt "Báo cáo" → `ReportScreen` | `mobile-foundation` | |
| MT-014 | GIỮ (theo quyền) | Lối tắt "Nhân sự" khi `role !== 'EMPLOYEE'` | `mobile-presentation` | |
| MT-015 | GIỮ | `HomeScreen.checkPayrollAlerts` (id mới nhất ≠ `last_seen_*`) | `mobile-presentation` (hiển thị) | Khoá lưu không đổi |
| MT-016 | GIỮ + sửa đích | Thẻ "Nhịp hoạt động" → đánh dấu đã đọc → `navigate('SalaryList', noticeTarget())` (`{slipId}` hoặc `{month, year}` đọc từ nội dung, `tab:'payroll'` cho bảng công, `notificationId`) | `home-shift` (3 ca) | Theo yêu cầu nhóm Lương (màn đích nhận param). Lỗi tải thông báo → `StateView` lỗi + Thử lại (không che thành trống, 429 nói "thử lại sau") |
| MT-017 | GIỮ | Thẻ trống "Mọi thứ đã sẵn sàng"/"Ca làm của bạn đang mở" | `mobile-presentation` (không hiện khi lỗi) | |
| MT-018 | GIỮ — restyle | `Card` "Công việc có nhịp. Riêng tư có ranh giới." → `TrackingTab` | tsc | |
| MT-019 | GIỮ + a11y | Kéo làm mới + nút "Làm mới" (44) | `mobile-presentation` | Nút là lối thay thế cử chỉ |
| MT-020 | GIỮ | `useFocusEffect` + `payroll-data-changed`; thêm làm mới mỗi 60 s (đồng hồ, khoá khung vào ca) | tsc | |
| MT-021 | GIỮ | Hiệu ứng vào trang + `ScreenReveal` (tắt khi Giảm chuyển động) | `mobile-motion`, `motion-preference` | |
| MT-022 | GIỮ — restyle | `WeatherCard` (khu vực, mô tả, nhiệt độ, `Chip` "Dữ liệu cũ…", lỗi) | `weather` | |
| MT-023 | GIỮ | `WeatherCard` logic cập nhật không đổi | `weather` (dây nối nguồn) | `canCollectLocation` nay gồm cả tăng ca/không ca — đúng phạm vi "chỉ khi được ghi GPS" |
| MT-024 | GIỮ — đổi hộp | "Nơi tôi đang ở" → `Sheet` "Thời tiết nơi bạn đang ở" ["Hủy","Cập nhật một lần"] (thay `Alert`) | `weather` | Cùng câu chữ, cùng hành vi |
| MT-025 | GIỮ | Liên kết "MET Norway · CC BY 4.0" (44) | tsc | |
| MT-026 | GIỮ (nhóm Nền) | Tab `TrackingTab` | `mobile-foundation` | |
| MT-027 | SỬA theo §5.4 — xong | `ShiftStartPanel` thẻ "Ca làm & quyền riêng tư": Vào ca / GPS ghi / Nghỉ trưa / Kết thúc / Tăng ca lấy từ `ShiftPrivacy.SHIFT_HOURS` (không còn "08:00 - 17:30"); 2 biến thể ghi chú (cờ không cần ca) | `mobile-presentation`, `shift-privacy` (chuỗi giờ = mốc quy tắc) | |
| MT-028 | GIỮ + khoá | Nút "Bắt đầu ca làm" (`Button` lg) khoá + cảnh báo ngoài khung (IT bỏ qua); bước tải hiện trên nút; lỗi 400/403/409/422 "Chưa được vào ca"; ngoại tuyến → hàng đợi (logic không đổi) | `tracking-admission-order`, `mobile-presentation` | |
| MT-029 | GIỮ | `requestPermissions` không đổi | tsc | |
| MT-030 | GIỮ | Không đổi | `tracking-admission-order` | |
| MT-031 | GIỮ | Không đổi | — | |
| MT-032 | GIỮ — restyle | "Đang trong ca làm," + tên + giờ · ngày | tsc | |
| MT-033 | GIỮ — restyle | `TrackingInstrument` nhận `collecting` (= `canCollectLocation()`), không còn suy từ `policy` → tăng ca sau 17:30 hiện "CÓ TÍN HIỆU VỊ TRÍ" | `mobile-presentation` (4 trạng thái) | |
| MT-034 | GIỮ + phản hồi | Nút "Đồng bộ dữ liệu" → dòng phản hồi trong thẻ (offline / "Đã yêu cầu đồng bộ…tối đa 60 s"), vẫn `syncAll` (khoá/backoff không đổi) | `mobile-presentation` | Thay `Alert` "Ngoại tuyến" bằng dòng tại chỗ (coverage C6) |
| MT-035 | GIỮ | `updateElapsedTime` mỗi giây | tsc | Chặn 22:00 khi có mốc tăng ca |
| MT-036 | GIỮ + mở rộng | Dòng chính sách: nghỉ trưa / trong giờ GPS / ngoài giờ / tăng ca tới 22:00 | `home-shift` (không còn chữ giờ cứng) | Hiện cho mọi trạng thái trong ca |
| MT-037 | GIỮ + khoá dev | "Check-in ảnh" khoá ngoài giờ GPS và khi developer tạm dừng GPS (+ lý do) | tsc | Trước: bấm được rồi báo lỗi khi dev pause |
| MT-038 | GIỮ — restyle | Lớp camera: tiêu đề, hướng dẫn, 2 dòng, X (44, có nhãn), "Chụp ảnh" | tsc | Bỏ BlurView/gradient |
| MT-039 | GIỮ — restyle | Xem trước "XÁC NHẬN CHECK-IN/TĂNG CA", "Tải lên" (bước), "Chụp lại", "Hủy", màn kết quả | tsc | |
| MT-040 | GIỮ | `confirmAndUploadCheckin` không đổi | `gap002b-filesystem-cleanup` | |
| MT-041 | GIỮ | Check-in trong OVERTIME không khoá theo khung (máy chủ vẫn 403 sau 17:30) | — | Câu hỏi mở giữ nguyên |
| MT-042 | GIỮ (CẦN LÀM RÕ) | Nhánh `handleCapturePhoto('OVERTIME')` giữ, chưa có nút | — | Không tự quyết |
| MT-043 | GIỮ + khoá offline | "Tạm rời ca" khoá khi ngoại tuyến + ghi chú (handler vẫn kiểm) | tsc | |
| MT-044 | GIỮ | Dải "ĐANG TẠM RỜI CA (GPS TẠM DỪNG)" / "NGHỈ TRƯA…" + "Tiếp tục làm việc" (khoá + lý do khi ngoài khung) ; offline → hàng đợi RESUME | `tracking-admission-order` | Tiếp tục ≥17:30 được phép với ca tăng ca (như backend `endBreak`) |
| MT-045 | GIỮ | `confirmAfternoonResume` (cũng ghi khi tiếp tục trong khung tăng ca) | `shift-privacy` | |
| MT-046 | SỬA theo §5.3 — xong | Dải "ĐANG TĂNG CA · GPS THEO DÕI ĐẾN 22:00"; GPS thật sự ghi tới 22:00: `canCollectLocation`/`trackingWindowOpen`, `enforceLocalPrivacy` (ENDED lúc 22:00), tác vụ nền (lọc từng điểm), `startBackgroundTracking`, `startForegroundWatch`, hạn chót native Android | `shift-privacy`, `background-gps-reliability`, `background-service-lifecycle`, `native-privacy-deadline` | Heartbeat chạy theo ca mở (không đổi mã) → tới 22:00 |
| MT-047 | GIỮ | "Kết thúc ca" → "Xác nhận / Kết thúc ca làm việc hôm nay?" | tsc | |
| MT-048 | GIỮ | ACTIVE sau 17:30: nút khoá "Ca đã kết thúc lúc 17:30" + ghi chú | tsc | |
| MT-049 | GIỮ + câu mới | Nhắc 17:15/17:25, thêm "Cần làm thêm: bấm "Bắt đầu tăng ca" trước 17:30." | tsc | |
| MT-050 | GIỮ — restyle | "Nhật ký hoạt động" (ảnh, giờ, vị trí/"Vị trí không xác định", `Chip` trạng thái) + "Lịch sử →" | `home-shift` (lối vào) | Nhãn "Lỗi mạng" cho bản ghi cách ly giữ nguyên (C9) |
| MT-051 | GỘP (giữ) | Thẻ "Mẹo duy trì GPS khi khóa máy" restyle; nút đóng 44 có nhãn | tsc | |
| MT-052 | GIỮ | `BatteryOptimizationGuard` không đổi | — | Ngoài phạm vi file |
| MT-053 | GIỮ (theo quyền) | Nút "DIAGNOSTIC ACTIVE" (không ⚡) ở đầu Ca làm, chạm 5 lần/2 s | `home-shift` (không ⚡) | |
| MT-054 | GIỮ | Hộp "Lỗi khởi động ca" không đổi | tsc | |
| MT-055 | GIỮ | `checkExistingShift` không đổi | `tracking-admission-order` | |
| MT-056 | GIỮ | Theo dõi tiền cảnh; cổng giờ nay tôn trọng tăng ca | `tracking-foreground-recovery` | |
| MT-057 | GIỮ | `handleAppStateChange` không đổi | `tracking-foreground-recovery` | |
| MT-058 | GIỮ | NetInfo → `syncAll` + tải nhật ký | — | |
| MT-059 | SỬA theo §5.4 — xong | `canCollectLocation`: user có `allowTrackingWithoutShift` và không có ca mở → ghi trong 07:30–11:30/13:00–17:30, tôn trọng dev pause, không khi tạm rời; `ShiftPrivacyBridge` (toàn app, 10 s + khi active) bật/tắt GPS nền + vòng đồng bộ, không heartbeat; chip "GPS đang ghi · không cần ca" | `shift-privacy` (8 mốc), `home-shift` (chip) | Không phụ thuộc việc mở tab Ca làm |
| MT-060 | GIỮ (theo quyền) | Dev pause chặn mọi nhánh mới; chip "GPS tạm dừng (Phòng kỹ thuật)" | `developer-gps-privacy`, `shift-privacy` | |
| MT-061 | SỬA theo §5.4 — xong | Lối vào Lịch sử: nút đầu Ca làm, "Lịch sử →" nhật ký, thẻ đã kết thúc (Ca làm + Hôm nay); `ScreenHeader` "Quay lại Ca làm" khi `from:'shift'` | `home-shift`, `mobile-foundation` (route) | Lối từ Tôi do nhóm 01/04 |
| MT-062 | SỬA theo §5.4 — xong | `CheckinHistoryScreen`: nhóm theo ngày giờ VN, `positionLabel` "Không có vị trí GPS" (null/0,0/locationUnavailable), dấu giờ/toạ độ trên ảnh, `Chip` đồng bộ, `Sheet` chi tiết, trạng thái tải/lỗi/trống/cần đăng nhập; tóm tắt vào/kết thúc ca theo ngày (ĐỀ XUẤT) từ `getAttendanceTimeline` (chỉ đọc SQLite) | `home-shift`, `checkin-photo-retention-cleanup` | |
| MT-063 | GIỮ | `ShiftPrivacyBridge` lịch 13:00/13:05/13:10 không đổi | — | |
| MT-064 | GIỮ | Deep link PRIVACY_RESUME → Ca làm | `push-notifications` | |
| MT-065 | GIỮ | Foreground service "FieldPulse — Đang theo dõi vị trí" | `background-gps-reliability` | |
| MT-066 | SỬA theo §5.4 — xong | Hộp "Khung giờ làm việc": "…trong khung giờ 07:30 - 11:30, 13:00 - 17:30; ca đã đăng ký tăng ca được ghi tới 22:00." | `home-shift` (không còn 08:00 - 17:30) | |
| MT-067 | GIỮ | Không đổi | — | |
| MT-068 | GIỮ | `ShiftRestore` không đổi | — | |
| MT-069 | GIỮ + tăng ca | Tác vụ nền: điểm 17:30–22:00 hợp lệ khi có mốc tăng ca; dừng khi qua khung | `background-gps-reliability` (dùng `ShiftPrivacy` thật) | |
| MT-070 | GIỮ | `startBackgroundTracking` (High, 3 s, 2 m; Android chỉ khi hiển thị) + `fieldPulseOvertimeDeadline` khi tăng ca | `background-service-lifecycle` | |
| MT-071 | GIỮ | Dừng nền không đổi; thêm dừng khi user không ca ra khỏi khung | `background-gps-reliability` | |
| MT-072 | GIỮ + tăng ca | Plugin native: 11:30 / 17:30; ca tăng ca tới mốc ≤ 22:00 cùng ngày | `native-privacy-deadline` | Xem §2 |
| MT-073 | GIỮ | Heartbeat không đổi (chạy khi ca ACTIVE/OVERTIME → tới 22:00) | — | |
| MT-074 | GIỮ | Không đổi | `syncLocationsOnly` (hỏng sẵn) | |
| MT-075 | GIỮ | Không đổi | `watchdog` (hỏng sẵn) | |
| MT-076 | GIỮ | Không đổi | `gap004` (hỏng sẵn) | |
| MT-077 | GIỮ | Không đổi (máy chủ nay nhận điểm tăng ca/không ca) | `syncLocationsOnly` (hỏng sẵn) | |
| MT-078 | GIỮ | Không đổi | — | |
| MT-079 | GIỮ | Không đổi | `gap002b-sync-403` (hỏng sẵn) | |
| MT-080 | GIỮ | Schema không đổi (chỉ thêm truy vấn đọc) | `gap003-sqlite-schema-upgrade` | |
| MT-081 | GIỮ | Không đổi | `checkin-photo-retention-cleanup` | |
| MT-082 | GIỮ (CẦN LÀM RÕ) | Không đổi | — | |
| MT-083 | GIỮ | Không đổi | — | |
| MT-084 | GIỮ | Không đổi | `gap001` (hỏng sẵn) | |
| MT-085 | GIỮ | Không đổi | `developer-gps-privacy` | |
| MT-086 | GIỮ | `emitLocationUpdate` dùng `canCollectLocation` (nay gồm tăng ca) | `socket-lifecycle` | Server vẫn bỏ vị trí socket sau 17:30 (00-BACKEND rủi ro) |
| MT-087 | ĐỔI theo §5.3/§5.4 | `canCollectLocation`: + tăng ca tới 22:00, + không cần ca có cờ | `shift-privacy` | |
| MT-088 | ĐỔI theo §5.3 | `enforceLocalPrivacy`: ENDED lúc 17:30, hoặc 22:00 với ca tăng ca | `shift-privacy` | |
| MT-089 | GIỮ | Không đổi | `tracking-admission-order` | |
| MT-090 | GIỮ | Không đổi | `token-session-hardening` | |
| MT-091 | GIỮ | Không đổi | `background-gps-reliability` | |
| MT-092 | GIỮ | `trackingPolicy.ts` không đổi; mốc hiển thị/tăng ca ở `ShiftPrivacy.SHIFT_TIMES` | `shift-lifecycle-mobile`, `shift-privacy` | |
| MT-093 | GIỮ | Không đổi | `motion-preference` | |
| MT-094 | GIỮ | Không đổi (lý do bỏ điểm giữ tên) | `diagnostic-counts` | |
| MT-095 | GIỮ | Không đổi | `weather` | |
| MT-096 | GIỮ (CẦN LÀM RÕ) | `HomeScreen.backup.tsx` không đụng | — | |
| MT-097 | THÊM — xong | Ca làm: "Bắt đầu tăng ca" (17:00–17:29, ACTIVE, có mạng) → xác nhận → `POST /attendance/overtime/start` → lưu `attendance_shift_overtime_start` + OVERTIME → khởi động lại dịch vụ với hạn chót 22:00 | `home-shift`, `shift-privacy` (khung 17:00–17:29) | Lỗi máy chủ hiện nguyên văn |
| MT-098 | GIỮ | Không đổi | `background-service-lifecycle` | |
| MT-099 | GIỮ | Chuỗi quyền không đổi | — | |
| (§5, IA §1) "Việc hôm nay" | THÊM — xong | `HomeScreen.buildTodos` + khối trong `HomeDashboard`: báo cáo ngày chưa gửi (`GET /reports`, ngày VN), đơn nghỉ của tôi đang chờ, đơn cần duyệt (MANAGER/ADMIN/SUPER_ADMIN, `GET /leaves` theo phạm vi), công việc mở (`fetchTasks`) | `home-shift`, `mobile-presentation` | 403 = bỏ dòng; cả báo cáo + đơn nghỉ lỗi → lỗi + Thử lại |
| (§5) chip trạng thái | THÊM — xong | `ShiftStatusChips` (GPS · đồng bộ/ngoại tuyến · khung riêng tư) đầu Ca làm | `home-shift` (12 ca) | Chỉ diễn giải, không bật/tắt GPS |

## 2. Thay đổi hành vi (chỉ mục đã quyết định)
- **§5.3 tăng ca:** nút "Bắt đầu tăng ca" (API có sẵn). Ca có mốc tăng ca (`attendance_shift_overtime_start`, đã được lưu sẵn bởi `ShiftRestore`/`checkExistingShift`; OVERTIME thiếu mốc coi như 17:00) được ghi vị trí 17:30–22:00 cùng ngày (vẫn cần xác nhận chiều, vẫn dừng khi tạm rời/dev pause), tự kết thúc trên máy lúc 22:00. Ca thường không đổi (17:30).
- **Android native (plugin, bắt buộc):** `withGpsPrivacyDeadline` thêm trường `fieldPulseOvertimeDeadline` vào `LocationTaskOptions` và cho hạn chót native kéo tới mốc đó (≤ 22:00 cùng ngày) chỉ khi JS gửi (ca tăng ca); mọi lần đăng ký đặt lại. Bản `node_modules/expo-location` đã vá bởi plugin cũ sẽ báo lỗi rõ khi prebuild (cần cài lại gói) thay vì giữ hạn 17:30 im lặng. Không sửa `app.config.js`, `android/`.
- **§5.4 không cần ca:** user có `allowTrackingWithoutShift` được ghi GPS trong 07:30–11:30/13:00–17:30 khi không có ca mở; `ShiftPrivacyBridge` tự bật/tắt GPS nền + vòng đồng bộ (không heartbeat vì máy chủ cần ca).
- **§5.4 Hôm nay:** "Bắt đầu ca" bắt đầu ca thật (qua luồng của Ca làm), khoá ngoài 07:30–08:15 (IT không). Giờ hiển thị từ `SHIFT_HOURS`. Lịch sử có lối vào và không crash dòng không GPS.
- **Đề xuất đã duyệt:** "Việc hôm nay" (thêm 2 GET `/reports`, `/leaves` + `fetchTasks` mỗi lần focus/làm mới), lỗi thông báo lương hiện thành lỗi, thẻ thông báo mở `SalaryList` đúng phiếu, tóm tắt ca theo ngày trong Lịch sử (dữ liệu trên máy).
- Nhỏ: "Đồng bộ dữ liệu" phản hồi tại chỗ thay `Alert` ngoại tuyến; hộp thời tiết thành `Sheet`; check-in/tạm rời/tiếp tục khoá kèm lý do thay vì bấm rồi báo lỗi.

## 3. Kiểm bằng mắt (bản web Expo)
- [ ] Hôm nay: thẻ ca có chip đúng trạng thái; 07:30–08:15 nút "Bắt đầu ca" bật → mở Ca làm và chạy các bước "Kiểm tra quyền… / Đang lấy vị trí GPS…"; ngoài khung nút khoá + câu cảnh báo; IT luôn bật.
- [ ] Hôm nay: dòng quy tắc giờ "Vào ca 07:30–08:15 · GPS ghi … · tăng ca … 22:00"; không còn "08:00 - 17:30", không emoji.
- [ ] Hôm nay: "Việc hôm nay" (đang tải / trống / lỗi + Thử lại / các dòng chạm được); quản lý thấy "Đơn nghỉ cần bạn duyệt".
- [ ] Hôm nay: mất mạng → banner vàng đầu trang + dòng đồng bộ; thông báo lương lỗi → thẻ lỗi, không "Mọi thứ đã sẵn sàng"; chạm thẻ thông báo → Lương đúng tháng.
- [ ] Ca làm: 3 chip GPS / đồng bộ / riêng tư; nút lịch sử ở đầu; developer thấy "DIAGNOSTIC ACTIVE".
- [ ] Ca làm 17:00–17:29 (ACTIVE): "Bắt đầu tăng ca" → hộp xác nhận → dải "ĐANG TĂNG CA · GPS THEO DÕI ĐẾN 22:00", chip "GPS đang ghi · tăng ca tới 22:00".
- [ ] Ca làm: "Đồng bộ dữ liệu" hiện dòng phản hồi; tạm rời → dải vàng + "Tiếp tục làm việc".
- [ ] Lịch sử: nhóm theo ngày, dòng không GPS hiện "Không có vị trí GPS", chạm mở sheet ảnh lớn; nút quay lại về Ca làm.
- [ ] Camera/xem trước: nền tối từ token overlay, nút 44 có nhãn, không gradient.

## 4. Kết quả
- `npx tsc --noEmit`: 0 lỗi.
- `node tests/*.cjs`: 26/26 pass (gồm `home-shift` mới; các test của nhóm khác đã thêm `mobile-pay`, `mobile-work-team`, `shell-profile` cũng pass).
- `npx tsx tests/*.ts`: 8 pass; 7 hỏng sẵn như mốc (`developer-tools`, `gap001-mobile-sqlite-ownership`, `gap002b-sync-403-quarantine`, `gap004-retention-and-retry`, `mobile-identity`, `syncLocationsOnly`, `watchdog` — lỗi môi trường `Notifications.setNotificationHandler`/getter, không liên quan). Không thêm fail.
- Test cũ đổi theo hành vi đã quyết định: `background-gps-reliability` trước khẳng định "tăng ca không vượt 17:30" → nay khẳng định ngược lại theo §5.3 và dùng `ShiftPrivacy` thật thay mock; `mobile-presentation` kiểm cùng tiêu chí trên markup mới + stub `expo-blur`/`safe-area`.

## 5. Bỏ qua & rủi ro
- Plugin native chỉ kiểm bằng vá chuỗi (không build Android trong phiên này): cần một bản dev build để xác nhận GPS nền chạy qua 17:30 khi tăng ca. Live dashboard/socket vẫn ẩn vị trí sau 17:30 (00-BACKEND §5) — điểm vẫn lưu.
- Trạng thái ENDED trên máy không có ngày nên Hôm nay ghi "Ca gần nhất đã kết thúc"; check-in tăng ca sau 17:30 vẫn bị máy chủ 403 (câu hỏi mở, MT-041/042 không đổi). Chưa kiểm bằng mắt trên Expo web (người điều phối chạy).

# FieldPulse phần hiện trường (ngoài kế toán): hiện có gì cho nghiệp vụ thu gom bao bì thuốc BVTV

Phạm vi và cách đọc nguồn: mọi đường dẫn bên dưới là file trên `origin/main` tại commit `45f86ee1` (fetch ngày 2026-11-06), đọc bằng `git show origin/main:<path>`. Không đọc cây làm việc của `Desktop\tracking` (nhánh khác). Không chạy app, test hay database; mọi kết luận đến từ đọc code và tài liệu. Ký hiệu `[file:dòng]` là số dòng trong file trên `origin/main`. Không lặp lại phần kế toán (sổ thu chi, ứng, công nợ, chứng từ, sao kê, lương), trừ chỗ kế toán chạm tới công việc/chuyến.

## 1. Công việc (Task): trường dữ liệu, ai tạo, ai duyệt, luồng trên điện thoại, bằng chứng hoàn thành, báo cáo

### Takeaway
FieldPulse có "Giao việc" đơn giản, chỉ trên app điện thoại: một việc cho một người, có tên, ghi chú, hạn, tối đa 10 "điểm cần đến" có tọa độ, tùy chọn "cần ảnh khi báo xong" (tối đa 3 ảnh + ghi chú). Không có khối lượng, khách hàng, hợp đồng, xe, chữ ký, bước duyệt kết quả, sửa/hủy việc, hay báo cáo/xuất file về công việc; web quản trị không có màn hình công việc nào.

### Cited Findings
- Bảng `Task` có: `name`, `description`, `assignedTo` (một người), `status` dạng chuỗi `PENDING / IN_PROGRESS / COMPLETED`, `points` (TaskPoint[]), `createdAt`, `createdById`, `dueAt`, `requirePhoto`, `completedAt`, `completionNote`, `completionPhotos String[]`, `organizationId` — [apps/api-server/prisma/schema.prisma:237-261](apps/api-server/prisma/schema.prisma)
- Bảng `TaskPoint` chỉ có `name`, `latitude`, `longitude`, `order`, `status` (`PENDING / ARRIVED / COMPLETED`); không có giờ đến, ảnh, khối lượng hay `organizationId` riêng — [schema.prisma:263-274](apps/api-server/prisma/schema.prisma)
- Toàn bộ schema không có trường hay bảng nào cho xe, nhiên liệu, khối lượng/kg/tấn, số lượng, hợp đồng, khách hàng, đơn giá (tìm `vehicle|fuel|weight|tonne|kg|quantity|contract|customer|price|unit` trong schema chỉ ra các dòng `Task`/`TaskPoint`/`taskId`) — [schema.prisma](apps/api-server/prisma/schema.prisma); tìm cụm "chuyến / xăng / tấn / cân / hợp đồng / BVTV / chất thải / nguy hại" trong `apps/*/src` và `packages` chỉ thấy chữ ví dụ trong màn kế toán, không có model nghiệp vụ.
- Chức năng giao việc hiện tại ra đời ngày 2026-11-04: commit `fd5728f7` (POST /tasks, GET /tasks/assigned, báo xong kèm ảnh, migration `20261110090000_task_assignment` chỉ thêm cột) và `f3052dfb` (tối đa 10 điểm cần đến); file `tasks.ts` trên main chỉ có 4 commit (`f3052dfb`, `fd5728f7`, `3e7392fd`, `b4c47f4d`) — `git log origin/main -- apps/api-server/src/controllers/tasks.ts`
- Tài liệu cũ `docs/PLAN-task-management.md` và `docs/walkthrough-task-management.md` (commit `b4c47f4d`, 2026-10-04) mô tả thiết kế ban đầu: nhân viên chỉ xem việc và cập nhật trạng thái, đánh dấu đã đến điểm, đồng bộ offline; chưa có giao việc từ app. Commit `fd5728f7` mới hơn nên thay thế phần đó — [docs/PLAN-task-management.md](docs/PLAN-task-management.md), [docs/walkthrough-task-management.md](docs/walkthrough-task-management.md)
- Các API công việc: `POST /tasks`, `GET /tasks/assigned`, `POST /tasks/:taskId/complete` (multipart), `GET /tasks/:taskId/photos`, `GET /tasks/:userId`, `PUT /tasks/:taskId/status`, `PUT /tasks/points/:pointId/status`; không có API sửa, hủy hay xóa việc — [apps/api-server/src/routes/index.ts:106-112](apps/api-server/src/routes/index.ts)
- Ràng buộc khi tạo: tên ≤200 ký tự, ghi chú ≤1000, 1–50 người nhận, hạn tùy chọn, `requirePhoto`, tối đa 10 điểm `{name, latitude, longitude}` — [apps/api-server/src/utils/validation.ts:102-113](apps/api-server/src/utils/validation.ts)
- Giao cho nhiều người thì tạo một việc riêng cho mỗi người (không có việc chung cho cả tổ, ví dụ tài xế + phụ xe) — [apps/api-server/src/controllers/tasks.ts:77-80, 96-102](apps/api-server/src/controllers/tasks.ts)
- Ai được giao cho ai: theo phạm vi quyền `tracking.view` của người giao (quản lý: phòng ban/tổ mình quản lý; nhân viên: chỉ chính mình); người nhận phải đang hoạt động; người nhận được push "Việc mới: …" — [tasks.ts:91-94, 103-105](apps/api-server/src/controllers/tasks.ts)
- Trên app, nút "Giao việc" và tab "Đã giao" chỉ hiện cho vai trò `MANAGER, ADMIN, SUPER_ADMIN, IT`; server vẫn kiểm tra phạm vi từng người — [apps/mobile/src/screens/TasksScreen.tsx:18-19, 231, 302-305, 427-428](apps/mobile/src/screens/TasksScreen.tsx)
- Màn giao việc chọn người từ danh sách `/admin/employees` (cùng phạm vi tab Đội) và lấy điểm cần đến từ "điểm làm việc" (geofence: tâm hình tròn hoặc trung bình đỉnh đa giác) hoặc chọn trên bản đồ — [apps/mobile/src/screens/AssignTaskScreen.tsx:19-30](apps/mobile/src/screens/AssignTaskScreen.tsx); bản đồ chọn điểm thêm ở commit `9d51d926` (app 1.0.6)
- Hạn chọn nhanh "Hôm nay / Ngày mai / Không có hạn" + giờ; danh sách "Đã giao" lọc Đang làm / Quá hạn / Xong hôm nay — [apps/mobile/src/api/tasks.ts:51-80](apps/mobile/src/api/tasks.ts)
- Chỉ người được giao mới đổi trạng thái hoặc báo xong (403 nếu khác người hoặc khác tổ chức) — [tasks.ts:148-151, 184](apps/api-server/src/controllers/tasks.ts)
- Việc có `requirePhoto` thì không cho báo xong bằng đổi trạng thái thường (409 `PHOTO_REQUIRED`) và báo xong phải có ít nhất 1 ảnh — [tasks.ts:152-154, 186](apps/api-server/src/controllers/tasks.ts)
- Báo xong: tối đa 3 ảnh JPG/PNG/WEBP + ghi chú; ảnh lưu với khóa `<org>/tasks/<taskId>/<uuid>` trong kho ảnh check-in; `completedAt` là giờ máy chủ; gửi lại sau khi mất phản hồi thì trả kết quả cũ, không tạo bản thứ hai — [tasks.ts:16-17, 170-211](apps/api-server/src/controllers/tasks.ts)
- Không có bước duyệt kết quả: báo xong là `COMPLETED` ngay, máy chủ chỉ gửi push cho người giao "… đã xong: …" — [tasks.ts:39-44, 160-163, 205-206](apps/api-server/src/controllers/tasks.ts)
- Ảnh báo xong chỉ xem qua URL ký hạn 300 giây, cho người được giao, người giao hoặc người có quyền `tracking.history` với người đó; client chỉ nhận `photoCount`, không nhận khóa ảnh — [tasks.ts:19-23, 213-231](apps/api-server/src/controllers/tasks.ts)
- Ảnh báo xong chụp bằng camera trong app (`launchCameraAsync`, không chọn từ thư viện), thu nhỏ còn cạnh dài 1280 px, chất lượng 0,6 — [apps/mobile/src/screens/TaskDetailScreen.tsx:41-51](apps/mobile/src/screens/TaskDetailScreen.tsx), [apps/mobile/src/utils/checkinPhoto.ts:6-7, 17-29](apps/mobile/src/utils/checkinPhoto.ts)
- Báo xong kèm ảnh hoặc ghi chú bắt buộc có mạng; đổi trạng thái và đánh dấu điểm thì xếp hàng offline (TaskQueue, SQLite) rồi tự gửi — [apps/mobile/src/api/tasks.ts:28-37](apps/mobile/src/api/tasks.ts), [TaskDetailScreen.tsx:20-24, 55-66, 93-112](apps/mobile/src/screens/TaskDetailScreen.tsx)
- Đánh dấu "đã đến điểm" là nhân viên tự bấm; máy chủ không kiểm tra vị trí GPS có gần điểm không — [TaskDetailScreen.tsx:150-157](apps/mobile/src/screens/TaskDetailScreen.tsx), [tasks.ts:233-267](apps/api-server/src/controllers/tasks.ts)
- Mỗi điểm có nút "Chỉ đường" mở bản đồ ngoài; hiển thị tọa độ điểm — [TaskDetailScreen.tsx:138-147](apps/mobile/src/screens/TaskDetailScreen.tsx)
- Danh sách: việc của một người lấy 100 việc mới nhất; "Đã giao" lấy 200 việc mới nhất; không có lọc theo ngày, khách hàng hay hợp đồng — [tasks.ts:61-69, 118-123](apps/api-server/src/controllers/tasks.ts)
- Web quản trị không có màn hình hay lời gọi API công việc nào (`git grep "/tasks|giao việc"` trong `apps/web-admin/src` không ra kết quả).
- "Việc của tôi" trong kế toán (`GET /api/v1/accounting/tasks`) là hộp việc của kế toán, không phải công việc hiện trường — [apps/api-server/tests/accounting-tasks-http.test.ts:1-3](apps/api-server/tests/accounting-tasks-http.test.ts)

### Inferences
- Một "chuyến thu gom" có thể tạm mô tả bằng một Task (tên chuyến, hạn, các điểm thu gom theo thứ tự, ảnh báo xong), nhưng chỉ cho một người, không ghi được khối lượng từng điểm, không có bên giao/bên nhận, không có chữ ký, không gắn xe hay hợp đồng.
- "Đã đến điểm" không có giá trị chứng minh vì không ghi giờ đến và không đối chiếu GPS; muốn dùng làm bằng chứng phải thêm giờ đến + vị trí lúc bấm + khoảng cách tới điểm.
- Ảnh báo xong không có GPS và giờ chụp riêng từng ảnh (chỉ có `completedAt` của cả việc), yếu hơn ảnh check-in.
- Không có bước duyệt nên quản lý không thể "nghiệm thu" chuyến trong hệ thống; chỉ nhận thông báo.
- Kế toán (làm việc trên web) không nhìn thấy công việc, vì web không có màn công việc.

### Gaps
- Chưa chạy app nên chưa xác nhận giao diện thật; chỉ đọc code. Không biết công ty đang dùng Giao việc đến mức nào (không xem dữ liệu production).
- Không đọc hết `TasksScreen.tsx` (500 dòng) và `TaskQueue.ts` (258 dòng); các chi tiết hiển thị phụ có thể còn thiếu.

## 2. Check-in và ảnh hiện trường: GPS, giờ, chống giả mạo, thư viện ảnh, lưu trữ và riêng tư

### Takeaway
Check-in là ảnh chụp bằng camera sau trong app, kèm tọa độ, độ chính xác, giờ máy và giờ máy chủ, gửi được khi mất mạng. Chống gian lận còn mỏng: không phát hiện vị trí giả, không đóng dấu giờ/GPS lên ảnh, nhận diện khuôn mặt chỉ là chỗ trống, cảnh báo root chỉ là thông báo, check-in không bị chặn khi ở ngoài điểm làm việc. Check-in chỉ được trong khung 07:30–11:30 và 13:00–17:30 (trừ loại tăng ca).

### Cited Findings
- Bảng `Checkin`: `eventId` duy nhất, `type` (mặc định `REGULAR`), `latitude/longitude/accuracy` có thể trống, `deviceTime`, `serverTime` mặc định giờ máy chủ, `imageUrl`, `faceMatchScore`, `faceMatchStatus` — [schema.prisma:298-321](apps/api-server/prisma/schema.prisma)
- API: `POST /checkins` (một ảnh `photo`, quyền `checkin.create`, có giới hạn tần suất tải) và `POST /checkins/batch` (không ảnh) — [routes/index.ts:115-116](apps/api-server/src/routes/index.ts)
- Chỉ nhận ảnh JPEG/PNG/WebP; khóa lưu `<org>/checkins/<userId>/<uuid>` — [apps/api-server/src/controllers/checkins.ts:46-60](apps/api-server/src/controllers/checkins.ts)
- Check-in bị từ chối "Ngoài giờ check-in" nếu `deviceTime` ngoài khung cho phép; khung là 07:30–11:30 và 13:00–17:30 giờ Việt Nam — [checkins.ts:34-36](apps/api-server/src/controllers/checkins.ts), [apps/mobile/src/utils/trackingPolicy.ts:12-31](apps/mobile/src/utils/trackingPolicy.ts) (ghi chú "KEEP IN SYNC" với bản ở API)
- Check-in thường (không phải tăng ca) phải có ca đang mở hợp lệ, nếu không trả 403 — [checkins.ts:108-110](apps/api-server/src/controllers/checkins.ts)
- `deviceTime` không được quá 5 phút trong tương lai và không cũ hơn 30 ngày — [validation.ts:11-28](apps/api-server/src/utils/validation.ts)
- Nhận diện khuôn mặt là "Mock Integration": điểm và trạng thái luôn để trống — [checkins.ts:134-137](apps/api-server/src/controllers/checkins.ts)
- Check-in tăng ca không chụp ảnh và không lưu vị trí — [apps/mobile/src/screens/TrackingScreen.tsx:1324-1326](apps/mobile/src/screens/TrackingScreen.tsx), [checkins.ts:139](apps/api-server/src/controllers/checkins.ts)
- Chụp bằng `CameraView` camera sau (`facing="back"`, chữ trên app: "chụp ảnh hiện trường"), `takePictureAsync` chất lượng 0,5; màn ca làm không có lệnh chọn ảnh từ thư viện (không có lời gọi `ImagePicker.*` trong `TrackingScreen.tsx`) — [TrackingScreen.tsx:1329-1335, 1352, 1665](apps/mobile/src/screens/TrackingScreen.tsx)
- Có mạng thì gửi ngay; lỗi mạng thì lưu vào hàng đợi SQLite (`insertCheckin`) và đồng bộ sau; ảnh trong hàng đợi được gửi từng cái qua `/checkins`, check-in không ảnh gửi theo lô `/checkins/batch` — [TrackingScreen.tsx:1515-1584](apps/mobile/src/screens/TrackingScreen.tsx), [apps/mobile/src/services/SyncService.ts:735-803](apps/mobile/src/services/SyncService.ts)
- Gửi lại không tạo bản thứ hai nhờ `eventId` duy nhất; ảnh tải trùng bị xóa — [checkins.ts:74, 99-103](apps/api-server/src/controllers/checkins.ts)
- Không có phát hiện vị trí giả (không dùng cờ `mocked` của expo-location; tìm `isMocked|mocked|mock location|fake gps` trong mã nguồn không ra kết quả liên quan).
- Kiểm tra root/jailbreak chỉ hiện cảnh báo, không chặn chấm công — [apps/mobile/App.tsx:118-128](apps/mobile/App.tsx), [apps/mobile/src/services/SecurityService.ts:12-49](apps/mobile/src/services/SecurityService.ts)
- "Watermark" giờ + GPS chỉ là lớp chữ vẽ đè khi xem lịch sử trong app, không ghi vào tệp ảnh — [apps/mobile/src/screens/CheckinHistoryScreen.tsx:100, 119, 149-150](apps/mobile/src/screens/CheckinHistoryScreen.tsx)
- Máy chủ không kiểm tra check-in có nằm trong điểm làm việc (geofence) hay không; bảng công chỉ gắn nhãn tên điểm hoặc "Ngoài điểm" khi báo cáo — [timesheet-reports.controller.ts:604-628](apps/api-server/src/controllers/admin/timesheet-reports.controller.ts). Hướng dẫn quản trị lại ghi mục đích geofence là xác thực có mặt tại điểm khi check-in — [apps/web-admin/src/content/adminGuide.ts:208](apps/web-admin/src/content/adminGuide.ts) (mâu thuẫn giữa tài liệu hướng dẫn và code: code không chặn).
- Ảnh lưu trên Supabase Storage bằng khóa dịch vụ, xem qua URL ký hạn 60 giây; chỉ chủ check-in hoặc người có `tracking.history` với người đó, cùng tổ chức — [apps/api-server/src/utils/storage.ts:1-13](apps/api-server/src/utils/storage.ts), [checkins.ts:354-398](apps/api-server/src/controllers/checkins.ts)
- Trang web "Thư viện ảnh" (`/gallery`) chỉ cho chọn một nhân viên và xem ảnh check-in của hôm nay (theo ngày trình duyệt); không chọn ngày khác, không tải hàng loạt; ảnh báo xong việc không nằm ở đây — [apps/web-admin/src/app/gallery/page.tsx:67-82, 142, 216-227](apps/web-admin/src/app/gallery/page.tsx)
- Trên trang lộ trình nhân viên, mỗi check-in trong dòng thời gian có nút "Xem ảnh" — [apps/web-admin/src/app/employees/[id]/page.tsx:638-650](apps/web-admin/src/app/employees/[id]/page.tsx)
- Riêng tư: điểm và check-in bị từ chối khi nhà phát triển tạm dừng GPS (`GPS_PRIVACY_PAUSED`) — [checkins.ts:95-96](apps/api-server/src/controllers/checkins.ts)

### Inferences
- Ảnh check-in có đủ dữ liệu "ai, lúc nào, ở đâu" (dưới dạng dữ liệu đi kèm, không in lên ảnh) nên dùng được làm bằng chứng nội bộ; để nộp cơ quan nhà nước thường cần ảnh in sẵn giờ + tọa độ + tên điểm, việc này chưa có.
- Khung giờ check-in theo giờ hành chính có thể không khớp chuyến thu gom đi sớm hoặc về muộn; chuyến ngoài giờ chỉ có thể ghi bằng tăng ca (17:30–22:00) và khi đó check-in tăng ca không có ảnh/GPS.
- Do khung giờ kiểm theo `deviceTime` do điện thoại gửi, và không phát hiện vị trí giả, một người cố tình có thể giả giờ/vị trí; `serverTime` có lưu nhưng không có cảnh báo khi lệch lớn so với `deviceTime`.

### Gaps
- Không xác nhận được bucket `checkins` trên Supabase có ở chế độ riêng tư hay không (không xem dashboard); việc dùng URL ký hạn cho thấy dự định là riêng tư.
- Không tìm thấy quy định thời gian giữ ảnh trên máy chủ; chỉ thấy test dọn ảnh cục bộ trên điện thoại (`apps/mobile/tests/checkin-photo-retention-cleanup.test.ts`), chưa đọc chi tiết.

## 3. Theo dõi GPS: chạy nền, lộ trình theo ngày, quãng đường, geofence, hàng đợi offline, độ chính xác; dựng lại và xuất chuyến làm bằng chứng

### Takeaway
GPS chạy nền khá kỹ (3 giây/2 mét, lọc Kalman, bỏ điểm sai >500 m, hàng đợi offline) và web xem được lộ trình từng ngày của một người với dòng thời gian, phát lại, ảnh check-in và "quãng đường ước tính". Nhưng chỉ ghi trong giờ làm (07:30–11:30, 13:00–17:30, tăng ca tới 22:00), không có thực thể "chuyến", điểm GPS không gắn với công việc, không phát hiện điểm dừng, không xuất GPX/KML/PDF/Excel lộ trình.

### Cited Findings
- Bảng `Location`: `eventId` duy nhất, `userId`, `taskId` (có thể trống), `latitude`, `longitude`, `accuracy`, `speed`, `heading`, `deviceTime`, `serverTime` — [schema.prisma:276-296](apps/api-server/prisma/schema.prisma)
- API nhận `taskId` cho từng điểm và lưu lại — [validation.ts:30-35](apps/api-server/src/utils/validation.ts), [apps/api-server/src/controllers/locations.ts:134-145](apps/api-server/src/controllers/locations.ts); nhưng app không bao giờ gửi `taskId` (không có `taskId` trong `Database.ts`, `SyncService.ts`, `schema.ts` của mobile; lệnh `insertLocation` ở chạy nền không có tham số này) — [apps/mobile/src/services/BackgroundTasks.ts:223-232](apps/mobile/src/services/BackgroundTasks.ts)
- Cấu hình chạy nền: `Accuracy.High`, mỗi 3 giây, tối thiểu 2 m, foreground service, không tự tạm dừng — [BackgroundTasks.ts:39-45, 319-331](apps/mobile/src/services/BackgroundTasks.ts)
- Lọc: bỏ điểm sai số >500 m, làm mượt bằng bộ lọc Kalman, đặt lại bộ lọc khi nhảy xa — [BackgroundTasks.ts:197-214](apps/mobile/src/services/BackgroundTasks.ts)
- Điện thoại không ghi điểm khi "tạm rời ca", ngoài giờ thì tự tắt GPS — [BackgroundTasks.ts:102-140](apps/mobile/src/services/BackgroundTasks.ts)
- Quy tắc lưu điểm (dùng chung cho lưu và hiển thị trực tiếp): trong ca 07:30–11:30, buổi chiều tới 17:30 sau khi xác nhận quay lại, ca đã đăng ký tăng ca tới 22:00; không bao giờ ghi giờ nghỉ trưa 11:30–13:00, lúc tạm rời ca hay sau giờ — [apps/api-server/src/utils/liveTrackingPrivacy.ts:11-25](apps/api-server/src/utils/liveTrackingPrivacy.ts), [apps/api-server/src/utils/shiftPrivacy.ts:8-24](apps/api-server/src/utils/shiftPrivacy.ts)
- Tự chuyển ca sang nghỉ trưa lúc 11:30 — [shiftPrivacy.ts:26-36](apps/api-server/src/utils/shiftPrivacy.ts)
- Máy chủ bỏ hẳn các điểm ngoài quy tắc và các điểm cũ hơn `LOCATION_MAX_AGE_HOURS` (mặc định 36 giờ); điểm trong giờ nhưng chưa có ca thì giữ lại để gửi lại (409 `NO_ACTIVE_SHIFT`) — [locations.ts:42-44, 79-131](apps/api-server/src/controllers/locations.ts)
- Lô gửi tối đa 100 điểm; điểm trùng `eventId` bị bỏ qua — [validation.ts:37-39](apps/api-server/src/utils/validation.ts), [locations.ts:190-194](apps/api-server/src/controllers/locations.ts)
- Điện thoại giữ điểm đã đồng bộ 7 ngày; gửi lại có giãn cách 1–10 phút khi lỗi — [apps/mobile/src/services/LocationQueue.ts:34, 52-53](apps/mobile/src/services/LocationQueue.ts)
- Vị trí trực tiếp đẩy qua socket (`user_location_update`, `user_locations_batch`) cho quản lý trong phạm vi — [locations.ts:197-225](apps/api-server/src/controllers/locations.ts); app quản lý có "Bản đồ đội" — [apps/mobile/src/screens/ManagerDashboardScreen.tsx:348](apps/mobile/src/screens/ManagerDashboardScreen.tsx), commit `9d51d926`
- Lộ trình theo ngày: `GET /admin/employees/:id/route?date=` (quyền `tracking.history`), chỉ trong 90 ngày gần nhất; lọc điểm trùng, bỏ bước nhảy >150 km/h, rút gọn còn tối đa 3000 điểm; trả `[lat, lng, thời gian, tốc độ, sai số]` — [apps/api-server/src/routes/admin.ts:61-63](apps/api-server/src/routes/admin.ts), [apps/api-server/src/controllers/admin/tracking-history.controller.ts:402-541](apps/api-server/src/controllers/admin/tracking-history.controller.ts)
- `GET /admin/employees/:id/history?date=` trả điểm (tối đa 10000), check-in (500), ca làm (100) của ngày; `GET /admin/employees/:id/locations` phân trang tối đa 500 điểm/trang — [tracking-history.controller.ts:306-380, 549-612](apps/api-server/src/controllers/admin/tracking-history.controller.ts)
- Trang web `/employees/[id]`: bản đồ lộ trình, dòng thời gian (vào ca, check-in, …), bấm để bay tới điểm và chọn giờ phát lại, "Quãng đường ước tính" tính ở trình duyệt, số check-in — [apps/web-admin/src/app/employees/[id]/page.tsx:39, 339-351, 588-593, 600-650](apps/web-admin/src/app/employees/[id]/page.tsx)
- Không có chức năng xuất lộ trình: các hàm xuất trên web chỉ là Excel chấm công, Excel tổng hợp kỳ và file lương (`git grep "\.xlsx|writeBuffer|jspdf|print("` ngoài kế toán) — [apps/web-admin/src/lib/timesheetExporter.ts:70, 374](apps/web-admin/src/lib/timesheetExporter.ts), [apps/web-admin/src/components/TimesheetExportModal.tsx:163-164](apps/web-admin/src/components/TimesheetExportModal.tsx)
- Geofence ("điểm làm việc"): đa giác hoặc hình tròn (tâm + bán kính), bật/tắt; quản lý bằng quyền `system.manage`; mọi người dùng đọc được danh sách qua `GET /places` (tối đa 200) — [schema.prisma:431-446](apps/api-server/prisma/schema.prisma), [admin.ts:109-112](apps/api-server/src/routes/admin.ts), [apps/api-server/src/controllers/geofences.ts:20-42](apps/api-server/src/controllers/geofences.ts)
- Cảnh báo ra khỏi vùng chỉ là sự kiện socket `geofence_violation`, chỉ xét điểm mới nhất của lô và chỉ xét geofence đa giác; không lưu lịch sử vào/ra, không tính thời gian dừng — [locations.ts:147-188](apps/api-server/src/controllers/locations.ts)
- Xóa dữ liệu GPS thủ công: chỉ xóa điểm cũ hơn ít nhất 90 ngày, quyền `users.manage`, có ghi nhật ký `DATA_RETENTION_PURGE` — [validation.ts:69-71](apps/api-server/src/utils/validation.ts), [apps/api-server/src/controllers/admin/maintenance.controller.ts:7-41](apps/api-server/src/controllers/admin/maintenance.controller.ts)

### Inferences
- Dựng lại một chuyến "điểm xuất phát → các điểm thu gom → nhà máy/kho" hiện chỉ làm được bằng mắt: mở lộ trình của tài xế trong ngày trên web rồi đối chiếu với giờ check-in. Không có liên kết tự động giữa điểm GPS và công việc (cột `taskId` có nhưng bỏ trống), không có mốc bắt đầu/kết thúc chuyến, không có danh sách điểm dừng.
- Bằng chứng GPS sẽ có lỗ hổng: không có điểm trước 07:30, trong 11:30–13:00, sau 17:30 nếu không đăng ký tăng ca, và khi điện thoại mất mạng quá 36 giờ (điểm bị máy chủ bỏ). Chuyến đi xa trong An Giang dễ rơi vào các khung này.
- Nếu tổ chức chỉ khai báo geofence hình tròn, đoạn kiểm tra vi phạm (chỉ xét đa giác) sẽ coi mọi điểm là "ngoài vùng". Đây là suy luận từ code, chưa thử.
- "Quãng đường ước tính" tính ở trình duyệt từ các điểm đã rút gọn, nên chỉ để tham khảo; chưa phải số km dùng được để tính nhiên liệu hay quyết toán.

### Gaps
- Không biết giá trị thật của `LOCATION_MAX_AGE_HOURS` và `OVERTIME_MAX_CUTOFF_HOUR` trên production (biến môi trường, không đọc).
- Chưa đọc đầy đủ `TrackingScreen.tsx` (1957 dòng) và `SyncService.ts` (1001 dòng); chưa kiểm tra pin/độ ổn định GPS trên thiết bị thật.
- Không xác định được độ chính xác thực tế ở vùng nông thôn; code chỉ cho biết ngưỡng loại bỏ 500 m.

## 4. Chấm công, tăng ca, ca làm, nghỉ phép: phần nào dùng được cho chi phí nhân công theo chuyến hoặc công tác phí

### Takeaway
Hệ thống chấm công theo ngày rất chặt về giờ: chỉ được vào ca 07:30–08:15, tự đóng ca 17:30 (tăng ca tới 22:00), có tạm rời ca, nghỉ trưa, nghỉ phép có duyệt, xuất Excel bảng công. Dữ liệu cho ra giờ làm và giờ tăng ca theo người theo ngày, nhưng không có gì theo chuyến, không có phụ cấp công tác, không có định mức chuyến.

### Cited Findings
- Bảng `Attendance`: giờ và tọa độ vào/ra ca kèm sai số, trạng thái `ACTIVE / ON_BREAK / OVERTIME / ENDED`, `overtimeStart`, `lastHeartbeatAt`, các lần tạm rời ca (`AttendanceBreak` có lý do) — [schema.prisma:323-373](apps/api-server/prisma/schema.prisma)
- Chỉ được bắt đầu ca từ 07:30 đến 08:15 giờ Việt Nam (vai trò IT được miễn); sự kiện offline ngoài khung không tự bật ca — [apps/api-server/src/controllers/attendance.ts:99-100](apps/api-server/src/controllers/attendance.ts), [trackingPolicy.ts:4-10](apps/mobile/src/utils/trackingPolicy.ts)
- Vào ca sau 08:15 tính là trễ (trừ chế độ miễn chấm công `EXEMPT`) — [trackingPolicy.ts:33-47](apps/mobile/src/utils/trackingPolicy.ts), [attendance.ts:39](apps/api-server/src/controllers/attendance.ts)
- Ca tự đóng lúc 17:30, hoặc 22:00 nếu tăng ca; đăng ký tăng ca trong 17:00–17:29 — [apps/api-server/src/utils/shiftExpiry.ts:23-40](apps/api-server/src/utils/shiftExpiry.ts), [shiftPrivacy.ts:14](apps/api-server/src/utils/shiftPrivacy.ts)
- Người dùng có thể được bật "theo dõi không cần ca" (`allowTrackingWithoutShift`) và chế độ miễn chấm công (`attendanceMode = EXEMPT`); chỉ SUPER_ADMIN đổi cờ theo dõi không cần ca — [schema.prisma:181-185](apps/api-server/prisma/schema.prisma), [docs/ui-redesign/inventory/08-backend-rbac-and-unexposed-api.md:25](docs/ui-redesign/inventory/08-backend-rbac-and-unexposed-api.md)
- Bảng công: `GET /admin/timesheet-range`, `GET /admin/reports/summary` (quyền `reports.view`), và `GET /me/timesheet` cho chính mình — [admin.ts:64-66](apps/api-server/src/routes/admin.ts), [routes/index.ts:101](apps/api-server/src/routes/index.ts)
- Excel chấm công `Bang_Cham_Cong_<từ>_den_<đến>.xlsx`, sheet "Tổng hợp" (ngày công, số lần trễ, tổng giờ làm, tổng giờ tăng ca, nghỉ phép duyệt, vắng không phép, quên kết thúc ca) và sheet "Chi tiết ngày" (giờ vào, giờ ra, trễ, giờ làm, giờ tăng ca, "Điểm check-in", ghi chú) — [timesheetExporter.ts:104-120, 210-226](apps/web-admin/src/lib/timesheetExporter.ts), [TimesheetExportModal.tsx:163-164](apps/web-admin/src/components/TimesheetExportModal.tsx)
- Nghỉ phép: loại `SICK / ANNUAL / UNPAID / OTHER`, trạng thái `PENDING / APPROVED / REJECTED / CANCELLED`, duyệt đơn lẻ hoặc hàng loạt bằng quyền `leave.approve`; người nộp được thông báo kết quả — [schema.prisma:460-496](apps/api-server/prisma/schema.prisma), [routes/index.ts:126-130](apps/api-server/src/routes/index.ts), commit `fd5728f7`
- Lịch ca dự kiến `WorkShift` (tiêu đề, giờ bắt đầu/kết thúc, `location` dạng chữ, ghi chú, trạng thái `SCHEDULED / COMPLETED / CANCELLED`) và lịch rảnh theo tuần `WeeklyAvailability`; API quyền `schedule.manage`, có component web dùng — [schema.prisma:518-557](apps/api-server/prisma/schema.prisma), [admin.ts:134-138](apps/api-server/src/routes/admin.ts), [apps/web-admin/src/components/ui/LucianScheduleConflictResolver.tsx:72](apps/web-admin/src/components/ui/LucianScheduleConflictResolver.tsx)
- `WorkShift` không có liên kết tới `Attendance` hay `Task` trong schema — [schema.prisma:537-557](apps/api-server/prisma/schema.prisma)
- Phiếu lương có trường giờ tăng ca (`overtimeHours`) lấy từ dữ liệu công — [apps/api-server/src/services/PayrollService.ts:105-147](apps/api-server/src/services/PayrollService.ts) (chi tiết lương thuộc nghiên cứu kế toán)

### Inferences
- Chi phí nhân công theo chuyến chỉ ước được gián tiếp: lấy giờ làm/tăng ca trong ngày của tài xế/phụ xe rồi tự chia cho số chuyến; hệ thống không làm thay.
- Công tác phí (đi xa, ăn trưa dọc đường, lưu trú) chưa có mô hình; hiện chỉ có thể ghi là khoản chi hoặc "Ứng tiền công việc" trong kế toán (xem mục 5).
- Khung giờ cứng (vào ca 07:30–08:15) là rào cản lớn nếu chuyến thu gom phải xuất phát sớm; muốn đổi phải là quyết định của chủ vì nó gắn với quy tắc riêng tư GPS đã chốt (ghi chú "product decisions 2026-11-03" trong `liveTrackingPrivacy.ts:12`).
- `WorkShift` có thể là chỗ dựa để lập lịch chuyến theo ngày, nhưng hiện không nối với việc thực hiện.

### Gaps
- Không đọc phần tính công chi tiết trong `timesheet-reports.controller.ts` (1587 dòng) ngoài các hàm đã dẫn; không rõ cách xử lý ngày Chủ nhật/ngày lễ.
- Không rõ màn lịch ca (`WorkShift`) có đang được dùng thật hay không.

## 5. Liên kết giữa công việc và tiền; khái niệm khách hàng, hợp đồng, xe, nhiên liệu, khối lượng, tấn, đơn giá

### Takeaway
Hôm nay không có liên kết nào giữa công việc/chuyến và tiền. Phía kế toán có "Ứng tiền công việc", khoản chi "xăng dầu, sửa xe", đối tác (`AccountingParty`) và ô chữ tự do "Kho / công trình", nhưng không cột nào trỏ tới Task, xe, hợp đồng hay khối lượng. Không có mô hình xe, nhiên liệu, cân, tấn, đơn giá, hợp đồng hay chứng từ chất thải nguy hại.

### Cited Findings
- `AccountingEntry` có `kind`, `title`, `party`, `category`, `workplace`, `amount`, `date`, `dueDate`, `status`, `note`, `partyId`, `payrollSlipId`, `createdFromBankTxId`…; không có `taskId` hay mã chuyến/xe/hợp đồng — [schema.prisma:767-807](apps/api-server/prisma/schema.prisma)
- `workplace` hiển thị là "Kho / công trình", chữ tự do tối đa 200 ký tự, ví dụ gợi ý "Bãi phế liệu Tân Phú"; tìm kiếm sổ có dò trong cột này — [schema.prisma:775](apps/api-server/prisma/schema.prisma), [apps/web-admin/src/components/accounting/HistoryTrail.tsx:7](apps/web-admin/src/components/accounting/HistoryTrail.tsx), [apps/web-admin/src/components/accounting/EntryWizard.tsx:548](apps/web-admin/src/components/accounting/EntryWizard.tsx), [apps/api-server/src/routes/accounting.ts:183](apps/api-server/src/routes/accounting.ts)
- "Ứng tiền công việc" (loại `ADVANCE`): tiền đưa trước cho nhân viên đi mua hoặc đi công tác, sau đó nộp biên nhận hoặc trả lại tiền thừa, không trừ lương — [apps/web-admin/src/components/accounting/quickEntry.ts:23](apps/web-admin/src/components/accounting/quickEntry.ts), [apps/web-admin/src/components/accounting/MyWork.tsx:142](apps/web-admin/src/components/accounting/MyWork.tsx), [EntryWizard.tsx:51](apps/web-admin/src/components/accounting/EntryWizard.tsx)
- Khoản chi có ví dụ "xăng dầu, sửa xe, mua vật tư"; từ "xăng", "dầu", "công tác" được xếp vào nhóm "Vận hành / lương / tạm ứng" khi ghi nhanh bằng một câu — [quickEntry.ts:15](apps/web-admin/src/components/accounting/quickEntry.ts), [apps/web-admin/src/components/accounting/quickLineDraft.ts:16](apps/web-admin/src/components/accounting/quickLineDraft.ts), [apps/mobile/src/accounting/quickLinePlan.ts:10-13](apps/mobile/src/accounting/quickLinePlan.ts)
- Khái niệm "khách hàng" duy nhất là đối tác kế toán `AccountingParty` (tên, mã số thuế, điện thoại, ghi chú, đang dùng); không có hợp đồng, đơn giá hay hạn mức — [schema.prisma:963-985](apps/api-server/prisma/schema.prisma); nhóm mục đích có "Thu từ khách hàng" — [quickLinePlan.ts:10](apps/mobile/src/accounting/quickLinePlan.ts)
- Tìm "chuyến, xăng, nhiên liệu, phương tiện, biển số, tấn, kg, cân, hợp đồng, BVTV, bao bì, chất thải, nguy hại" trong toàn bộ `apps/*/src` và `packages`: chỉ ra chữ ví dụ trong màn kế toán và cột `taskId` của `Location`; không có model, API hay màn hình nghiệp vụ (`git grep` trên `origin/main`).
- Công việc không có trường tiền, và ảnh báo xong không đi vào kho chứng từ kế toán (khóa ảnh việc nằm trong `Task.completionPhotos`) — [schema.prisma:252](apps/api-server/prisma/schema.prisma), [tasks.ts:191](apps/api-server/src/controllers/tasks.ts)

### Inferences
- Để tính tiền theo tấn theo hợp đồng cần thêm ít nhất: hợp đồng (bên thuê, đơn giá/tấn, thời hạn, địa bàn), chuyến (gắn hợp đồng, xe, người, ngày), khối lượng mỗi điểm/mỗi chuyến (cân, ảnh phiếu cân), và khoản thu sinh ra từ tổng tấn đã nghiệm thu. Hiện chưa có gì trong số này.
- Ứng tiền cho chuyến làm được trong kế toán, nhưng phải tự ghi tên chuyến vào tiêu đề hoặc ô "Kho / công trình"; không đối chiếu được ứng tiền với chuyến thật hay với lộ trình GPS.
- Chi phí xăng xe ghi được như khoản chi thường, không gắn xe, không có số km hay định mức để kiểm tra.

### Gaps
- Không xem dữ liệu thật nên không biết kế toán đang ghi tên chuyến/hợp đồng ở đâu (tiêu đề, ghi chú hay ô "Kho / công trình").
- Hồ sơ kế toán có chứng từ đính kèm (`AccountingDocument`); việc dùng nó để giữ chứng từ chất thải nguy hại thuộc nghiên cứu kế toán, không xét ở đây.

## 6. Báo cáo và xuất file cho quản lý; vai trò nào thấy gì

### Takeaway
Quản lý có: bảng điều khiển bản đồ trực tiếp, lộ trình từng người theo ngày, thư viện ảnh check-in hôm nay, báo cáo chuyên cần theo kỳ, báo cáo ngày dạng chữ, và xuất Excel chấm công/tổng hợp kỳ. Không có báo cáo hay xuất file nào theo công việc, chuyến, khách hàng, hợp đồng, khối lượng hay lộ trình; không có PDF. Vai trò MANAGER chỉ dùng app (không đăng nhập web), còn ACCOUNTANT không xem được dữ liệu hiện trường vì phạm vi mặc định là từ chối.

### Cited Findings
- Web chỉ cho đăng nhập vai trò `ADMIN, IT, SUPER_ADMIN, ACCOUNTANT`; `MANAGER` và nhân viên bị đẩy về trang đăng nhập — [apps/web-admin/src/lib/auth.ts:28-35](apps/web-admin/src/lib/auth.ts), [docs/ui-redesign/inventory/02-dashboard-tracking-employees.md:75](docs/ui-redesign/inventory/02-dashboard-tracking-employees.md)
- Phạm vi dữ liệu: ADMIN/SUPER_ADMIN/IT toàn tổ chức; MANAGER chính mình + phòng ban/tổ được giao; EMPLOYEE/USER chỉ chính mình; vai trò khác (kể cả ACCOUNTANT) bị từ chối ở mọi truy vấn có phạm vi (`/admin/dashboard`, `/admin/employees`, `/admin/timesheet-range`, `/leaves`…) — [docs/ui-redesign/inventory/02-dashboard-tracking-employees.md:78](docs/ui-redesign/inventory/02-dashboard-tracking-employees.md), [docs/ui-redesign/inventory/08-backend-rbac-and-unexposed-api.md:27-31](docs/ui-redesign/inventory/08-backend-rbac-and-unexposed-api.md) (tài liệu ngày 2026-11-03, commit `2bb96367`)
- SUPER_ADMIN và IT qua mọi kiểm tra quyền; quyền của vai trò khác lấy từ bảng `RolePermission` trong database — [08-backend-rbac-and-unexposed-api.md:38](docs/ui-redesign/inventory/08-backend-rbac-and-unexposed-api.md)
- Tab app theo vai trò: nhóm quản lý (`MANAGER, ADMIN, SUPER_ADMIN, IT`) có Đội · Hôm nay · Ca làm · Công việc · Tôi; ACCOUNTANT có Hôm nay · Kế toán · Ca làm · Công việc · Tôi; nhân viên có Hôm nay · Ca làm · Công việc · Lương · Tôi — [apps/mobile/src/navigation/AppNavigator.tsx:60-85](apps/mobile/src/navigation/AppNavigator.tsx)
- Tab "Đội" trên app quản lý: danh sách người theo trạng thái, gọi điện, "Bản đồ đội", "Đơn nghỉ chờ duyệt", "Báo cáo ngày" — [ManagerDashboardScreen.tsx:111-116, 312, 348-358](apps/mobile/src/screens/ManagerDashboardScreen.tsx)
- Báo cáo ngày (`DailyReport`): mỗi người một bản mỗi ngày, chỉ có nội dung chữ; cột `imageUrls` có trong schema nhưng API tạo báo cáo không nhận ảnh — [schema.prisma:498-516](apps/api-server/prisma/schema.prisma), [apps/api-server/src/controllers/report.ts:12-58](apps/api-server/src/controllers/report.ts)
- API đọc báo cáo ngày bỏ qua tham số ngày (trả tối đa 100 bản mới nhất theo phạm vi), nên cảnh báo "chưa nộp báo cáo ngày" trên web không đáng tin — [report.ts:60-82](apps/api-server/src/controllers/report.ts), [docs/ui-redesign/inventory/02-dashboard-tracking-employees.md:145, 156](docs/ui-redesign/inventory/02-dashboard-tracking-employees.md)
- App có màn báo cáo ngày cho nhân viên gửi và cho quản lý xem ai chưa gửi hôm nay — [apps/mobile/src/screens/ReportScreen.tsx:46, 116-129, 161-172](apps/mobile/src/screens/ReportScreen.tsx)
- Trang web `/reports`: hai tab "Tổng quan hoạt động" (chuyên cần theo tuần/tháng, nhóm theo nhân viên/đội/phòng ban) và "Báo cáo công việc" (báo cáo ngày); menu chỉ hiện cho SUPER_ADMIN, ADMIN, MANAGER (nhưng MANAGER không vào được web) — [docs/ui-redesign/inventory/03-leaves-reports.md:62, 77-79, 90-92, 180](docs/ui-redesign/inventory/03-leaves-reports.md)
- Xuất Excel tổng hợp kỳ (sheet "Tổng hợp <nhóm>": ngày công, số lần trễ, tỷ lệ đúng giờ, giờ làm, giờ tăng ca, nghỉ phép, vắng không phép, quên kết ca; và sheet "Biểu đồ theo ngày") — [timesheetExporter.ts:374-433, 502](apps/web-admin/src/lib/timesheetExporter.ts), [apps/web-admin/src/app/reports/page.tsx:46, 231](apps/web-admin/src/app/reports/page.tsx)
- Xuất Excel chấm công theo khoảng ngày (xem mục 4) — [TimesheetExportModal.tsx:163-191](apps/web-admin/src/components/TimesheetExportModal.tsx)
- Không có xuất PDF; `window.print()` chỉ có ở trang hướng dẫn — [apps/web-admin/src/app/help/page.tsx:130](apps/web-admin/src/app/help/page.tsx)
- Bảng điều khiển web ẩn vị trí ngoài khung 07:30–11:30, 13:00–17:30 với thông báo "Định vị đang tạm dừng để bảo vệ quyền riêng tư." — [docs/ui-redesign/inventory/02-dashboard-tracking-employees.md:103](docs/ui-redesign/inventory/02-dashboard-tracking-employees.md)
- Ảnh check-in và lộ trình chỉ người có quyền `tracking.history` (mặc định ADMIN, MANAGER theo seed) với nhân viên đó mới xem được — [08-backend-rbac-and-unexposed-api.md:46](docs/ui-redesign/inventory/08-backend-rbac-and-unexposed-api.md), [checkins.ts:375-379](apps/api-server/src/controllers/checkins.ts)

### Inferences
- Báo cáo cho hợp đồng nhà nước (số chuyến, số tấn theo xã/huyện, bằng chứng từng chuyến) hiện phải làm tay ngoài hệ thống: lấy ảnh từ thư viện ảnh/lộ trình, khối lượng từ phiếu cân giấy.
- Kế toán (ACCOUNTANT) không xem được lộ trình, ảnh check-in hay công việc, nên không tự đối chiếu được "chuyến đã chạy" với "tiền ứng/chi phí" nếu không có quản lý hoặc SUPER_ADMIN hỗ trợ.
- Quản lý đội xe nếu là MANAGER chỉ làm việc trên app; mọi báo cáo/xuất Excel nằm trên web nên cần ADMIN/SUPER_ADMIN.

#### Bảng đối chiếu sơ bộ cho người viết báo cáo (suy ra từ các mục trên, chưa kiểm trên thiết bị)
| Chức năng cần cho thu gom bao bì BVTV | Trạng thái trong FieldPulse | Căn cứ chính |
|---|---|---|
| Lập kế hoạch chuyến (người, ngày, hạn, các điểm thu gom theo thứ tự) | Có một phần: Task + tối đa 10 TaskPoint, chỉ trên app, một việc một người, không xe, không lịch tuần | mục 1 |
| Chỉ đường tới điểm | Đã có (mở bản đồ ngoài) | `TaskDetailScreen.tsx:145-147` |
| Xác nhận đã đến điểm có bằng chứng (giờ + GPS) | Chưa có: chỉ bấm tay, không giờ, không kiểm GPS | mục 1 |
| Lộ trình GPS của chuyến làm bằng chứng | Có một phần: xem lộ trình theo ngày trên web; không gắn chuyến, có khoảng trống ngoài giờ, không xuất | mục 3 |
| Ảnh hiện trường có giờ và tọa độ | Có một phần: ảnh check-in có dữ liệu giờ/GPS, không in lên ảnh, không chống vị trí giả; ảnh báo xong việc không có GPS | mục 2 |
| Mốc thời gian đáng tin | Có một phần: lưu cả giờ máy và giờ máy chủ, không cảnh báo lệch | mục 2 |
| Khối lượng mỗi điểm/mỗi chuyến (kg, tấn, phiếu cân) | Chưa có | mục 5 |
| Chữ ký bàn giao (bên giao, bên nhận) | Chưa có | mục 1, 5 |
| Chứng từ chất thải nguy hại theo chuyến | Chưa có trong phần hiện trường | mục 5 |
| Xe, nhiên liệu, số km, định mức | Chưa có (chỉ ghi khoản chi "xăng dầu" trong kế toán; km web chỉ là ước tính) | mục 3, 5 |
| Hợp đồng, đơn giá theo tấn, lập khoản thu theo tấn | Chưa có (chỉ có đối tác kế toán) | mục 5 |
| Ứng tiền cho chuyến | Có một phần: "Ứng tiền công việc" trong kế toán, không gắn Task | mục 5 |
| Chi phí nhân công theo chuyến, công tác phí | Chưa có (chỉ giờ làm/tăng ca theo ngày) | mục 4 |
| Nghiệm thu/duyệt chuyến | Chưa có (báo xong chỉ gửi thông báo) | mục 1 |
| Làm việc khi mất mạng | Có một phần: GPS, check-in, đổi trạng thái việc chạy offline; báo xong kèm ảnh cần mạng; điểm GPS >36 giờ bị bỏ | mục 1, 2, 3 |
| Báo cáo/xuất file theo chuyến, hợp đồng | Chưa có (chỉ Excel chấm công và tổng hợp kỳ) | mục 6 |

### Gaps
- Phạm vi quyền thật của từng vai trò phụ thuộc bảng `RolePermission` trên production; tài liệu kiểm kê ghi rõ phần này cần xác nhận trên database thật (không làm trong nghiên cứu này).
- Tài liệu kiểm kê `docs/ui-redesign/inventory/*` có ngày 2026-11-03; sau đó app và web đã đổi giao diện (commit `b6d88ba8`, `f60628c3` ngày 2026-11-06). Các dòng trích về quyền đã đối chiếu lại với `lib/auth.ts` và `AppNavigator.tsx` trên `origin/main`, nhưng nhãn giao diện có thể đã đổi.
- Không mở trang web hay app để chụp màn hình; mọi nhãn giao diện lấy từ code.

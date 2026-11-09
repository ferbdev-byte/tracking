# Bốn điểm lệch hiện trường — kiểm tra và sửa (06/11/2026)

Nguồn: báo cáo nghiên cứu "Kế toán thu gom thuốc BVTV", mục "Điểm lệch thấy trong code, chưa thử", các ý 2, 4, 5, 6. Bản nghiên cứu đọc code `origin/main` 45f86ee1 và chưa tái hiện ý nào.

Nhánh `fix/field-ops-checks`, tách từ `origin/main` 45f86ee1, trong worktree riêng `.claude/worktrees/determined-dijkstra-225c7f`.

**Phát hành 07/11/2026** (chủ đã đọc báo cáo và bảo "tiếp tục"):
- Gộp vào main ở `1842fc8a`, trên nền main `7b482560`; gộp không xung đột. Đã push.
- Kiểm lại trên bản gộp:
  - API: typecheck đạt; `migrate deploy` vào database trống `p0test_fieldops_rel` đạt.
  - API: `geofence-circle-violation` 7/7, `daily-report-date-http` 8/8, `accountant-bank-feed-http` 13/13 (chạy lại để chắc không hỏng), jest định vị 5 bộ 45/45.
  - Web: typecheck đạt, `nav-items` đạt, `npm run test:all` 83/84 file đạt (chỉ `calm-payroll` fail, lỗi cũ ở câu 7), build đạt.
- Web: Vercel đã tự lên `tracking-l40my6jw3` (Ready, Production). Bản trước để quay lại là `tracking-gxuvi7g1b`. Web mới chạy được với API cũ vì web vốn đã gửi `?date=`.
- **API: đã lên.** Lần bấm đầu của Claude bị chặn; sau khi chủ bảo "tự làm, không cần hỏi", Claude bấm Manual Deploy › "Deploy latest commit".
  - Render deploy `dep-dbn8isgu01pc73c1anp0` lúc 09:14 giờ VN, bản `daf05bf`, chạy 3 phút 58 giây, trạng thái "Deploy succeeded | Live".
  - Build log ghi "No pending migrations to apply" và "Your service is live".
  - `/health` trả 200. Quay lại: deploy lại `ee8941f`.

| # | Điểm nghi lỗi | Kết luận | Commit |
|---|---|---|---|
| 1 | Cảnh báo "ngoài vùng" chỉ so với vùng đa giác | **Lỗi thật**, đã sửa | `d5be388d` |
| 2 | API báo cáo ngày bỏ qua tham số ngày | **Lỗi thật**, đã sửa | `da195164` |
| 3 | Báo cáo ngày có cột ảnh nhưng không gửi được ảnh | **Không phải lỗi**: không nơi nào gửi ảnh, không thêm tính năng | — |
| 4 | Menu Báo cáo hiện cho MANAGER nhưng MANAGER bị đẩy về trang đăng nhập | **Lệch cấu hình, không người dùng nào thấy**: đã chặn ở bộ lọc menu | `c5d47a1d` |

## 1. Cảnh báo ngoài vùng bỏ sót vùng tròn

**Lỗi:** mỗi lô GPS gửi lên, `POST /locations/batch` (`apps/api-server/src/controllers/locations.ts`) chỉ xét vùng có đa giác. Vùng tròn (tâm + bán kính, ví dụ "Trụ sở công ty, bán kính 300 m" trong dữ liệu mẫu) bị bỏ qua. Vì vậy nhân viên đứng ngay giữa vùng tròn vẫn bị báo `geofence_violation` ("ngoài vùng") lên bảng điều khiển và trung tâm thông báo của web.

**Sửa:** thêm `isPointInGeofence` vào `src/utils/geo.ts`. Hàm này coi điểm là "trong vùng" nếu nằm trong đa giác hoặc nằm trong bán kính của vùng tròn (khoảng cách haversine, đơn vị mét). Quy tắc giống hệt `findGeofenceForPoint` của web và cách bảng công đặt tên điểm. Vùng tròn thiếu bán kính không được tính là "trong vùng". Như trước, server vẫn chỉ xét điểm cuối của mỗi lô.

**Test:** `apps/api-server/tests/geofence-circle-violation.test.ts`. Test gọi thẳng controller, Prisma được giả lập, không chạm database.
- Trên 45f86ee1: **3/7 fail**. Ba trường hợp fail: đứng giữa vùng tròn, đứng cách tâm khoảng 220 m, và tổ chức có cả đa giác lẫn vùng tròn.
- Sau khi sửa: **7/7 đạt**.

## 2. API báo cáo ngày bỏ qua ngày

**Lỗi:** web gọi `GET /api/v1/reports?date=<hôm nay>` ở hai chỗ: cảnh báo "Đã qua 17:30 nhưng chưa nộp báo cáo ngày" (`AlertAssistant.tsx`) và trung tâm thông báo. API bỏ qua `date` và trả 100 báo cáo mới nhất của mọi ngày. Hệ quả:
- Ai nộp hôm qua mà hôm nay chưa nộp vẫn bị tính là "đã nộp", nên cảnh báo không hiện.
- Báo cáo của những ngày cũ vẫn hiện thành thông báo "đã nộp báo cáo ngày".

Ranh giới tổ chức thì vốn đã đúng: `resolveScope` luôn thêm `organizationId`, và test xác nhận tổ chức B không thấy báo cáo của tổ chức A.

**Sửa:** `getDailyReports` (`src/controllers/report.ts`) nhận `?date=YYYY-MM-DD` theo ngày Việt Nam. Ngày được lưu theo đúng quy tắc của lúc nộp báo cáo. Bộ lọc ngày được ghép (AND) với phạm vi của người gọi, nên vẫn đúng tổ chức và nhân viên vẫn chỉ thấy báo cáo của mình. Ngày sai định dạng hoặc không có thật (`2026-02-30`, `abc`, chuỗi rỗng) trả 400 "Tham số date không hợp lệ (YYYY-MM-DD)". Không truyền `date` thì kết quả giữ nguyên như cũ: trang `/reports` và app điện thoại đang gọi theo cách này (LR-111).

**Test:** `apps/api-server/tests/daily-report-date-http.test.ts`. Test HTTP dùng app Express thật, đăng nhập thật, chạy trên Postgres cục bộ `p0test_fieldops` dựng bằng `prisma migrate deploy` (đủ mọi migration).
- Trên 45f86ee1: **1/8 đạt**. Trường hợp duy nhất đạt là "không truyền ngày".
- Sau khi sửa: **8/8 đạt**.
- Các trường hợp đã thử:
  - hôm nay và hôm qua;
  - người chưa nộp;
  - không truyền ngày;
  - khác tổ chức;
  - nhân viên chỉ thấy báo cáo của mình;
  - báo cáo vừa nộp từ `POST /reports` hiện ngay trong danh sách hôm nay;
  - 5 kiểu ngày sai.

## 3. Ảnh báo cáo ngày — không phải lỗi

- `DailyReport.imageUrls` có từ commit tạo bảng (`5664adc8`) nhưng chưa từng được nối vào đâu.
- App điện thoại (`apps/mobile/src/screens/ReportScreen.tsx`) chỉ gửi `{ content }`.
- Web không gửi báo cáo ngày, và không chỗ nào trên web hay mobile đọc `imageUrls`. Các chỗ `imageUrl` trên web là ảnh **check-in** (bảng `Checkin`, trang Thư viện ảnh), không liên quan báo cáo ngày.
- API dùng zod nên tự bỏ trường lạ. Nếu sau này có máy gửi ảnh thì ảnh bị bỏ âm thầm chứ không gây lỗi.

Theo yêu cầu, **không thêm tính năng**. Hiện ảnh hiện trường đi qua check-in. Nếu chủ muốn báo cáo ngày kèm ảnh thì đó là tính năng mới: cần nối luồng tải chứng từ sẵn có, không dựng luồng riêng.

## 4. Menu Báo cáo và vai trò MANAGER

**Thực tế:** web chỉ cho 4 vai trò vào: ADMIN, IT, SUPER_ADMIN, ACCOUNTANT.
- Trang đăng nhập từ chối MANAGER và EMPLOYEE, và không lưu token.
- `AppShell` gọi `isAuthenticated()`. Gặp token MANAGER, hàm này trả false và đưa về `/login` **trước khi vẽ menu**.

Vì vậy hôm nay **không ai thấy** menu Báo cáo mà không mở được. Chỗ lệch nằm ở cấu hình: `filterNavItems` vẫn trả 5 mục cho MANAGER (Bảng điều khiển, Công & Lương, Đơn nghỉ phép, Báo cáo, Thư viện ảnh), còn test `nav-items` thì khẳng định đúng điều đó.

**Sửa (không nới quyền nào):**
- Thêm `canUseWebAdmin(role)` vào `lib/auth.ts`, dùng đúng danh sách cũ của `isAuthenticated`.
- `filterNavItems` trả danh sách rỗng cho vai trò không mở được web (MANAGER, EMPLOYEE, USER).
- Giữ nguyên mảng `roles` của từng mục, kể cả MANAGER. Nếu sau này chủ mở web cho MANAGER thì chỉ cần thêm MANAGER vào `canUseWebAdmin` (và trang đăng nhập), menu tự hiện lại.
- Trước khi khung trang tải xong (chưa biết vai trò), menu vẫn như cũ.

**Test:** sửa `apps/web-admin/tests/nav-items.test.ts`. Trước đây test khẳng định MANAGER thấy 5 mục; nay khẳng định MANAGER, EMPLOYEE, USER không thấy mục nào, ở cả chế độ dev lẫn thường.
- Trên 45f86ee1: **fail** với "MANAGER dev=false không thấy mục nào".
- Sau khi sửa: **đạt**.
- Danh sách mục của SUPER_ADMIN, ADMIN, ACCOUNTANT, IT vẫn được test kiểm khớp từng mục và không đổi.

## 9 câu trả lời

1. **Đã làm gì trên giao diện thật?**
   - Web không đổi gì thấy được với 4 vai trò đăng nhập được.
   - Bảng điều khiển sẽ báo "ngoài vùng" đúng hơn với vùng tròn.
   - Cảnh báo "chưa nộp báo cáo ngày" và thông báo "đã nộp báo cáo ngày" giờ chỉ tính báo cáo của hôm nay.
   - Chưa thử trên trình duyệt (xem câu 7).
2. **Người dùng thao tác thế nào?** Không đổi thao tác nào. Nhân viên nộp báo cáo trên app như cũ; quản trị xem bảng điều khiển như cũ.
3. **Giảm được bao nhiêu bước?** Không giảm bước. Lợi ích là bớt báo động giả: không còn "ngoài vùng" sai, không còn "đã nộp" sai.
4. **API và database xử lý ra sao?**
   - Không có migration, không đổi schema.
   - Lô GPS: điểm cuối được so với cả vùng đa giác lẫn vùng tròn.
   - `GET /reports?date=` lọc theo cột `date` (đã có index `organizationId, date`), ghép với phạm vi có `organizationId`.
   - Không chạm tiền, lương hay quyền.
5. **Web và mobile đã liên thông chưa?**
   - Web đã gửi `?date=` từ trước, nên khớp ngay khi API mới lên.
   - App điện thoại gọi `/reports` không kèm ngày, nên không đổi gì.
   - Không cần OTA hay APK.
6. **Test nào đạt?**
   - API:
     - `geofence-circle-violation` 7/7;
     - `daily-report-date-http` 8/8 trên Postgres dựng từ migration;
     - `npx tsc --noEmit -p .` đạt;
     - jest `developer-gps-ingestion`, `live-tracking-privacy`, `live-tracking-rule`, `overtime-shiftless-tracking`, `mobile-backend-routes` đạt;
     - `location-batch-no-shift-retry` đạt 7/7 khi chạy với đồng hồ 10:00 sáng giờ VN (xem câu 7).
   - Web:
     - `npx tsc --noEmit` đạt;
     - `npm run build` đạt;
     - `npm run test:all` 77/78 file đạt, gồm `nav-items`, `calm-rail`, `calm-bottom-tab-bar`, `calm-reports`, `calm-notification-center`, `accountant-shell-calls` và `financial-role-gating`;
     - `npm test` dừng ở `calm-payroll`. Đây là lỗi cũ (câu 7). Các test đứng sau nó trong chuỗi (`calm-payroll-adjust`, `calm-dashboard`, `calm-employee`, `calm-sys`) đều đạt khi chạy trong `test:all`.
7. **Phần nào chưa chạy hoặc còn lỗi cũ?**
   - Chưa thử trên trình duyệt và chưa chụp màn hình: không vai trò nào đăng nhập được web thấy khác biệt, và MANAGER không vào được web.
   - Chưa thử trên điện thoại: mobile không đổi.
   - Lỗi cũ, có bằng chứng trên 45f86ee1:
     - jest `leave-report` fail 1 ca "đơn nghỉ trùng ngày". Trên code gốc cũng fail y hệt (1 fail / 13 đạt).
     - `location-batch-no-shift-retry` fail TEST 1 khi chạy sau khoảng 20:00 giờ VN: điểm "08:01 hôm qua" đã quá 36 giờ. Code gốc cũng vậy; chạy với đồng hồ 10:00 thì đạt.
     - Web `calm-payroll.test.ts` fail ở "app/payroll/[id]/page.tsx không còn class tối". Trên code gốc cũng fail y hệt; lỗi này không liên quan menu hay báo cáo.
8. **Commit nào?**
   - `d5be388d` (vùng tròn);
   - `da195164` (báo cáo theo ngày);
   - `c5d47a1d` (menu theo vai trò mở được web);
   - commit báo cáo này.
9. **Đã tự nghiệm thu được chưa?**
   - Điểm 1, 2, 4: đạt ở mức test (test fail trên code gốc, đạt sau khi sửa).
   - Điểm 3: đã ghi kết luận "không phải lỗi".
   - Chưa push, chưa deploy. Thứ tự khi chủ đồng ý:
     1. push `main`;
     2. Render Manual Deploy (không có migration);
     3. kiểm tra API;
     4. Vercel tự lên web.

## Rủi ro còn lại và việc ghi lại, không sửa

- Server chỉ xét **điểm cuối của mảng** trong lô GPS, không phải điểm có `deviceTime` mới nhất. Nếu máy gửi lô không theo thứ tự thời gian, cảnh báo có thể dựa trên điểm cũ hơn. Đây là hành vi sẵn có, nằm ngoài yêu cầu.
- `GET /reports?date=` vẫn giữ giới hạn mặc định 100 dòng. Nếu một ngày có hơn 100 nhân viên nộp báo cáo, cảnh báo "chưa nộp" có thể báo nhầm cho người thứ 101 trở đi. Công ty hiện ít người hơn mức này.
- Trang đăng nhập (`app/login/page.tsx`) vẫn giữ danh sách 4 vai trò riêng. Có test khớp đúng chuỗi đó nên không đổi. Mở web cho MANAGER phải sửa cả hai nơi.
- Code chết, không xóa: `components/Sidebar.tsx` và `components/navigation/LucianSideRail.tsx` (cùng `LucianBottomTabBar.tsx`) còn mảng `roles` có MANAGER nhưng `AppShell` không dùng.
- Cảnh báo `express-rate-limit` ERR_ERL_KEY_GEN_IPV6 in ra khi chạy test HTTP. Đây là cảnh báo cũ, không liên quan.

## Chạy lại

```bash
# API, không cần database (Prisma giả lập)
cd apps/api-server && npx tsx tests/geofence-circle-violation.test.ts

# API trên Postgres cục bộ, tên database phải chứa p0test, dựng bằng migrate deploy
P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/daily-report-date-http.test.ts

# Web
cd apps/web-admin && npx tsx tests/nav-items.test.ts
```

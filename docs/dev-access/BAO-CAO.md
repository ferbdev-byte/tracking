# Trang Dev: `vongoccuong` không còn bị báo "Không có quyền"

Ngày 09/11/2026. Chủ gửi ảnh trang Dev báo "Không có quyền" với tài khoản `vongoccuong` (IT) và yêu cầu: "user vongoccuong luôn xác minh".

## Nguyên nhân

- **Máy chủ production vẫn xác minh đúng** (đọc database, chỉ đọc):
  - `vongoccuong` là IT, đang hoạt động, có tổ chức và vai trò;
  - nhật ký có 74 lần `DEV_VIEW`, lần gần nhất 14:16 hôm nay, đúng lúc chụp ảnh. `/dev/overview` chỉ ghi dòng này khi đã qua cổng kiểm nhà phát triển.
- **Lỗi nằm ở web:**
  - Trang Dev gọi `/dev/devices`. Production đang tắt lưu snapshot: bảng `DevDiagnosticSnapshot` chưa có dòng nào, nên máy chủ trả 404 "Snapshot storage disabled".
  - Web coi mọi 401/403/404 từ API Dev là mất quyền, nên tự hạ tài khoản về "chưa xác minh" và hiện "Không có quyền".
  - Khoảng 60 giây sau, web kiểm lại thấy vẫn đúng, mở trang thì lại bị hạ, lặp mãi.
- Ngoài ra, lúc mới mở trang, trước khi máy chủ trả lời, web cũng hiện "Không có quyền" trong chốc lát.

## Đã sửa (chỉ web, không đổi quyền)

- API Dev trả 401/403/404 thì web **hỏi lại máy chủ** (`/auth/me`) thay vì tự hạ quyền. Máy chủ vẫn là bên duy nhất quyết định ai là nhà phát triển, theo đúng điều kiện cũ:
  - `DEV_TOOLS_ENABLED`;
  - vai trò IT;
  - tên `vongoccuong`;
  - mã tài khoản nằm trong `DEV_USER_IDS`.
- Trang Dev hiểu 404 của `/dev/devices` là "máy chủ đang tắt lưu snapshot": vẫn hiện tổng quan, kèm một dòng giải thích (ảnh `dev-giu-quyen-khi-tat-snapshot.jpg`).
- Trước khi máy chủ trả lời lần đầu, trang ghi "Đang kiểm tra quyền nhà phát triển…" thay vì "Không có quyền".

## Đã kiểm

- **Test mới `developer-recheck`:**
  - trên mã cũ thì lỗi đúng chỗ: "a 404 from one endpoint does not drop a verified developer";
  - trên mã mới thì đạt.
- `developer-access`, `developer-route-guard`, `calm-sys`, `calm-dialogs` đạt. Toàn bộ `npm test` đạt. Typecheck sạch. Build đạt (webpack, vì worktree dùng `node_modules` chung).
- **Trên trình duyệt**, với API thử dựng bằng `migrate deploy` và lưu snapshot **tắt** như production:
  - `vongoccuong`: `/dev/overview` 200, `/dev/devices` 404, web hỏi lại `/auth/me` (200). Trang Dev hiện đủ, bấm Làm mới vẫn giữ quyền.
  - `superadmin`: vẫn thấy "Không có quyền".

## Chưa làm

- Chưa bật lưu snapshot trên production (`DEV_SNAPSHOTS_ENABLED`). Bảng đã có sẵn; muốn xem snapshot từ điện thoại dev thì bật biến này trên Render.

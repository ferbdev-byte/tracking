---
name: fp-release
description: "Quy trình phát hành FieldPulse lên production: tách commit API trước web, push main, Render Manual Deploy và chờ 'Deploy live for <sha>', Vercel tự deploy và kiểm READY, OTA hay APK cho mobile, migration production, cách quay lại. Phiên chính dùng ở bước Phát hành của fp-feature-phase (cần trình duyệt đã đăng nhập của chủ). Không dùng để cấu hình SePay/ACB hay sửa biến môi trường bí mật."
---

# Phát hành: bước nào cũng quay lại được, không đụng bí mật

Claude được tự push, deploy và chạy migration production (CLAUDE.md "Cách làm việc"). Vì vậy chốt an toàn nằm trong quy trình này.

## 0. Trước khi push
- Kiểm chứng đã đạt (`fp-verify`), soát tiền/quyền không còn phát hiện `confirmed` mức Cao/Vừa (`fp-money-review`).
- Chỉ `git add` từng file mình sửa. Không bao giờ commit `.env*`, `apps/mobile/google-services.json`, migration `20261111090000_accounting_personal_split`.
- Web cần API mới → tách commit: commit API (và migration) trước, commit web sau. Push commit API trước, deploy Render, rồi mới push commit web.

## 1. Push
Từ worktree: `git push origin <sha>:refs/heads/main` (chỉ đẩy tới commit cần). Kiểm `git ls-remote origin refs/heads/main`.

## 2. API trên Render (auto-deploy đang tắt)
- Dashboard Render › dịch vụ web `tracking` › Manual Deploy › "Deploy latest commit". Bước build chạy `prisma migrate deploy`: đây là lúc migration production chạy.
- Trình duyệt tích hợp chưa đăng nhập Render thì nhờ chủ tự đăng nhập trong khung trình duyệt (Render đăng nhập qua GitHub); không bao giờ tự gõ mật khẩu.
- Chờ trang Events ghi **"Deploy live for <sha7>"**. Đừng lấy mã 401 làm bằng chứng: mọi đường `/api/v1/*` không có token đều trả 401 vì kiểm đăng nhập chạy trước định tuyến.
- Gói Free ngủ khi không ai dùng; lần gọi đầu có thể chậm tới ~50 giây.

## 3. Migration production
Theo CLAUDE.md mục 6: chỉ thêm, chạy lại không lỗi, đã thử trên database dựng từ migration; sao lưu bằng `C:\FP-backup-tools\chay-backup.sh` (chủ gõ connection string và passphrase vào ô ẩn) trước khi deploy commit có migration. Chủ có thể bảo bỏ qua bước sao lưu cho một lần phát hành; khi đó ghi rõ trong báo cáo là chưa sao lưu.

## 4. Web trên Vercel
Tự deploy khi `main` đổi. Kiểm bằng công cụ Vercel `list_deployments` theo `sha` → `state: READY`, `target: production`. Ghi lại URL bản mới và bản production trước đó (để quay lại). Mở trang mới trên `fieldpulse-baolong.vercel.app` để chắc trang có.

## 5. Mobile
- Không đổi code native: OTA `npx eas-cli update --branch production --platform android --environment production`. Phần lớn điện thoại chạy APK 1.0.6: OTA chỉ tới máy cùng runtime.
- Thêm module native: tăng version, `eas build --platform android --profile production`, báo rõ nhân viên phải cài APK mới.
- Không làm hỏng GPS, chấm công, BackgroundTasks, CheckinQueue, AttendanceQueue, socket, TokenStorage, phiên đăng nhập; không đổi JWT 365 ngày.

## 6. Quay lại
- Web: `npx vercel@latest promote <url bản trước> --yes`.
- API: deploy lại commit trước trên Render (Manual Deploy › "Deploy a specific commit").
- OTA: phát hành lại nhóm update trước.
- Migration chỉ thêm nên code cũ vẫn chạy được.

## 7. Sau phát hành
Ghi vào báo cáo và bộ nhớ: sha đã live trên Render (giờ), URL Vercel, nhóm OTA, cách quay lại, phần chưa kiểm trên production (ví dụ chưa đăng nhập bằng tài khoản thật của chủ).

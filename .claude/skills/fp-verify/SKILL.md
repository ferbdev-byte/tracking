---
name: fp-verify
description: "Lệnh và môi trường kiểm chứng FieldPulse: typecheck API, test HTTP trên Postgres cục bộ p0test dựng bằng migrate deploy (không bao giờ .env/production), toàn bộ test web (npm test và test:all) và build, typecheck và test mobile, thử trên trình duyệt tại http://localhost, tách lỗi cũ trên commit gốc khỏi lỗi mới, mẫu 03_verifier_results.md. Agent fp-verifier dùng; phiên chính dùng khi tự kiểm. Không dùng để deploy."
---

# Kiểm chứng đúng môi trường

"Chạy được trên máy" chưa đủ. Từng có test đạt chỉ vì database dựng bằng `db push` thiếu một CHECK mà production có; từng có test cũ hỏng lặng lẽ qua hai đợt vì chỉ chạy test "liên quan". Vì vậy kiểm trên schema dựng từ migration và chạy cả bộ.

## Không bao giờ
- Dùng `DATABASE_URL` mặc định hay `apps/api-server/.env` (trỏ production). Không đọc, in, chép bí mật.
- Tắt kiểm tra, sửa test cho qua, hoặc ghi "đạt" khi chưa chạy.

## API (`apps/api-server`)
1. Typecheck: `npx tsc --noEmit -p .`
2. Database thử (container `tracking_ux_e2e`, cổng 55439; mật khẩu trong `scripts/e2e-local.seed.example.json`, không ghi lại ở đâu):
   ```bash
   docker start tracking_ux_e2e
   docker exec tracking_ux_e2e psql -U postgres -c "CREATE DATABASE p0test_<slug>"
   U=postgresql://postgres:<pw>@127.0.0.1:55439/p0test_<slug>
   DATABASE_URL=$U DIRECT_URL=$U node scripts/safe-prisma.js migrate deploy
   ```
   Migration mới của giai đoạn phải nằm trong lần `migrate deploy` này (dựng từ đầu), không dùng `db push`.
3. Test HTTP (tên `tests/*-http.test.ts`): `P0_REALDB_URL=$U RATE_LIMIT_LOGIN=100000 npx tsx tests/<ten>.test.ts`. Chạy test mới của giai đoạn và các test HTTP cùng khu vực (`ls tests | grep <khu-vực>`). Test PGlite: `node tests/<ten>.test.cjs`.
4. Việc liên quan tiền hoặc quyền phải có test đủ: đúng người; sai người → 403; khác tổ chức → 404; bấm hai lần; gửi đồng thời.

Docker Desktop không khởi động ("dockerInference: The file cannot be accessed"): đổi tên `%LOCALAPPDATA%\Docker\run` và `%LOCALAPPDATA%\docker-secrets-engine` thành `*.stale-*`, tắt tiến trình Docker rồi mở lại. Không bấm "Reset to factory defaults" (xóa container database thử).

## Web (`apps/web-admin`)
1. `npx tsc --noEmit -p .`
2. `npm test` dừng ở test lỗi đầu tiên → chạy thêm `npm run test:all` (chạy mọi `tests/*.test.ts|cjs`, không dừng, in bảng tổng).
3. `npm run build`.
4. Đổi giao diện: chạy web thử với API thử (`node scripts/dev-e2e-local.cjs` trong `apps/api-server` và `apps/web-admin`), mở bằng trình duyệt tích hợp tại `http://localhost:<port>` (không dùng 127.0.0.1), chụp màn hình vào `docs/<khu-vực>/giai-doan-N/`. Tài khoản thử theo file seed; không ghi mật khẩu.
5. Đổi phần Kế toán (web hoặc API): chạy **Kế toán ảo** — `PLAYWRIGHT_CORE=<…>/playwright-core node scripts/ui-checks/run-accountant-bot.cjs` (tự dựng database thử mới, chạy web + API thử, làm 13 việc của chủ và kế toán trên giao diện thật rồi kiểm kết quả qua API, dọn dẹp; ~6 phút). Phải 13/13. Thêm `node scripts/ui-checks/align-audit.cjs` khi đổi bố cục (0 chỗ lệch).
6. Cố ý đổi chữ trên giao diện thì test đang khớp chữ đó phải được sửa trong cùng commit (ví dụ `calm-header.test.ts` khớp bảng tiêu đề trang, `nav-items.test.ts` khớp menu).

## Mobile (`apps/mobile`)
- `npx tsc --noEmit`, rồi chạy các `tests/*.cjs` liên quan: `node tests/<ten>.test.cjs` (chạy hết: `for f in tests/*.cjs; do node "$f" || echo "FAIL $f"; done`).
- App không chạy trên Expo web (SQLite). Camera, push, chạy nền, APK chỉ được ghi "đạt" khi đã thử trên thiết bị hoặc emulator (`C:\Android`, AVD `fp_test`).

## Tách lỗi cũ khỏi lỗi mới
Test lỗi: chạy lại đúng test đó trên commit gốc trong một worktree tạm (`git worktree add <scratch>/base <gốc>`), hoặc so với kết quả trước đó đã ghi trong báo cáo giai đoạn trước. Có lỗi trên commit gốc → lỗi cũ (ghi bằng chứng). Không có → lỗi mới, phải sửa trước khi phát hành.

## Dọn
Trả `e2e-local.seed.example.json` về đúng byte nếu đã sửa tạm (sao lưu + `sha256sum -c`). Tắt server thử (cả tiến trình còn giữ cổng). Xóa worktree tạm. Database `p0test_*` để lại được.

## Mẫu `03_verifier_results.md`
```markdown
# Kiểm chứng: <giai đoạn> (<gốc>..<đích>)
| App | Lệnh | Kết quả |
| API | npx tsc --noEmit -p . | đạt |
| API | P0_REALDB_URL=…/p0test_x npx tsx tests/x-http.test.ts | 7/7 |
| Web | npm run test:all | 86/87 — lỗi: calm-header (mới, đã sửa) |
## Lỗi mới (log 10–20 dòng)
## Lỗi cũ (bằng chứng trên <gốc>)
## Chưa chạy và lý do
```

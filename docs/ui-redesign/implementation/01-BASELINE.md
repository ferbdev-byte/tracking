# 01 — Mốc trước khi triển khai (web-admin)

Ngày: 2026-11-03, ngay sau khi chủ sản phẩm duyệt prototype ("Duyệt, triển khai"). Chưa sửa file nào trong `apps/**`.

| Kiểm tra | Lệnh (tại `apps/web-admin`) | Kết quả mốc |
|---|---|---|
| Typecheck | `npx tsc --noEmit -p .` | exit 0, **0 lỗi** |
| Test | `npm test` (14 file `tsx`, xem `package.json`) | exit 0, tất cả pass (213 dòng log) |
| Lint | `npm run lint` | **không chạy được**: `Cannot find module 'eslint-visitor-keys'` (thiếu phụ thuộc trong `node_modules`, lỗi môi trường có từ trước). Không cài thêm gói để không đổi `package-lock`; lint sẽ chạy lại khi môi trường được sửa riêng |
| Build | `next build` | chưa chạy ở mốc (nặng vì three/maplibre); sẽ chạy ở bước nghiệm thu |
| **Toàn bộ 45 file test** (30 file ngoài `npm test`, chạy tay từng file) | `npx tsx tests/*.ts` / `node tests/*.cjs` | **43 pass, 2 fail từ trước**: `tests/payroll-authority.test.ts` (kỳ vọng IT xem lương — test cũ lệch `lib/auth.ts`, RB-370/C-27) và `tests/work-pay-review.test.cjs` (fail sẵn ở mốc; không do redesign). Danh sách đầy đủ tại `scratchpad/baseline-alltests.txt` |

Working tree: `git status --porcelain` = 381 mục (ảnh chụp tại `scratchpad/git-status-before-phase4.txt` ngoài repo); `apps/web-admin`: 45 file sửa chưa commit + 84 chưa theo dõi (gồm module Kế toán M2). Mọi thay đổi của giai đoạn 4 chồng lên trạng thái này; **không** `git checkout/stash/reset/clean`, không commit.

Quy tắc nghiệm thu hồi quy: sau mỗi màn, `tsc` phải 0 lỗi và `npm test` phải pass như mốc (test grep-markup được thay bằng test hành vi **trước** khi đổi markup của màn đó, và test thay thế phải kiểm cùng hành vi).

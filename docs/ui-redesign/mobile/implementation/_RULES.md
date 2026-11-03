# Quy tắc triển khai redesign mobile — bắt buộc

Ngày: 2026-11-03. Chủ sản phẩm đã duyệt prototype (hàng 7 canvas `designs/fieldpulse-accounting-screens/project/Mobile*.dc.html`) và cho triển khai, kể cả các mục ĐỀ XUẤT trên prototype. Quyết định: `docs/ui-redesign/mobile/MOBILE-TARGET-IA.md` §5. Ma trận: `docs/ui-redesign/mobile/parity/0N`, coverage: `docs/ui-redesign/mobile/prototype/coverage-*`.

## Mốc (trước khi sửa)
`apps/mobile`: `npx tsc --noEmit` 0 lỗi · 21/21 `node tests/*.cjs` pass · `tests/*.ts` chạy bằng `npx tsx`: 8 pass, 7 hỏng sẵn do môi trường (`developer-tools`, `gap001-mobile-sqlite-ownership`, `gap002b-sync-403-quarantine`, `gap004-retention-and-retry`, `mobile-identity`, `syncLocationsOnly`, `watchdog`). Không được thêm fail mới.

## Bắt buộc
- **Giữ 100% chức năng** (mọi dòng ma trận). Dòng ĐANG HỎNG ở `MOBILE-PARITY-MATRIX.md` §3 **sửa** theo quyết định §5.4; mọi thứ khác giữ hành vi: API, payload, khóa lưu trữ (SecureStore/AsyncStorage/SQLite schema), hàng đợi offline, đồng bộ/retry/cách ly, socket, khung giờ riêng tư, quyền, thông báo đẩy và deep link, cập nhật app.
- **Expo 57 / RN 0.86 khác dữ liệu huấn luyện**: đọc `apps/mobile/AGENTS.md`; khi đụng API Expo/RN, đọc docs đúng phiên bản (https://docs.expo.dev/versions/v57.0.0/ hoặc https://docs.expo.dev/llms.txt). **Không cài gói mới**, không sửa `ios/`/`android/`, không đổi `app.config.js`/plugin trừ khi bắt buộc và ghi rõ.
- **Ponytail** (`.agent/workflows/ponytail.md`): code tối thiểu, tái dùng `src/components/ui/*`, `src/theme`, không tách file vô ích, không sub-agent; không cắt validation/xử lý lỗi/a11y (`accessibilityLabel`, `accessibilityRole`, vùng chạm ≥ 44).
- **Giao diện** theo artboard tương ứng: token Calm (sáng) trong `src/theme` do nhóm Nền đặt; chỉ dùng token, không mã màu rời. Ký hiệu ĐANG HỎNG/ĐỀ XUẤT/?/THEO QUYỀN chỉ ở prototype, không ship.
- **Không** commit/push, không `git checkout/stash/reset/clean`, không chạm file của nhóm khác (danh sách file trong lời giao việc). Working tree mobile có ~77 thay đổi chưa commit từ trước: sửa chồng lên, không hoàn tác.
- **Test trước khi đổi markup**: test kiểu repo (`node tests/*.cjs` với render `react-test-renderer`/mini-renderer như `tests/mobile-presentation.test.cjs`, hoặc `npx tsx` logic thuần). Test cũ grep chuỗi/markup: sửa để kiểm **cùng tiêu chí** trên markup mới, không hạ chuẩn.
- **Xác minh**: `npx tsc --noEmit` 0 lỗi; toàn bộ `node tests/*.cjs` pass; các `tests/*.ts` không thêm fail ngoài 7 file hỏng sẵn. Không chạy `expo start`/thiết bị (người điều phối chạy bản web Expo để xem).
- **Báo cáo**: ghi `docs/ui-redesign/mobile/implementation/0N-<mảng>.md`: bảng `ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú` đủ mọi ID mảng mình; thay đổi hành vi (chỉ các mục đã quyết định); checklist kiểm bằng mắt; kết quả tsc/test; 1–2 dòng điều đã bỏ qua và rủi ro.

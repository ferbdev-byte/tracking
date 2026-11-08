# Ô ghi chú cho khoản ứng lương (09/11/2026)

Chủ yêu cầu: "Thêm ô ghi chú cho khoản ứng lương, hiện trên web và app". Chủ chọn làm thật và phát hành production; mặc định nhân viên **không** thấy ghi chú. Đây là lần đầu chạy harness `fp-feature-phase` (5 bước: hiểu → làm → kiểm → phát hành → báo cáo).

## 1. Đã làm gì trên giao diện thật
- **Web**, Kế toán › Ứng và công nợ › Ứng lương: cạnh nút "Xác nhận ứng lương" có thêm ô **"Ghi chú (không bắt buộc)"**. Dưới ô có dòng "Ghi cho cả lần xác nhận này. Chỉ kế toán và chủ thấy, nhân viên không thấy."
- Danh sách ứng lương hiện "Ghi chú: …" dưới tên nhân viên.
- **App**, màn Ứng lương: có ô ghi chú phía trên nút xác nhận. Thẻ "Chờ chuyển khoản" hiện "Ghi chú: …".

Ảnh chụp: [ô ghi chú](01-web-o-ghi-chu.jpg), [danh sách có ghi chú](02-web-danh-sach-co-ghi-chu.jpg).

## 2. Người dùng thao tác thế nào
Kế toán làm như cũ:
1. Nhập số tiền cạnh tên từng người.
2. Gõ ghi chú nếu cần, ví dụ "ứng giữa tháng 11".
3. Bấm xác nhận một lần.

Ghi chú gắn vào mọi khoản trong lần xác nhận đó.

## 3. Giảm được bao nhiêu bước
Trước đây muốn ghi lý do ứng phải mở từng hồ sơ tiền rồi sửa. Nay gõ một lần ngay trên màn ứng lương. Không có bước nào mới bắt buộc.

## 4. API và database xử lý ra sao
- **Không có migration.** Ghi chú lưu vào cột `AccountingEntry.note` có sẵn, qua `workflow.create`, nên có lịch sử như mọi hồ sơ tiền.
- `POST /accounting/salary-advances/batch` nhận `items[].note`: không bắt buộc, tối đa 500 ký tự, tự cắt khoảng trắng hai đầu.
- `GET /accounting/salary-advances` (kế toán, SUPER_ADMIN) trả `note`.
- Nhân viên không bao giờ nhận được ghi chú: `/salary-advances/mine`, thông báo trong app và push, nhật ký AuditLog đều không chứa ghi chú.
- Gửi lại cùng lần xác nhận (bấm hai lần, mất mạng) với ghi chú khác hoặc số tiền khác thì bị từ chối 409. Bản đã lưu không bao giờ bị ghi đè.
- Khóa chống ghi hai lần giữ nguyên: khóa advisory theo lô cùng id cố định.

## 5. Web và mobile đã liên thông chưa
Đã liên thông. Web và app gọi cùng API; ghi chú gõ trên app thì web thấy và ngược lại.

## 6. Test nào đạt
API, trên Postgres cục bộ `p0test_sanote` dựng bằng `migrate deploy`:
- `tests/salary-advance-http.test.ts`: 19/19 (3 test mới):
  - ghi chú lưu vào hồ sơ tiền, kế toán và SUPER_ADMIN thấy, nhân viên không thấy;
  - gửi lại giống hệt được chấp nhận một lần, khác ghi chú hoặc số tiền bị 409, ghi chú sai kiểu hay quá dài không tạo gì;
  - tổ chức khác không đọc được và không ghi được.
- `accounting-release-fixes-http` 6/6, `mobile-accounting-http` 5/5.
- `npx tsc --noEmit` đạt.

Web:
- `npm run test:all`: 87/87.
- `npm run build`: đạt.
- `tsc`: đạt.
- `accounting-ux.test.ts` kiểm ô ghi chú được gửi đi và hiện trong danh sách.

Mobile:
- `tsc`: đạt.
- 32/33 file test đạt. `accounting-mobile.test.cjs` có thêm kiểm: ghi chú nằm trong request, ghi chú trống thì không gửi, thẻ chờ chuyển khoản hiện ghi chú.
- File lỗi là `mobile-assign-inbox.test.cjs` (lệch chữ ngày "04/11"). Đây là **lỗi cũ**: chạy trên commit gốc `3b5bf95a` cũng lỗi y hệt, không liên quan việc này.

Soát tiền và quyền (agent `fp-money-guard`, chỉ đọc): không có lỗi `confirmed`, 13 mục đã soát đều `refuted`. Đã soát các đường có thể lộ ghi chú tới nhân viên, JOIN có nhân bản dòng hay lộ chéo tổ chức không, gửi lại và gửi đồng thời, báo thành công, quyền IT và nhân viên.

Trình duyệt (web thử `http://localhost:3011`, tài khoản `accountant`): gõ 1.500.000 đ kèm ghi chú, xác nhận, danh sách hiện đúng ghi chú. Danh sách `/mine` của nhân viên đó không có ghi chú.

## 7. Phần nào chưa chạy
- Chưa thử trên điện thoại thật hay emulator. Thay đổi chỉ là một ô nhập chữ và một dòng chữ.
- Chưa sửa được ghi chú sau khi đã xác nhận ngay trên màn ứng lương. Muốn sửa thì mở hồ sơ tiền của khoản đó; đó là luồng sửa hồ sơ sẵn có.
- Ghi chú dài bị xuống dòng trong cột "Nhân viên" của bảng web.

## 8. Commit
- `1f3caf23`: API, gồm nhận, lưu, trả ghi chú và test HTTP. Push trước; Render báo "Deploy live for 1f3caf2" lúc 02:44 ngày 09/11.
- `816614c9`: web và app.
- Commit báo cáo này.

Cách quay lại:
- API: deploy lại `3b5bf95a` hoặc bản trước trên Render. Không có migration nên không cần đổi database.
- Web: `npx vercel@latest promote https://tracking-23uityaj8-cuongvongocfes-projects.vercel.app --yes`.
- App: phát hành lại nhóm OTA `0c76d69c`.

## 9. Đã tự nghiệm thu được chưa
- Bản thử: đạt, theo test và ảnh ở trên.
- Production: đã phát hành ngày 09/11/2026.
  - API: Render báo "Deploy live for 1f3caf2" lúc 02:44.
  - Web: Vercel `tracking-c0maoa6c1` ở trạng thái READY.
  - App: OTA nhóm `db7e7e43` (production, runtime 1.0.6). Điện thoại cài APK 1.0.6 nhận bản này khi mở lại app.
- Chưa thử trên production bằng tài khoản thật. Chủ hoặc kế toán vào Kế toán › Ứng và công nợ › Ứng lương, thấy ô "Ghi chú (không bắt buộc)" cạnh nút xác nhận.

Tài khoản thử: xem `apps/api-server/scripts/e2e-local.seed.example.json` (không ghi mật khẩu ở đây).

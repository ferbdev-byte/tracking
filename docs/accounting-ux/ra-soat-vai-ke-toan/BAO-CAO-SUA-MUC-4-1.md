# Sửa mục 4.1 của đợt rà soát "vào vai kế toán" (11/11/2026)

Bài rà soát: [DANH-GIA-VAI-KE-TOAN.md](DANH-GIA-VAI-KE-TOAN.md). Mục 4.1 là nhóm "lỗi thật, sửa nhỏ, không đổi cách tính tiền". Chủ dự án bấm "Sửa mục 4.1" ngày 11/11/2026. Các mục 4.2, 4.3, 4.4 chưa làm.

## Chín mục, trước và sau

| # | Trước | Sau | Kiểm bằng |
|---|---|---|---|
| 1 | Ghi một khoản tiền mặt xong, ô "Tiền mặt theo sổ" vẫn giữ số cũ cho tới khi tải lại trang | Ô đổi ngay sau khi lưu, cả khi ghi bằng form lẫn Ghi nhanh. Thẻ và danh sách việc ở Hôm nay cũng đọc lại ngay | Trình duyệt: 2.000.000 → 1.500.000 ngay sau khi lưu 500.000, → 1.300.000 ngay sau một dòng Ghi nhanh 200.000, không tải lại trang |
| 2 | Thẻ "Khoản thiếu hóa đơn" mở Kho tài liệu, ở đó không có các khoản thẻ đang đếm | Đầu trang Giấy tờ có danh sách "N khoản chi còn thiếu chứng từ"; nút "Gắn chứng từ" mở đúng khoản ở tab Chứng từ | Trình duyệt, vai Kế toán và vai chủ: số dòng bằng số trên thẻ (7), bấm nút mở khoản "Mua dây buộc hàng" ở tab "Chứng từ (0)". Ảnh 02, 03 |
| 3 | Tiền hoàn ứng (tiền vào) mang số phiếu chi "PC-" | Mang số phiếu thu "PT-" | Trình duyệt: phiếu `PT-20261111-49AD5C` |
| 4 | F5 quay về Hôm nay; nút Back của trình duyệt ra khỏi Kế toán | Địa chỉ ghi tên mục (`/accounting?muc=thu-chi`, `ung-tien`, `cong-no`, `tra-luong`). F5 giữ nguyên mục, Back quay lại mục trước | Trình duyệt: F5 ở Thu chi vẫn là Thu chi; Back ba lần lần lượt về Ứng tiền, Thu chi, Hôm nay; Forward về Thu chi |
| 5 | Tìm trong danh sách phải gõ đủ dấu; không tìm được theo số tiền, số phiếu | Gõ không dấu, hoa hay thường đều ra. Gõ đúng số tiền ("350000" hoặc "350.000") ra khoản có số tiền đó. Gõ số phiếu hoặc mã giao dịch ra khoản có dòng tiền đó | Trình duyệt: "tan hiep" 2 khoản, "350.000" 1 khoản, "pc-2026" 4 khoản. Test HTTP 7/7. Ảnh 01 |
| 6 | Form ghi tiền sau luôn mở ở "Chuyển khoản", form một màn hình mở ở "Tiền mặt" | Form ghi tiền sau mở theo dòng tiền gần nhất của chính khoản đó. Chưa có dòng nào: tiền mặt cho chi, thu, ứng (như form một màn hình), chuyển khoản cho công nợ và lương | Trình duyệt: hoàn ứng của khoản ứng tiền mặt mở ở "Tiền mặt"; trả khoản nợ đã từng chuyển khoản mở ở "Chuyển khoản"; lần chi đầu của một khoản chi mở ở "Tiền mặt" |
| 7 | Ghi nhanh gán "xã Vĩnh Bình" cho "Khách hàng Hòa Bình"; hai đối tượng cùng đuôi tên thì lấy người đầu danh sách; "nộp 20tr vào tài khoản" thành khoản chi | Một chữ tên đứng sau một chữ khác không phải của tên đó thì không tính là đối tượng. Hai đối tượng khớp ngang nhau thì hỏi, có nút chọn. "Nộp … vào tài khoản", "rút …" được chỉ sang nút Nộp, Rút | Trình duyệt: 5 câu mẫu. Ảnh 04, 05 |
| 8 | Dưới form báo sai sót có câu "Đã điền sẵn ngày hôm nay và số tiền còn lại" dù form không có hai ô đó; người gửi yêu cầu điều chỉnh đọc thấy "việc của bạn" | Câu ghi chú chỉ nói đúng thứ form điền sẵn. Người gửi đọc "người khác làm: Yêu cầu điều chỉnh bạn gửi đang chờ người khác duyệt"; chủ vẫn đọc "việc của bạn" | Trình duyệt, hai vai. Ảnh 06 |
| 9 | Trang Tiền công ty ghi "Công ty chưa mở được tài khoản doanh nghiệp" | "Tiền chi tiêu hằng ngày của công ty có thể nằm trong tài khoản đứng tên người." | Trình duyệt, vai chủ |

Giả định đã dùng:
- Mục 6: form ghi tiền sau vẫn chỉ là giá trị mở đầu, người dùng đổi được. Không bắt buộc chọn lại mỗi lần.
- Mục 5: số tiền phải gõ đủ ("350" không ra khoản 350.000), giống cách tìm ở Kho tài liệu.
- Mục 7: tên không có trong danh mục (ví dụ "xã Vĩnh Bình" khi chưa thêm đối tượng đó) vẫn được ghi là "Không có người cụ thể" như trước, tên nằm lại trong nội dung.

## Chín câu hỏi

1. **Đã làm gì trên giao diện thật.** Chín mục ở bảng trên, đều thuộc Kế toán của web. Thêm một khối mới: danh sách khoản chi còn thiếu chứng từ ở đầu trang Giấy tờ.
2. **Người dùng thao tác thế nào.** Như cũ. Điểm mới duy nhất: từ Hôm nay bấm thẻ "Khoản thiếu hóa đơn", rồi bấm "Gắn chứng từ" ở dòng cần làm.
3. **Giảm được bao nhiêu bước.**
   - Xem tiền mặt sau khi ghi: trước phải tải lại trang, nay không cần.
   - Tới chỗ gắn chứng từ còn thiếu: trước không có đường đi (phải dò từng dòng ở Thu chi), nay 2 lần bấm từ Hôm nay.
   - F5 hoặc Back: trước mất chỗ đang đứng, phải bấm lại mục và lọc lại; nay giữ nguyên.
4. **API và database xử lý ra sao.** Một truy vấn đọc đổi: `GET /accounting/entries?search=` (bỏ dấu hai phía bằng hàm sẵn có của Kho tài liệu, thêm số phiếu của dòng tiền và số tiền đúng bằng). Vẫn lọc theo tổ chức, quyền không đổi. Không có migration, không đổi bảng, không đổi cách ghi tiền.
5. **Web và mobile đã liên thông chưa.** Không liên quan mobile: app không dùng ô tìm này. Chưa sửa gì ở app.
6. **Test nào đạt.**
   - Web: 94/94 file test (`node scripts/run-all-tests.js`), chuỗi `npm test` thoát 0, `tsc` 0, `next build` 0.
   - API: `tsc` 0; `tests/accounting-entry-search-http.test.ts` 7/7 trên Postgres thật dựng từ migration (trước khi sửa: 2/7); bộ PGlite `tests/accounting.test.cjs` đạt.
   - Các bộ HTTP liên quan chạy lại trên cùng database: library 9/9, parties 21/21, tasks 9/9, wave1 23/23, release-fixes 6/6, privacy-compat 4/4, contracts 8/8, expiry 4/4, bundle 5/5.
   - Lỗi cũ, không do đợt này: `accounting-m2-http` 13/14. Ca "Payroll is untouched" hỏng ngay ở lệnh INSERT của chính test (dòng 256): nó chèn một hồ sơ lương không có `payrollSlipId`, database dựng từ migration từ chối bằng ràng buộc `AccountingEntry_check2`. File test đó không nằm trong thay đổi này.
7. **Phần nào chưa chạy.** App điện thoại. Điện thoại thật (ảnh 03 là trình duyệt máy tính thu về 390 px). Các bộ test API không liên quan (lương, chấm công).
8. **Commit nào.** `20deecea` (API: tìm kiếm), `a0e0a49e` (web: tám mục còn lại và danh sách chứng từ thiếu), cùng hai commit tài liệu.
9. **Đã tự nghiệm thu được chưa.** Được trên bản chạy thử ở máy, bằng tài khoản thử vai Kế toán và vai chủ. Trên bản thật đã kiểm các phần chỉ đọc; xem mục "Trên bản thật".

## Trên bản thật (11/11/2026, khoảng 01:13 đến 01:35)

Triển khai: API trước, web sau.
- API: Render, deploy tay commit `20deece`, "Deploy succeeded | Live" sau 4 phút 36 giây. Không có migration. Trước đó bản đang chạy là `7c10755`; giữa hai bản chỉ có đúng commit tìm kiếm này.
- Web: Vercel tự build commit `a0e0a49e`, trạng thái READY, gắn vào admin.baolongscrap.vn.

Đã kiểm bằng phiên đăng nhập của chủ, chỉ đọc, không ghi gì:
- `/health` trả 200; gọi danh sách không có token trả 401.
- Tìm kiếm: bản thật có 1 khoản trong tháng. Gõ hai chữ đầu nội dung của nó không dấu: ra. Gõ số tiền của nó có dấu chấm: ra. Gõ chuỗi không có: 0 dòng. Gõ "%": 0 dòng.
- Địa chỉ: bấm Thu chi thành `/accounting?muc=thu-chi`; mở lại đúng địa chỉ đó vẫn là Thu chi; từ Ứng tiền bấm Back về Thu chi, Back lần nữa về Hôm nay.
- Giấy tờ: hiện "1 khoản chi còn thiếu chứng từ", một dòng, một nút.
- Tiền công ty: câu mới.
- Ghi nhanh: gõ "nop 20tr vao tai khoan" hiện lời chỉ sang nút Nộp, Rút, nút Ghi bị khóa; đã xóa ô, không lưu.
- Không có lỗi trong console ở các trang trên.

Chưa kiểm trên bản thật, vì phải ghi dữ liệu mới thấy: ô tiền mặt đổi ngay sau khi ghi, số phiếu PT- của tiền hoàn ứng, phương thức mở đầu của form ghi tiền sau, câu "người khác làm" sau khi gửi yêu cầu điều chỉnh. Bốn phần này đã kiểm trên bản chạy thử ở máy.

Quay lại nếu cần: web promote `tracking-bipu8o7g4-cuongvongocfes-projects.vercel.app` (commit `3fb5174a`); API deploy lại `7c10755` trên Render.

## Ảnh (bản chạy thử ở máy, dữ liệu thử)

- `01-tim-khong-dau.jpg`: gõ "tan hiep" ra hai khoản của hai đối tượng Tân Hiệp.
- `02-khoan-thieu-chung-tu.jpg`: danh sách ở đầu trang Giấy tờ.
- `03-khoan-thieu-chung-tu-dien-thoai.jpg`: cùng danh sách ở bề rộng 390 px, nút nằm trong tầm bấm.
- `04-ghi-nhanh-hai-doi-tuong.jpg`: "thu 19tr2 Tân Hiệp tm" hỏi chọn một trong hai.
- `05-ghi-nhanh-nop-tien.jpg`: "nộp 20tr vào tài khoản" được chỉ sang nút Nộp, Rút.
- `06-cho-nguoi-khac-duyet.jpg`: hồ sơ có yêu cầu điều chỉnh do chính người xem gửi.

## Tự chạy thử ở máy

- API và web thử: `apps/api-server/scripts/dev-e2e-local.cjs` và `apps/web-admin/scripts/dev-e2e-local.cjs`. Database thử phải dựng bằng `migrate deploy` (xem đầu file `scripts/visual-guides/capture.cjs`).
- Tài khoản thử: `accountant` (Kế toán), `superadmin` (chủ). Mật khẩu ở `apps/api-server/scripts/e2e-local.seed.example.json`.
- Test tìm kiếm: `P0_REALDB_URL=<database cục bộ có tên chứa p0test> npx tsx tests/accounting-entry-search-http.test.ts` trong `apps/api-server`.

## Rủi ro còn lại

- Mục 7: quy tắc mới thà không gán còn hơn gán nhầm. Câu kiểu "thu tiền sắt Bình" (tên một chữ đứng ngay sau một chữ nội dung) sẽ không tự gán "Bình"; người gõ thấy "Không có người cụ thể" ở phần xem trước.
- Mục 4: địa chỉ chỉ ghi tên mục. Bộ lọc, tháng và tab con "Ứng lương / Ứng tiền công việc" vẫn chưa nằm trong địa chỉ.
- Quay lại bản trước: xem cuối mục "Trên bản thật". Không có migration nên không có gì phải hoàn tác ở database.

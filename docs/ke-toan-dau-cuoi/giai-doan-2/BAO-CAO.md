# Kế toán đầu-cuối, giai đoạn 2: đưa hàng hóa theo cân và tiền mặt lên app

Ngày 09/11/2026. Phần web và API đã phát hành sáng cùng ngày (giai đoạn 1, `../BAO-CAO.md`). Giai đoạn này đưa đúng các chức năng đó lên app Android, cho Kế toán và SUPER_ADMIN. API không đổi.

## Đã phát hành

- **OTA** lên nhánh `production`, runtime 1.0.6:
  - nhóm `7ae26a65-231a-4a9f-9ee5-41eddb135d08`, bản Android `01a1bf09-be9a-7290-8224-8c4715ea748a`;
  - dựng từ main `ab00fbee`.
- **Quay lại bản trước** (Direction B, `1b0cfda4`):
  ```bash
  npx eas-cli update:republish --group 1b0cfda4-789f-497b-86c0-7aa1311ff061 --destination-branch production
  ```
- **Không đổi** API, database hay web: không deploy Render, không có migration.
- Điện thoại phải đang chạy APK 1.0.6 thì mới nhận được OTA này. Mở app lần đầu sẽ tải, mở lần thứ hai sẽ chạy bản mới.

## 9 câu hỏi

1. **Đã làm gì trên giao diện thật**
   - **Ghi khoản thu / Ghi khoản chi** có nút "Ghi theo hàng hóa (số kg × đơn giá)". Mỗi dòng gồm:
     - tên hàng; chạm vào ô thì hiện các mặt hàng đã bán/mua trước đó để chọn;
     - số lượng, chọn đơn vị kg, cái, lít, bộ hoặc chuyến; với kg có ghi "= 1 tấn";
     - đơn giá, kèm "Lần bán trước: 15.000 đ/kg (07/11/2026) · Dùng giá này";
     - thành tiền.

     Khi đã có dòng hàng, ô số tiền tự tính bằng tổng các dòng và không sửa tay được.
   - **Cảnh báo R1**: khoản chi từ 5.000.000 đ trả bằng tiền mặt sẽ hiện cảnh báo về khấu trừ thuế GTGT. Đây chỉ là cảnh báo, vẫn ghi được.
   - **Hồ sơ**: có thêm phần "Hàng hóa bán / mua (n)", ghi từng dòng "1.234,5 kg × 16.000 đ/kg" cùng thành tiền và tổng.
   - **Kế toán › Thu chi**: có thêm thẻ **Tiền mặt theo sổ**, gồm:
     - số tiền và từ ngày nào;
     - hôm nay vào/ra bao nhiêu, lần nộp gần nhất;
     - lời giải thích khi số âm;
     - hai nút **Nộp tiền mặt vào tài khoản** và **Rút tiền mặt từ tài khoản**;
     - ba lần nộp/rút gần nhất, kèm trạng thái "Chờ ACB báo" hoặc "ACB đã báo, đã khớp".
   - **Màn Nộp / Rút** (một màn hình):
     - số tiền (không điền sẵn);
     - ngày, mặc định hôm nay;
     - tài khoản: chỉ có một tài khoản công ty thì tự chọn;
     - "Thêm mã giao dịch / số phiếu" nằm gọn trong một nút.

     Nếu máy chủ báo có thể trùng thì màn hỏi lý do.
2. **Người dùng thao tác thế nào**
   - Bán 1 tấn sắt: Kế toán › Ghi khoản › Ghi khoản thu → "Ghi theo hàng hóa" → chạm ô tên, chọn "Sắt phế liệu" (giá lần trước tự điền) → gõ 1.000 → sửa giá nếu hôm nay khác → ghi nội dung → Đã thu, Tiền mặt → bấm "Ghi khoản thu 16.000.000 đ".
   - Nộp tiền mặt: Kế toán › Thu chi › Nộp tiền mặt vào tài khoản → gõ số tiền trên giấy nộp → Ghi lần nộp.
   - Rút tiền mặt: làm như nộp, bấm nút Rút.
3. **Giảm được bao nhiêu bước**
   - Không phải nhẩm "kg × giá", không phải nhớ giá hôm trước.
   - Trước đây app không nộp/rút tiền mặt được, phải mở web. Nay chỉ cần 2 thao tác: gõ số tiền, bấm Ghi. Ngày và tài khoản tự chọn.
4. **API và database xử lý ra sao**
   - Dùng đúng API đã chạy trên production từ `0873dacd`:
     - `GET /accounting/goods/recent`;
     - `POST /accounting/entries` kèm `goods: [{ name, unit, quantity, unitPrice }]`; máy chủ kiểm lại tổng, database kiểm từng dòng;
     - `GET /accounting/entries/:id` (phần `goods`);
     - `GET /accounting/cash`;
     - `POST /accounting/cash/deposits` và `POST /accounting/cash/withdrawals`.
   - **Chống ghi hai lần:**
     - Mỗi form nộp/rút tạo một mã lần chuyển ngay khi mở. Mọi lần bấm lại, kể cả sau khi mất mạng, gửi đúng mã đó.
     - Sau khi mất mạng hoặc máy chủ báo lỗi 5xx, các ô bị khóa để lần bấm sau gửi y hệt.
     - Máy chủ trả 409 `POSSIBLE_DUPLICATE` (cùng số tiền trong ±7 ngày): app hỏi lý do rồi gửi lại `confirmDuplicate: true, duplicateReason`. Lý do được lưu vào hồ sơ.
   - Phần ghi nhanh có hàng hóa vẫn đi qua các bước cũ (lập hồ sơ → ghi nhận → ghi tiền), mã tạo một lần như trước.
5. **Web và mobile đã liên thông chưa**
   - Rồi: cùng một API.
   - Hai file quy tắc `goodsForm.ts` và `cashMove.ts` được chép nguyên từ web. Test so từng byte, nên web và app tính giống nhau.
   - Số học (số lượng tính theo phần nghìn, làm tròn nửa lên đến đồng) được test so thẳng với hàm `parseGoods` của máy chủ.
6. **Test nào đạt**
   - `npx tsc --noEmit` sạch.
   - `tests/goods-cash-mobile.test.cjs` (mới) đạt 12/12. Bộ này kiểm:
     - số học;
     - dữ liệu gửi đi (có `goods`; không có khi không có dòng hàng hay khi là ứng tiền);
     - giá lần trước lấy theo đúng phía bán/mua;
     - R1;
     - hồ sơ hiện dòng hàng;
     - cùng một mã khi gửi lại, lý do khi bị 409;
     - thẻ tiền mặt và hai nút.
   - Toàn bộ test mobile `tests/*.cjs`: 34/35 đạt. `mobile-assign-inbox` lỗi cũ (phụ thuộc ngày), không đụng file của giai đoạn này. `mobile-design.test.ts` đạt.
   - **Thử trên emulator** (Android 15, 411 dp): bản dev-client, bundle chế độ production, API thử cục bộ, database mới dựng bằng `migrate deploy`, tài khoản `accountant`. Kết quả:
     - Bán 1.000 kg × 16.000 đ, giá cũ 15.000 đ tự điền: database lưu 1000.000 kg, 16.000.000 đ.
     - Bán hai dòng 1.234,5 kg × 16.000 đ + 200 kg × 30.000 đ = 25.752.000 đ: database lưu `1234.500` và `19752000`, đúng như app tính.
     - Chi 2.000 kg × 10.000 đ: hiện cảnh báo R1 khi chọn Tiền mặt, tắt khi chọn Chuyển khoản.
     - Tiền mặt theo sổ: −3.000.000 → +16.000.000 → 13.000.000 đ.
     - Nộp 10.000.000 đ, bấm nhanh hai lần: chỉ một lần nộp (hai nửa chuyển nội bộ) trong database.
     - Nộp lần nữa 10.000.000 đ khi tắt mạng: báo mất mạng, giữ nguyên ô. Bật mạng, bấm lại: máy chủ hỏi vì trùng số tiền. Ghi lý do: ghi được, lý do có trong hồ sơ.
     - Rút 5.000.000 đ, rồi rút 1.000.000 đ qua một lần mất mạng: mỗi lần đúng một bản ghi.
     - API thử: `superadmin` đọc được `/cash` và `/goods/recent` (200); `vongoccuong` (IT) và `nv01` nhận 403.
   - **APK production 1.0.6 (vc 11) trên emulator:** tải OTA `01a1bf09` từ nhánh production. Mở lại thì chạy bản đó, không lỗi khởi động, lần kiểm tra sau báo không còn bản mới hơn. Không đăng nhập production.
7. **Phần nào chưa chạy**
   - Chưa thử trên điện thoại thật, màn 360 dp, chữ cỡ lớn, giao diện của SUPER_ADMIN trên app (chỉ kiểm quyền qua API). iPhone vẫn chờ tài khoản Apple Developer.
   - Chưa thử khi máy chủ đã ghi xong mà câu trả lời bị mất. Trường hợp này app gửi lại cùng mã, máy chủ trả "đã có" (test HTTP của giai đoạn 1 đã kiểm).
   - Bàn phím ảo của emulator không gõ được dấu tiếng Việt, nên nội dung các hồ sơ thử viết không dấu. Tên "Sắt phế liệu" lấy từ danh sách gợi ý.
8. **Commit**
   - `368facd9`: tính năng và test.
   - `5a5f2651`: sửa bố cục thấy khi thử trên emulator: dòng tổng xuống dòng chữ "đ", câu nhắc lặp khi mất mạng.
   - Gộp lên main: `ab00fbee`.
   - Báo cáo và ảnh: commit sau.
9. **Đã tự nghiệm thu chưa**
   - Đạt trên emulator và test. Ảnh trong thư mục này:
     - 01: thẻ tiền mặt khi số âm;
     - 02: gợi ý hàng đã bán (chụp trước khi sửa dòng tổng);
     - 03: hai dòng hàng;
     - 04: đã ghi khoản thu;
     - 05: hồ sơ có hàng hóa;
     - 06: cảnh báo R1;
     - 07: form nộp tiền;
     - 08: đã ghi lần nộp;
     - 09: hỏi lý do khi có thể trùng;
     - 10: mất mạng, giữ nguyên nội dung;
     - 11: các lần nộp/rút trên thẻ;
     - 12: APK production chạy OTA.
   - Tài khoản thử: `accountant` trong `apps/api-server/scripts/e2e-local.seed.example.json`. Không ghi mật khẩu ở đây.
   - Chủ tự thử trên điện thoại: mở app hai lần để nhận bản mới → Kế toán › Thu chi.

## Giả định đã chọn

- **Có dòng hàng thì số tiền không sửa tay được.** Cách này giống web, và database cũng chặn số tiền khác tổng các dòng.
- **Nộp/rút là một màn riêng**, không phải hộp nổi. Lý do: bàn phím, ô lý do và màn kết quả cần chỗ.
- **Mã lần chuyển chỉ giữ trong lúc form đang mở**, không lưu xuống máy (giống web). Nếu app bị tắt ngay lúc gửi mà máy chủ đã ghi, form mới sẽ có mã mới. Khi đó máy chủ thấy cùng số tiền trong 7 ngày và hỏi lý do: người dùng bấm Hủy là xong, không ghi hai lần.
- **"1.234" kg được đọc là 1234 kg** (nghìn), theo quy tắc của web. Dòng "= 1,234 tấn" và thành tiền hiện ngay bên dưới, nên đọc sai sẽ thấy liền. Muốn ghi số lẻ thì gõ dấu phẩy, ví dụ "1,5".
- **Kế toán xem được Tiền mặt theo sổ**, giữ nguyên quyết định ở giai đoạn 1.

## Bổ sung: nút tải app trên trang đăng nhập web

Chủ yêu cầu chiều 09/11: "thêm đường link ios vào web, thêm 2 icon android và ios".

- **Vị trí:** dưới khung đăng nhập của web, mục "Ứng dụng điện thoại cho nhân viên". Trang này ai cũng mở được, nên gửi link web cho nhân viên là đủ.
- **Nút Android:** tải thẳng file APK 1.0.6 (bản 11, 181 MB), đúng bản production đang chạy trên các máy. File nằm trên EAS:
  - link công khai, đã kiểm tải được;
  - **EAS xóa file này ngày 06/12/2026**, trước ngày đó phải thay link trong `apps/web-admin/src/components/login/appLinks.ts` bằng bản build mới hoặc bản sao trên Drive công ty;
  - test `app-download` báo lỗi khi `version` hoặc `versionCode` của app khác link, để nhớ thay link sau mỗi lần build APK mới.
- **Nút iPhone:** chưa có app iOS, nên bấm vào thì hiện hướng dẫn tạm:
  - app iPhone đang chờ tài khoản Apple Developer;
  - kế toán và quản lý: Safari → Chia sẻ → "Thêm vào Màn hình chính";
  - nhân viên chấm công dùng iPhone: tạm thời chưa chấm công được.

  Có link TestFlight thì điền vào `IOS_TESTFLIGHT_URL`, nút tự thành link cài.
- **Đã kiểm:** test mới 3/3, typecheck web sạch; xem trên trình duyệt ở cỡ máy tính và 375 px, không tràn ngang (ảnh 13, 14).

## Rủi ro còn lại và việc nên làm sau

- **Chế độ dev của app** (Metro `--dev`) báo lệch phiên bản Worklets: JS 0.10.1, plugin Babel 0.10.4.
  - Nguyên nhân: lockfile có hai bản `react-native-worklets`, gốc 0.10.4 và `apps/mobile` 0.10.1, từ tháng 10.
  - Kiểm tra này chỉ chạy khi `__DEV__`. Bundle OTA và APK không bị, đã thử trên APK production.
  - Ai dùng Metro dev cần chạy `--no-dev --minify`, hoặc sửa lockfile trong một việc riêng.
- **Nút "Ghi khoản chi 20.000.000 đ"** của màn Ghi nhanh cũ xuống dòng chữ "đ" khi số tiền dài. Lỗi có từ trước, giai đoạn này không sửa.

# Kế toán đầu-cuối, giai đoạn 3: khai tiền mặt đầu kỳ

Ngày 09/11/2026.

**Vấn đề:** thẻ "Tiền mặt theo sổ" ra số âm. Nguyên nhân là số tiền mặt đã có trong quỹ trước khi bắt đầu dùng sổ chưa được ghi ở đâu. Báo cáo giai đoạn 1 đã ghi việc này là "chưa có".

## Đã phát hành

- **API:** main `28417b9d`, Render "Deploy succeeded / Your service is live". Không có migration ("No pending migrations to apply"). `/health` 200.
- **Web và app:** main `c2501ee9`, gồm `4f142f40` và `c2501ee9`. Vercel tự deploy từ lần push này.
- **OTA:** nhánh `production`, runtime 1.0.6, nhóm `09a7494d-eaaf-4f2e-bfc9-2398ce6fb299` (Android `01a1bf88…`). Bundle đã kiểm trước khi đăng: dùng API production, không có địa chỉ thử.
- **Quay lại bản trước:**
  - app: `npx eas-cli update:republish --group 7ae26a65-231a-4a9f-9ee5-41eddb135d08 --destination-branch production`;
  - web: `npx vercel@latest promote https://tracking-hol0zir5o-cuongvongocfes-projects.vercel.app --yes`;
  - API: trên Render deploy lại commit `b3f4a2bb`.

  Không có migration nên quay lại không đụng dữ liệu.

## 9 câu hỏi

1. **Đã làm gì trên giao diện thật**
   - Web (Kế toán › Thu chi) và app (Kế toán › Thu chi): dưới con số "Tiền mặt theo sổ" có thêm một dòng nói con số lấy từ đâu:
     - đã khai: "Gồm X đ tiền mặt đếm được đầu ngày D, cộng trừ các khoản tiền mặt ghi từ ngày đó. N khoản trước ngày đó đã nằm trong số đếm nên không tính lại";
     - chưa khai: "Chưa khai tiền mặt đầu kỳ".
   - SUPER_ADMIN có nút **Khai tiền mặt đầu kỳ** (đã khai thì thành **Sửa tiền mặt đầu kỳ**). Bấm vào mở form một màn hình: số tiền đếm được, ngày đếm (mặc định hôm nay).
   - Kế toán thấy cùng con số, không có nút. Khi chưa khai, kế toán thấy câu: "đếm tiền trong quỹ rồi báo chủ (SUPER_ADMIN) số đó để chủ khai".
2. **Người dùng thao tác thế nào:** chủ đếm tiền trong quỹ vào đầu ngày → Thu chi → Khai tiền mặt đầu kỳ → gõ số → Ghi.
3. **Giảm được bao nhiêu bước**
   - Trước đây không có cách nào ghi tiền mặt có sẵn, nên con số âm mãi.
   - Bây giờ khai một lần trên một màn hình. Không phải vào Thiết lập tạo quỹ tiền mặt: nếu chưa có quỹ, máy tự tạo "Quỹ tiền mặt công ty".
4. **API và database xử lý ra sao**
   - **Lưu ở đâu:** số đếm được lưu vào số dư đầu (`openingBalance`, `openingDate`) của quỹ tiền mặt công ty, là loại tài khoản tiền mặt đã có sẵn trong danh mục. Các cột này đã có, trước nay chưa chỗ nào dùng, nên **không cần migration**.
   - **Cách tính:** tiền mặt theo sổ = số đếm đầu ngày D + mọi khoản tiền mặt từ ngày D. Các khoản trước ngày D không tính lại (số đếm đã gồm chúng), và máy trả về số lượng các khoản đó để màn hình nói ra.
   - **API mới `POST /accounting/cash/opening`:**
     - chỉ SUPER_ADMIN gọi được;
     - ghi qua đúng hàm tạo/sửa tài khoản sẵn có, nên được kiểm số, kiểm phiên bản và ghi `AuditLog` số trước/sau;
     - bấm lại cùng số và ngày thì không đổi gì;
     - hai lần bấm cùng lúc thì lần sau chờ lần trước (khóa advisory).
   - **Hai quỹ tiền mặt khai khác ngày:** máy không tự cộng mà báo rõ, và nút khai nhanh bị chặn. Khi đó khai ở Thiết lập › Tài khoản & quỹ.
5. **Web và mobile đã liên thông chưa:** rồi.
   - Câu chữ và kiểm tra nằm trong `cashOpening.ts`; app giữ bản chép nguyên, test so từng byte.
   - Trên emulator, app hiện đúng số vừa khai trên web (7.500.000 đ). Sửa trên app thành 8.000.000 đ thì máy chủ ghi nhận.
6. **Test nào đạt**
   - API `cash-opening-http`: 8/8 trên database dựng bằng `migrate deploy`. Các trường hợp:
     - chưa khai;
     - kế toán, IT, nhân viên bị 403 và không có gì được ghi;
     - ngày tương lai, số âm, số có dấu chấm bị 400;
     - chủ khai: tạo quỹ, tính đúng;
     - bấm lại không đổi gì;
     - sửa số có nhật ký trước/sau;
     - công ty khác bấm đồng thời hai lần chỉ ra một quỹ;
     - hai quỹ khác ngày.
   - Toàn bộ 40 file test HTTP: 39 đạt hết. `accounting-m2-http` hỏng 1/14 đúng chỗ "Payroll is untouched", là lỗi cũ đã ghi nhận.
   - `goods-cash-http` 13/13.
   - Web: `npm test` đạt toàn chuỗi (có `cash-opening` 3/3 mới). Typecheck sạch. Build đạt.
   - App: `goods-cash-mobile` 13/13, typecheck sạch. Các test khác đạt, trừ `mobile-assign-inbox`, là lỗi cũ phụ thuộc ngày.
7. **Phần nào chưa chạy**
   - Chưa thử trên production khi đã đăng nhập. Production chưa có quỹ tiền mặt nào nên thẻ đang ghi "Chưa khai tiền mặt đầu kỳ".
   - Chưa thử trên điện thoại thật. Phía app của kế toán mới kiểm bằng test, chưa xem trên emulator.
8. **Commit:** `28417b9d` (API), `4f142f40` (web và app), `c2501ee9` (sửa test web cũ bám vào dòng đã đổi), báo cáo này.
9. **Đã tự nghiệm thu chưa:** đạt, trên trình duyệt và emulator với API thử cục bộ.
   - Ảnh:
     - 01: form khai trên web;
     - 02: web sau khi khai (7.500.000 đ, "1 khoản tiền mặt trước ngày đó… không tính lại");
     - 03: form trên app;
     - 04: app sau khi sửa thành 8.000.000 đ.
   - Tài khoản thử: `superadmin` và `accountant` trong `apps/api-server/scripts/e2e-local.seed.example.json`. Không ghi mật khẩu ở đây.

## Giả định đã chọn

- **Chỉ SUPER_ADMIN khai**, giống mọi số dư đầu khác (quyết định ngày 06/11). Kế toán đếm tiền rồi báo chủ.
- **Đếm vào đầu ngày D:** khoản tiền mặt ghi ngày D được tính, khoản trước ngày D thì không.
- **Kế toán vẫn xem được "Tiền mặt theo sổ"** như giai đoạn 1. Con số giờ gồm cả số chủ khai. Danh mục tài khoản vẫn ẩn số dư đầu với kế toán.
- **Dữ liệu thử đã có sẵn quỹ "Quỹ tiền mặt văn phòng"** khai 5.000.000 đ ngày 01/10. Trước đây thẻ bỏ qua số này (hiện −3.000.000), nay tính vào (hiện 2.000.000).

## Việc của chủ

- Mở Kế toán › Thu chi → **Khai tiền mặt đầu kỳ** với số tiền mặt đếm được trong quỹ vào đầu một ngày. Từ đó "Tiền mặt theo sổ" khớp với tiền thật.
- Trên điện thoại: mở app hai lần để nhận bản mới.

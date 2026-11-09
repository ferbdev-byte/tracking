# Kế toán đầu-cuối, giai đoạn 1: bán và mua theo cân, tiền mặt, chứng từ từ điện thoại

Ngày 09/11/2026. Chủ hỏi:

> Hôm nay kho bán 1 tấn sắt giá 15k, mai 14 hay 16k thì sao? Bán chuyển khoản hay tiền mặt? Tiền mặt thì phải đi nộp lại tài khoản. Chi 20 triệu mua hàng: tiền mặt hay chuyển khoản, mua hàng gì? User dùng iPhone thì sao, chụp hóa đơn chứng từ up lên thế nào? Cần giải quyết đầu cuối.

## Trả lời theo từng ví dụ

| Ví dụ của chủ | Trước đây | Bây giờ |
| --- | --- | --- |
| Bán 1 tấn sắt giá 15.000 đ/kg | Chỉ ghi một con số tiền | Ghi "Sắt phế liệu 1.000 kg × 15.000 đ", máy tự tính 15.000.000 đ. Số tiền luôn bằng tổng các dòng hàng (database cũng chặn). |
| Mai giá 14k hay 16k | Không lưu giá | Mỗi lần bán giữ đúng giá của ngày đó; bán hôm nay 16k không sửa giá hôm qua. Lần sau gõ tên hàng, máy điền sẵn giá lần trước kèm ngày ("Lần bán trước: 15.000 đ/kg (09/11/2026)"). Có lịch sử giá theo từng mặt hàng. |
| Bán chuyển khoản | Đã có: biến động ACB khớp với khoản thu | Giữ nguyên. |
| Bán tiền mặt | Không biết tiền mặt đang có bao nhiêu | Thẻ **Tiền mặt theo sổ** = tiền mặt đã thu, đã rút về trừ đã chi, đã nộp. Người giữ tiền đếm tiền thật để đối chiếu. |
| Mang tiền mặt đi nộp tài khoản | Không có thao tác. Khi ACB báo tiền vào, dễ ghi nhầm thành doanh thu lần hai. | Nút **Nộp tiền mặt vào tài khoản** ghi một lần chuyển nội bộ (tiền mặt giảm, tài khoản tăng), không phải doanh thu. Khi ACB báo tiền vào, dòng đó tự khớp với lần nộp. Nếu ai chọn "Tiền thu" thì máy chặn và chỉ sang "Nộp tiền mặt". Quên ghi lần nộp thì bấm "Nộp tiền mặt" ngay trên dòng ACB, máy ghi luôn. |
| Rút tiền từ tài khoản về tiêu | Không có | Nút **Rút tiền mặt từ tài khoản**, cũng là chuyển nội bộ, không phải chi phí. Khoản chi ghi khi tiêu tiền mặt đó. Dòng ACB tiền ra trùng lần rút thì bị chặn ghi "chi phí". |
| Chi 20 triệu mua hàng: mua gì, tiền mặt hay chuyển khoản | Một khoản chi kèm nhóm | Khoản chi có dòng hàng (ví dụ 2.000 kg × 10.000 đ) và cách trả. Trả **tiền mặt từ 5 triệu** thì máy cảnh báo: hóa đơn từ 5 triệu phải chuyển khoản mới được khấu trừ thuế GTGT và tính chi phí (quy tắc R1). Chỉ cảnh báo, vẫn ghi được đúng như đã làm. |
| iPhone: dùng thế nào | Không có cách | Kế toán và chủ dùng web trên Safari, thêm biểu tượng ra màn hình chính. Nhân viên chấm công thì cần tài khoản Apple Developer, xem `HUONG-DAN-IPHONE.md`. |
| Chụp chứng từ từ điện thoại | Web chỉ có ô chọn tệp, ảnh iPhone (HEIC, vài MB) bị từ chối | Nút **Chụp chứng từ** mở camera ngay. Ảnh HEIC hoặc ảnh lớn được thu nhỏ thành JPG dưới 2 MB ngay trên máy rồi mới gửi. |

## 9 câu hỏi

1. **Đã làm gì trên giao diện thật**
   - Kế toán › Thu chi › Ghi khoản thu/chi: phần "+ Ghi theo hàng hóa (số kg × đơn giá)", có ở cả form một màn hình lẫn form nhiều bước.
   - Thẻ "Tiền mặt theo sổ" với hai nút Nộp và Rút.
   - Biến động ACB có thêm hai lựa chọn "Nộp tiền mặt" và "Rút tiền mặt".
   - Nút "Chụp chứng từ" ở ba chỗ tải chứng từ.
   - Biểu tượng để thêm vào màn hình chính.
   - **Sửa lỗi có sẵn:** trên điện thoại, thanh tab dưới cùng che nút "Ghi"/"Lưu" của mọi hộp thoại, nên không bấm được. Nay thanh tab tự ẩn khi hộp thoại mở.
2. **Người dùng thao tác thế nào**
   - Bán sắt: Ghi khoản thu → chọn khách → "+ Ghi theo hàng hóa" → gõ "Sắt" (giá lần trước tự điền) → gõ số kg → chọn Đã thu, Tiền mặt → Ghi.
   - Nộp tiền: Thu chi → Nộp tiền mặt vào tài khoản → số tiền (mặc định bằng tiền mặt theo sổ) → Ghi lần nộp.
3. **Giảm bao nhiêu bước**
   - Không phải tự nhân kg × giá, không phải nhớ giá hôm trước.
   - Nộp hoặc rút tiền: một màn hình thay vì hai hồ sơ chuyển nội bộ lập tay.
   - Khớp ACB với lần nộp hoặc rút: tự động, hoặc một bấm.
4. **API và database**
   - Migration `20261122090000_accounting_goods_cash`, chỉ thêm, chạy lại không lỗi:
     - bảng `AccountingEntryItem` (bật RLS; ràng buộc thành tiền = làm tròn (số lượng × đơn giá));
     - cột `transferGroupId` nối hai nửa của một lần nộp hoặc rút.
   - API mới:
     - `GET /accounting/goods/recent`, `GET /accounting/goods/prices`;
     - `GET /accounting/cash`;
     - `POST /accounting/cash/deposits`, `POST /accounting/cash/withdrawals`.
   - Ghi tiền vẫn qua đúng đường cũ: lập hồ sơ → ghi nhận → ghi lần thu/chi. Mỗi lần nộp hoặc rút dùng mã do trình duyệt tạo một lần cùng khóa trong database, nên bấm hai lần hay hai máy cùng lúc vẫn chỉ ra một lần.
5. **Web và mobile**
   - Web xong.
   - App Android chưa có phần hàng hóa và nộp tiền; kế toán dùng web, kể cả trên điện thoại.
   - Theo code, app đọc chi tiết hồ sơ không kiểm khuôn chặt nên bỏ qua phần hàng hóa (chưa hiện). Chưa thử trên app.
   - App sửa số tiền của hồ sơ có hàng hóa thì máy chủ từ chối kèm lời báo, không làm lệch số.
6. **Test đạt**
   - API: `goods-cash-http` 13/13 trên database dựng bằng `migrate deploy`. Đủ trường hợp: đúng người; IT và nhân viên bị 403; công ty khác 404/400; bấm hai lần; hai máy cùng lúc; ACB khớp; chặn ghi doanh thu hoặc chi phí; ghi từ dòng ACB.
   - Toàn bộ 39 file test HTTP: 38 đạt hết. `accounting-m2-http` lỗi 1/14, là lỗi cũ: câu INSERT lương của test thiếu phiếu lương, đã chứng minh lỗi y hệt trên database dựng từ migration của commit gốc.
   - Test PGlite: 6/9 đạt. 3 file lỗi y hệt trên commit gốc (chạy lại trong worktree tạm): lỗi cũ từ 05/11 (quy tắc tài khoản ngân hàng). Lỗi mới do bảng hàng hóa đã sửa.
   - Web: `npm test` đạt toàn chuỗi (có `goods-cash.test.ts` mới 8/8), 38 test ngoài chuỗi đạt, typecheck sạch, `npm run build` đạt.
7. **Phần chưa chạy hoặc chưa thử**
   - Chưa thử trên iPhone thật, chỉ trên trình duyệt máy tính ở cỡ 375 × 812. Camera thật và ảnh HEIC thật chưa thử.
   - Chưa thử màn Biến động ACB trên trình duyệt; phần này có test HTTP và test logic.
   - App Android chưa có phần mới.
   - Chưa có "khai tiền mặt đầu kỳ": tiền mặt có sẵn trước khi dùng sổ sẽ làm số theo sổ lệch. Màn hình có giải thích khi số âm.
   - Chưa có tồn kho theo kg (mua vào trừ bán ra).
8. **Commit và phát hành** (đã lên production)
   - API phát hành trước, một commit chỉ chứa phần API: main `0873dacd`, gồm `bd93f5b7`, `45088957`, `ac35bed0`.
     - Render "Deploy live" lúc 08:2x ngày 09/11.
     - Migration `20261122090000` đã chạy trên production ("All migrations have been successfully applied").
     - `/health` 200.
   - Web: main `80978e16`, gồm `fe79c5e7`, `246410df`; cây trùng khớp nhánh đã test.
     - Vercel production `tracking-1f70p1a54`, Ready, gắn `fieldpulse-baolong.vercel.app`.
     - Đã thấy manifest mới trên site thật.
   - App: không đổi, không có OTA.
   - Báo cáo: commit sau.
   - Cách quay lại:
     - web: `npx vercel@latest promote https://tracking-w61icpwto-cuongvongocfes-projects.vercel.app --yes`;
     - API: trên Render deploy lại `29f3a8c`;
     - migration chỉ thêm nên code cũ vẫn chạy.
9. **Tự nghiệm thu**
   - Đạt trên database thử và trình duyệt cỡ điện thoại. Ảnh trong `giai-doan-1/`: 01–02 tiền mặt (số âm, rút tiền), 03–07 bán sắt theo cân, 08 cảnh báo tiền mặt, 09 bố cục máy tính, 10 hỏi lý do khi có thể trùng lần nộp.
   - Tài khoản thử là `accountant` trong `apps/api-server/scripts/e2e-local.seed.example.json`; không ghi mật khẩu ở đây.

## Giả định đã chọn (cần chủ biết)

- **Kế toán xem được "Tiền mặt theo sổ".** Ngày 06/11 chủ quyết số dư chỉ SUPER_ADMIN xem; quyết định đó nói về số dư ngân hàng ACB. Tiền mặt do chính kế toán cầm và ghi, số này chỉ cộng trừ các khoản kế toán đã thấy. Chủ muốn chỉ SUPER_ADMIN xem thì báo để đổi.
- **Khối lượng luôn tính bằng kg.** Đơn giá theo kg nên không bao giờ nhầm 15.000 đ/kg thành 15.000 đ/tấn. Màn hình ghi "= 1 tấn" bên cạnh.
- **Tiền mặt chung một quỹ cho cả công ty.** Chưa tách theo từng người giữ tiền.

## Soát tiền và quyền độc lập (trước khi phát hành)

Một agent riêng đọc diff mà không biết kết luận của tôi. Kết quả và cách xử lý:
- **Cao, đã sửa.** Cùng một lần nộp có thể bị ghi hai lần: một người ghi tay, người kia bấm "Nộp tiền mặt" trên dòng ACB (hai mã khác nhau), hoặc ghi tay sai tài khoản, sai ngày.
  - Nay máy tìm lần nộp/rút cùng chiều, cùng số tiền trong ±7 ngày ở mọi tài khoản. Có thì dừng và hỏi "Đây là một lần khác?", phải ghi lý do mới ghi tiếp; lý do lưu vào hồ sơ.
  - Thêm khóa theo số tiền nên hai người bấm cùng lúc vẫn chỉ ra một lần.
  - Form nộp tiền không tự điền sẵn số tiền nữa.
- **Vừa, đã sửa.** Khách chuyển đúng số tiền của một lần nộp chưa khớp sẽ bị chặn ghi doanh thu mà không có lối ra. Nay người giữ tài khoản bấm "Đây là tiền khách, ghi tiền thu" kèm lý do; lý do nằm trong lịch sử hồ sơ.
- **Thấp, đã sửa.** Sửa nháp có số lượng 3 số lẻ (1,234 kg) bị đọc thành 1234 kg.
- **Thấp, để theo dõi.** Một lần bấm "Nộp tiền mặt" trên dòng ACB chạy khoảng 57 câu lệnh database trong một giao dịch. Nếu database chậm, có thể quá 30 giây và báo lỗi. Khi đó không ghi sai gì, chỉ chưa ghi được. Chưa đo trên production.
- **Quyền:**
  - IT và nhân viên bị 403 ở mọi chức năng mới.
  - Nộp/rút từ dòng ACB: chỉ người giữ tài khoản hoặc SUPER_ADMIN.
  - Mọi truy vấn đều lọc theo công ty.
  - Migration chỉ thêm, chạy lại không lỗi, bảng mới bật RLS.

## Rủi ro còn lại

- Chưa thử trên production khi đã đăng nhập: không gõ mật khẩu thật. Chủ mở Kế toán › Thu chi để thấy thẻ Tiền mặt theo sổ và nút "+ Ghi theo hàng hóa".

- Camera trong web mở từ màn hình chính iPhone từng bị lỗi màn đen ở một số đời iOS. Gặp thì mở bằng Safari thường.
- Mua phế liệu của người tự thu nhặt (không hóa đơn) cần bảng kê 02/TNDN (quy tắc R2). Hệ thống chưa làm bảng kê này.

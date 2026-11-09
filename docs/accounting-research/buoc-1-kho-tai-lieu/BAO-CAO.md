# Bước 1: Kho tài liệu (07/11/2026)

Theo đặc tả `docs/accounting-research/DAC-TA-WEB-CAP-CAO.md`, mục 8, bước 1: loại tài liệu, tài liệu không cần gắn khoản tiền, tìm và lọc. Chủ duyệt: "Duyệt, làm bước 1".

**Trạng thái:** đã phát hành.
- API `8d3a9181` chạy trên Render từ 00:08 ngày 07/11. Render báo "Deploy live for 8d3a918"; log build ghi đã áp migration `20261117090000_accounting_file_library` thành công.
- Phần web là commit kế tiếp, push sau khi API đã chạy. Vercel tự deploy từ lần push đó.

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**

Màn **Kế toán › Sổ thu chi › Chứng từ & dữ liệu**: "Kho tài liệu" giờ nằm ở **đầu trang**, phần nhập Excel xuống dưới.

- **Tải lên:** chọn một hoặc nhiều tệp (ảnh, PDF, Excel, Word; tối đa 5 MB mỗi tệp).
  - Hệ thống **tự đoán loại giấy theo tên tệp**. Ví dụ: "Phiếu cân chuyến 20-07…" → Phiếu cân; "Hợp đồng…", "HĐ_12…" → Hợp đồng; "CTNH…" → Chứng từ chất thải nguy hại.
  - Muốn ghi rõ thì mở "Thêm chi tiết…": loại, đối tác (gõ tên xã), ngày trên giấy, ghi chú.
- **Mười loại tài liệu:**
  - hợp đồng, phụ lục;
  - biên bản nghiệm thu, xác nhận khối lượng;
  - chứng từ chất thải nguy hại;
  - phiếu cân;
  - biên bản giao nhận;
  - hóa đơn;
  - giấy phép, hồ sơ năng lực;
  - bảo lãnh, bảo đảm hợp đồng;
  - sao kê, biên lai;
  - khác.
- **Lọc:** tình trạng (chưa gắn / đã gắn khoản thu chi), loại, tháng, đối tác, ô tìm.
  - Ô tìm hiểu cả khi gõ **không dấu** ("hop dong binh son") và tìm được theo **số tiền** của khoản đã gắn ("1.250.000").
- **Danh sách gồm cả chứng từ đã tải thẳng vào khoản thu chi** (biên lai xăng…). Những chứng từ này ghi "Chứng từ của khoản thu chi" và có đường dẫn sang khoản đó.
- **Mỗi dòng có ba nút:**
  - **Mở:** ảnh và PDF mở ở tab mới; Excel và Word thì tải về.
  - **Sửa thông tin:** đổi loại, đối tác, ngày, ghi chú. Không đổi được nội dung tệp.
  - **Gắn vào hồ sơ:** như trước.
- **"Xem thêm"** hiện 50 tài liệu kế tiếp.

**2. Người dùng thao tác thế nào**

- **Cất giấy tờ:** bấm "Choose Files", chọn tệp. Xong. Loại đã được đoán sẵn. Sai thì bấm "Sửa thông tin".
- **Lấy ra khi cần:** gõ vài chữ vào ô Tìm, hoặc chọn Loại / Tháng / Đối tác, rồi bấm "Mở".

**3. Giảm được bao nhiêu bước**

- **Trước đây:**
  - hợp đồng, giấy phép, biên bản nghiệm thu không có chỗ đứng riêng: chỉ nằm trong "Hộp chứng từ chờ gắn" như tệp đang chờ khoản thu chi;
  - không lọc, không tìm được;
  - chứng từ tải thẳng vào khoản thì phải mở từng khoản mới thấy.
- **Bây giờ:**
  - cất: 1 bước;
  - tìm: 1 ô gõ hoặc 1 bộ lọc, trên một danh sách chung cho mọi giấy tờ.

**4. API và database xử lý ra sao**

- **Migration `20261117090000_accounting_file_library`:** chỉ thêm, chạy lại không lỗi. Bảng `AccountingFile` thêm 4 cột:
  - `kind`: loại, có CHECK, mặc định "Khác";
  - `partyId`: đối tác;
  - `docDate`: ngày trên giấy, có CHECK 2000–2100;
  - `note`: ghi chú, có CHECK tối đa 500 ký tự.

  Đối tác nối bằng khóa ngoại kép (đối tác, tổ chức). Vì vậy **chính database** từ chối gắn đối tác của công ty khác. Bảng đã bật RLS từ trước.
- **`POST /accounting/files`:** nhận thêm thông tin mô tả (không bắt buộc, app điện thoại cũ vẫn gửi như cũ). Gửi lại đúng tệp cũ thì giữ một bản và giữ thông tin cũ, không ghi đè.
- **`PATCH /accounting/files/:id`:** chỉ đổi thông tin mô tả.
  - Khóa dòng khi lưu, nên hai người lưu cùng lúc thì lần lượt.
  - Lưu lại đúng giá trị cũ thì không ghi gì (bấm hai lần không sao).
  - Mỗi lần đổi ghi vào nhật ký `ACCOUNTING_FILE_DESCRIBE`, có giá trị trước và sau.
- **`GET /accounting/library`:** danh sách chung, lọc theo `organizationId`, 50 dòng một trang.
- **Mở tệp:** vẫn qua đường cũ. Mỗi lần mở đều ghi nhật ký như trước.
- **Không có chỗ nào ghi tiền.** Không đổi quyền: chỉ ACCOUNTANT và SUPER_ADMIN, như hộp chứng từ trước đây.

**5. Web và mobile đã liên thông chưa**

- **Web:** xong.
- **App điện thoại:** không đổi. Ảnh "Lưu chờ gắn sau" chụp trên app vẫn vào cùng kho, với loại "Khác". Kế toán đổi loại trên web nếu cần.
- **App chưa chọn được loại tài liệu.** Việc đó cần bản OTA sau, nếu chủ muốn.

**6. Test nào đạt** (tất cả chạy trong worktree `C:\Users\CUONG\w1docs`)

- **API typecheck** (`npx tsc --noEmit`): đạt, chạy cả trước và sau khi dựng lại nhánh trên `main` mới.
- **Test HTTP mới `accounting-library-http`: 9/9**, trên database thử `p0test_docs` dựng bằng `prisma migrate deploy` (có đủ CHECK như production). Các trường hợp:
  - sai người: nhân viên, quản lý, IT bị 403;
  - khác công ty bị 404;
  - gửi lại cùng tệp;
  - hai người sửa cùng lúc, hai người tải cùng một tệp cùng lúc;
  - database từ chối loại lạ, ghi chú quá dài, đối tác của công ty khác.
- **Test HTTP cũ** trên cùng database:
  - `accounting-files` 10/10;
  - `mobile-accounting` 5/5;
  - `accounting-tasks` 9/9;
  - `accounting-release-fixes` 6/6;
  - `entry-import` 13/13.
- **Migration:** chạy lần hai không lỗi.
- **Web:**
  - typecheck đạt;
  - `document-inbox` 9/9 (thêm 4 nhóm kiểm mới);
  - `npm run build` đạt.
  - **`npm run test:all`: 77/78 tệp.** Tệp hỏng duy nhất là `calm-payroll`, và nó **hỏng y hệt trên commit gốc** `6d6542dc`. Đây là lỗi cũ.
- **Trình duyệt tích hợp, `http://localhost:3021`, tài khoản kế toán thử, đều đạt:**
  - lọc loại "Hợp đồng" ra đúng 2 hợp đồng;
  - tìm "nghiem thu" (không dấu) ra đúng biên bản nghiệm thu;
  - sửa loại thành "Biên bản nghiệm thu" thì báo đã lưu và cập nhật dòng;
  - tải từ web tệp "Phiếu cân chuyến 20-07 tại xã Bình Sơn.pdf": tên tiếng Việt giữ nguyên, loại tự đoán "Phiếu cân";
  - bấm "Mở" thì API trả tệp (200).

**7. Phần nào chưa chạy hoặc chưa kiểm**

- **Tab mới khi bấm "Mở":** chưa nhìn thấy được. Trình duyệt tích hợp không cho xem cửa sổ bật lên; mới thấy API trả tệp.
- **Màn hẹp (điện thoại):** chưa kiểm.
- **Trên production:** chưa thử khi đăng nhập thật. Chỉ kiểm Render đã chạy bản mới.
- **Tệp đã tải trước đây** mang loại "Khác". Muốn lọc theo loại thì phải sửa tay từng tệp.
- **Câu hỏi nơi lưu tệp** (đặc tả mục 6) vẫn chờ chủ quyết. Bước này giữ cách cũ: tệp nằm trong database, tối đa 5 MB mỗi tệp.
- **Script dựng môi trường e2e** (`dev-e2e-local.cjs setup`) chưa có migration hộp chứng từ và migration mới. Lần này mình dựng database thử bằng `migrate deploy` rồi chạy `seed`, đúng cách CLAUDE.md dặn.

**8. Commit**

- `8d3a9181`: API, migration, test HTTP. Đã lên `main`. Render deploy bấm lúc 00:04, chạy từ 00:08 ngày 07/11.
- Commit kế tiếp: web, test web, báo cáo và ảnh này.

**9. Đã tự nghiệm thu được chưa**

Được, trên môi trường thử cục bộ (ảnh ở thư mục này). Trên production mới kiểm việc deploy, chưa thử thao tác khi đăng nhập.

## Ảnh

Ảnh chụp thật từ trình duyệt tích hợp, môi trường thử cục bộ. Tài liệu là **dữ liệu mẫu**, không phải giấy tờ thật.

| Màn | Ảnh |
|---|---|
| Kho tài liệu ở đầu trang, ô tải lên, bộ lọc, danh sách | `01-kho-tai-lieu.jpg` |
| Sửa thông tin một tệp (loại, ngày, đối tác, ghi chú) | `02-sua-thong-tin.jpg` |
| Tìm "nghiem thu" không dấu, sau khi lưu | `03-tim-khong-dau-da-luu.jpg` |

## Cách tự thử

1. Mở https://fieldpulse-baolong.vercel.app/accounting/data bằng tài khoản SUPER_ADMIN hoặc Kế toán.
2. Trong "Kho tài liệu", chọn một tệp có tên như "Hợp đồng … .pdf". Xem cột Loại.
3. Gõ "hop dong" vào ô Tìm. Bấm "Sửa thông tin" để đổi loại, gắn xã.

Tài khoản thử cục bộ nằm trong `apps/api-server/scripts/e2e-local.seed.example.json` (accountant, superadmin).

## Giả định đã ghi

- **Câu 2 của đặc tả (nơi lưu tệp):** chưa trả lời, nên giữ cách hiện tại (trong database).
- **Câu 4 (kế toán xem kho):** giữ đúng quyền cũ của hộp chứng từ. Kế toán và SUPER_ADMIN cùng xem mọi tài liệu trong kho. Kho chưa chứa phiếu lương hay sao kê tài khoản cá nhân, nên không có gì mới lộ ra.
- **Tự đoán loại chỉ dựa trên tên tệp**, không đọc nội dung. Người dùng thấy ngay trong danh sách và sửa được.

## Rủi ro và quay lại

- **Quay lại API:** trên Render, deploy lại commit trước `f0bbc6e7`.
- **Migration chỉ thêm cột**, nên code cũ vẫn chạy. Cột mới để nguyên không hại gì.
- **Quay lại web:** `npx vercel@latest promote <deployment trước> --yes`.
- **Bản sao lưu production mới nhất** theo ghi chú dự án là bản 05/11 22:58. Chủ đã dặn không cần hỏi sao lưu trước khi deploy.

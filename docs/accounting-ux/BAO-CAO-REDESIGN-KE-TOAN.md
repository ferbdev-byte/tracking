# Thiết kế lại giao diện Kế toán (web): báo cáo bàn giao

**Nhánh:** `feat/accounting-ux-redesign`
- Worktree: `C:\Users\CUONG\w1ux`.
- Tách từ `release/wave1-company-money` tại `b0311583`.
- Chưa push, chưa deploy, chưa gộp vào nhánh release. Chờ chủ nghiệm thu.

**Phạm vi:** chỉ giao diện web của Kế toán.

Không đổi:
- API, database, migration, quyền (ACCOUNTANT / SUPER_ADMIN / IT), PayrollService.
- Mobile, JWT, ACB/SePay, DMS, Cổng 3, backup production.

Không thêm thư viện. Dùng lại các thành phần Calm sẵn có.

---

## 1. Khó khăn UX đã xác nhận ở giao diện cũ

Ghi nhận khi đăng nhập kế toán và SUPER_ADMIN trên môi trường thử nghiệm. Ảnh: `screens/truoc-*.png|jpg`.

| # | Khó khăn | Bằng chứng |
|---|---|---|
| 1 | **Không biết bắt đầu ở đâu.** Hai thanh menu lồng nhau, “Việc của tôi” xuất hiện hai lần. “Hồ sơ thu chi” ở menu trên và “Thu & Chi” ở menu trong là cùng một thứ. | `truoc-01` |
| 2 | **Trang đầu dài và nhiều số.** Lời chào dùng tên đăng nhập (“Chào accountant”). Có ô “Kỳ tra cứu”, 5 ô số với chữ chuyên môn (“Đảo bút toán trừ vào chiều gốc”, “Phải thu đã duyệt · mọi kỳ”) và bảng hồ sơ với 7 bộ lọc. Các nút bắt đầu một việc nằm dưới cùng. | `truoc-01` |
| 3 | **Hướng dẫn lần đầu sai thực tế.** Bước 1 là “Sáng: nhập sao kê ACB”, trong khi production chưa có tài khoản ngân hàng. | `truoc-01` |
| 4 | **Ghi một khoản chi đã trả rất dài:** form 4 bước → Lưu bản nháp → mở hồ sơ → “Ghi nhận” (2 ô tick, 1 ghi chú) → “Ghi nhận đã chi tiền” (2 ô tick, ghi chú bắt buộc). Tổng cộng 3 màn và 4 ô tick. | `truoc-02` |
| 5 | **Không biết thao tác nào xảy ra tiếp.** Câu chữ còn theo quy trình cũ: “Đã lưu bản nháp… gửi người khác duyệt”, “Người lập không tự duyệt”, “Có người khác duyệt trước khi ghi tiền”. Thực tế kế toán tự ghi nhận, chỉ lương mới cần chủ duyệt. | mã nguồn và màn hình |
| 6 | **Không phân biệt được các trạng thái.** Mỗi dòng có 4 chip; chip “Ghi sổ” lặp lại chip “Thanh toán”. “Đã duyệt” dùng cả cho khoản kế toán tự ghi nhận. | `truoc-01` |
| 7 | **Không tìm thấy hồ sơ.** Màn Tạm ứng mở với bộ lọc “Trong tháng”, nên khoản ứng tháng trước còn treo không hiện. Số đếm trên bộ lọc là của toàn bộ hồ sơ, không riêng màn đang xem. | `sau-11` (đã sửa) |
| 8 | **Không biết vì sao bị chặn.** Lỗi máy chủ hiện ở đầu khung dài, khuất khỏi nút vừa bấm (ví dụ quyết toán thiếu chứng từ). | `sau-12` (đã sửa) |
| 9 | **Chưa có ACB mà vẫn mặc định Chuyển khoản.** Form ghi tiền mở ra là đã báo lỗi. | mã nguồn |

## 2. Các màn đã làm lại

1. **Menu Kế toán: chỉ còn một thanh**, theo thứ tự công việc trong ngày:
   - Việc hôm nay, Thu & Chi, Tạm ứng, Công nợ, Lương;
   - Sao kê & đối soát, Tiền công ty, Báo cáo, Thiết lập, Sổ quỹ (cũ).

   URL không đổi. Ở màn 1366 px, biểu tượng được ẩn để cả 10 mục đều vừa.
2. **Việc hôm nay** (trang đầu của kế toán): tiêu đề “Chào {họ tên}, hôm nay cần làm gì?”.
   - **Tiền công ty:** tiền đã cấp (ghi tên người cấp từ cấu hình), tiền đã chi, tiền công ty còn lại *theo sổ* (kèm câu cho biết số dư ngân hàng đã xác minh hay chưa), số việc chưa đối soát, tạm ứng chưa quyết toán, cảnh báo.
     - Khi chưa có tài khoản ngân hàng: ghi “Chưa thiết lập tài khoản ngân hàng…” và giải thích, không hiện số giả.
   - **Việc cần xử lý:** chỉ hiện nhóm có dữ liệu; mỗi dòng có một nút đưa đến đúng chỗ.
   - **Bắt đầu một việc:** Ghi khoản chi, Ghi khoản thu, Tạm ứng, Công nợ, Nhập sao kê, Lương.
   - **Hồ sơ gần đây:** người lập, loại, trạng thái, số tiền, nút mở hồ sơ.
   - Phần kiểm tra cuối ngày / cuối tháng vẫn giữ, nhưng thu gọn.
3. **Thu & Chi, Tạm ứng, Công nợ, Lương:** mỗi màn có:
   - nút chính ở đầu trang;
   - khung “Cách làm” (mở sẵn lần đầu, sau đó thu gọn);
   - số liệu riêng của màn;
   - danh sách có nút “việc tiếp theo” ngay trên từng dòng (Tiếp tục, Ghi đã chi, Ghi đã trả, Quyết toán…).

   Tạm ứng mặc định hiện khoản chưa quyết toán của mọi tháng; Công nợ mặc định hiện khoản còn mở. Ô chọn tháng chỉ hiện khi xem “Trong tháng”.
4. **Form ghi khoản** (dùng chung cho chi, thu, tạm ứng, công nợ). Năm bước, tiêu đề theo việc (“Ghi khoản chi”, “Đưa tạm ứng”…):
   1. Khoản gì, của ai: loại, nhóm, mục đích, người nhận hoặc trả.
   2. Số tiền và ngày.
   3. Chứng từ: chọn tệp ngay trong form, hoặc ghi lý do chưa có.
   4. Tiền đã đi/về chưa: tiền mặt hay chuyển khoản, tài khoản, số phiếu hoặc mã giao dịch, ngày.
   5. Kiểm tra và ghi nhận: liệt kê rõ hệ thống sẽ làm gì.
5. **Hồ sơ:**
   - Nhãn trạng thái tách riêng “Hồ sơ”, “Tiền”, “Tạm ứng”, “Điều chỉnh”, “Đối chiếu hồ sơ”.
   - “Đã ghi nhận” khác “Đã duyệt”.
   - Mở xong có thông báo kết quả và chỉ chỗ xem lại.
   - Một ô xác nhận thay cho hai.
   - Lỗi hiện ngay trên nút Xác nhận.
   - Ghi tiền mặc định Tiền mặt khi chưa có tài khoản ngân hàng.
6. **Trang Hướng dẫn:**
   - Thêm phần “Bắt đầu nhanh” bằng chữ, gồm 9 mục, đúng tên nút hiện tại.
   - Hai chương ảnh chụp giao diện cũ (Tổng quan, Hồ sơ thu chi) được ẩn; các chương ảnh khác giữ nguyên.

## 3. Luồng thao tác đã đơn giản hóa

| Việc | Trước | Sau |
|---|---|---|
| Ghi một khoản chi đã trả | 4 bước → Lưu nháp → mở hồ sơ → Ghi nhận (2 tick) → Ghi nhận đã chi (2 tick, ghi chú bắt buộc) | 5 bước trong một form → bấm **Ghi nhận khoản chi** một lần |
| Ghi khoản chưa trả, hoặc công nợ | Tương tự, phải mở hồ sơ để ghi nhận | Chọn “Chưa” ở bước Tiền → Ghi nhận; trả sau bằng nút “Ghi đã trả” trên dòng |
| Tìm tạm ứng còn treo | Đổi bộ lọc thủ công | Màn Tạm ứng hiện sẵn |
| Quyết toán tạm ứng | Mở hồ sơ → tab → nút | Nút “Quyết toán” trên dòng → mở thẳng tab Tiền |

**Ghi nhận trong một lần vẫn an toàn:**
- Các bước gửi lần lượt: lưu hồ sơ → đính kèm chứng từ → ghi nhận → ghi lần chi. Bước sau chỉ chạy khi máy chủ đã xác nhận bước trước.
- Mã hồ sơ và mã lần chi được tạo một lần, nên thử lại không tạo hồ sơ thứ hai và không ghi tiền hai lần.
- Thông báo thành công chỉ hiện sau bước cuối. Nếu dừng giữa chừng, màn hình liệt kê bước nào đã ✓; bấm lại sẽ làm tiếp phần còn lại. Đã kiểm chứng thật, xem mục 6.
- Không giả định “lưu khoản chi” là “ngân hàng đã chuyển tiền”: phải chọn rõ “Đã chi” hoặc “Chưa”. Hệ thống không chuyển tiền.
- Lương vẫn cần chủ duyệt, không ghi nhận trực tiếp.

## 4. Ảnh trước / sau

Ảnh chụp trên trình duyệt thử nghiệm, ở thư mục `docs/accounting-ux/screens/`.
- Trước: `truoc-01-viec-cua-toi`, `truoc-02-lap-ho-so`.
- Sau: `sau-01` … `sau-17`:
  - Việc hôm nay; form ghi khoản chi; chặn khi thiếu chứng từ; tiến trình dừng giữa chừng và thử lại;
  - trạng thái chưa có ACB; thông báo thành công; Thu & Chi; Tạm ứng; lỗi hiện cạnh nút;
  - SUPER_ADMIN duyệt; màn 1920; tablet; điện thoại.

## 5. Hướng dẫn thao tác ngắn cho kế toán mới

Bản đầy đủ có ngay trong ứng dụng: **Kế toán › Thiết lập › Hướng dẫn**, phần “Bắt đầu nhanh”. Nội dung lấy từ `apps/web-admin/src/components/accounting/quickGuide.ts`. Tóm tắt:

1. **Mỗi ngày:** mở Kế toán, trang đầu là “Việc hôm nay”. Làm danh sách “Việc cần xử lý” từ trên xuống.
2. **Ghi khoản chi** (hoặc thu): bấm “Ghi khoản chi” và đi hết 5 bước:
   - khoản gì, của ai;
   - số tiền, ngày;
   - chứng từ (hoặc lý do chưa có);
   - tiền đã chi chưa;
   - kiểm tra, rồi bấm **Ghi nhận khoản chi**.

   Chưa chắc thông tin thì chọn “Chỉ lưu nháp”.
3. **Tạm ứng:** bấm “Đưa tạm ứng”. Khi người nhận nộp chứng từ hoặc trả lại tiền thừa: mở khoản ứng, bấm “Quyết toán / hoàn ứng”.
4. **Công nợ:** ghi khoản phải trả hoặc phải thu kèm hạn. Khi trả hoặc thu: mở khoản, bấm “Ghi đã trả” hoặc “Ghi đã thu”. Ghi nhiều lần được.
5. **Lương:** bảng lương làm ở Công & Lương. Trong Kế toán chỉ lập hồ sơ thanh toán → gửi chủ duyệt → ghi đã chi.
6. **Trạng thái:**
   - “Đã ghi nhận”: đã vào sổ.
   - “Đã chi đủ”: đã ghi tiền thật.
   - “Đối chiếu hồ sơ” khác với đối soát sao kê.
7. **Bị chặn:** đọc dòng đỏ ngay trên nút. Thiếu chứng từ thì đính kèm hoặc ghi lý do. Chưa có tài khoản ngân hàng thì dùng Tiền mặt hoặc ghi sau.
8. **Tìm lại:** vào Thu & Chi, Tạm ứng hoặc Công nợ, gõ tên hay nội dung vào ô tìm. Mở hồ sơ, xem tab Chứng từ và Lịch sử.

## 6. Kết quả test và build

| Hạng mục | Kết quả |
|---|---|
| Typecheck web (`tsc --noEmit`) | Đạt |
| Production build web (`next build`, Next 16.3.6) | Đạt, mọi trang `/accounting/*` build được |
| Test mới `tests/accounting-ux.test.ts` | 14/14: nhãn trạng thái, số liệu Việc hôm nay, kiểm tra trước khi ghi nhận, thứ tự gửi lên máy chủ, mã dùng lại khi thử lại, hướng dẫn |
| Test web liên quan | entry-wizard 16, my-work 6, money-overview 7, funder-display 5, task-inbox-readonly, financial-role-gating, nav-items: đều đạt. `visual-guides` đạt (trước đây fail sẵn trên `b0311583`) |
| Hồi quy tiền và phân quyền phía API (Postgres cục bộ `p0test_ux`) | accounting-m2 14/14, wave1 23/23, accountant-role 11/11, tasks 9/9, p0-bank-account 13/13, privacy-compat 4/4, parties 21/21, accounts 15/15, financial-rbac 16/16, payroll-p0-hardening 26/26 |
| Fail có sẵn, không do đợt này | `calm-payroll` (trang lương còn class tối). 3 bộ PGlite cũ `accounting`, `accounting-workflow`, `accounting-bank` (ghi chuyển khoản không gắn tài khoản, đã bị P0 chặn). Cả 4 fail giống hệt trên `b0311583` |
| eslint | Chưa chạy được trong worktree này (thiếu module khi cài với `--ignore-scripts`). Lỗi môi trường, không phải lỗi code |

**Trình duyệt** (web và API thử nghiệm, database riêng `tracking_ux_e2e`, dữ liệu thử nghiệm):
- **Kế toán, tổ chức có tài khoản ngân hàng:**
  - Việc hôm nay → Ghi khoản chi → bị chặn khi thiếu chứng từ → ghi lý do → Ghi nhận.
  - Dừng ở bước ghi tiền (do môi trường thử nghiệm thiếu một cột) → thử lại → xong.
  - Database xác nhận: 1 hồ sơ, đúng 1 lần chi, lịch sử Lập → Ghi nhận → Chi.
  - Quyết toán tạm ứng: lỗi hiện cạnh nút → ghi lý do → ghi được; số treo giảm từ 2.300.000 đ xuống 2.000.000 đ.
- **Kế toán, tổ chức chưa có ACB** (giống production):
  - Thông báo “Chưa thiết lập tài khoản ngân hàng…”; danh sách trống có hướng dẫn.
  - Chọn Chuyển khoản thì bị chặn kèm hướng dẫn → chọn Tiền mặt → Ghi nhận → đóng → mở lại từ Thu & Chi: “Đã ghi nhận · Đã chi đủ”.
  - Database xác nhận: tiền mặt, không gắn tài khoản, 0 tài khoản ngân hàng.
- **SUPER_ADMIN:** thấy việc của chủ (“Việc của chủ”), duyệt khoản phải thu → “Đã duyệt”, bước tiếp “Ghi đã thu”.
- **Kích thước:** đã xem ở 1366×768, 1920×1080, tablet 768×1024 và điện thoại 375×812.
  - Ở điện thoại không có thanh cuộn ngang.
  - Menu chuyển thành dạng viên, trượt ngang được.
  - Số liệu xếp 3 cột ở tablet, 2 cột ở điện thoại.
  - Ở tablet, “Bắt đầu một việc” lên trước danh sách việc.
  - Ảnh: `sau-16`, `sau-17`.

## 7. Commit và nhánh

- Nhánh `feat/accounting-ux-redesign`, một commit riêng trên `b0311583`. Mã commit xem bằng `git log -1`.
- File cấu hình thử nghiệm `apps/api-server/scripts/e2e-local.seed.example.json` đã được đổi tạm (cổng, database) để chạy song song với phiên khác. Đã trả lại như cũ, không nằm trong commit.

## 8. Phần UX còn lại cho đợt sau

1. **Sao kê & đối soát, Tiền công ty, Báo cáo, Sổ quỹ:** mới đổi tên menu và sửa câu chữ; nội dung chưa làm lại.
2. **Hướng dẫn bằng hình ảnh:** chụp lại ảnh cho 5 màn mới (cập nhật `visual/accounting.json` và file `.html` tải về). Hiện hai chương cũ đang ẩn.
3. **Ghi một phần tiền ngay trong form:** hiện chỉ có “đã đủ” hoặc “chưa”; ghi một phần làm trong hồ sơ.
4. **Đính kèm chứng từ ngay trong form quyết toán tạm ứng.** Hiện phải đính kèm ở tab Chứng từ hoặc ghi lý do.
5. **Lương:** lập hồ sơ trả lương hàng loạt cho cả kỳ.
6. **Tìm theo số phiếu hoặc mã giao dịch** trên mọi danh sách.
7. **Rà soát bàn phím và trình đọc màn hình** cho form mới. Trên điện thoại: cân nhắc đưa “Bắt đầu một việc” lên trước 6 ô số liệu.
8. **Ngoài phạm vi, để riêng:**
   - Script `scripts/dev-e2e-local.cjs` thiếu migration `20261102100000_accounting_cashbook`, nên môi trường thử nghiệm mới không ghi được tiền.
   - 3 test PGlite cũ và `calm-payroll` fail sẵn, cần cập nhật.

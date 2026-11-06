# Đặc tả cấp cao: web cho cấp cao — kho tài liệu và minh bạch thu chi

Ngày 06/11/2026. Bản đặc tả để chủ duyệt hướng đi, chưa phải thiết kế chi tiết. Chưa viết code.

## 1. Yêu cầu của chủ và cách hiểu

Chủ viết: "đặc tả này cấp cao nắm web chỉ thiên về kế toán up tài liệu cần thì thò tay lấy, minh bạch chi thu".

Cách hiểu (giả định, chủ sửa nếu sai):

- **Web là chỗ của cấp cao** (SUPER_ADMIN) và kế toán. Web chỉ lo phần kế toán, không lo điều phối chuyến.
- Trên web cần đúng ba việc:
  1. **Up tài liệu:** mọi giấy tờ của công ty để vào một chỗ.
  2. **Cần thì lấy ra ngay:** tìm được trong vài giây, tải từng tờ hoặc cả bộ hồ sơ.
  3. **Minh bạch thu chi:** khoản nào cũng thấy được ai ghi, khi nào, có giấy gì làm bằng.
- **Nhân viên hiện trường dùng app**, như hiện nay. Ảnh, phiếu cân, biên bản chụp trên app đi thẳng vào kho tài liệu của web.

Bối cảnh lấy từ báo cáo `reports/Kế toán thu gom thuốc BVTV.md`. Bảo Long thu gom bao gói thuốc bảo vệ thực vật cho cơ quan nhà nước (chủ yếu là UBND xã), tính tiền theo tấn. Tiền về phụ thuộc vào bộ giấy tờ của từng chuyến và từng đợt nghiệm thu, nên kho tài liệu là việc chính, không phải việc phụ.

## 2. Đã có gì (dùng lại, không làm lại)

Theo ghi chú đọc mã nguồn `origin/main` (`research_notes/Phần mềm kế toán Bảo Long/fieldpulse-hien-trang.md`), cộng kiểm lại trên `45f86ee1`:

| Đã có | Ở đâu |
|---|---|
| Chứng từ gắn vào khoản thu chi; nhận JPG, PNG, PDF, XLSX, DOCX; tối đa 5 MB mỗi tệp, 5 tệp mỗi khoản | `api/src/services/accounting/files.ts:20-21`, `AccountingDocument` |
| Hộp chứng từ chờ gắn: tệp up trước, gắn sau; mỗi tệp lưu một lần (sha256); ghi nguồn web hay app; một tệp gắn nhiều khoản | `AccountingFile`, migration `20261115090000_accounting_file_inbox` |
| Không có nút xóa hay bỏ gắn chứng từ (cố ý) | `docs/accounting-ux/giai-doan-4/BAO-CAO-GIAI-DOAN-4.md` mục 7 |
| Khoản chi, phải trả, chuyển đi phải có chứng từ hoặc lý do thiếu | `api/src/services/accounting/workflow.ts:206-241` |
| Danh sách việc "Bổ sung chứng từ"; nhãn "Đã ghi tiền · thiếu chứng từ" | trang Hôm nay, `acct/ledgerState.ts` |
| Lịch sử từng khoản và nhật ký thao tác (ai, lúc nào) | `AccountingHistory`, `AuditLog` |
| Danh bạ đối tác (dùng được cho UBND xã, nơi xử lý) | `api/src/services/accounting/parties.ts` |
| Ô chữ tự do "Kho / công trình" trên khoản thu chi | `acct/EntryWizard.tsx` |
| AI đọc biên lai chuyển khoản (chỉ khi máy chủ có khóa Gemini) | `api/src/services/accounting/receiptScan.ts` |
| Chụp chứng từ trên app | `mob/screens/DocumentsScreen.tsx` |
| Báo cáo cho SUPER_ADMIN: tiền đã cấp, đã chi, chi theo đối tượng, theo mục đích | Báo cáo › Tổng quan, Tiền công ty |
| Menu "Sổ thu chi › Chứng từ & dữ liệu" | `acct/AccountingShell.tsx:77` |

Nói ngắn: phần **giữ tiền và gắn giấy vào tiền** đã chắc. Còn thiếu phần **tài liệu không gắn với một khoản tiền** (hợp đồng, giấy phép, biên bản nghiệm thu, chứng từ chất thải nguy hại), **tìm và tải lại**, và **xem tiền theo từng hợp đồng**.

## 3. Ba màn hình trên web

Mỗi màn một việc, không có form nhiều bước. Ngày mặc định là hôm nay, người chọn từ danh sách, mã tự sinh.

### 3.1. Tài liệu (mở rộng từ "Chứng từ & dữ liệu")

- **Đầu trang là ô thả tệp.** Kéo thả nhiều tệp một lúc, hoặc lấy từ hộp chờ do app gửi lên.
- **Hệ thống tự gợi ý:**
  - loại tài liệu;
  - ngày;
  - xã hoặc đối tác;
  - hợp đồng;
  - số tiền, nếu đọc được.

  Người up chỉ bấm xác nhận. Thông tin phụ nằm trong "Thêm chi tiết".
- **Loại tài liệu là một danh sách ngắn, cố định:**
  - hợp đồng hoặc phụ lục;
  - biên bản nghiệm thu, bảng xác nhận khối lượng;
  - chứng từ chất thải nguy hại;
  - phiếu cân;
  - biên bản giao nhận với xã;
  - hóa đơn;
  - giấy phép, hồ sơ năng lực;
  - bảo lãnh, bảo đảm hợp đồng;
  - sao kê, biên lai;
  - khác.
- **Tài liệu gắn vào một trong ba thứ** (hoặc nhiều thứ cùng lúc):
  - một khoản thu chi;
  - một hợp đồng;
  - một đối tác.

  Tài liệu không cần gắn vào khoản tiền mới lưu được.
- **Danh sách tài liệu có bộ lọc:** xã, hợp đồng, tháng, loại, "chưa gắn". Có ô tìm theo tên tệp, ghi chú và số tiền. Bấm vào là xem ngay trong trình duyệt.
- **Nút "Tải bộ hồ sơ"** gom tài liệu đang lọc thành một tệp nén, kèm một trang mục lục. Bốn bộ hay dùng có sẵn nút:
  1. một đợt nghiệm thu của một xã: để gửi xã lập hồ sơ Kho bạc;
  2. một tháng: để gửi dịch vụ kế toán;
  3. một khoản thu chi: khi cấp cao hỏi "khoản này có giấy gì";
  4. cả năm: khi thanh tra hay kiểm tra.
- **Giấy tờ có hạn hiện nhắc trước 30 ngày:** giấy phép, bảo lãnh, hợp đồng sắp hết hạn, chứng từ chất thải nguy hại chưa nhận liên cuối. Nhắc qua bảng thông báo sẵn có, chỉ ghi số lượng, không ghi nội dung.

### 3.2. Hợp đồng (mới, bản nhẹ)

- **Danh sách hợp đồng.** Mỗi dòng ghi:
  - xã;
  - số hợp đồng;
  - đơn giá mỗi tấn;
  - giá trị;
  - thời hạn;
  - tấn đã nghiệm thu so với tấn trong hợp đồng;
  - tiền đã thu và còn phải thu.
- **Trang một hợp đồng** có bốn khối:
  1. thông tin hợp đồng;
  2. tài liệu của hợp đồng;
  3. các khoản thu chi gắn vào hợp đồng;
  4. các đợt nghiệm thu, mỗi đợt có số tấn, số hóa đơn, ngày gửi hồ sơ và ngày tiền về.
- **Trên khoản thu chi, thêm ô chọn "Hợp đồng"** cạnh ô "Kho / công trình" cũ. Ô cũ giữ nguyên cho dữ liệu đã nhập.
- **Đợt này chưa làm "chuyến".** Số tấn nhập theo đợt nghiệm thu. Chuyến trên app (bể chứa, GPS, cân hai đầu) là đợt sau, nếu chủ cần.

### 3.3. Minh bạch thu chi (thêm vào Báo cáo, chỉ SUPER_ADMIN)

- **Mọi con số bấm vào được.** Từ tổng tháng ra danh sách khoản; từ khoản ra giấy tờ; từ giấy tờ ra lịch sử: ai up, ai ghi, ai sửa, lúc nào.
- **Bảng theo hợp đồng và theo tháng:**
  - đã thu;
  - đã chi;
  - còn phải thu;
  - phần trăm khoản chi có đủ chứng từ;
  - khoản chi lớn chưa có giấy.
- **Đối chiếu tiền về:** tiền Kho bạc chuyển về được ghép với đúng đợt nghiệm thu. Đợt nào đã gửi hồ sơ mà chưa có tiền thì hiện ra.
- **Số "Khoản đã ghi chưa có chứng từ"** đặt ở đầu trang, bấm vào ra danh sách để nhắc kế toán.

## 4. Ai làm gì

Theo quyết định quyền ngày 06/11/2026: kế toán ghi sổ; báo cáo tiền, số dư và sao kê đầy đủ chỉ SUPER_ADMIN xem.

| Việc | SUPER_ADMIN (cấp cao) | ACCOUNTANT | Nhân viên hiện trường | IT |
|---|---|---|---|---|
| Up tài liệu | Có | Có | Chỉ qua app, vào hộp chờ | Không |
| Xem, tìm, tải tài liệu | Tất cả | Tất cả, trừ tài liệu lương của người khác và sao kê tài khoản cá nhân | Không | Không |
| Tạo hợp đồng | Có | Có (đề xuất) | Không | Không |
| Sửa đơn giá, giá trị hợp đồng sau khi lưu | Có (đề xuất) | Không | Không | Không |
| Ghi thu chi, gắn chứng từ | Có | Có | Không | Không |
| Xem trang Minh bạch thu chi | Có | Không | Không | Không |

Không nới quyền để tiện giao diện. Không hardcode vai trò hay mã tổ chức.

## 5. Nguyên tắc dữ liệu

- **Không xóa.**
  - Tài liệu nhầm thì đánh dấu "nhầm" có lý do, vẫn giữ bản gốc và lịch sử.
  - Tài liệu mới thay bản cũ thì giữ cả hai, bản mới ghi "thay cho".
- **Mỗi tệp lưu đúng một lần** (sha256, như hiện nay). Up lại cùng tệp thì không tạo bản thứ hai. Bấm hai lần hay mất mạng gửi lại cũng vậy.
- **Mọi thao tác ghi vào nhật ký:** up, gắn, đánh dấu nhầm, **tải xuống**. Biết được ai đã lấy bộ hồ sơ nào, lúc nào.
- **Không có đường link công khai.** Mọi truy vấn lọc theo `organizationId`. Log chỉ ghi mẫu đường dẫn, không ghi tên tệp hay số tiền.
- **Ghi tiền vẫn đi qua hàm nghiệp vụ sẵn có** (`workflow.ts`). Hợp đồng và đợt nghiệm thu chỉ là nhãn và liên kết, không tạo đường ghi tiền thứ hai.

## 6. Nơi lưu tệp — cần chủ quyết trước khi làm

Hiện tệp chứng từ nằm ngay trong database (Supabase gói Free; database ngày 05/11 khoảng 19 MB).

Ước tính khi kho tài liệu chạy thật:
- mỗi chuyến khoảng 5 tệp × 0,5 MB, tức khoảng 2,5 MB;
- 500 chuyến một năm là khoảng 1,25 GB, chưa tính hợp đồng và hóa đơn.

Gói Free của Supabase giới hạn khoảng 500 MB database và 1 GB lưu tệp. Đây là con số theo hiểu biết chung, cần kiểm lại trên trang giá Supabase.

| Cách | Ưu | Nhược |
|---|---|---|
| A. Giữ trong database như hiện nay | Không phải làm thêm; sao lưu cùng database | Đầy nhanh; database càng lớn, sao lưu càng chậm |
| B. Kho tệp riêng tư Supabase (đã dùng cho ảnh check-in, phiếu lương) | Có sẵn; database nhẹ | Vẫn vướng giới hạn gói Free; phải sao lưu riêng (công cụ backup hiện đã tải kho tệp) |
| C. Google Drive 20TB của công ty làm kho chính, FieldPulse giữ mục lục | Gần như không giới hạn; đúng hướng "số hóa chứng từ" chủ đã chọn | Chủ phải tự đăng nhập Drive để cấp quyền; làm lâu hơn; phải chặn để tệp không thành link công khai |

**Đề xuất:**
- **Đợt đầu dùng A.** Thêm cảnh báo khi database vượt 300 MB.
- **Chuyển sang B hoặc C khi chủ chọn.** C chỉ làm khi chủ tự kết nối Drive 20TB. Không dùng các tài khoản Google 5TB.
- **Giới hạn 5 MB mỗi tệp giữ nguyên** cho tới khi có kho tệp riêng. Hợp đồng scan dày quá 5 MB thì chia tệp.

## 7. Không làm trong đợt này

- Sổ cái Nợ/Có, tờ khai thuế, báo cáo tài chính, phát hành hóa đơn điện tử: để dịch vụ kế toán hoặc MISA, theo báo cáo.
- Chuyến chi tiết trên app: bể chứa, GPS từng điểm, cân hai đầu, tối ưu tuyến.
- Đồng bộ tự động với Google Drive: chờ chủ kết nối.
- Đọc toàn văn mọi tài liệu bằng AI; chỉ dùng phần đọc biên lai sẵn có.
- Cổng cho xã tự vào xem.

## 8. Các bước và cách kiểm

Mỗi bước một commit, làm trong worktree riêng. Đúng quy tắc CLAUDE.md: test HTTP trên Postgres thử (`p0test`), database dựng từ migration.

1. **Loại tài liệu, tài liệu không gắn khoản tiền, tìm và lọc** trên màn Tài liệu.
   → kiểm:
   - test HTTP: đúng người, sai người (403), khác tổ chức (404), up hai lần cùng tệp ra một bản;
   - ảnh chụp màn hình trên trình duyệt tích hợp.
2. **Hợp đồng bản nhẹ.** Gắn tài liệu và khoản thu chi vào hợp đồng; ô "Hợp đồng" trên khoản thu chi; migration chỉ thêm, có `IF NOT EXISTS`, bật RLS.
   → kiểm:
   - migration chạy hai lần không lỗi trên database thử;
   - test: kế toán không sửa được đơn giá sau khi lưu.
3. **Tải bộ hồ sơ** (tệp nén có mục lục), ghi nhật ký mỗi lần tải.
   → kiểm:
   - tải bộ của một hợp đồng thử, đúng số tệp, đúng mục lục;
   - nhật ký có dòng "ai tải";
   - người khác tổ chức bị chặn.
4. **Đợt nghiệm thu và trang Minh bạch thu chi.**
   → kiểm:
   - số trên trang khớp bảng tính tay của dữ liệu thử;
   - kế toán mở trang bị 403;
   - mọi con số bấm ra được tới chứng từ.
5. **Nhắc giấy tờ sắp hết hạn; xuất Sổ thu chi ra Excel** cho dịch vụ kế toán.
   → kiểm:
   - giấy phép thử hết hạn sau 20 ngày hiện trong danh sách việc;
   - tệp Excel mở được, tổng khớp sổ.

## 9. Câu hỏi cần chủ quyết (chỉ những câu đổi tiền, quyền hoặc dữ liệu)

1. "Cấp cao" gồm ai: chỉ SUPER_ADMIN, hay thêm Người cấp tiền hoặc ADMIN? Ai được vào trang Minh bạch thu chi?
2. Nơi lưu tệp: A, B hay C (mục 6)?
3. Ai được tạo hợp đồng, ai được sửa đơn giá và giá trị sau khi lưu?
4. Kế toán có được xem toàn bộ kho tài liệu không (đề xuất: có, trừ tài liệu lương của người khác và sao kê tài khoản cá nhân)?

## 10. Giả định đã ghi

- Web dành cho SUPER_ADMIN và ACCOUNTANT. MANAGER và nhân viên vẫn dùng app, như hiện nay.
- Mỗi xã là một đối tác, có một hoặc nhiều hợp đồng. Nếu thực tế chỉ có một hợp đồng cấp tỉnh, đó là một hợp đồng phục vụ nhiều xã; cách này vẫn dùng được.
- "Minh bạch" nghĩa là lần được từ con số tới giấy tờ và lịch sử. Không có nghĩa là mở cho người ngoài công ty xem.
- Đợt này không làm "chuyến". Số tấn nhập theo đợt nghiệm thu.

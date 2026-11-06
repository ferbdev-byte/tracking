# Làm lại web Kế toán: nhập đơn giản, hệ thống tự làm

Ngày 02/11/2026 · nhánh `feat/accounting-rebuild` (worktree `C:\Users\CUONG\w1acct`, tách từ `1101950b`).

Chủ dự án nói: "giao diện web phần kế toán khá khó dùng… muốn build lại theo chuẩn hệ thống, nhưng phải dễ dùng, tất nhiên vẫn phải là automation, tự động chỉ cần nhập đơn giản thôi."

Tài liệu này gồm:
- vì sao bản hiện tại khó dùng;
- thiết kế mới;
- bảng đối chiếu để không mất tính năng nào;
- các đợt làm.

Bản mẫu bấm thử được nằm ở `designs/accounting-rebuild/prototype/index.html` (dữ liệu mẫu). Ảnh chụp ở `designs/accounting-rebuild/prototype/anh/`.

## 1. Vì sao bản hiện tại khó dùng

_(Số đo chi tiết ở mục 7, lấy từ code của `1101950b`.)_

- **Quá nhiều chỗ để đi.** Thanh menu có 10 mục: Hôm nay, Thu & Chi, Ứng tiền, Công nợ, Lương, Chứng từ & dữ liệu, Sao kê & đối soát, Tiền công ty, Báo cáo, Thiết lập. Thu & Chi lại có thêm 5 thẻ con. Người dùng phải biết việc của mình thuộc mục nào trước khi làm được.
- **Nhập kiểu biểu mẫu.** Muốn ghi một khoản chi phải mở ngăn kéo, rồi lần lượt điền người nhận, số tiền, nội dung, "Đã chi tiền chưa?", cách trả, chứng từ… Mọi lần đều điền lại những điều hệ thống đã biết: người này thường trả bằng gì, nội dung này thuộc danh mục nào.
- **Nhiều chữ hướng dẫn và trạng thái.** Mỗi trang có khối "Cách làm" nhiều bước. Mỗi khoản có nhiều chữ trạng thái cùng lúc: Đã lưu hồ sơ, Đã ghi nhận, Đã ghi tiền, Đã đối soát… Người dùng phải tự suy ra còn thiếu gì.
- **Đối soát và chứng từ là việc tay.** Người dùng tự vào "Sao kê & đối soát" ghép từng dòng, tự đi tìm khoản thiếu chứng từ.

## 2. Nguyên tắc (theo System Design 101, chỉ dùng nguyên lý)

| Nguyên lý | Áp vào Kế toán Bảo Long |
|---|---|
| **Quản lý theo ngoại lệ:** hệ thống tự xử lý phần lớn, người chỉ xử lý chỗ lệch | Trang "Hôm nay" chỉ hiện **việc hệ thống không tự làm được**, mỗi việc kèm một nút. Việc đã tự làm được liệt kê riêng để người dùng tin hệ thống. |
| **Sổ là nguồn sự thật duy nhất, chỉ ghi thêm** (event sourcing) | Mọi cách nhập (gõ nhanh, thả tệp, ảnh) đi qua hàm sẵn có `workflow.create` / `transition` / `pay` và để lại `AccountingHistory`. Sửa sai bằng điều chỉnh, không ghi đè. |
| **Mỗi thao tác ghi tiền có mã một lần** (idempotency key) | Mỗi lần bấm Ghi mang một mã sinh ở trình duyệt. Bấm hai lần, mất mạng rồi gửi lại, hay hai tab cùng gửi thì sổ vẫn chỉ có một bản ghi (`stableId` + unique index). |
| **Đối soát nhất quán, lưu lại chỗ lệch** (reconciliation breaks) | Ba chiều tự động: khoản đã ghi ↔ dòng sao kê ↔ chứng từ. Chỗ lệch được lưu và hiện thành việc, kèm gợi ý sẵn. |
| **Một ngôn ngữ chung** (DDD ubiquitous language) | Mỗi khái niệm một từ, theo cách kế toán nói. Mỗi khoản chỉ hiện **một** chữ tình trạng: việc còn thiếu quan trọng nhất, hoặc "Xong". |
| **Đọc tách khỏi ghi** (CQRS, chỉ ở mức trang) | Các con số (Tiền công ty còn, Thu/Chi tháng) là "bản đọc" tính từ sổ. Trang mở nhanh, không bắt người dùng hiểu cách tính. |

Không thêm Kafka, Redis, microservice hay database thứ hai (CLAUDE.md mục 2). Mọi thứ trên chạy được trên Express + Postgres hiện có.

## 3. Thiết kế mới

### 3.1 Năm khu thay cho mười mục

| Khu mới | Làm gì | Thay cho |
|---|---|---|
| **Hôm nay** | Ô **Ghi nhanh** và vùng thả tệp. Danh sách **Cần bạn xem** (chỉ ngoại lệ). Tiền công ty còn. Hệ thống đã tự làm gì. | Hôm nay; nút Ghi khoản chi / thu; Chứng từ & dữ liệu (thả tệp) |
| **Sổ thu chi** | **Một danh sách** cho mọi khoản (thu, chi, ứng, công nợ). Lọc bằng chip (Chi · Thu · Ứng · Công nợ · Thiếu chứng từ · Chưa khớp ngân hàng), tìm kiếm, bấm vào khoản để mở chi tiết và lịch sử. | Thu & Chi (5 thẻ con), Ứng tiền, Công nợ |
| **Ngân hàng** | Thả sao kê (hoặc nối tự động khi có). Hệ thống **tự ghép**, chỉ hỏi những dòng lệch, mỗi dòng có gợi ý một nút. | Sao kê & đối soát, Tiền công ty (phần ngân hàng) |
| **Lương** | Giữ quy trình hiện có: kế toán chuẩn bị, SUPER_ADMIN duyệt và phát hành. Ứng lương tự trừ. | Lương |
| **Báo cáo** | Các thẻ số liệu (giữ màu web), tải Excel. **Thiết lập** (danh mục, tài khoản, quy tắc tự động) nằm ở biểu tượng bánh răng. | Báo cáo, Tiền công ty (tổng), Thiết lập |

Giữ đủ 100% tính năng (quy tắc của chủ: không "bỏ"). Tính năng chỉ được chuyển chỗ, xem bảng đối chiếu ở mục 6.

### 3.2 Ghi nhanh: gõ như nói

Người dùng gõ một câu. Hệ thống điền mọi trường và hiện **một thẻ xem lại**. Người dùng bấm **Ghi** (hoặc Enter).

| Gõ | Hệ thống hiểu |
|---|---|
| `chi 350k mua dầu máy cắt sắt tiền mặt` | Khoản chi 350.000 đ · tiền mặt · đã chi hôm nay · danh mục Nhiên liệu |
| `thu 5tr Hòa Bình ck` | Khoản thu 5.000.000 đ từ Khách hàng Hòa Bình · chuyển khoản |
| `nợ Minh Phát 5tr4 vật tư hạn 30/11` | Công ty còn phải trả 5.400.000 đ · hạn 30/11 |
| `Hòa Bình nợ 3tr hạn 20/11` | Khách còn phải trả công ty 3.000.000 đ |
| `ứng 2tr cho An đi công trình` | Ứng tiền công việc cho Nguyễn Văn An |
| `ứng lương Bình 1tr` | Ứng lương cho Trần Thị Bình |
| `chi 1tr2 sửa xe Thành Công hôm qua` | Khoản chi 1.200.000 đ · ngày hôm qua · chuyển khoản (theo lần trước với người này) · Sửa chữa xe |

Hệ thống tự điền những gì nó biết:
- **Ngày:** hôm nay.
- **Cách trả:** theo lần trước với người này.
- **Danh mục:** theo nội dung.
- **Người nhận/trả:** theo danh bạ. Nhận cả tên rút gọn như "Minh Phát", "Hòa Bình". Tên ngắn như "An" chỉ được nhận khi đứng sau "cho" hoặc "ứng", để "tiền ăn" không thành "anh An".

Còn thiếu ý thì hệ thống **chỉ hỏi một câu**, kèm nút trả lời một lần bấm (ví dụ "Tiền mặt / Chuyển khoản").

Các chốt an toàn tiền (đều có test):
- **Không đoán số tiền.** Gõ "chi 350" thì hệ thống hỏi "350 đồng hay 350.000 đồng?". Câu có hai số tiền khác nhau thì hệ thống yêu cầu ghi từng khoản.
- **"trả nợ…" / "thu nợ…" không tạo khoản chi/thu mới.** Hệ thống chuyển người dùng tới khoản nợ đã ghi, để tiền không bị tính hai lần.
- **Công nợ không bao giờ tự đánh dấu "đã trả".**
- Server kiểm lại mọi thứ trước khi ghi. Bộ đọc câu chỉ là gợi ý.

Mã nguồn bộ đọc câu: `apps/web-admin/src/components/accounting/quickLine.ts`. Hàm thuần, không gọi mạng, không dùng AI: cùng một câu luôn ra cùng một kết quả. Test: `apps/web-admin/tests/quick-line.test.ts`, đạt 10/10.

Đây là tệp riêng, khác với `quickEntry.ts` (luật của biểu mẫu một màn hình hiện có).

### 3.3 Thả tệp: ảnh, sao kê, Excel

Một vùng thả duy nhất ở Hôm nay. Hệ thống tự nhận loại tệp:
- **Sao kê:** sang Ngân hàng, tự ghép.
- **Excel thu chi:** dùng luồng nhập có xem trước đã có từ Giai đoạn 2.
- **Ảnh hóa đơn:** gợi ý khoản trùng số tiền và ngày để gắn, giống hộp chứng từ của Giai đoạn 4.

### 3.4 Cần bạn xem (chỉ ngoại lệ)

Mỗi việc là một dòng: việc gì, vì sao, **một nút**. Ví dụ:
- 3 dòng sao kê chưa ghép → Xem gợi ý.
- 2 khoản thiếu chứng từ quá 3 ngày → Chụp / đính kèm.
- Nợ Minh Phát đến hạn 30/11 → Ghi đã trả, ghi vào đúng khoản nợ.
- Ứng tiền An chưa quyết toán → Nhắc An qua app.
- Lương: điều chỉnh đã kiểm → Gửi duyệt. SUPER_ADMIN duyệt; kế toán không tự duyệt.

## 4. Tự động hóa

| Việc | Hiện có | Làm thêm |
|---|---|---|
| Ghép sao kê với khoản đã ghi | Chỉ gợi ý; mỗi dòng phải gán nhãn và ghép tay | **Tự ghép** khi mã tham chiếu, số tiền và tài khoản cùng khớp. Học nhãn từ lựa chọn trước. Chỉ hỏi dòng lệch, mỗi dòng một nút. Dòng lặp lại (ví dụ phí SMS ngân hàng) được tạo thành nháp theo quy tắc. |
| Một khoản chuyển khoản nhập hai lần | "Ghi đã chi" rồi ghép lại trên sao kê | Ghi "đã chuyển, chờ sao kê"; khi sao kê về thì **tự ghép**, không hỏi lại |
| Tiền còn lại | 3 cách tính; "Chưa tính được" khi còn một dòng chưa gán nhãn | Một con số "đến ngày X", gồm cả tiền mặt tồn quỹ, kèm danh sách những gì còn thiếu |
| Ô tích xác nhận và lý do gõ tay | 14 thao tác bắt tích; ghép và quyết toán bắt gõ lý do | Lý do tự điền từ căn cứ ghép (mã, số tiền, ngày). Chỉ hỏi khi có lệch. |
| Danh mục, cách trả, người nhận | Gợi ý người nhận đã dùng | Học từ lịch sử: người này thường trả bằng gì, nội dung này thuộc danh mục nào |
| Trùng lặp | Nhập Excel có kiểm trùng (Giai đoạn 2) | Ghi nhanh có mã một lần. Cảnh báo khi trùng số tiền, người và ngày. |
| Nhắc việc | Danh sách việc kế toán | Nhắc nợ đến hạn, ứng chưa quyết toán, thiếu chứng từ quá hạn (thông báo dùng bảng `Notification` sẵn có) |
| Lương | Tự trừ ứng lương. Trả lương phải làm từng phiếu (12 lần bấm mỗi nhân viên), người duyệt phải duyệt hai lần. | **Đề xuất, cần chủ duyệt vì đổi cách duyệt tiền:** trả lương theo cả đợt, người duyệt lương duyệt một lần cho cả đợt. Trước khi chủ đồng ý thì giữ nguyên cách hiện tại. |

## 5. Thay đổi phía server (ít nhất có thể)

- **`POST /accounting/quick`:** nhận bản nháp đã xác nhận cùng `clientId`. Trong một transaction gọi `workflow.create`, rồi `transition POST`, rồi `pay` nếu đã trả. Id của khoản là `stableId("quick", org, clientId)`, nên gửi lại sẽ trả về đúng khoản cũ. Có `AccountingHistory` nguồn `QUICK` kèm câu gốc.
- **`GET /accounting/quick/context`:** danh bạ người nhận/trả (kèm cách trả lần trước, danh mục hay dùng), nhân viên (để ứng), danh mục kèm từ khóa, các khoản nợ đang mở (để cảnh báo trả trùng). Chỉ đọc, lọc theo `organizationId`.
- **Gợi ý ghép sao kê:** dùng lại logic đối soát sẵn có, trả về ứng viên tốt nhất cho mỗi dòng lệch. Ghép bằng đúng endpoint ghép hiện có.
- **Quyền:** giữ nguyên. ACCOUNTANT ghi sổ; SUPER_ADMIN duyệt lương; IT không có quyền tài chính; khác tổ chức trả 404.

## 6. Bảng đối chiếu (không mất tính năng)

| Mục hiện tại | Ở đâu trong bản mới |
|---|---|
| Hôm nay | Hôm nay: Cần bạn xem và Tiền công ty còn |
| Thu & Chi (Trong tháng, Bản nháp / bị trả lại, Chờ duyệt, Chưa thu/chi xong, Chưa đối chiếu) | Sổ thu chi: các chip lọc tương ứng |
| Nút Ghi khoản chi / Ghi khoản thu (biểu mẫu đầy đủ) | Ghi nhanh; biểu mẫu đầy đủ vẫn còn ở "Thêm chi tiết" trên thẻ xem lại |
| Ứng tiền (ứng việc, ứng lương, quyết toán) | Sổ thu chi, chip "Ứng"; ghi bằng Ghi nhanh; quyết toán ở chi tiết khoản |
| Công nợ (phải trả, phải thu, quá hạn) | Sổ thu chi, chip "Công nợ"; nợ đến hạn hiện ở Cần bạn xem |
| Lương | Lương (giữ nguyên quy trình duyệt) |
| Chứng từ & dữ liệu (nhập Excel, hộp chứng từ) | Vùng thả ở Hôm nay; lịch sử nhập ở Báo cáo › Dữ liệu |
| Sao kê & đối soát | Ngân hàng |
| Tiền công ty | Hôm nay (tổng) và Báo cáo (chi tiết) |
| Báo cáo | Báo cáo |
| Thiết lập (tài khoản, hướng dẫn, sổ quỹ) | Bánh răng › Thiết lập; sổ quỹ ở Báo cáo |

URL cũ được chuyển tiếp sang chỗ mới, nên đường dẫn đã lưu vẫn mở được.

## 7. Số đo hiện trạng

Đọc code ở commit `1101950b`, chưa chạy. Chữ "lỗi" dưới đây nghĩa là code cho thấy sẽ lỗi; mỗi lỗi phải có test tái hiện trước khi sửa.

**Chỗ phải đi:**
- 10 mục menu, 16 trang hoặc khung nhìn, ít nhất 11 ngăn kéo hoặc hộp thoại.
- Ngăn kéo chi tiết một khoản có 6 thẻ và 14 kiểu thao tác.

**Một khoản chi:**
- Có 7 lối vào.
- Bấm ít nhất 4 lần và gõ 2 ô.
- Các lựa chọn hệ thống tự đoán được nhưng vẫn bắt người dùng chọn: đã chi chưa, cách trả, tài khoản, nhóm. Nhóm hiện lặng lẽ thành "Khác".

**Sao kê:**
- Dòng nào cũng phải gán nhãn tay (2 lần bấm), rồi tạo khoản (2 lần bấm) hoặc ghép (3 lần bấm và gõ lý do).
- Không tự ghép kể cả khi mã tham chiếu, số tiền và tài khoản đều khớp.
- Chỉ một dòng chưa gán nhãn là "Tiền công ty còn lại" thành "Chưa tính được".

**Một khoản chuyển khoản phải nhập hai lần:** lần "Ghi đã chi", lần ghép sao kê.

**Trả lương:**
- Mỗi phiếu lương là một hồ sơ. Không gõ gì nhưng vẫn mất 12 lần bấm cho mỗi nhân viên.
- Người duyệt phải duyệt hai lần: phát hành phiếu, rồi duyệt từng khoản trả.

**Trạng thái:**
- Một khoản có tới 6 chip trạng thái, lấy từ 19 nhãn.
- Danh sách có 7 bộ lọc; trang việc có 15 nhóm việc.
- Các từ trùng nghĩa:
  - "khớp", "ghép" và "đối soát" là một việc;
  - "đối soát" (ngân hàng) khác "đối chiếu" (hồ sơ).
- Trong 4 chữ trạng thái chủ đã chọn, chỉ "Đã ghi nhận" xuất hiện đúng trên màn hình.

**Tiền còn lại:**
- Có 3 cách tính, hơn 8 con số, trên 5 màn hình.
- Con số chính chỉ tính tài khoản ngân hàng nhưng lại ghi "theo sổ".
- Tiền mặt tồn quỹ không hiện ở đâu.

**Thuế xác nhận:** 14 thao tác đều bắt tích ô xác nhận. Câu "không chuyển tiền" lặp lại 13 lần.

**Lỗi thấy khi đọc code** (nằm trên nhánh chưa phát hành `feat/salary-advance`, phải sửa trước khi phát hành):
1. Biểu mẫu một màn hình cho phép bỏ trống người nhận khi ghi chi hoặc thu, nhưng gửi lên `party: ""`. Server cần tên hoặc `noParty`, nên **lưu sẽ báo lỗi**. Gõ tên mà không bấm chọn trong danh sách gợi ý cũng lỗi. App điện thoại gửi đúng `noParty: true`.
2. "Lưu nháp" không tự điền lý do thiếu chứng từ như nút "Ghi", nên lần "Ghi nhận" sau đó bị server từ chối.
3. Chọn "Khoản riêng" ở trang sao kê không gửi `confirmPersonal`, nên server luôn từ chối.
4. Việc "Công nợ đến hạn" đếm các khoản đến hạn trong 7 ngày, nhưng nút của nó mở bộ lọc "Quá hạn", nên không thấy các khoản chưa quá hạn.
5. Hướng dẫn viết vẫn tả biểu mẫu 5 bước cũ và nhắc nút "Đưa tạm ứng" không còn tồn tại.

Test cũ `tests/accounting-ux.test.ts` đang lỗi ngay ở `1101950b`, tại kiểm tra "cash expense with no reference and no file is ready". Lỗi này khớp với lỗi số 1.

**Đã tự động sẵn:**
- Một lần bấm Ghi làm đủ: lưu, đính kèm, ghi nhận, ghi tiền. Gửi lại không tạo bản thứ hai.
- Tự sinh số phiếu.
- Gợi ý ghép sao kê (chỉ gợi ý).
- Đọc hóa đơn (OCR) trong hộp "Ghi đã chi".
- 15 nhóm việc tự tính.
- Tự trừ ứng lương.
- Ghi lịch sử mọi thao tác.

Bản mới giữ tất cả những thứ này.

## 8. Các đợt làm và cách kiểm

1. **Ghi nhanh thật**: bộ đọc câu, `POST /quick` có mã một lần, `GET /quick/context`, thẻ xem lại ở Hôm nay.
   → Kiểm:
   - test bộ đọc câu;
   - test HTTP trên Postgres `p0test`: đúng người; sai người 403; khác tổ chức 404; bấm hai lần; gửi đồng thời;
   - schema dựng từ migration;
   - ảnh chụp trình duyệt.
2. **Năm khu và Sổ thu chi một danh sách**, một chữ tình trạng cho mỗi khoản, chuyển tiếp URL cũ.
   → Kiểm: bảng đối chiếu mục 6 từng dòng; `npm test`; `npm run build`; ảnh chụp.
3. **Ngân hàng tự ghép và Cần bạn xem**, gợi ý một nút.
   → Kiểm: test HTTP ghép (không ghép trùng, khoá hàng); ảnh chụp.
4. **Tự động thêm**: quy tắc phí ngân hàng, nhắc việc, gắn ảnh theo số tiền và ngày; app điện thoại dùng cùng bộ đọc câu.
   → Kiểm: test và ảnh chụp.

Mỗi đợt một commit và một báo cáo theo 9 câu của CLAUDE.md. Không push, không deploy khi chưa được duyệt.

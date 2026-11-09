# Bước 4: Minh bạch thu chi (07/11/2026)

Theo đặc tả `docs/accounting-research/DAC-TA-WEB-CAP-CAO.md`, mục 8, bước 4.

Ngày 07/11/2026, chủ nói rõ điều cần nhất: "khớp chứng từ hóa đơn biến động số dư là đc". Nên bước này làm trang **khớp**: với mỗi khoản thu chi trong tháng, xem ba thứ cạnh nhau là chứng từ, hóa đơn và sao kê ngân hàng.

**Trạng thái:** đã phát hành. API `bbf22345` chạy trên Render từ 01:44 ngày 07/11 (không có migration). Phần web là commit kế tiếp, push sau khi API chạy; Vercel tự deploy.

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**

Trang mới **Báo cáo › Minh bạch thu chi** (`/accounting/transparency`). Chỉ SUPER_ADMIN xem được.

- **Bộ lọc:** tháng, hợp đồng, và "Chỉ xem" (thiếu chứng từ / chưa có hóa đơn / chuyển khoản chưa khớp sao kê / chưa ghi tiền).
- **Bốn ô số ở đầu trang:**
  - khoản trong tháng (tổng thu, tổng chi);
  - có chứng từ (x / y, %);
  - có hóa đơn (x / y, %);
  - chuyển khoản đã khớp sao kê (x / y, %).

  Bấm vào một ô thì danh sách chỉ còn những khoản ô đó đếm. Bên dưới có một dòng "Cần xem" ghi số khoản của từng loại.
- **Bảng khoản thu chi:** ngày, khoản (bấm vào để mở chi tiết khoản, gồm chứng từ, tiền và lịch sử), hợp đồng, số tiền, và ba nhãn:
  - **Chứng từ:** Có chứng từ / Thiếu, đã ghi lý do / Thiếu chứng từ / Không bắt buộc (tiền thu vào).
  - **Hóa đơn:** Có hóa đơn / Chưa có hóa đơn. "Có hóa đơn" nghĩa là khoản có gắn một tệp trong kho tài liệu được ghi loại "Hóa đơn".
  - **Ngân hàng:** Đã khớp sao kê / Chuyển khoản chưa khớp sao kê / Tiền mặt / Chưa ghi tiền.

**2. Người dùng thao tác thế nào**

Mở trang, chọn tháng, bấm vào ô có số chưa đạt (ví dụ "Có chứng từ 1/7"), rồi bấm từng khoản để mở và bổ sung.

**3. Giảm được bao nhiêu bước**

- **Trước đây:** muốn biết khoản nào thiếu giấy hay chưa khớp ngân hàng thì phải mở từng khoản. Danh sách "thiếu chứng từ" chỉ có trên trang việc của kế toán; hóa đơn thì không theo dõi.
- **Bây giờ:** một trang thấy đủ ba thứ cho cả tháng.

**4. API và database xử lý ra sao**

- **`GET /accounting/transparency`:**
  - chỉ SUPER_ADMIN (cùng chốt `requireAccountingOwner` với báo cáo tiền);
  - chỉ đọc, không ghi gì;
  - lọc theo `organizationId`.
- **Mỗi khoản tính ba thứ từ dữ liệu sẵn có:**
  - số chứng từ và lý do thiếu;
  - hóa đơn: tệp loại INVOICE gắn vào khoản;
  - ngân hàng: dòng tiền chuyển khoản (đã bỏ dòng bị đảo) và dòng sao kê đã ghép.
- **Không có migration. Không ghi tiền.** Khoản đã hủy không tính.

**5. Web và mobile đã liên thông chưa**

- **Web:** xong.
- **App điện thoại:** không đổi.

**6. Test nào đạt**

- **API typecheck:** đạt.
- **Test HTTP mới `accounting-transparency-http`: 4/4**, trên database thử dựng bằng `migrate deploy`. Có 4 khoản mẫu, mỗi khoản một kiểu:
  - có chứng từ, trả tiền mặt;
  - có hóa đơn, chuyển khoản đã khớp sao kê;
  - tiền thu vào, chuyển khoản chưa khớp;
  - phải trả chưa trả.

  Thêm một khoản đã hủy và một khoản của công ty khác. Test kiểm:
  - từng nhãn của từng khoản;
  - mọi con số ở đầu trang khớp với số đếm tay;
  - lọc theo vấn đề và theo hợp đồng;
  - kế toán, IT, nhân viên bị 403;
  - SUPER_ADMIN công ty khác chỉ thấy khoản của họ;
  - đọc trang không ghi thêm dòng nhật ký nào.
- **Test HTTP cũ** trên cùng database:
  - `accounting-library` 9/9;
  - `accounting-contracts` 8/8;
  - `accounting-bundle` 5/5.
- **Web:**
  - typecheck đạt;
  - test mới `transparency` 3/3;
  - **`npm run test:all` 79/80.** Chỉ `calm-payroll` hỏng, lỗi cũ.
  - Đã sửa `my-work` và `visual-guides` cho có menu mới.
  - `npm run build` đạt.
- **Trình duyệt tích hợp, tài khoản SUPER_ADMIN thử, dữ liệu mẫu:**
  - trang hiện 7 khoản và bốn ô số;
  - bấm ô "Có chứng từ" thì lọc ra đúng 4 khoản thiếu chứng từ, khớp dòng "Cần xem";
  - bấm ô chuyển khoản thì ra 0 khoản chưa khớp, cũng khớp số đếm.

**7. Phần nào chưa chạy hoặc chưa kiểm**

- **Đợt nghiệm thu (khối lượng theo từng đợt) chưa làm.** Ghép đợt với tiền Kho bạc trả về cũng chưa có.
  - Lý do: chủ ưu tiên phần khớp chứng từ, hóa đơn, sao kê.
  - Hiện mỗi đợt có thể ghi bằng một khoản phải thu gắn hợp đồng, kèm biên bản nghiệm thu trong kho.
  - Làm thêm nếu chủ cần.
- **Hóa đơn chỉ được nhận ra khi tệp trong kho được ghi loại "Hóa đơn" và gắn vào khoản.** Ảnh chụp tải thẳng vào khoản không có loại, nên không được tính là hóa đơn.
- **Trên production, ô "khớp sao kê" sẽ ít dữ liệu** cho tới khi chủ khai báo tài khoản ngân hàng và nhập sao kê (theo ghi chú, việc này đang tạm hoãn).
- **Chưa kiểm:** màn hẹp (điện thoại), và thao tác khi đăng nhập thật trên production.

**8. Commit**

- `bbf22345`: API (service, route, test HTTP). Push trước. Render deploy bấm lúc 01:40, chạy từ 01:44.
- Commit kế tiếp: web, test web, báo cáo này và ảnh.

**9. Đã tự nghiệm thu được chưa**

Được, trên môi trường thử cục bộ.

## Ảnh

Ảnh chụp từ trình duyệt tích hợp, trên môi trường thử cục bộ. Số liệu là dữ liệu mẫu.

| Màn | Ảnh |
|---|---|
| Minh bạch thu chi: bốn ô số, dòng "Cần xem", bảng ba nhãn | `01-minh-bach-thu-chi.jpg` |

## Giả định đã ghi

- **Câu 1 của đặc tả ("cấp cao gồm ai") chưa có trả lời,** nên trang chỉ mở cho SUPER_ADMIN, như bảng quyền trong đặc tả.
- **Hóa đơn không bắt buộc cho mọi khoản.** Trang chỉ đếm và cho lọc, không chặn ghi sổ. Ví dụ: đổ xăng ở trạm nhỏ có thể không có hóa đơn.
- **Tiền thu vào không bắt buộc có chứng từ,** đúng luật hiện có trong hệ thống. Chỉ khoản chi, phải trả, chuyển đi mới bắt buộc.

## Rủi ro và quay lại

- **Không có migration.**
- **Quay lại API:** trên Render, deploy lại commit API của bước 3 (`b71f9d0d`).
- **Quay lại web:** promote bản deploy trước trên Vercel.

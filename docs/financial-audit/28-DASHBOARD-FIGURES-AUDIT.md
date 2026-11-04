# 28 — Đối chiếu số liệu dashboard co-founder (10.000.000 / 7.150.000 / 5.850.000)

Ngày: 2026-11-03. Mục đích: giải thích từng chỉ tiêu bằng dữ liệu gốc và phép tính, **không sửa công thức hay số liệu**. Mọi số bên dưới tái tạo được: dựng DB thử cô lập, nạp `seed-ui.cjs`, phân loại `FT-UNC-1` là chi phí, gọi `GET /bank-integration/cofounder/summary` và tính lại độc lập bằng SQL.

## 0. Nguồn của các con số: dữ liệu THỬ, không phải dữ liệu thật
Cả ba số đến từ **dữ liệu mẫu do tôi nạp vào DB thử cô lập** (một tổ chức "UI Test Org", 8 giao dịch nhập tay). Không có dữ liệu thật, không có giao dịch thật từ SePay/ACB trong các số này. Trong giao diện vận hành thật các số này sẽ chỉ có khi kế toán thật nhập/đồng bộ giao dịch.

## 1. Dữ liệu gốc (tài khoản "ACB kế toán", tính vào sổ công ty, giao dịch SHARED)
| Mã | Chiều | Số tiền | Nhãn đã chọn |
|---|---|---|---|
| FT-FUND-1 | vào | 10.000.000 | Tiền co-founder cấp |
| FT-EXP-1 | ra | 1.200.000 | Chi phí |
| FT-UNC-1 | ra | 450.000 | Chi phí (nhãn do kế toán chọn trong lúc thử; nội dung giao dịch là "không rõ nội dung") |
| FT-PUR-1 | ra | 2.500.000 | Mua hàng |
| FT-ADV-1 | ra | 3.000.000 | Tạm ứng |
| FT-UNC-2 | ra | 780.000 | **Chưa phân loại** |
| FT-REV-1 | vào | 5.600.000 | Doanh thu |

Không tính (đúng quy tắc riêng tư): `PERS-1` +99.000.000 (tài khoản cá nhân, chưa tính vào sổ công ty) và `PRIV-1` −31.415.926 (giữ kín, HELD).

## 2. Từng chỉ tiêu
| Chỉ tiêu | Số | Phép tính | Khớp SQL độc lập |
|---|---|---|---|
| Đã cấp | **10.000.000** | tổng tiền vào nhãn "tiền cấp" = FT-FUND-1 | khớp |
| Đã chi | **7.150.000** | chi phí 1.200.000 + 450.000, mua hàng 2.500.000, tạm ứng 3.000.000 = 1.650.000 + 2.500.000 + 3.000.000 | khớp |
| Chưa quyết toán | **5.850.000** | đã cấp − (chi phí + mua hàng) = 10.000.000 − 4.150.000. **Không trừ tạm ứng** vì tạm ứng chưa là chi phí cho đến khi quyết toán | khớp |

## 3. "Tiền còn lại" và "tiền chưa quyết toán" là HAI chỉ tiêu KHÁC NHAU
- **Tiền còn lại** (dòng tiền) = tiền đã cấp − **toàn bộ tiền ra** = 10.000.000 − 7.930.000 = **2.070.000**. Tổng tiền ra 7.930.000 = 7.150.000 (đã phân loại) + 780.000 (chưa phân loại). Đây là phần tiền cấp chưa bị chi ra khỏi tài khoản.
- **Chưa quyết toán** = tiền đã cấp − chi phí/mua hàng đã **giải trình**. Nó lớn hơn tiền còn lại vì còn chứa các khoản đã ra khỏi tài khoản nhưng **chưa giải trình**:
  `5.850.000 = 2.070.000 (còn lại) + 3.000.000 (tạm ứng chưa quyết toán) + 780.000 (tiền ra chưa phân loại)`. Kiểm: 2.070.000 + 3.000.000 + 780.000 = 5.850.000.
- Doanh thu 5.600.000 (FT-REV-1) **không** nằm trong hai chỉ tiêu này (chúng chỉ theo dòng tiền cấp). Số dư tài khoản thực tế còn phụ thuộc doanh thu và số dư đầu kỳ.

## 4. Những điểm dễ gây hiểu nhầm (chưa sửa, chờ quyết định)
1. **Dashboard hiện không có chỉ tiêu "tiền còn lại".** Người đọc dễ tưởng "chưa quyết toán" là tiền còn lại (5.850.000 so với thực tế 2.070.000).
2. **"Đã chi" gộp tạm ứng (3.000.000) vào chi tiêu**, trong khi tạm ứng chưa phải chi phí. Thẻ có ghi chú nhưng tiêu đề dễ gây hiểu nhầm.
3. **Thành phần "Tạm ứng chưa quyết toán" chỉ đếm tạm ứng đã có hồ sơ.** Ở bộ số này FT-ADV-1 mới được phân loại nên thành phần hiện là **0**, dù 3.000.000 đã ra khỏi tài khoản; sau khi tạo hồ sơ tạm ứng (như đã làm trên giao diện) nó hiện 3.000.000. Tổng 5.850.000 **không đổi** (công thức dựa trên nhãn), nhưng phần "trong số này có" lệch tạm thời khi tạm ứng chưa ghi sổ.
4. Giao dịch 450.000 "không rõ nội dung" được tính là chi phí theo nhãn do người dùng chọn: hệ thống không đoán, nên số phụ thuộc nhãn.

## 5. Đề xuất (chỉ thực hiện khi được xác nhận)
- Thêm chỉ tiêu **"Tiền cấp còn lại"** = đã cấp − tổng tiền ra, đặt cạnh "chưa quyết toán", kèm công thức rút gọn trên giao diện.
- Đổi nhãn: "Chi phí và mua hàng (đã giải trình)" và "Tạm ứng (chưa là chi phí)" thay cho "Đã chi" gộp.
- Cho thành phần "tạm ứng chưa quyết toán" tính cả tạm ứng đã phân loại nhưng chưa tạo hồ sơ (ghi rõ "chưa ghi sổ").
Không đề xuất đổi công thức "chưa quyết toán": nó khớp định nghĩa đã mô tả ở tài liệu 27.

## 6. Đã thực hiện sau khi được duyệt (2026-11-03)
- **Thêm "Tiền cấp còn lại"** = đã cấp − tổng tiền ra khỏi tài khoản công ty (chi phí, mua hàng, tạm ứng, tiền ra chưa phân loại; chuyển nội bộ không tính). Với bộ dữ liệu ở mục 1: 10.000.000 − 7.930.000 = **2.070.000**.
- **Tách "Đã chi"** thành: "Chi phí và mua hàng đã giải trình" (4.150.000), "Tạm ứng, chưa là chi phí" (3.000.000), "Tiền ra chưa phân loại" (780.000) và "Tổng tiền ra" (7.930.000).
- **Thành phần "tạm ứng chưa quyết toán" đếm cả khoản chưa ghi sổ** và ghi rõ phần chưa ghi sổ. API trả `advancesBooked`, `advancesNotBooked`, và `other` (phần còn lại giữa hai chỉ tiêu, ví dụ tiền hoàn ứng) để **các thành phần luôn cộng đúng**: 2.070.000 + 3.000.000 + 780.000 + 0 = 5.850.000.
- **Công thức "chưa quyết toán" không đổi.** Test backend khẳng định tổng các thành phần bằng số chưa quyết toán và "còn lại" khác "chưa quyết toán"; đã xem trên trình duyệt thật.

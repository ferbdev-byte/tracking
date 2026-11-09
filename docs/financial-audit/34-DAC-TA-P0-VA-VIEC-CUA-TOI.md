# 34 — Đặc tả triển khai P0 và trang "Việc của tôi"

Ngày 05/11/2026. Tài liệu này nối tiếp tài liệu 33 (đã sửa theo góp ý của Kế toán trưởng). Nó biến thiết kế 33 thành đặc tả để code. **Chưa code.** Mọi thay đổi code, database và quy trình lương ở đây chỉ bắt đầu khi chủ duyệt từng cổng ở mục 13.

> **05/11/2026: Kế toán trưởng đã duyệt bản vẽ** hai màn "Việc của tôi" và "Tiền & đối soát". Bản vẽ nằm ở `designs/fieldpulse-accounting-screens`, hàng 10, gồm hai file `MyWork.dc.html` và `MoneyRecon.dc.html`.
> Việc duyệt bản vẽ **chưa** cho phép sửa code.
>
> **05/11/2026: Cổng 1 đã làm xong** (commit `5d2b2fb7` trên main).
> - API chỉ đọc `GET /bank-integration/metrics` tính S1–S11 (`services/bank/metrics.ts`).
> - Tab "Dòng tiền" đổi tên thành "Tiền & đối soát", giữ nguyên đường dẫn.
> - Báo cáo chủ đọc cùng nguồn số.
> - Không đổi database.
> - Tài khoản đứng tên cá nhân hiện ô S4 là "Chưa tính được" kèm lý do. Ô này có số sau Cổng 3, khi có thêm trường "trong đó tiền công ty tại D".
>
> **05/11/2026: Cổng 2 đã làm xong** (commit `14f34f79`).
> - Trang "Việc của tôi" thay "Tổng quan".
> - Menu mới, đường dẫn cũ vẫn mở được.
> - Hộp việc có nhóm mới, xếp theo thứ tự ở mục 4 (B5).
> - Khoản chuyển khoản tự gắn tài khoản kế toán (B2). Khi chưa khai báo tài khoản nào thì giữ cách cũ, không chặn việc hằng ngày.
> - Số ngày nhắc chứng từ đang để mặc định 7, chờ câu 4.
>
> Cổng 0 (5 câu hỏi ở mục 15) vẫn đang chờ. Cổng 3 và Cổng 4 cần duyệt riêng.

Nguyên tắc viết: thiết kế theo **việc của kế toán**, không theo tên bảng. Tên bảng và tên file chỉ xuất hiện ở cột "Dùng lại" để lập trình viên tra.

Nhãn dùng trong tài liệu:
- **[CÓ]**: đã có, dùng lại nguyên.
- **[SỬA]**: có rồi, cần sửa.
- **[MỚI]**: chưa có.
- **[XÁC NHẬN]**: chờ chủ quyết.

---

## 0. Phạm vi P0

| Trong P0 | Ngoài P0 (để sau) |
|---|---|
| Bộ chỉ tiêu tiền thống nhất (mục 2) | Nhập Excel theo lô (P1, làm ngay sau P0) |
| Gắn tài khoản ACB cho mọi khoản chi qua ngân hàng | AI đọc hóa đơn |
| Tách tiền công ty khỏi tiền riêng trên tài khoản kế toán | SePay |
| Trang "Việc của tôi" (mục 3–7) | Chốt tháng có khóa kỳ |
| Màn "Tiền & đối soát" thay Dòng tiền và Sổ quỹ ACB (mục 8) | Dòng hàng mua, phiếu đề nghị mua |
| Lương phải trả cho cả kỳ, duyệt một lần (mục 1.3) | Mobile (chỉ sửa chữ ở P0) |
| Ẩn chức năng cũ khi đã có chỗ thay thế đủ thông tin (mục 11) | |

Ràng buộc giữ nguyên trong P0:
- Kế toán không xin duyệt khoản chi thường.
- IT không có quyền tài chính.
- Không xóa dữ liệu kế toán.
- Không tự chuyển tiền.
- Không bật SePay.
- Không thêm tài khoản ngân hàng.
- Không gộp hai tài khoản.

---

## 1. Ba điểm nghiệp vụ đã sửa

### 1.1 Tiền cấp không phải số dư ngân hàng

**Vấn đề.** Tài khoản nhận tiền là tài khoản **cá nhân** của kế toán. Trên đó có thể có lương của chính kế toán, tiền người thân chuyển, hoặc khoản chi tiêu riêng. Nếu lấy số dư ngân hàng làm "tiền công ty còn lại" thì sẽ sai.

**Code hiện tại đang lẫn hai thứ:**
- `services/bank/cofounder.ts:132,184` tính "Tiền cấp còn lại" = tiền cấp − tiền ra có nhãn chi phí, mua hàng, tạm ứng **hoặc chưa phân loại**.
  - Hiện chưa có nhãn "Khoản riêng", nên khoản chi riêng của kế toán chỉ có thể để chưa phân loại. Khi đó nó bị trừ như tiền công ty đã chi.
  - Công thức cũng bỏ qua tiền vào lại (hoàn ứng, nhà cung cấp hoàn tiền).
- Sổ quỹ ACB cũ (`cashbook.ts`) cộng mọi khoản qua ngân hàng mà không lọc tài khoản (L1 của báo cáo 32).

**Thiết kế đúng: ba con số khác nhau, luôn hiện cạnh nhau.**

| Con số | Ý nghĩa | Ai cần |
|---|---|---|
| **Số dư ngân hàng** | Số ACB đang báo, gồm cả tiền riêng | Đối chiếu với app ACB |
| **Tiền công ty đang quản lý** | Phần tiền trong tài khoản thuộc về công ty | Sếp, kế toán |
| **Tiền riêng trên tài khoản** | Phần còn lại, của kế toán | Chỉ để cho phép đối chiếu khớp; **không hiện chi tiết** từng giao dịch riêng |

Quy tắc kiểm tra:

> **Số dư ngân hàng = Tiền công ty đang quản lý + Tiền riêng trên tài khoản**

Hai vế lệch nhau nghĩa là có dòng sao kê chưa phân loại, sao kê bị sót, hoặc số đầu kỳ sai. Hệ thống hiện số chênh lệch và dẫn tới dòng gây lệch.

**Cần thêm vào hệ thống** (đổi database nhỏ, chỉ thêm, cần duyệt; xem mục 12):
1. **Nhãn sao kê "Khoản riêng"**, dùng cho cả hai chiều vào và ra. Kế toán gắn nhãn này cho giao dịch không liên quan công ty. Khoản riêng không tính vào thu, chi hay tiền công ty.
2. **Nhãn "Hoàn trả người cấp"** (tiền ra). Dùng khi trả lại tiền cho sếp. Khoản này làm giảm tiền công ty đang quản lý nhưng **không** là chi phí. [XÁC NHẬN] có xảy ra không (câu 3, mục 15).
3. **Nhãn "Hoàn ứng / tiền hoàn về"** (tiền vào). Hiện tiền vào chỉ có 4 nhãn (tiền cấp, doanh thu, chuyển nội bộ, chưa phân loại). Khoản nhân viên hoàn ứng 1 triệu về tài khoản đang **không có nhãn đúng**. Kế toán sẽ phải chọn sai là "doanh thu", hoặc để chưa phân loại mãi.
4. **Số đầu kỳ tách đôi** tại ngày chuyển đổi D: "số dư ngân hàng tại D" (đã có ô `openingBalance`) và **"trong đó tiền công ty tại D"** (thêm một ô). Chủ nhập cả hai theo sao kê. Phần còn lại là tiền riêng đầu kỳ.

### 1.2 Tạm ứng: dòng tiền thật khác chi phí cuối cùng

Ví dụ: tạm ứng 4.000.000; quyết toán 3.000.000 chi phí; hoàn lại 1.000.000.

| Bước | Tiền thật qua ngân hàng | Chi phí cuối cùng | Tạm ứng còn treo | Tiền công ty đang quản lý |
|---|---|---|---|---|
| Đưa tạm ứng 4tr | **ra 4tr** | 0 | 4tr | −4tr |
| Quyết toán 3tr bằng chứng từ | **không có** | +3tr | 1tr | không đổi |
| Nhân viên hoàn 1tr | **vào 1tr** | 0 | 0 | +1tr |
| **Tổng** | ra 4tr, vào 1tr | **3tr** | **0** | **−3tr** |

Quy tắc cho người code và cho màn hình:
- **Quyết toán bằng chi phí không tạo dòng tiền.** Bước này chỉ chuyển 3tr từ "đang tạm ứng" sang "chi phí". Code hiện tại đã đúng: `settle` loại EXPENSE chỉ ghi `AccountingSettlement`, không ghi `AccountingMovement` (`workflow.ts:367–414`). **Giữ nguyên.**
- Hoàn tiền tạo một khoản tiền vào loại ADVANCE_RETURN [CÓ]. Dòng sao kê +1tr phải gắn nhãn "Hoàn ứng" (mục 1.1, ý 3) và ghép với khoản đó [MỚI].
- Báo cáo có **hai cột riêng, không cộng lẫn**:
  - "Tiền đã chi ra" theo ngân hàng: 4tr ra, 1tr vào.
  - "Chi phí cuối cùng": 3tr.
- Trên form quyết toán, dòng giải thích: *"Quyết toán không chuyển thêm tiền. Bạn chỉ cho biết 4 triệu đã đưa được dùng vào việc gì."*

### 1.3 Lương: chỉ duyệt một lần

**Hiện tại đang duyệt hai lần:**
1. Chủ (SUPER_ADMIN) duyệt và phát hành kỳ lương (`/admin/payroll/periods/:id/publish`, `requirePayrollAdmin`, `routes/payroll.ts:135`).
2. Kế toán tạo từng hồ sơ lương trong Kế toán. Mỗi hồ sơ **bắt buộc gửi duyệt** và một **người khác** duyệt lại (`workflow.ts:226` "Lương luôn cần người duyệt riêng"; `requireOtherActor`). Trên thực tế người đó chính là chủ, nên chủ duyệt lại từng người một số tiền đã duyệt ở bước 1.

Lần duyệt thứ hai không kiểm soát thêm gì: số tiền đã bị khóa bằng phiếu lương đã phát hành (`payrollSlipId` UNIQUE, số tiền phải bằng `netSalary`).

**Đề xuất phương án A** [XÁC NHẬN]:

| Bước | Ai | Việc |
|---|---|---|
| 1 | Chủ | Duyệt và phát hành kỳ lương. **Lần duyệt duy nhất**, giữ nguyên như hôm nay |
| 2 | Hệ thống | Kế toán bấm **"Tạo lương phải trả cho kỳ này"**. Mỗi phiếu đã phát hành sinh một khoản "Lương phải trả" ở trạng thái **Đã ghi nhận**, không qua gửi duyệt. Bấm lại thì không tạo thêm |
| 3 | Kế toán | Chuyển khoản lương, rồi bấm **"Đã trả"** cho từng người hoặc cả nhóm. Dòng sao kê về thì ghép như khoản chi thường |
| 4 | Hệ thống | Nhắc "N người chưa được trả lương kỳ X" trong "Việc của tôi" |

Điều chỉnh lương sau khi phát hành vẫn đi qua luồng điều chỉnh lương chủ duyệt [CÓ]. Khoản phải trả chỉ đọc lại số mới (`REFRESH_PAYROLL` đã có).

- **Phương án B** (nếu chủ muốn giữ hai lần): giữ duyệt từng khoản, nhưng có nút **"Duyệt cả kỳ"** cho chủ. Một lần bấm duyệt mọi khoản lương của kỳ, có hiện tổng tiền và số người.
- **Đề xuất chọn A.** Phương án A chỉ đổi bước ghi sổ kế toán; quyền duyệt và phát hành kỳ lương của chủ giữ nguyên. Vì phương án A bỏ quy tắc ở `workflow.ts:226`, nó cần chủ đồng ý bằng lời.

---

## 2. Bộ chỉ tiêu tiền thống nhất

Một module tính duy nhất (`metrics`) [MỚI]. Web, mobile và thông báo đều đọc từ đây. Mọi số đều có ba thông tin đi kèm:
- **tính đến ngày nào**: ngày của dòng sao kê mới nhất;
- **nguồn**;
- **trạng thái**: "đủ dữ liệu" hoặc "chưa tính được vì…".

Phạm vi tính: tài khoản kế toán, từ ngày chuyển đổi D. Tiền mặt chưa tính, chờ câu 3 ở mục 15.

| Mã | Tên hiện trên màn hình | Cách tính, nói bằng lời | Không hiện số khi |
|---|---|---|---|
| S1 | **Tiền đã cấp** | Tổng dòng tiền vào đã xác nhận "đúng là tiền cấp" | — (luôn hiện; kèm "x khoản chờ xác nhận") |
| S2 | **Tiền công ty đã chi ra** | Tổng dòng tiền ra mang nhãn chi phí, mua hàng, tạm ứng, lương hoặc trả nợ; tách theo nhóm | Còn dòng tiền ra chưa phân loại |
| S3 | **Tiền công ty thu về** | Hoàn ứng + doanh thu + nhà cung cấp hoàn tiền | Còn dòng tiền vào chưa phân loại |
| S4 | **Tiền công ty đang quản lý** | Tiền công ty tại D + S1 + S3 − S2 − hoàn trả người cấp | Thiếu số đầu kỳ tại D, hoặc S2/S3 bị chặn |
| S5 | **Số dư ngân hàng** | Số dư của dòng sao kê mới nhất | Chưa có sao kê nào có số dư |
| S6 | **Tiền riêng trên tài khoản** | Tiền riêng tại D + vào riêng − ra riêng | Thiếu số đầu kỳ |
| S7 | **Chênh lệch** | S5 − (S4 + S6). Phải bằng 0 | Một trong ba số bị chặn |
| S8 | **Chi phí cuối cùng** | Chi phí + mua hàng + lương đã ghi + phần tạm ứng đã quyết toán. **Không** gồm tạm ứng chưa quyết toán | — |
| S9 | **Tạm ứng còn treo** | Đã đưa − đã quyết toán − đã hoàn, theo người và theo số ngày | — |
| S10 | **Đã ghi nhưng chưa thấy trên sao kê** | Khoản chi hoặc thu chuyển khoản đã ghi, chưa ghép với dòng sao kê nào | — |
| S11 | **Dự kiến còn lại** | S4 − tiền ra trong S10 + tiền vào trong S10 | Khi S4 bị chặn |

Kiểm tra bằng ví dụ:
- **Sếp cấp 50tr, chi 3tr vật tư, kế toán nhận 2tr lương riêng:**
  - Tiền công ty tại D = 0.
  - S1 = 50tr, S2 = 3tr, S3 = 0, nên S4 = 47tr.
  - Tiền riêng tại D = 0, vào riêng 2tr, nên S6 = 2tr.
  - S5 = 49tr, nên S7 = 49 − (47 + 2) = 0. Khớp.
- **Kế toán quên phân loại dòng +2tr lương riêng:** S3 bị chặn với lý do "1 dòng tiền vào chưa phân loại: +2.000.000 ngày 04/11". S4 không hiện số. Hệ thống **không** đoán.
- **Tạm ứng ở mục 1.2:** S2 +4tr, S3 +1tr, nên S4 −3tr; S8 +3tr; S9 = 0.

Thay thế công thức cũ: "Tiền cấp còn lại" ở `cofounder.ts:184` và "Số dư Sổ quỹ" ở `cashbook.ts` đều chuyển sang đọc S4, S5, S7. Nhãn A–F của báo cáo 32 ứng với: A = S1, C = S4, E = S5, F = S7.

---

## 3. Kế toán mới đăng nhập sẽ thấy gì

**Đường đi.** Đăng nhập, hệ thống mở thẳng **Kế toán › Việc của tôi** (`/accounting`, thay tab "Tổng quan" hiện tại). Chủ (SUPER_ADMIN) đăng nhập thì mở **Tiền & đối soát** (mục 8). Chủ vẫn bấm được sang "Việc của tôi" để xem các việc chờ mình.

**Lần đầu mở** (cờ theo người dùng, lưu trên máy): một hộp nhỏ "Lần đầu dùng? Xem 3 bước, 1 phút" với ba ý:
1. Mỗi sáng nhập sao kê.
2. Làm việc trong danh sách từ trên xuống.
3. Cuối ngày xem ô kiểm tra.

Có nút "Bỏ qua". Dùng lại `GuidePanel` / `VisualGuide` [CÓ].

```
┌ Kế toán ─────────────────────────────────────────────────────────────────────────────────────┐
│ [Việc của tôi] Tiền & đối soát · Sao kê · Hồ sơ thu chi · Báo cáo · Thiết lập                 │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ Chào [Tên kế toán] · Thứ Tư 05/11/2026            Sao kê mới nhất: 04/11/2026 (hôm qua)        │
│                                                                                              │
│ ┌ Tiền công ty đang quản lý ─┐ ┌ Việc cần làm hôm nay ─┐ ┌ Chưa đối soát ─────────┐          │
│ │ 47.000.000 đ                │ │ 6 việc                 │ │ 3 dòng · 1.250.000 đ    │          │
│ │ tính đến sao kê 04/11       │ │ 2 việc quá hạn         │ │ cần xong trước cuối ngày│          │
│ │ [Xem chi tiết]              │ │                        │ │ [Xem]                   │          │
│ └─────────────────────────────┘ └────────────────────────┘ └─────────────────────────┘          │
│                                                                                              │
│ HÔM NAY CẦN LÀM — làm từ trên xuống                                                          │
│  1  Nhập sao kê ACB                    Chưa nhập từ 04/11            [Nhập sao kê]           │
│  2  Xác nhận tiền sếp chuyển           1 khoản +50.000.000 ngày 04/11 [Xác nhận]             │
│  3  Phân loại dòng sao kê              3 dòng (1 vào, 2 ra)          [Phân loại]             │
│  4  Ghi sổ dòng đã phân loại           2 dòng                        [Ghi sổ]                │
│  5  Bổ sung chứng từ                   1 khoản quá 7 ngày            [Bổ sung]               │
│  6  Trả lương kỳ 10/2026               4 người chưa trả              [Xem danh sách]         │
│  ─ Ẩn dòng có số 0. Hết việc → "Xong việc hôm nay ✓" ─                                        │
│                                                                                              │
│ TÔI MUỐN…                                                                                     │
│ [Ghi khoản chi] [Ghi khoản thu] [Sếp vừa chuyển tiền] [Đưa tạm ứng] [Mua hàng] [Nhập sao kê] │
│                                                                                              │
│ KIỂM TRA CUỐI NGÀY (hệ thống tự đánh dấu)        KIỂM TRA CUỐI THÁNG (hiện từ ngày 25)        │
│  ✓ Sao kê đã nhập đến hôm qua                    ○ Mọi dòng tháng 11 đã phân loại            │
│  ✗ Còn 3 dòng chưa phân loại                     ○ Chênh lệch = 0 tại ngày cuối tháng        │
│  ✓ Chênh lệch = 0                                ○ Tạm ứng treo đã có giải trình              │
│  ✓ Khoản thiếu chứng từ đều có lý do             ○ Công nợ đến hạn đã xem                     │
│                                                  [Tải báo cáo tháng gửi sếp]                  │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

Màn hình hẹp hoặc điện thoại: ba ô số xếp dọc; danh sách giữ thứ tự; các nút "Tôi muốn…" thành lưới 2 cột.

**Ô kiểm tra do hệ thống tự đánh dấu**, kế toán không tự tick. Ô ✗ bấm được, dẫn tới chỗ cần làm. Bản P0 **không** có nút "Chốt tháng" khóa sổ, vì việc khóa kỳ đang chờ chủ quyết. Thay vào đó là nút tải báo cáo tháng.

---

## 4. "Hôm nay cần làm": từng dòng

Thứ tự cố định theo **phụ thuộc**: phải có sao kê mới phân loại được, phải phân loại mới ghi sổ được. Không xếp theo mức độ to nhỏ.

| # | Dòng hiện | Hiện khi | Nút → dẫn tới | Nguồn dữ liệu | Trạng thái |
|---|---|---|---|---|---|
| 1 | Nhập sao kê ACB | Ngày giao dịch mới nhất đã nhập < hôm qua (bỏ qua Chủ nhật nếu ACB không có giao dịch) | Mở hộp "Nhập sao kê" đã chọn sẵn tài khoản kế toán | `GET /bank/imports` | [SỬA] thêm điều kiện |
| 2 | Xác nhận tiền sếp chuyển | Có dòng tiền vào được gợi ý là tiền cấp | Hộp xác nhận tiền cấp trên Tiền & đối soát | gợi ý trong `funding.ts` | [CÓ] dời chỗ hiện |
| 3 | Phân loại dòng sao kê | Có dòng chưa phân loại | Sao kê › "Chưa phân loại", lọc sẵn | `/bank/worklist` unclassified | [CÓ] |
| 4 | Ghi sổ dòng đã phân loại | Dòng đã phân loại thu/chi nhưng chưa có hồ sơ | Sao kê › "Chưa ghi sổ" | `/bank/worklist` classifiedNotBooked | [CÓ] |
| 5 | Khoản đã ghi chưa thấy trên sao kê | Khoản chuyển khoản quá 3 ngày chưa ghép | Sao kê › "Chưa thấy trên ngân hàng" | recordsMissingOnBank | [CÓ] |
| 6 | Bổ sung chứng từ | Khoản chi không có chứng từ và không có lý do, quá N ngày | Hồ sơ, mở sẵn phần chứng từ | hồ sơ + chứng từ | [MỚI] nhóm việc |
| 7 | Trả lương kỳ X | Có khoản lương phải trả chưa trả | Lương phải trả của kỳ | hồ sơ PAYROLL | [SỬA] theo 1.3 |
| 8 | Tạm ứng quá hạn | Tạm ứng treo quá N ngày | Tạm ứng, lọc theo người | SETTLEMENT + số ngày | [SỬA] thêm số ngày |
| 9 | Công nợ đến hạn | Nợ phải trả hoặc phải thu đến hạn trong 7 ngày, hoặc đã quá hạn | Công nợ | DEBT_DUE | [CÓ] |
| 10 | Hồ sơ bị trả lại / bản nháp | Có hồ sơ bị trả lại hoặc bản nháp của mình | Hồ sơ đó | RETURNED, DRAFT | [CÓ] |
| 11 | Điều chỉnh lương đang chờ chủ | Có điều chỉnh mình đã gửi | Chỉ để biết, không có nút làm | PAYROLL_ADJUSTMENT_WAITING | [CÓ] |

**Dòng riêng của chủ** (chỉ SUPER_ADMIN thấy, đặt trên cùng):
- Điều chỉnh lương chờ duyệt.
- Kỳ lương chờ phát hành.
- Chênh lệch khác 0 quá 2 ngày.

N ngày cho dòng 6 và 8: đề xuất 7, chờ câu 4 ở mục 15.

---

## 5. Mỗi nút bấm dẫn đến nghiệp vụ nào

### 5.1 Sáu nút "Tôi muốn…"

| Nút | Nghiệp vụ | Mở ra | Các bước người làm | Kết quả trong sổ | Dùng lại |
|---|---|---|---|---|---|
| **Ghi khoản chi** | Chi phí vận hành | Form 4 bước, mục đích "Vận hành" | Người nhận → số tiền, ngày, cách trả → chứng từ → xem lại, **Ghi nhận** | Hồ sơ chi, Đã ghi nhận; khoản tiền ra gắn tài khoản kế toán | `EntryWizard` [SỬA: thêm tài khoản] |
| **Ghi khoản thu** | Doanh thu, hoặc khách trả nợ | Form 4 bước, loại Thu | Như trên | Hồ sơ thu | `EntryWizard` [CÓ] |
| **Sếp vừa chuyển tiền** | Nhận tiền cấp | Có sao kê: danh sách dòng tiền vào gợi ý là tiền cấp. Chưa có sao kê: hộp nhập sao kê trước | Chọn dòng → xem bằng chứng → **Đúng là tiền cấp** | Tiền đã cấp tăng; **không** thành doanh thu | `CashflowLive` hộp xác nhận [CÓ] |
| **Đưa tạm ứng** | Tạm ứng | Form 4 bước, loại Tạm ứng | Người nhận → số tiền → ghi nhận | Tạm ứng treo tăng; chi phí không đổi | `EntryWizard` [CÓ] |
| **Mua hàng** | Mua hàng, trả ngay hoặc ghi nợ | Câu hỏi đầu tiên: "Trả tiền ngay hay mua nợ?" | Trả ngay: như "Ghi khoản chi", mục đích Mua hàng. Mua nợ: hồ sơ nợ phải trả, bắt buộc có hạn trả | Chi phí mua hàng, hoặc công nợ phải trả | `EntryWizard` [SỬA: thêm câu hỏi đầu] |
| **Nhập sao kê** | Đưa sao kê ACB vào | Hộp nhập, đã chọn sẵn tài khoản kế toán | Kéo file Excel → xem trước → **Nhập** | Dòng sao kê mới | `StatementImportPanel` [SỬA: bỏ ô gõ tên tài khoản tự do] |

### 5.2 Nút trên từng dòng sao kê

| Nút | Hiện khi | Việc |
|---|---|---|
| **Chọn loại** | Dòng chưa phân loại | Danh sách nhãn theo chiều tiền, mỗi nhãn có một câu giải thích (`labelMeaning` [CÓ]), thêm 3 nhãn mới ở 1.1 |
| **Tạo hồ sơ** | Đã phân loại chi, thu, mua hàng hoặc tạm ứng | Một bước, điền sẵn từ dòng sao kê (`/bank/:id/create-entry` [CÓ]) |
| **Khớp với hồ sơ có sẵn** | Như trên | Danh sách gợi ý cùng số tiền, cùng chiều, ±10 ngày (`candidates` [CÓ]) |
| **Gỡ khớp** | Đã ghép | Bắt buộc ghi lý do, lưu lịch sử (`unmatch` [CÓ]) |
| **Đổi loại** | Đã phân loại, chưa ghi sổ | Như "Chọn loại", lưu lịch sử. Đã ghi sổ thì phải gỡ khớp trước |

### 5.3 Nút trên hồ sơ

| Nút | Hiện khi | Việc |
|---|---|---|
| **Ghi nhận** | Bản nháp hoặc bị trả lại | Ghi trực tiếp, không chờ duyệt (lương: xem 1.3) |
| **Đã trả / đã thu** | Hồ sơ còn tiền chưa trả | Ghi khoản tiền, mặc định tài khoản kế toán |
| **Quyết toán** | Tạm ứng còn treo | Chọn "bằng chứng từ chi phí" hoặc "nhận lại tiền" (1.2) |
| **Thêm chứng từ** | Mọi lúc | Ảnh hoặc PDF; ảnh chuyển khoản được AI đọc giúp |
| **Ghi sai? Sửa thế nào** | Mọi lúc | Mở hướng dẫn sửa đúng theo trạng thái (mục 7.2) |
| **Điều chỉnh** | Đã ghi nhận | Bút toán đảo có lý do, không xóa (`AccountingAdjustment` [CÓ]) |

---

## 6. Dữ liệu tự điền và chỗ phải xác nhận tay

### 6.1 Hệ thống tự điền (người vẫn sửa được)

| Ô | Điền gì | Lấy từ |
|---|---|---|
| Tài khoản chi/nhận | Tài khoản kế toán | Tài khoản đánh dấu "tính vào sổ công ty" [MỚI ở form] |
| Ngày | Hôm nay; tạo từ sao kê thì lấy ngày giao dịch | Đồng hồ / dòng sao kê |
| Số tiền, mã giao dịch, nội dung | Từ dòng sao kê | `bankPosting` [CÓ] |
| Người nhận | Người nhận lần trước có cùng tên trên sao kê; hoặc người dùng nhiều nhất | `parties` [CÓ] |
| Nhóm chi phí | Nhóm của lần gần nhất cho cùng người nhận | [MỚI] gợi ý |
| Mục đích | Theo nút đã bấm ("Mua hàng" thì mục đích Mua hàng) | Nút |
| Số tiền lương | Thực lãnh trên phiếu đã phát hành, **khóa không sửa** | Phiếu lương [CÓ] |
| Tạm ứng quyết toán | Số còn treo | `totals` [CÓ] |
| Thông tin từ ảnh chuyển khoản | Số tiền, ngày, mã; ô AI không chắc thì tô vàng | `receiptScan` [CÓ] |

### 6.2 Luôn phải người xác nhận

Hệ thống **không bao giờ** tự làm những việc sau:
1. Coi một dòng tiền vào là tiền cấp. Luôn cần bấm "Đúng là tiền cấp"; bằng chứng yếu thì phải tick thêm "Tôi đã tự kiểm tra" [CÓ].
2. Gắn nhãn "Khoản riêng". Luôn do kế toán chọn, kèm một câu xác nhận: *"Khoản này không liên quan công ty và sẽ không tính vào thu chi."*
3. Ghép dòng sao kê với hồ sơ, kể cả khi chỉ có một gợi ý.
4. Ghi nhận hồ sơ, hoặc quyết toán tạm ứng.
5. Số dư đầu kỳ, và phần tiền công ty trong đó (chủ nhập).
6. Bỏ qua cảnh báo trùng. Phải bấm "Vẫn ghi, đây là khoản khác".
7. Ghi khi thiếu chứng từ. Phải ghi lý do.
8. Gỡ khớp, điều chỉnh, hủy. Phải ghi lý do.

---

## 7. Khi thao tác sai, hệ thống hướng dẫn thế nào

### 7.1 Chặn trước khi sai

| Tình huống | Hệ thống nói gì | Dẫn đi đâu |
|---|---|---|
| Ghi khoản chi giống khoản đã có (cùng người, tiền, ngày gần) | "Có thể bạn đã ghi khoản này rồi: [tên] ngày [x], [tiền]." | Nút **Mở khoản cũ** / **Vẫn ghi, đây là khoản khác** |
| Xác nhận tiền cấp cho dòng đã xác nhận (hai tab) | "Khoản này đã được xác nhận là tiền cấp lúc [giờ] bởi [người]. Không cộng thêm." | Tải lại |
| Nhập lại file sao kê đã nhập | "File này có 42 dòng đã có trong hệ thống. Chỉ nhập 3 dòng mới." | Xem trước, tô xám dòng trùng |
| Nhập sao kê của tài khoản khác | "Số tài khoản trong file (…1234) khác tài khoản đã chọn (…5678)." | Chọn lại tài khoản |
| Chuỗi số dư bị đứt sau khi nhập | "Có thể thiếu giao dịch từ [ngày] đến [ngày]: số dư không liền nhau." | Nhập thêm sao kê đoạn đó |
| Quyết toán vượt số còn treo | "Tạm ứng của [người] chỉ còn treo 1.000.000. Không quyết toán được 3.000.000." | Sửa số |
| Chọn nhãn "Doanh thu" cho dòng có nội dung "hoan ung" hoặc tên nhân viên | "Có phải nhân viên hoàn tạm ứng? Nên chọn **Hoàn ứng**." | Gợi ý, không chặn |
| Tự ghi chi lương bằng tay khi kỳ đã có khoản lương phải trả | "Lương kỳ 10 của [người] đã có khoản phải trả. Bấm **Đã trả** trên khoản đó thay vì ghi chi mới." | Mở khoản lương |
| Kế toán bấm vào chỗ duyệt kỳ lương | "Chỉ chủ duyệt và phát hành kỳ lương. Bạn có thể gửi điều chỉnh." | Nút gửi điều chỉnh |
| Ghi chi qua ngân hàng mà chưa có tài khoản nào được khai báo | "Chưa có tài khoản kế toán. Nhờ chủ khai báo ở Thiết lập › Tài khoản." | Link Thiết lập (chủ) |

Mọi câu báo lỗi theo khuôn: **chuyện gì xảy ra + bấm gì để sửa**. Không hiện mã kỹ thuật. Mã lỗi của API được dịch ở web, trong `postErrors` và `explainError` [CÓ, mở rộng].

### 7.2 Sửa sau khi đã sai: nút "Ghi sai? Sửa thế nào"

Nội dung hiện theo trạng thái của hồ sơ:

| Trạng thái hồ sơ | Hướng dẫn |
|---|---|
| Bản nháp | "Sửa trực tiếp rồi bấm Ghi nhận." |
| Đã ghi nhận, chưa ghép sao kê | "Bấm **Điều chỉnh** để ghi bút toán đảo có lý do, rồi ghi lại đúng. Không xóa." |
| Đã ghép sao kê | "Bước 1: **Gỡ khớp** (ghi lý do). Bước 2: **Điều chỉnh**. Bước 3: ghi lại và ghép lại." |
| Dòng sao kê phân loại nhầm, chưa ghi sổ | "Bấm **Đổi loại**." |
| Xác nhận nhầm là tiền cấp | "Cần chủ gỡ, vì tiền cấp ảnh hưởng báo cáo cho sếp." [XÁC NHẬN] ai được gỡ |

---

## 8. Màn "Tiền & đối soát" (thay Dòng tiền, giữ đủ thông tin cho sếp)

Đường dẫn giữ nguyên `/accounting/cashflow`. Tên trên menu đổi từ "Dòng tiền" thành **"Tiền & đối soát"**. Đây là trang đầu của chủ.

```
┌ TIỀN ĐI TỪ ĐÂU ĐẾN ĐÂU (tính đến sao kê 04/11/2026) ─────────────────────────────────────────┐
│  Người cấp (…1234)  ──50.000.000──▶  Tài khoản kế toán (…5678)  ──3.000.000──▶  Chi cho công ty │
│                                                    │                                         │
│                                                    └─ đang giữ cho công ty: 47.000.000          │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
┌ Tiền đã cấp ───┐ ┌ Tiền công ty đã chi ┐ ┌ Tiền công ty đang quản lý ┐ ┌ Số dư ngân hàng ───┐
│ 50.000.000 S1  │ │ 3.000.000 S2        │ │ 47.000.000 S4               │ │ 49.000.000 S5       │
│ 1 khoản chờ XN │ │ theo nhóm ▸         │ │ dự kiến 45.500.000 (S11)    │ │ trong đó riêng: S6  │
└────────────────┘ └─────────────────────┘ └─────────────────────────────┘ │ Chênh lệch: 0 ✓ S7  │
                                                                           └─────────────────────┘
TIỀN ĐÃ CHI THEO NHÓM     Chi phí · Mua hàng · Lương · Tạm ứng (đưa / quyết toán / hoàn) · Trả nợ
CHI PHÍ CUỐI CÙNG (S8)    tách riêng với tiền đã chi; tạm ứng chưa quyết toán không tính
LỊCH SỬ TIỀN CẤP          từng lần: ngày, số tiền, bằng chứng, ai xác nhận, lúc nào         [CÓ]
GỢI Ý TIỀN CẤP CHỜ XÁC NHẬN   cặp chân ra / chân vào, mức bằng chứng                         [CÓ]
LỊCH SỬ ĐỐI SOÁT          theo ngày: số dòng nhập, đã phân loại, đã ghép, chênh lệch cuối ngày [MỚI]
NHẬT KÝ                   ai ghép, gỡ khớp, đổi loại, xác nhận tiền cấp; lọc theo người      [CÓ dữ liệu]
TRẠNG THÁI SAO KÊ         nhập tay hay tự động, lần nhập gần nhất, chuỗi số dư liền/đứt      [CÓ]
```

**Lịch sử đối soát** [MỚI] chỉ đọc, tính từ dữ liệu có sẵn, không cần bảng mới. Mỗi ngày một dòng: ngày · số dòng sao kê · đã phân loại · đã ghép hoặc ghi sổ · số dư ngân hàng cuối ngày · tiền công ty cuối ngày · chênh lệch. Bấm vào một ngày thì xem các dòng của ngày đó.

**Đối chiếu đủ thông tin** (điều kiện để ẩn màn cũ ở mục 11):

| Thông tin ở màn cũ | Ở màn mới |
|---|---|
| Dòng tiền: tổng vào/ra theo tài khoản, số dư ngân hàng | Ô S5 + bảng theo tài khoản |
| Dòng tiền: các khoản chi đã xác minh, còn chưa quyết toán | S2 theo nhóm, S9 |
| Dòng tiền: cặp gợi ý tiền cấp, hộp xác nhận | Giữ nguyên khối |
| Dòng tiền: danh sách tiền cấp | Lịch sử tiền cấp |
| Dòng tiền: kết nối ngân hàng / đồng bộ | Trạng thái sao kê |
| Sổ quỹ ACB: số dư, danh sách thu chi theo ngày, xuất Excel | S4/S5 + lịch sử đối soát + nút **Xuất Excel** (dùng lại `cashbookExport` với dữ liệu đúng tài khoản) |
| Báo cáo chủ: tiền cấp, đã chi, còn lại, chưa quyết toán | S1, S2, S4, S9; Báo cáo đọc cùng `metrics` |

---

## 9. Menu mới

| Menu mới | Đường dẫn | Thay cho | Ai mở đầu tiên |
|---|---|---|---|
| **Việc của tôi** | `/accounting` | "Tổng quan" (`TaskInbox`) + đếm của "Cần xử lý" | Kế toán |
| **Tiền & đối soát** | `/accounting/cashflow` | "Dòng tiền" + phần số dư của "Sổ quỹ ACB" | Chủ |
| **Sao kê** | `/accounting/bank` | "Đối soát" + "Cần xử lý" (`/accounting/worklist` vẫn mở được, dẫn về cùng nội dung) | — |
| **Hồ sơ thu chi** | `/accounting` (module) | "Hồ sơ": bốn mục con Thu & Chi · Tạm ứng · Công nợ · Lương phải trả [CÓ] | — |
| **Báo cáo** | `/accounting/cofounder` | Giữ, đọc `metrics` | — |
| **Thiết lập** | `/accounting/accounts` | Giữ; thêm "Số đầu kỳ tại ngày D" | Chủ |

Menu giảm từ 8 mục xuống 6. Không đường dẫn cũ nào bị hỏng.

---

## 10. Code hiện có được dùng lại

| Thành phần | File | Dùng vào | Sửa gì |
|---|---|---|---|
| Khung tab Kế toán | `AccountingShell.tsx` | Menu mới | Đổi `ACCOUNTING_SECTIONS` (nhãn, thứ tự); trang đầu theo vai trò |
| Hộp việc | `TaskInbox.tsx` + `GET /accounting/tasks` | Việc của tôi | Thêm nhóm 1, 2, 6, 7; thứ tự theo mục 4; nối số việc của sao kê |
| Danh sách sao kê cần xử lý | `BankWorklist.tsx`, `worklistLogic.ts` | Sao kê | Thêm 3 nhãn; lọc theo nhóm khi đi từ Việc của tôi |
| Nhập sao kê | `StatementImportPanel.tsx`, `statementImport.ts` | Nút "Nhập sao kê" | Chọn sẵn tài khoản kế toán; bỏ ô tên tự do |
| Đối soát | `BankReconciliation.tsx` | Sao kê | Gộp với BankWorklist thành hai mục con |
| Dòng tiền | `CashflowLive.tsx`, `cashflowLogic.ts` | Tiền & đối soát | Thêm khối số S1–S11, lịch sử đối soát |
| Báo cáo chủ | `CofounderDashboard.tsx`, `cofounderLogic.ts`, `services/bank/cofounder.ts` | Báo cáo | Đổi "Tiền cấp còn lại" sang S4; thêm S6, S7 |
| Form 4 bước | `EntryWizard.tsx`, `entryForm.ts` | 5 nút "Tôi muốn…" | Thêm ô tài khoản; câu hỏi đầu cho Mua hàng |
| Bước tiếp theo | `nextStep.ts` | Gợi ý trên hồ sơ | Thêm câu cho tạm ứng (1.2) |
| Bốn trạng thái | `FourStatusBar.tsx` | Hồ sơ | Giữ |
| Lịch sử | `HistoryTrail.tsx` | Nhật ký | Giữ |
| Đọc ảnh | `ReceiptScan.tsx`, `receiptScan.ts` | Chứng từ | Giữ |
| Xuất Excel | `cashbookExport.ts` | Tiền & đối soát | Đổi nguồn dữ liệu sang đúng tài khoản |
| Hướng dẫn | `GuidePanel`, `VisualGuide`, `/accounting/guide` | Lần đầu dùng, "Ghi sai?" | Thêm nội dung |
| Tiền cấp | `services/bank/funding.ts` | Nút "Sếp vừa chuyển tiền" | Giữ |
| Tạo hồ sơ từ sao kê | `bankPosting.ts` | Ghi sổ | Thêm nhãn Hoàn ứng → ghép khoản hoàn |
| Quy trình hồ sơ | `services/accounting/workflow.ts` | Mọi hồ sơ | Lương theo 1.3 (nếu chủ chọn A) |
| Số dư theo tài khoản | `bookBalances` trong `cofounder.ts` | `metrics` | Tách công ty / riêng |

**Phần làm mới:**
- `metrics` (một file dịch vụ cùng một API chỉ đọc).
- Nhóm việc "thiếu chứng từ" và "chưa nhập sao kê".
- Khối lịch sử đối soát.
- Nút tạo lương phải trả cho cả kỳ.

---

## 11. Chức năng cũ cần ẩn, và điều kiện ẩn an toàn

Quy tắc ẩn:
- Chỉ **bỏ khỏi menu**.
- Đường dẫn cũ vẫn mở được, kèm dòng thông báo trên đầu.
- **Không xóa dữ liệu, không xóa bảng.**
- Chỉ ẩn sau khi màn thay thế đã hiện đủ thông tin (bảng mục 8) và chủ đã xem.

| Chức năng | Ẩn khi | Sau khi ẩn |
|---|---|---|
| **Sổ quỹ ACB** (`/accounting/cashbook`) | Tiền & đối soát có S4, S5, S7 và xuất Excel đúng tài khoản | Thông báo "Sổ cũ, chỉ để tra cứu. Số đúng ở Tiền & đối soát". Ẩn nút ghi mới và nút đặt số dư |
| **Nhập sao kê gõ tên tài khoản tự do** (`bank.ts importStatement`) | Đã khai báo tài khoản kế toán | Chỉ còn đường nhập theo tài khoản |
| **Tab "Cần xử lý"** | Việc của tôi + Sao kê có đủ các nhóm | Đường dẫn dẫn về Sao kê |
| **Tab "Tổng quan"** | Việc của tôi chạy | Thay tại chỗ |
| **Nút "Gửi duyệt" cho khoản thường** | Chủ trả lời câu 8 (tài liệu 33) | Chỉ còn "Ghi nhận"; hồ sơ đang chờ duyệt cũ vẫn xử lý được |
| **Duyệt từng khoản lương** | Chủ chọn phương án A (1.3) | Khoản lương cũ đang chờ duyệt vẫn duyệt được, không bị kẹt |
| **"Dòng tiền"** | **Không ẩn.** Chỉ đổi tên và mở rộng | — |

---

## 12. Thay đổi backend trong P0

| # | Việc | File chính | Database | Rủi ro | Cần duyệt |
|---|---|---|---|---|---|
| B1 | `metrics` chỉ đọc (S1–S11) + API `GET /accounting/metrics` | dịch vụ mới; `cofounder.ts` đọc lại | Không đổi | Thấp: chỉ đọc | Cổng 1 |
| B2 | Khoản chi/thu BANK nhập tay phải có tài khoản; mặc định tài khoản kế toán | `workflow.ts`, `EntryWizard` | Không đổi (`accountId` đã có) | Trung bình: hồ sơ cũ không có tài khoản vẫn hiện "chưa gắn" | Cổng 2 |
| B3 | Ba nhãn mới (Khoản riêng, Hoàn trả người cấp, Hoàn ứng) | `bankStatements.ts`, `worklistLogic.ts` | **Migration nhỏ**: nới CHECK, chỉ thêm giá trị | Thấp: không sửa dòng cũ | Cổng 3 |
| B4 | Ô "tiền công ty tại D" | `accounts.ts`, `AccountCatalog` | **Migration nhỏ**: thêm một cột cho phép trống | Thấp | Cổng 3 |
| B5 | Nhóm việc mới trong `/accounting/tasks` | `routes/accounting.ts` | Không đổi | Thấp | Cổng 2 |
| B6 | Tạo lương phải trả cho cả kỳ; duyệt một lần | `workflow.ts:226`, `/payroll-sources` | Không đổi | Trung bình: đụng quy tắc lương | Cổng 4 + chủ chọn A/B |

B3 và B4 gộp làm **một migration**, chỉ thêm, không sửa hay xóa dữ liệu. Kiểm tra trước trên Postgres cục bộ, rồi deploy theo quy trình đã biết. Không chạy gì trên production ngoài migration đã được duyệt.

---

## 13. Thứ tự làm và cổng duyệt

| Cổng | Nội dung | Điều kiện mở |
|---|---|---|
| **0** | Chủ trả lời câu 1–5 ở mục 15 | — |
| **1** | B1 `metrics` + Tiền & đối soát hiện S1–S11 (chưa ẩn gì) | Chủ cho phép sửa code |
| **2** | Việc của tôi + menu mới + B2 + B5 | Cổng 1 xong, chủ xem màn thật |
| **3** | Migration B3 + B4 | Chủ duyệt migration riêng |
| **4** | Lương một lần duyệt (B6) | Chủ chọn A hoặc B bằng lời |
| **5** | Ẩn chức năng cũ (mục 11) | Chủ xem bảng đối chiếu mục 8 trên màn thật |
| Sau P0 | Nhập Excel theo lô (P1) | — |

Mỗi cổng có: test tự động trên Postgres cục bộ, ảnh màn hình, và cách quay lại (rollback). Web tự deploy khi xong, theo lệ đã có. **Cổng 3 và 4 không tự deploy khi chưa có lời duyệt.**

Trước Cổng 2 nên làm **bản vẽ màn hình** (Claude Design) cho "Việc của tôi" và "Tiền & đối soát", để Kế toán trưởng duyệt hình trước khi code.

---

## 14. Test và nghiệm thu P0

| # | Kịch bản | Kết quả đúng |
|---|---|---|
| 1 | Sếp chuyển 50tr; nhập sao kê; xác nhận tiền cấp | S1 +50tr; S4 +50tr; doanh thu không đổi |
| 2 | Xác nhận cùng dòng lần nữa từ tab khác | Báo đã xác nhận; S1 không đổi |
| 3 | Kế toán nhận 2tr lương riêng; gắn "Khoản riêng" | S4 không đổi; S6 +2tr; S7 = 0 |
| 4 | Dòng +2tr để chưa phân loại | S3, S4 không hiện số, có lý do và link tới dòng; việc số 3 hiện trong Việc của tôi |
| 5 | Ghi chi 3tr vật tư có ảnh, rồi dòng sao kê −3tr về | Khoản có tài khoản kế toán; gợi ý ghép; sau ghép thành "Đã đối soát"; S2 +3tr |
| 6 | Tạm ứng 4tr → quyết toán 3tr → hoàn 1tr (dòng +1tr gắn "Hoàn ứng") | Sao kê có đúng 2 dòng (−4tr, +1tr); **không có dòng −3tr**; S8 +3tr; S9 = 0; S4 −3tr |
| 7 | Quyết toán 5tr khi chỉ còn treo 1tr | Bị chặn với câu ở 7.1 |
| 8 | Kỳ lương phát hành; bấm "Tạo lương phải trả" hai lần | Mỗi phiếu một khoản, trạng thái Đã ghi nhận, **không** có bước duyệt (phương án A) |
| 9 | Ghi chi lương bằng tay cho người đã có khoản lương phải trả | Cảnh báo ở 7.1, dẫn tới khoản lương |
| 10 | Sao kê thiếu một ngày | Cảnh báo chuỗi số dư đứt; S7 khác 0 có giải thích |
| 11 | Kế toán mới đăng nhập lần đầu | Mở Việc của tôi; thấy hướng dẫn 3 bước; tự làm được test 1, 5, 6 mà không hỏi |
| 12 | Chủ đăng nhập | Mở Tiền & đối soát; thấy đủ các khối ở mục 8 |
| 13 | IT đăng nhập | Không thấy menu Kế toán; API kế toán trả 403 |
| 14 | Mở `/accounting/cashbook` sau Cổng 5 | Vẫn mở được, có thông báo; dữ liệu cũ còn nguyên |
| 15 | So số trên Tiền & đối soát, Báo cáo và mobile cùng ngày | Cùng một số |

---

## 15. Câu hỏi chặn P0 (cần chủ trả lời ở Cổng 0)

1. **Ngày chuyển đổi D.** Tại D: số dư ACB của tài khoản kế toán theo sao kê, và **trong đó bao nhiêu là tiền công ty**?
2. **Bốn số cuối** của tài khoản người cấp và tài khoản kế toán.
3. **Tài khoản kế toán có giao dịch riêng không?** Có hoàn tiền về người cấp không? Có chi tiền mặt không?
4. **Số ngày nhắc** cho tạm ứng treo và chứng từ thiếu (đề xuất 7).
5. **Lương:** chọn phương án A (duyệt một lần ở kỳ lương) hay B (giữ hai lần, có nút duyệt cả kỳ)?

Các câu còn lại của tài liệu 33 (khóa kỳ, dòng hàng mua, phiếu đề nghị mua, bản chất khoản cấp) **không chặn P0**.

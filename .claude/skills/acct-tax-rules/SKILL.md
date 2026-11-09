---
name: acct-tax-rules
description: "Quy tắc kế toán và thuế áp cho Bảo Long (công ty nhỏ, Thông tư 133, thu gom bao gói thuốc BVTV cho nhà nước, mua phế liệu) kèm nguồn trong docs/accounting-research, và cách xét từng phát hiện của soát sổ: confirmed / refuted / cần người xem. Agent acct-advisor dùng; dùng cả khi chủ hỏi một câu nghiệp vụ kế toán, thuế. Không thay ý kiến của dịch vụ kế toán hay cơ quan thuế."
---

# Quy tắc kế toán, thuế và cách xét phát hiện

Nguồn chính là các ghi chú nghiên cứu đã có trong repo (đọc phần **Takeaway** và **Gaps** của mục được dẫn). Khi ghi chú ghi "chưa xác minh" thì kết luận cũng phải ghi "chưa xác minh". Cần nguồn mới thì tìm trên web (văn bản pháp luật, Thư viện pháp luật, MISA, Cục Thuế), ghi ngày đọc; không dựa vào trí nhớ.

## Quy tắc (mã R dùng trong báo cáo)
Trong bảng, `…/` là `docs/accounting-research/research_notes/Phần mềm kế toán Bảo Long/`.
| Mã | Quy tắc ngắn | Nguồn |
| --- | --- | --- |
| R1 | Mua có hóa đơn từ 5.000.000 đ (đã gồm VAT) mỗi lần, hoặc cùng người bán trong một ngày cộng lại từ 5 triệu: phải chuyển khoản thì mới được khấu trừ VAT đầu vào và tính chi phí TNDN. Chưa rõ chuyển từ tài khoản cá nhân của kế toán có được tính là công ty trả không. | `docs/accounting-research/research_notes/Phần mềm kế toán Bảo Long/dac-thu-phe-lieu.md` §1–2 |
| R2 | Mua phế liệu của người trực tiếp thu nhặt, không hóa đơn: cần bảng kê thu mua (mẫu 02/TNDN từ 12/03/2026, trước đó 01/TNDN) có CCCD và chữ ký người bán, kèm chứng từ chi tiền. Vựa hay đầu mối gom từ nhiều nguồn thì không được dùng bảng kê, phải có hóa đơn. | cùng file, §2 |
| R3 | Mỗi khoản thu chi cần chứng từ hợp lệ (phiếu thu/chi, hóa đơn, hợp đồng, bảng kê); thiếu thì ghi lý do và bổ sung. | `…/quy-tac-ke-toan-thue.md` §2–3 |
| R4 | Tạm ứng phải quyết toán bằng chứng từ, trả lại phần thừa hoặc chi thêm phần thiếu; tạm ứng không quyết toán lâu là chi phí không chứng minh được. | `…/quy-trinh-cong-viec-ke-toan.md` §4; `…/quy-tac-ke-toan-thue.md` §7 |
| R5 | Lương: chấm công → tính lương, bảo hiểm, thuế TNCN → duyệt → trả → ghi sổ; ứng lương trừ đúng một lần vào phiếu lương. | `…/quy-trinh-cong-viec-ke-toan.md` §5 |
| R6 | Tiền từ ngân sách nhà nước: hồ sơ thanh toán qua Kho bạc, thời điểm xuất hóa đơn VAT, công nợ phải thu theo hợp đồng. | `docs/accounting-research/research_notes/Kế toán thu gom thuốc BVTV/luat-hop-dong-thue.md` câu 4–6 |
| R7 | Khóa sổ tháng: đối chiếu ngân hàng, kiểm quỹ, đối chiếu công nợ, báo cáo quản trị; quý/năm: tờ khai, quyết toán. | `…/quy-trinh-cong-viec-ke-toan.md` §6–7; `…/quy-tac-ke-toan-thue.md` §5 |
| R8 | Tiền người cấp tiền (Lê Thanh Duy) chuyển cho kế toán là **tiền cấp**, không phải doanh thu; chuyển giữa tài khoản của công ty không phải thu chi. Tài khoản đứng tên cá nhân nhưng giữ tiền công ty vẫn là tiền công ty; chỉ dòng SUPER_ADMIN gắn nhãn cá nhân mới là tiền riêng. | `docs/financial-audit/22-CORRECTED-OPERATING-MODEL-RECONCILIATION-FIRST.md` §1; báo cáo `docs/accounting-rebuild/chu-tai-khoan/` |
| R9 | Sổ cái Nợ/Có, tờ khai thuế, báo cáo tài chính, hóa đơn điện tử do dịch vụ kế toán/MISA làm; hệ thống chỉ giữ sổ thu chi và xuất Excel cho họ. | `docs/accounting-research/reports/Kế toán thu gom thuốc BVTV.md` ("Tự làm chuỗi chuyến đến tiền, thuê ngoài sổ thuế") |

## Xét một phát hiện
Với mỗi dòng trong `01_analyst_findings.md`:
1. Đọc lại dữ liệu gốc của dòng đó (một câu SELECT theo `id`, chỉ đọc) nếu cần thêm cột: lý do thiếu chứng từ, ghi chú, đối tác, phương thức.
2. Tìm lý do hợp lệ trước: có `missingDocumentReason`, là tiền cấp hay chuyển nội bộ (R8), là ứng lương (căn cứ là danh sách ứng, không cần hóa đơn), là dữ liệu thử đã biết.
3. Kết luận một trong ba:
   - `confirmed` — vi phạm rõ quy tắc nào (mã R), hậu quả cụ thể (mất khấu trừ, chi phí không hợp lệ, tiền chưa quyết toán…);
   - `refuted` — có lý do hợp lệ, ghi lý do;
   - `can-nguoi-xem` — dữ liệu không đủ để kết luận; ghi cần hỏi ai (kế toán, chủ, dịch vụ kế toán) câu gì.
4. Mức: Cao (tiền sai, mất khấu trừ thuế, rủi ro pháp lý), Vừa (thiếu chứng từ, chậm quyết toán), Thấp (thiết lập, vệ sinh dữ liệu).

## Trả lời câu hỏi nghiệp vụ của chủ
Trả lời ngắn bằng tiếng Việt: kết luận trước, rồi căn cứ (mã R hoặc văn bản, kèm nguồn và ngày đọc), rồi điểm chưa chắc. Câu nào ảnh hưởng thuế, pháp lý thì thêm: "nên hỏi dịch vụ kế toán/cơ quan thuế để chốt". Không bịa số hiệu văn bản.

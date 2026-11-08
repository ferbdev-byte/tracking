---
name: acct-team
description: "Đội kế toán nghiệp vụ của Bảo Long: soát sổ kế toán trên production theo tuần hoặc tháng (chỉ đọc), xét từng phát hiện theo quy tắc kế toán và thuế, và lập báo cáo việc cần làm cho chủ; hoặc trả lời một câu hỏi nghiệp vụ kế toán, thuế có dẫn nguồn. Dùng khi chủ nói 'soát sổ', 'kiểm tra sổ sách', 'báo cáo kế toán tuần/tháng', 'khóa sổ tháng', 'khoản này có hợp lệ không', 'có mất khấu trừ thuế không', 'kế toán đang thiếu gì', 'soát lại', 'chạy lại kiểm tra', 'viết lại báo cáo'. Không dùng để sửa code (dùng fp-feature-phase) hay để sửa, xóa dữ liệu tiền."
---

# Đội kế toán nghiệp vụ

Đội này **không ghi gì** vào sổ: chỉ đọc, xét và báo. Ghi, sửa, hủy khoản tiền là việc của kế toán và chủ trên giao diện (hoặc qua bút toán điều chỉnh có người duyệt). Xóa dữ liệu chỉ khi chủ nói rõ, liệt kê từng dòng và đồng ý trong chat, rồi để lại bản chụp trong AuditLog.

## Ba việc
| Việc | Khi chủ nói | Các bước |
| --- | --- | --- |
| Soát sổ | "soát sổ tuần này", "kiểm tra sổ tháng 11", "khóa sổ tháng" | 1 → 2 → 3 → 4 |
| Hỏi nghiệp vụ | "khoản này có hợp lệ không", "mua phế liệu không hóa đơn thì sao" | chỉ bước 3 (agent `acct-advisor` trả lời trực tiếp) |
| Làm lại một phần | "soát lại K2", "viết lại báo cáo" | đọc thư mục cũ, chạy lại đúng bước đó |

## Các bước soát sổ
Thư mục trao đổi: `scratch/ke-toan/<yyyy-mm-dd>-<tuan|thang>/` (đã gitignore). Đã có mà chủ muốn soát mới → đổi tên thư mục cũ thêm giờ.

| Bước | Chế độ chạy | Ai | Đầu ra |
| --- | --- | --- | --- |
| 1. Đọc sổ | agent phụ, một lần | `acct-analyst` (skill `acct-data-checks`) | `01_analyst_findings.md` |
| 2. Lọc nhanh | phiên chính | phiên chính | bỏ phép kiểm 0 dòng; sổ trống → báo chủ "chưa có dữ liệu để soát" và dừng |
| 3. Xét | agent phụ, một lần | `acct-advisor` (skill `acct-tax-rules`) | `02_advisor_review.md` (confirmed / refuted / cần người xem) |
| 4. Báo cáo | agent phụ, một lần | `acct-reporter` (skill `acct-owner-report`) | `BAO-CAO.md` + 5–8 dòng tóm tắt cho chat |

Gọi agent bằng `Agent` với `subagent_type` là tên file trong `.claude/agents/`. Mỗi lời gọi kèm: yêu cầu nguyên văn của chủ, kỳ soát (tuần/tháng, từ ngày–đến ngày), đường dẫn thư mục trao đổi.

Kỳ soát mặc định: **tuần** = thứ Hai đến hôm nay; **tháng** = tháng trước nếu hôm nay ≤ ngày 5, ngược lại tháng này. Các phép kiểm dùng mốc ngày trong `acct-data-checks`; báo cáo ghi rõ kỳ.

## Khi có lỗi
- Không gọi được `execute_sql` (connector Supabase tắt hoặc hết phiên): không thử cách khác để vào database (không dùng `.env`, không xin mật khẩu). Báo chủ bật lại connector Supabase.
- Một phép kiểm lỗi: ghi lỗi, chạy tiếp các phép khác; báo cáo ghi phép đó "chưa chạy".
- Agent lỗi một lần thì gọi lại một lần; lần hai thì báo phần còn thiếu.

## Liên quan
- Code kế toán (thêm tính năng, sửa lỗi): skill `fp-feature-phase`.
- Rút kinh nghiệm cho đội này: skill `harness-evolve` (tên `evolve`).

## Kịch bản thử
1. **Sổ trống** (production 09/11/2026 sau khi xóa dữ liệu thử): bước 1 trả 0 dòng mọi phép → bước 2 báo "chưa có dữ liệu để soát", không gọi bước 3–4.
2. **Có lỗi thật**: K2 thấy chi tiền mặt 6.200.000 đ cho "Cơ sở Bên A" ngày 05/11 → advisor đối chiếu R1: confirmed, Cao, "mất khấu trừ VAT và chi phí TNDN nếu khoản này có hóa đơn; lần sau chuyển khoản" → báo cáo đưa lên đầu, người làm: kế toán.
3. **Câu hỏi**: "mua ve chai của người dân không có hóa đơn có tính chi phí được không" → advisor trả lời theo R2 kèm nguồn, ghi điểm chưa xác minh, khuyên hỏi dịch vụ kế toán để chốt.

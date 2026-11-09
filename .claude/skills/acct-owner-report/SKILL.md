---
name: acct-owner-report
description: "Mẫu báo cáo soát sổ kế toán cho chủ Bảo Long (tuần hoặc tháng), bằng tiếng Việt: việc cần làm trước, số liệu chính, từng phát hiện đã xét kèm quy tắc, điểm chưa chắc. Nơi lưu không vào git (scratch/ke-toan/). Agent acct-reporter dùng. Không dùng cho báo cáo giai đoạn code (đó là fp-report)."
---

# Báo cáo soát sổ cho chủ

Chủ đọc để biết **tuần này phải nhắc ai làm gì**. Viết ngắn, việc cần làm lên đầu, mỗi việc một dòng có số tiền và người.

## Nơi lưu và riêng tư
- `scratch/ke-toan/<yyyy-mm-dd>-<tuan|thang>/BAO-CAO.md`. `scratch/` nằm trong gitignore: số liệu tiền của công ty **không** commit vào git.
- Chỉ chủ (SUPER_ADMIN) và IT đọc báo cáo này. Không đưa mô tả giao dịch tài khoản cá nhân; không đưa lương của từng người ngoài khoản ứng lương có vấn đề.
- Muốn gửi người khác (kế toán) thì làm bản rút gọn chỉ còn việc của họ.

## Mẫu
```markdown
# Soát sổ <tuần dd/mm–dd/mm | tháng mm/yyyy> — <ngày lập>
Dữ liệu: production, chỉ đọc, lúc <giờ>. Phạm vi: <K1–K10 đã chạy>.

## Việc cần làm (xếp theo mức)
1. [Cao] <việc> — <người làm> — <số tiền> — <vì sao: mã R>
2. ...

## Số liệu chính
| Mục | Số khoản | Số tiền |
| Thiếu chứng từ quá 7 ngày | 3 | 12.500.000 đ |
| Biến động chưa xác nhận | ... | ... |

## Đã xét nhưng không phải lỗi
- <phát hiện> — <lý do hợp lệ>

## Chưa chắc, cần hỏi
- <câu hỏi> — hỏi <ai>

## Ghi chú
Căn cứ thuế lấy từ tài liệu nghiên cứu trong repo (đọc ngày …); việc ảnh hưởng thuế nên hỏi dịch vụ kế toán để chốt.
```

## Quy tắc chữ
Số tiền dạng `1.500.000 đ`; ngày `dd/mm/yyyy`. Không dùng "sếp", "co-founder", "đồng sáng lập"; người cấp tiền gọi theo hồ sơ (Lê Thanh Duy) hoặc "Người cấp tiền". Không ghi "đã chuyển khoản/đã nhận tiền" khi dữ liệu chỉ cho thấy đã ghi nhận. Sổ trống thì nói thẳng "chưa có dữ liệu để soát", không viết báo cáo dài.

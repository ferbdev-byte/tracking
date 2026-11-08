---
name: fp-report
description: "Mẫu báo cáo giai đoạn FieldPulse bằng tiếng Việt theo 9 câu của CLAUDE.md mục 7, nơi lưu (docs/<khu-vực>/giai-doan-N/BAO-CAO.md + ảnh), quy tắc chữ (không 'sếp'/'co-founder'/'đồng sáng lập', không mã S1–S11, không mật khẩu) và cách viết trung thực 'đạt / chưa kiểm'. Agent fp-reporter dùng; phiên chính dùng khi tự viết báo cáo hay tóm tắt cuối việc."
---

# Báo cáo giai đoạn

Nói đúng những gì đã kiểm. Chưa kiểm thì nói chưa kiểm. Mỗi chữ "đạt" dẫn tới một lệnh đã chạy hoặc một ảnh chụp.

## Nơi lưu
- `docs/<khu-vực>/giai-doan-N/BAO-CAO.md` (khu vực có sẵn: `accounting-ux`, `accounting-rebuild`, `accounting-bank-feed`, `cong-luong`, `field-ops`, `it-guides`…; việc mới thì tạo thư mục theo khu vực).
- Ảnh trong cùng thư mục (`anh/` hoặc cạnh báo cáo), tên có số thứ tự: `01-…jpg`.
- Commit báo cáo riêng sau commit code; message ghi rõ.

## Mẫu
```markdown
# <Tên giai đoạn> (<ngày>)

Chủ yêu cầu: <nguyên văn>.

## 1. Đã làm gì trên giao diện thật
## 2. Người dùng thao tác thế nào
## 3. Giảm được bao nhiêu bước
## 4. API và database xử lý ra sao   (migration? ràng buộc? quyền?)
## 5. Web và mobile đã liên thông chưa
## 6. Test nào đạt   (lệnh → kết quả; môi trường: p0test dựng bằng migrate deploy…)
## 7. Phần nào chưa chạy   (và rủi ro còn lại; lỗi cũ có bằng chứng tách riêng)
## 8. Commit   (sha + một dòng mỗi commit; cách quay lại)
## 9. Đã tự nghiệm thu được chưa   (bản thử / production, phần chủ tự thử)

Đường dẫn chạy thử: ...   Tài khoản thử: xem `apps/api-server/scripts/e2e-local.seed.example.json` (không ghi mật khẩu).
```

## Quy tắc chữ
- Tiếng Việt; tên file, hàm, lệnh để trong `backtick`.
- Không dùng "sếp", "co-founder", "đồng sáng lập". Người cấp tiền: tên trong hồ sơ FUNDING_SOURCE (hiện là Lê Thanh Duy); chưa thiết lập thì "Người cấp tiền". Không dùng S1–S11 làm nhãn.
- Phân biệt trạng thái tiền: Đã lưu hồ sơ · Đã ghi nhận · Đã ghi tiền · Đã đối soát ngân hàng.
- Không nói đã kết nối, đã đồng bộ, đã sao lưu, đã thử trên thiết bị khi chưa làm.
- Ngắn: chủ đọc xong biết mở ở đâu để tự thử và không bất ngờ.

## Tóm tắt cuối việc (trả lời trong chat)
Câu đầu: kết quả chính (đã live / chưa live). Sau đó: chỗ mở để thử, phần chưa kiểm, việc chủ cần làm (nếu có). Không nhắc lại toàn bộ báo cáo.

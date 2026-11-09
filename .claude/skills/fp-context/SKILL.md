---
name: fp-context
description: "Cách đọc repo FieldPulse (Bảo Long Scrap) trước khi sửa một giai đoạn: trạng thái git và worktree, đặc tả mới nhất trong docs/, ghi chú bộ nhớ, mẫu code phải dùng lại (authFetch, services/accounting/workflow.ts, Notification + deliverPushNotification, safe(), organizationId), và mẫu bản tóm tắt bàn giao 01_analyst_brief.md. Agent fp-analyst dùng; phiên chính dùng khi tự đọc bối cảnh. Không dùng để sửa code hay chạy test."
---

# Đọc bối cảnh trước khi sửa

Mục tiêu: người sửa biết chính xác sửa file nào, dùng lại hàm nào, theo đặc tả nào, và rủi ro tiền/quyền ở đâu. Chỗ sẽ sửa và mẫu dùng lại kèm `đường/dẫn:dòng`; nhận định chung kèm tên file. Ưu tiên `grep` để giữ số file phải đọc ít.

## 1. Trạng thái repo
- `git status`, nhánh hiện tại, commit đứng, `git worktree list`. Máy có nhiều worktree đang làm dở; cây chính `Desktop\tracking` có hàng trăm file chưa commit của việc khác. Ghi rõ đang đứng ở đâu.
- `git ls-remote origin refs/heads/main` so với `HEAD`: giai đoạn mới cắt từ đâu.
- Không reset, stash, clean, đổi nhánh worktree của việc khác.

## 2. Đặc tả và quyết định
- Đọc tài liệu mới nhất của khu vực trong `docs/` và báo cáo giai đoạn trước. Tìm nhanh: `grep -rli "<từ khóa>" docs --include=*.md`.
  | Khu vực | Thư mục |
  | --- | --- |
  | Kế toán, ứng lương, công nợ (giao diện) | `docs/accounting-ux/` (`giai-doan-1`…`4`), `docs/accounting-rebuild/` |
  | Biến động ACB, người giữ tài khoản, SePay | `docs/accounting-bank-feed/`, `docs/financial-audit/` (26: runbook nối ngân hàng) |
  | Kho tài liệu, hợp đồng, minh bạch | `docs/accounting-research/` (`DAC-TA-WEB-CAP-CAO.md`) |
  | Công & Lương | `docs/cong-luong/` |
  | Hiện trường, GPS, chấm công | `docs/field-ops/` |
  | Giao diện web/app | `docs/ui-redesign/`, `docs/web-redesign/`, `docs/mobile-redesign/` |
- Đọc ghi chú bộ nhớ: `C:\Users\CUONG\.claude\projects\C--Users-CUONG-Desktop-tracking\memory\` (mục lục `MEMORY.md`, mỗi dòng một ghi chú). Ghi chú là ảnh chụp tại thời điểm viết: tên file/hàm trong đó phải kiểm lại trong code.
- Hai tài liệu mâu thuẫn: tài liệu mới hơn thắng, ghi cả hai kèm ngày. Một câu "chủ nói" mà không tìm thấy trong lời chủ thì ghi là chưa xác nhận.

## 3. Mẫu phải dùng lại
| Việc | Dùng | Không làm |
| --- | --- | --- |
| Web gọi API | `authFetch` trong `apps/web-admin/src/lib/auth.ts` | import module tự nghĩ ra (`@/lib/api`) |
| Mobile gọi API | `axios` + `getAuthToken` từ `src/services/TokenStorage.ts`, theo file cùng khu vực trong `apps/mobile/src/api/` | đổi `TokenStorage`, phiên đăng nhập, JWT |
| Ghi tiền | hàm nghiệp vụ trong `apps/api-server/src/services/accounting/workflow.ts` (`create`/`transition`/`pay`…) | INSERT thẳng vào bảng tiền |
| Thông báo | bảng `Notification` + `deliverPushNotification` | hệ thống thông báo thứ hai |
| Route kế toán | bọc `safe()`, kiểm quyền (`requireAccountingOwner`…) | nới quyền cho tiện giao diện |
| SQL | luôn có `organizationId` | truy vấn chéo tổ chức |
| Mobile màu/chữ | file màu riêng (ví dụ `src/accounting/payTints.ts`) | hex trong màn hình (test cấm) |

Tìm chỗ gọi tới file sẽ sửa (`grep` tên hàm/route) và test đang khớp chữ trên giao diện sẽ đổi.

## 4. Rủi ro cần nêu
Ghi đè tiền đã ghi, ghi hai lần (thiếu id phía người dùng / `ON CONFLICT` / khóa advisory), sai vai trò (ACCOUNTANT không tự duyệt lương; IT không có quyền tài chính; nhân viên chỉ thấy dữ liệu của mình), lộ chứng từ/lương qua URL, push hay log, migration sửa/xóa dữ liệu cũ, cần APK mới thay vì OTA.

## Mẫu `01_analyst_brief.md`
```markdown
# Bàn giao: <tên giai đoạn> (<ngày>)
Yêu cầu (nguyên văn): ...
Đứng ở: nhánh ..., commit ..., main ở ...
## Việc theo app
- API: file … (dòng …), làm …
- Web: …
- Mobile: … (OTA được / cần APK mới vì …)
## Dùng lại
## Đặc tả áp dụng (file, ngày) và chỗ mâu thuẫn
## Rủi ro tiền/quyền/riêng tư
## Test sẽ cần (HTTP, web, mobile, trình duyệt) và test cũ khớp chữ sẽ đổi
## Giả định (cách an toàn nhất đã chọn)
## Câu phải hỏi chủ (chỉ khi làm sai được tiền, lương, quyền; hoặc cần bí mật/đăng nhập)
```

---
name: fp-money-review
description: "Danh mục soát diff FieldPulse về tiền, quyền và riêng tư (CLAUDE.md mục 5–6): organizationId, ghi tiền qua workflow, chống ghi hai lần (id phía người dùng, ON CONFLICT, unique index, pg_advisory_xact_lock), không ghi đè tiền, AuditLog/AccountingHistory, đúng vai trò, không lộ qua URL/push/log, migration chỉ thêm. Kèm cách ghi kết quả confirmed/refuted. Agent fp-money-guard dùng. Không dùng cho soát phong cách code."
---

# Soát tiền, quyền và riêng tư

Mỗi khoản tiền được ghi đúng một lần, đúng người, đúng tổ chức, có lịch sử. Soát để tìm đường đi cụ thể phá vỡ điều đó.

## Lấy phạm vi
`git diff --stat <gốc>..<đích>` rồi đọc kỹ theo thứ tự: `prisma/migrations/`, `src/services/accounting/`, `src/services/bank/`, `src/routes/`, controller có tiền/lương/chứng từ, web/mobile gọi các route đó.

## Danh mục (mỗi mục: tìm gì → vì sao)
1. **Tổ chức**: mọi SQL/Prisma đọc hay ghi có `organizationId` của người gọi; id từ request luôn kèm điều kiện tổ chức. → không truy cập chéo tổ chức (test phải trả 404 cho tổ chức khác).
2. **Ghi tiền qua nghiệp vụ**: không INSERT/UPDATE thẳng bảng tiền ngoài `workflow.ts` và service sẵn có. → một chỗ duy nhất giữ quy tắc.
3. **Không ghi hai lần**: thao tác ghi có id tạo một lần phía người dùng hoặc `stableId`, có `ON CONFLICT`/unique index; thao tác hàng loạt có `pg_advisory_xact_lock`. Hình dung bấm hai lần, gửi lại sau mất mạng, hai người cùng lúc.
4. **Không ghi đè**: tiền đã ghi chỉ sửa bằng điều chỉnh/bút toán đảo có người duyệt; phiếu lương đã phát hành không bị sửa; ứng lương không bị trừ hai lần.
5. **Lịch sử**: mỗi lần ghi để lại `AccountingHistory` hoặc `AuditLog` (ai, lúc nào, nguồn).
6. **Vai trò**: ACCOUNTANT không tự duyệt/phát hành lương; SUPER_ADMIN duyệt; IT không có quyền tài chính; nhân viên chỉ thấy của mình. Không hardcode role hay id tổ chức. Route kế toán bọc `safe()`.
7. **Riêng tư**: chứng từ, lương, giao dịch tài khoản cá nhân không lộ qua URL công khai, nội dung push, log (log ghi mẫu route, không ghi giá trị).
8. **Bí mật**: không đọc/in/commit `.env*`, khóa, token; không commit `apps/mobile/google-services.json`, migration `20261111090000_accounting_personal_split`.
9. **Migration**: chỉ thêm, `IF NOT EXISTS`, bảng mới bật RLS, dữ liệu cũ không vi phạm ràng buộc mới, có đường quay lại; code cũ vẫn chạy với schema mới.
10. **Báo thành công**: giao diện chỉ báo "đã ghi" khi backend xác nhận; phân biệt Đã lưu hồ sơ · Đã ghi nhận · Đã ghi tiền · Đã đối soát ngân hàng.

## Phản biện trước khi giữ một phát hiện
Tìm chốt chặn đã có: CHECK/unique trong migration, `ON CONFLICT`, middleware quyền, test HTTP đang có. Chốt chặn chặn được thì phát hiện là `refuted`.

## Ghi `03_guard_findings.md`
```markdown
# Soát tiền/quyền: <giai đoạn> (<gốc>..<đích>)
Đã soát: <danh sách file>  ·  Chưa soát: <...>
| # | Mức | Kết luận | File:dòng | Tình huống dẫn tới sai | Hậu quả | Chốt chặn đã kiểm |
| 1 | Cao | confirmed | ... | Bấm "Lưu" hai lần khi mạng chậm → ... | Ghi 2 khoản | không có unique |
```
Mức: Cao (tiền sai/lộ dữ liệu), Vừa (quyền rộng hơn cần, thiếu lịch sử), Thấp (khó xảy ra).

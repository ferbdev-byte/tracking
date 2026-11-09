# 01 — Audit hệ thống tài chính hiện tại

Ngày: **02/11/2026, Asia/Saigon**. Chế độ: **chỉ phân tích**.

## Kết luận điều hành

FieldPulse là hệ thống quản trị nhân sự hiện trường, đã bổ sung kế toán nội bộ vào monorepo. Phân hệ hiện tại quản lý hồ sơ, nghĩa vụ và dòng tiền do người dùng ghi nhận; **chưa phải hệ thống sổ cái kế toán kép hoặc kết nối ACB tự động**.

Luồng `Accounting*` có nền tảng kiểm soát khá tốt: duyệt tách khỏi ghi tiền; người lập không tự duyệt; số tiền VND dùng BigInt; ghi tiền có khóa dòng, kiểm tra phiên bản, chống gửi lặp; nhật ký nằm trong transaction. Rủi ro nổi bật nằm ở quyền IT và những đường ghi dữ liệu Payroll cũ: kiểm soát tổ chức, trạng thái, tính tổng và lịch sử chưa đồng nhất.

**Khuyến nghị chưa bắt đầu thiết kế lại UX toàn bộ.** Trước tiên chốt chính sách quyền, bảo vệ phiếu lương đã phát hành và khép các đường ghi dữ liệu không an toàn. Danh mục 20 phát hiện: **6 P0, 8 P1, 5 P2, 1 P3**, xem [05](05-RISKS-AND-GAPS.md). Đây là phân loại rủi ro trong source, không phải khẳng định đã có tổn thất thực tế.

## Phạm vi và mức độ chứng minh

- Đọc source hiện có, bao gồm file đã sửa và file chưa được Git theo dõi; HEAD tham chiếu `61ec05e74c8a8290350a7390d1da8f2065db6316`. HEAD không đại diện đầy đủ cho snapshot audit.
- Đọc sâu router kế toán, ba service kế toán, hai migration kế toán, model Prisma liên quan, router/controller/service Payroll, authentication/authorization, quản trị tài khoản, audit logger, component kế toán/ngân hàng và các trang công/lương/báo cáo liên quan. Đọc test để đối chiếu ý định và mức phủ.
- Không chạy server, build, test, seed, migration, truy vấn DB hoặc API production. Một số GET trong code như tải chứng từ cũng ghi nhật ký; không gọi thử.
- Không đọc giá trị bí mật trong `.env`. Không kết nối Supabase, Storage hoặc ACB. Không thay đổi source, cấu hình hoặc dữ liệu; chỉ tạo sáu tài liệu trong thư mục này.
- UX được đánh giá từ component và hành vi được code triển khai, chưa phải kiểm thử giao diện thực tế, accessibility hoặc phỏng vấn kế toán.
- Giả định đánh giá đồng thời: một tổ chức có ít nhất hai người thao tác nghiệp vụ, có retry khi mạng lỗi; chưa có bằng chứng tải thực tế hoặc benchmark.

Quy ước: **Có triển khai** = nối được route → handler → nơi lưu theo source; không đồng nghĩa đã triển khai production. **Có code, chưa nối** = có implementation nhưng thiếu đường gọi trong luồng hiện tại. **Chưa tìm thấy** = không thấy trong phạm vi source đã khảo sát, cần chủ hệ thống xác nhận tích hợp ngoài repo. **Chưa kiểm chứng runtime** áp dụng cho toàn bộ audit.

## Kiến trúc

| Lớp | Hiện trạng và bằng chứng |
|---|---|
| Workspace | npm workspaces `apps/*`, `packages/*`; Node 22.x theo `package.json` |
| Web | Next.js 16.3.6 App Router, React 19.2.8, TypeScript, Tailwind 4, Axios; `apps/web-admin/package.json` |
| API | Express 4, TypeScript, Prisma 5, PostgreSQL; `apps/api-server/package.json`, `src/db.ts`, `prisma/schema.prisma` |
| Mobile | React Native/Expo; API xem bảng công/phiếu lương của chính mình; `apps/mobile/src/api/payroll.ts` |
| Auth | JWT HS256 → DB auth context và trạng thái tài khoản → AuthSession; `src/middleware/auth.ts`, `authorization.ts`, `authSession.ts`, `routes/index.ts:73` |
| Quyền | Hệ RBAC Permission/RolePermission tồn tại, nhưng Accounting dùng allowlist role, không dùng permission theo hành động |
| Kế toán | Router Express gọi raw SQL tham số hóa qua Prisma transaction; `src/routes/accounting.ts`, `src/services/accounting/{rules,workflow,bank}.ts` |
| Tệp chứng từ kế toán | BYTEA trong PostgreSQL; signature JPG/PNG/PDF, 2MB/tệp, 5 tệp/hồ sơ; download có auth và lịch sử |
| Tệp lương | Storage riêng qua helper `src/utils/storage.ts:137`; signed URL 600 giây; chưa xác minh bucket/policy thực tế |
| Báo cáo | Tổng thu/chi và nghĩa vụ mở trong Accounting; `/reports` là báo cáo hoạt động/công, không phải báo cáo tài chính |
| Deployment | `render.yaml` build API rồi `prisma migrate deploy`; không chạy seed trong build command này. Chưa xác minh deployment đang dùng cấu hình này |

```mermaid
flowchart LR
    W[Web kế toán] --> A[JWT + DB context + session]
    M[Mobile xem phiếu của mình] --> A
    A --> R[Router nghiệp vụ]
    R --> C[Accounting workflow + bank]
    R --> P[PayrollService]
    C --> D[(PostgreSQL)]
    P --> D
    P --> S[Storage phiếu lương]
    X[Excel sao kê nhập thủ công] --> W
    B[Chuyển tiền tại ngân hàng] -. Người dùng xác nhận sau giao dịch .-> W
```

## Danh mục tính năng và màn hình

| Khu vực | Đường vào / component | Mức hoàn thiện theo source |
|---|---|---|
| Tổng quan | `/accounting` → `AccountingWorkspace.tsx` | Có API tổng hợp thực; tháng áp dụng cho dòng tiền, nghĩa vụ mở lấy mọi kỳ |
| Thu & Chi | Tab `cash` trong cùng component | Hồ sơ INCOME/EXPENSE, duyệt, ghi tiền từng lần, điều chỉnh |
| Tạm ứng | Tab `advances` | Chi ứng, quyết toán chi phí, hoàn ứng; chưa tự trừ lương |
| Công nợ | Tab `debts` | RECEIVABLE/PAYABLE, ngày đến hạn, quá hạn, từng lần trả; đối tượng là chuỗi tự do |
| Thanh toán lương | Tab `payroll` | Lấy phiếu nguồn đã phát hành, một hồ sơ/phiếu; kiểm tra lại nguồn lúc ghi tiền |
| Chi tiết hồ sơ | Dialog INFO/DOCUMENTS/MONEY/ADJUSTMENTS/HISTORY | Có API và dữ liệu; lịch sử phân trang, tiền/quyết toán/điều chỉnh giới hạn 200 bản ghi |
| Ngân hàng | `/accounting/bank` → `BankReconciliation.tsx` | Nhập Excel theo mẫu, ghép 1–1, tìm kiếm, phân trang, xuất Excel |
| Hướng dẫn | `/accounting/guide` | Hướng dẫn và ảnh minh họa; nêu rõ chưa chuyển tiền/chưa có số dư xác minh |
| Công & Lương | `/timesheets`, `/payroll`, `/reconciliation` → `WorkPayWorkspace.tsx` | Khu công hệ thống và khu Excel/lương; `/reconciliation` là kiểm tra công, không phải đối soát ngân hàng |
| Kỳ lương | `PayrollPeriods.tsx`, `/payroll/[id]` | Import công/hồ sơ lương, khoản mục, tệp và phát hành; nhiều dialog riêng |
| Chuẩn bị lương mới | `PayrollPreparation.tsx`, `payrollRunApi.ts`, API controller `payrollRun.ts` | **Có code, chưa nối**: không thấy import/mount controller trong router; component không được trang nào import. URL `prepare-salary` chưa có route |
| Báo cáo hoạt động | `/reports` | Báo cáo công/ngày/tuần/tháng; chưa phải thu chi/lãi lỗ/sổ ngân hàng |
| ACB tự động / số dư tuần | Không thấy route/service tương ứng trong runtime source | **Chưa có** trong module được nối. Guide nhắc bản mô phỏng riêng; không coi ảnh/mô phỏng là tính năng hoạt động |
| Khóa kỳ kế toán / sổ cái / báo cáo pháp định | Không có model/endpoint trong module này | **Chưa tìm thấy**; trạng thái kỳ Payroll không thay thế khóa kỳ kế toán |

## Kiểm soát đã tồn tại cần giữ

1. `workflow.transition` chỉ đổi trạng thái và lịch sử, không tạo `AccountingMovement`.
2. `workflow.entry` dùng `FOR UPDATE`; `pay`/`settle` khóa trước khi kiểm tra UUID đã xử lý. UUID khớp nội dung trả thành công, khác nội dung bị chặn.
3. DB unique mã giao dịch theo tổ chức/phương thức; unique nguồn Payroll; unique lần đảo và lần hoàn ứng.
4. `totals` tính số thực trả, số hoàn và quyết toán từ bản ghi gốc/đảo; không tin số còn lại do client gửi.
5. Quyết toán EXPENSE không tạo thêm dòng OUT. Ghép sao kê không tạo thêm dòng tiền.
6. Hồ sơ APPROVED không sửa bằng `edit`; sai dòng tiền đi qua yêu cầu điều chỉnh và người khác duyệt.
7. Lỗi ghi AccountingHistory trong transaction làm rollback nghiệp vụ theo cấu trúc code; test fixture có kiểm tra điều này, nhưng audit này chưa chạy lại test.

## Giới hạn dữ liệu và triển khai

Hai migration Accounting có SQL constraints/RLS nhưng migration đầu tự ghi “UNAPPLIED”; `docs/accounting/SPEC.md` cũng nói chưa áp dụng. Không được dùng ghi chú này để kết luận trạng thái DB thật: cần đối chiếu `_prisma_migrations`, catalog constraint, role kết nối, RLS và deployment commit bằng một đợt kiểm chứng chỉ đọc riêng.

Prisma schema hiện không khai báo hai bảng ngân hàng mặc dù router dùng raw SQL đến chúng. Các CHECK và partial unique index của migration cũng không được thể hiện đầy đủ trong model Prisma. Không dùng `db push` làm bằng chứng database đã có mọi kiểm soát của migration.

Không tìm thấy nút thu/chi/ngân hàng chỉ hiện thành công mà bỏ qua API trong những component đã đọc. Có vấn đề ngược lại ở gán/thay file lương: có thể lưu thành công rồi trả lỗi JSON BigInt; xem F13. Chưa có bằng chứng dữ liệu thử đã lọt production; có chế độ mock storage chỉ cảnh báo khi production, cần kiểm chứng cấu hình thực tế, xem F14.

## Tài liệu tiếp theo

- [02 — Quy trình nghiệp vụ thực tế](02-CURRENT-BUSINESS-FLOWS.md)
- [03 — Database và API](03-DATABASE-AND-API-MAP.md)
- [04 — Quyền và sai lệch chính sách](04-ROLE-PERMISSION-AUDIT.md)
- [05 — Rủi ro và khoảng trống](05-RISKS-AND-GAPS.md)
- [06 — Thứ tự xử lý để phê duyệt](06-RECOMMENDED-ROADMAP.md)

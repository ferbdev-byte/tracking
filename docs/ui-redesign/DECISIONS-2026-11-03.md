# Quyết định của chủ sản phẩm — 2026-11-03

Trả lời các câu hỏi chặn ở `FEATURE-PARITY-MATRIX.md` §5.

| # | Câu hỏi | Quyết định | Việc phát sinh |
|---|---|---|---|
| 1 | MANAGER có dùng web-admin? | **Giữ chặn**, MANAGER chỉ dùng mobile | không |
| 2 | ACCOUNTANT ở Bảng điều khiển / Thư viện ảnh / Kiểm tra chấm công (backend trả rỗng) | **Ẩn các mục đó** với ACCOUNTANT; không đổi quyền backend | sửa nav + tab chấm công + trang đích sau đăng nhập |
| 3 | IT vượt mọi permission qua URL | **Giữ nguyên** | không |
| 4 | Điều chỉnh lương (6 API có sẵn, SUPER_ADMIN duyệt) | **Làm giao diện ở Công & Lương** (trang kỳ lương), việc chờ duyệt hiện thêm ở Kế toán › Cần xử lý | UI mới, không đổi API/quy tắc duyệt |
| 5 | Gỡ khớp giao dịch ngân hàng ↔ hồ sơ | **Thêm gỡ khớp** (xác nhận + ghi lịch sử) | API backend mới + UI + test |
| 6 | Ràng buộc tự duyệt M2 | Đã sửa (migration `20261108090000`, tài liệu 30) | xong |
| 7 | Quy tắc duyệt kế toán (không phải lương) | **Giữ tự ghi nhận**; lương vẫn duyệt độc lập | không |
| 8 | Ngày công chuẩn | **Số ngày trong tháng − 4** (nghỉ 4 Chủ nhật): 30 ngày → 26, 31 ngày → 27, tháng 2 → 24/25 | thay cả hai chỗ đang tính khác nhau (28 và ngày − 2) |
| 9 | Năng lực backend chưa có UI | **Giữ API, không làm UI**; riêng xóa dữ liệu GPS cũ phải **ghi audit** | thêm audit cho `DELETE /admin/data/retention` |
| 10 | File chết (`Sidebar.tsx`, `AuthGuard`, …) | chưa hỏi — giữ nguyên | không |

## Đã triển khai (cùng ngày)
- #2: `navItems.ts` bỏ ACCOUNTANT khỏi `/` và `/gallery`; `/`, `/gallery` chuyển ACCOUNTANT sang `/accounting`; logo/nút Trang chủ của ACCOUNTANT trỏ `/accounting`; `WorkPayWorkspace` ẩn tab Kiểm tra chấm công và chuyển `/timesheets`, `/reconciliation` sang `/payroll?month=…`.
- #4: `components/payroll/PayrollAdjustments.tsx` trên `/payroll/[id]` (lập/duyệt/từ chối/hủy qua 6 API có sẵn; duyệt chỉ SUPER_ADMIN, khóa khi là người lập); việc chờ duyệt trong Kế toán › Cần xử lý dẫn tới `/payroll/<kỳ>` (`/tasks` trả thêm `periodId`).
- #5: `POST /api/v1/accounting/bank/:id/unmatch` (`confirm` + `reason` bắt buộc, ghi `AccountingBankHistory` UNMATCH + lịch sử hồ sơ; chặn 409 nếu hồ sơ được tạo từ chính giao dịch); nút "Gỡ khớp" ở Đối soát.
- #8: `standardWorkDays(year, month)` = ngày trong tháng − 4 ở `apps/api-server/src/utils/payrollRun.ts` và `apps/web-admin/src/components/payroll/standardWorkDays.ts` (+ `lib/payrollApi.ts`, hướng dẫn in). **Đổi số tiền** khi lập phiếu cho kỳ nháp (chia 24–27 thay vì 28); phiếu đã phát hành không bị sửa; phiếu nháp còn chuẩn 28/29 bị chặn, phải nhập lại Excel.
- #9: `DELETE /admin/data/retention` ghi `DATA_RETENTION_PURGE` vào AuditLog trong cùng transaction với lệnh xóa.

- #12 (thay #11, cùng ngày): **nhân viên chấm công linh hoạt không còn chọn ngày nghỉ.** Từ tháng 11/2026 nghỉ cố định **4 Chủ nhật đầu tháng** (tháng có 5 Chủ nhật: Chủ nhật thứ 5 đi làm); ngày đã khai báo không còn được tính. Các tháng trước 11/2026 giữ đúng quy tắc lúc trả lương (tối đa 2 ngày khai báo + bù Chủ nhật), nên bảng công cũ không đổi. API chọn/xóa ngày nghỉ (nhân viên và admin) trả 403 `EXEMPT_SELECTION_CLOSED`; GET trả `rule` (`FIRST_4_SUNDAYS` / `LEGACY_DECLARED`) và `fallbackDays`. Web (drawer nhân viên) và mobile (Hồ sơ › Ngày nghỉ) chỉ còn xem. Mã: `workMetrics.ts` (`EXEMPT_SUNDAY_ONLY_FROM`, `EXEMPT_SUNDAYS_OFF`, `LEGACY_EXEMPT_DAYS_OFF`), `controllers/exemptDays.ts`.
- #11 (đã thay bằng #12): hạn mức ngày nghỉ tự chọn của nhân viên chấm công linh hoạt (EXEMPT) **nâng từ 2 lên 4 ngày/tháng** để khớp công chuẩn = ngày − 4. Một hằng số `EXEMPT_DAYS_OFF_PER_MONTH = 4` (`apps/api-server/src/utils/workMetrics.ts`) dùng cho: chặn khi chọn quá hạn mức, `maxAllowed`/`remainingCount` trả về, tự bù Chủ nhật đầu tháng khi khai báo thiếu (tháng 5 Chủ nhật chỉ bù 4), cấp ngày tự động cho tài khoản IT. Web (`EmployeeDetailModal`) và mobile (`ExemptDaysModal`) hiển thị theo `maxAllowed` từ API thay vì "2" cứng. Ngày đã khai báo trước đây giữ nguyên; tháng nào đã có 2 ngày thì được chọn thêm 2.

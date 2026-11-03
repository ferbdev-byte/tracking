# Coverage bổ sung sau đối chiếu độc lập (2026-11-03)

Script đối chiếu `parity/0N` ↔ `prototype/coverage-*` (ngoài repo) phát hiện 10 ID chưa được file coverage nào nhắc tên. Bổ sung tại đây; tất cả đều là dòng liên-màn hoặc hạ tầng, không thay đổi artboard.

| ID | Trạng thái | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|---|
| PY-R28 | GIỮ NGUYÊN | `Entries.dc.html` | drawer hồ sơ › tab "Thao tác tiếp theo" (hồ sơ loại Lương: DRAFT → SUBMITTED → APPROVED/REJECTED → pay; REJECTED → DRAFT; CANCELLED → RESTORE) | logic workflow, đã có trong coverage-07b dưới các dòng AC-R*; bổ sung tên ID |
| AC-320 | ĐANG HỎNG | `Shell.dc.html` | rail toàn cục (mục "Kế toán") — bản sống của `Sidebar` cũ "Kế toán nội bộ" | component không mount; giữ file, quyết định riêng (SH-083, AC-H03) |
| AC-322 | GIỮ NGUYÊN | `DailyReconciliation.dc.html` | toàn màn `/reconciliation` (tiêu đề "Đối soát ngày" để tránh trùng "Đối soát" ngân hàng — C-19) | route giữ nguyên |
| AC-332 | GIỮ NGUYÊN | `AuditLog.dc.html` | bảng nhật ký › các dòng `ACCOUNTING_*`, `BANK_CONNECTION_*`, `BANK_FUNDING_*`; `ACCOUNTING_BANK_CREATE_ENTRY` thiếu nhãn → chip `?` | hành động cấp hồ sơ xem ở `Entries.dc.html` › tab Lịch sử (AccountingHistory) |
| AC-H15 | CẦN LÀM RÕ | mọi artboard Kế toán | skin Calm Enterprise thay cả `design-c.css` (sáng indigo) lẫn `DESIGN.md` (tối/cam) | quyết định baseline = chính bản prototype này; khi triển khai xóa `design-c.css` |
| C-20 | CẦN LÀM RÕ | mọi artboard Kế toán | như AC-H15 | — |
| C-21 | CẦN LÀM RÕ | `Shell.dc.html` | ngăn thông báo: chưa có loại thông báo kế toán (không vẽ thêm, chỉ ghi câu hỏi) | ngoài phạm vi hay cần? |
| C-24 | CẦN LÀM RÕ | `AuditLog.dc.html` | select "Loại thao tác" › tùy chọn "(đề xuất)" + chip `?` | có hiện hành động cấp hồ sơ ở Nhật ký không? |
| C-27 | CẦN LÀM RÕ | `Timesheets.dc.html` | tab "Lập & gửi lương" chỉ hiện cho ACCOUNTANT/SUPER_ADMIN (IT bị loại) + chip `?` | `payroll-authority.test.ts` kỳ vọng IT — sửa hay xóa test |
| C-23 | CẦN LÀM RÕ | `Cashflow.dc.html`, `Main.dc.html` | dòng "tự làm mới mỗi 30 s" | limiter cho `bank-integration`, bảng bank ngoài `schema.prisma` — quyết định riêng |
| C-29 | CẦN LÀM RÕ | `Login.dc.html` | trạng thái "Vai trò bị từ chối" (MANAGER/EMPLOYEE) + chip `?` | trùng câu hỏi 1 của `FEATURE-PARITY-MATRIX.md` §5 (RB-366, SH-040) |
| OA-185 | GIỮ NGUYÊN | — (hạ tầng) | quyền `reports.view` quyết định dữ liệu ở `Dashboard`, `DailyReconciliation`, `Timesheets`, `Reports`; trạng thái "Không có quyền" của các màn đó nêu quyền này | logic BE, không đổi |
| OA-186 | GIỮ NGUYÊN | — (hạ tầng) | quyền `tracking.history` → `Employee.dc.html` (lịch sử, tuyến, tọa độ); trạng thái "Không có quyền" | logic BE, không đổi |
| OA-187 | GIỮ NGUYÊN | — (hạ tầng) | quyền `tracking.view` (proxy liệt kê task) → `Dashboard.dc.html` | logic BE, không đổi |
| OA-188 | GIỮ NGUYÊN | — (hạ tầng) | `tracking.live`, `checkin.view`, `attendance.view` seeded nhưng không nơi nào kiểm → không vẽ; ghi nhận, không tự gỡ | khóa chết, quyết định riêng |
| OA-192 | GIỮ NGUYÊN | — (hạ tầng) | `leave.create/view/approve` → `Leaves.dc.html` (nút duyệt/từ chối, badge) và `Shell.dc.html` (badge rail, feed Đơn phép) | logic BE, không đổi |
| PY-279 | GIỮ NGUYÊN | `PayrollPeriods.dc.html`, `PayrollDetail.dc.html`, `PayrollAdjust.dc.html` | thẻ "Luồng duyệt độc lập · người lập ≠ người duyệt" 5 bước; nút duyệt/điều chỉnh chỉ SUPER_ADMIN (`THEO QUYỀN`); drawer điều chỉnh khóa khi là người lập (403 `PAYROLL_FORBIDDEN`) | quy tắc duyệt độc lập của Payroll — không đổi |

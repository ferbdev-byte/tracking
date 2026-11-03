# Prototype Calm Enterprise — bản đồ phủ chức năng (giai đoạn 3)

Ngày: 2026-11-03. Trạng thái: **prototype hoàn tất, chờ chủ sản phẩm duyệt trước khi triển khai (giai đoạn 4)**. Không sửa source `apps/**`, không chạm DB/API/RBAC, không commit/push.

## 1. Xem ở đâu
- Canvas: `designs/fieldpulse-accounting-screens/` → mở bằng `node .claude/skills/claude-design/scripts/artifact.mjs open designs/fieldpulse-accounting-screens` (đang chạy tại http://127.0.0.1:4720/design/qx4VSvh6l17lOxdbJaoQOlQHbNVmCe_A/). 39 artboard, 6 hàng theo mảng; `check` = 0 problems.
- Design system: `designs/fieldpulse-accounting/` (http://127.0.0.1:4730/…), token + component; đang được bổ sung AppRail / SubTabs / ParityMarker / StateBlock / PageHeader.
- Mỗi artboard: banner **DỮ LIỆU MẪU**; seg **vai trò** (SUPER_ADMIN · ADMIN · ACCOUNTANT · IT · IT + developer) ở các màn có điều khiển theo quyền; seg **Trạng thái (bản mẫu)** (Bình thường · Trống · Lỗi · Không có quyền · Đang tải). Bấm Play để tương tác; liên kết giữa các màn theo đúng đường đi URL hôm nay.

## 2. Ký hiệu trên artboard
| Ký hiệu | Nghĩa | Số lần xuất hiện (39 artboard) |
|---|---|---|
| `ĐANG HỎNG` (đỏ nhạt) | hôm nay 404/chết/không tác dụng — vẽ nguyên ý định, chờ quyết định sửa | 98 |
| `ĐỀ XUẤT` (navy nhạt) | backend có, UI chưa — vị trí đề xuất | 125 |
| `?` (xám viền đứt) | nghiệp vụ cần làm rõ (câu hỏi ở `FEATURE-PARITY-MATRIX.md` §5 và cuối mỗi file `parity/0N`) | 392 |
| `THEO QUYỀN` (vàng nhạt) | chỉ hiện với vai trò được phép như hôm nay | 61 |
Các ký hiệu chỉ có trong prototype; khi triển khai thay bằng hành vi thật (sửa lỗi, UI mới, hoặc giữ nguyên theo quyết định).

## 3. TARGET-IA → artboard
| Mã TARGET-IA | Route | Artboard desktop | Artboard mobile | Coverage |
|---|---|---|---|---|
| SH-RAIL, SH-HEAD, SH-NOTI, SH-GFX | mọi route | `Shell` | `ShellMobile` | `coverage-01-shell.md` |
| SH-CMD, SH-SET, SH-SUP | mọi route | `ShellDialogs` | `ShellMobile` (sheet) | 01 |
| SH-TAB | mobile | — | `ShellMobile` | 01 |
| SH-LOGIN | `/login` | `Login` | `LoginMobile` | 01 |
| SH-HELP | `/help` | `Help` | — | 01 |
| SH-GAL | `/gallery` | `Gallery` | — | 01 |
| DB-MAP, LIST, KPI, ALERT, HERO, DRW, PHOTO | `/` | `Dashboard` | `DashboardMobile` | `coverage-02-dashboard.md` |
| EMP | `/employees/[id]` | `Employee` | — | 02 |
| KT-TQ | `/accounting`, `/accounting/cofounder` | `Main` | `OverviewMobile` | `coverage-07a-accounting-core.md` |
| KT-CXL | `/accounting/worklist` | `Worklist` | `WorklistMobile` | 07a |
| KT-DT | `/accounting/cashflow` | `Cashflow` | `CashflowMobile` | 07a |
| KT-DS | `/accounting/bank` | `Reconcile` | `ReconcileMobile` | 07a |
| KT-HS | `/accounting?tab=…` | `Entries`, `EntryWizard` | `EntriesMobile` | `coverage-07b-accounting-entries.md` |
| KT-BC | `/accounting/bank` (xuất), `/accounting/cofounder` (số) | `AccountingReports` | — | 07b |
| KT-TL | `/accounting/accounts`, `/accounting/guide` | `AccountingSettings` | — | 07b |
| PY-WS (tab Kiểm tra chấm công) | `/timesheets` | `Timesheets` | `TimesheetsMobile` | `coverage-06a-timesheets.md` |
| PY-DR | `/reconciliation` | `DailyReconciliation` | — | 06a |
| PY-PER | `/payroll` (tab Lập & gửi lương) | `PayrollPeriods` | — | `coverage-06b-payroll.md` |
| PY-DET | `/payroll/[id]` | `PayrollDetail` | — | 06b |
| PY-IMP, PY-GUIDE | modal trên `/timesheets`, `/payroll` | `PayrollImport` | — | 06b |
| PY-ADJ (mới, ĐỀ XUẤT) | chưa có route — đề xuất trong `/payroll/[id]` | `PayrollAdjust` | — | 06b |
| HR-LV | `/leaves` | `Leaves` | `LeavesMobile` | `coverage-03-hr.md` |
| HR-RP | `/reports` | `Reports` | — | 03 |
| ORG-ST | `/organization` | `Organization` | — | `coverage-04-org.md` |
| ORG-ACC | `/accounts` | `Accounts` | — | 04 |
| SYS-AUD | `/audit-log` | `AuditLog` | — | `coverage-05-sys.md` |
| SYS-SES | `/sessions` | `Sessions` | — | 05 |
| SYS-HLT | `/system-health` | `SystemHealth` | — | 05 |
| SYS-DEV | `/dev` | `Dev` | — | 05 |
| (backend ẩn, lệch quyền, socket, cron) | — | theo vị trí | — | `coverage-08-backend.md` |
| bổ sung sau đối chiếu độc lập | — | — | — | `coverage-09-supplement.md` |

Mobile: 12 artboard phone cho các màn dùng hàng ngày (khung, đăng nhập, bảng điều khiển, 5 màn Kế toán, chấm công, nghỉ phép). Các màn còn lại là PAGE fluid (xếp dọc ở bề rộng điện thoại) — bản phone riêng sẽ vẽ khi triển khai nếu cần.

## 4. Đối chiếu độc lập ma trận ↔ coverage
Script ngoài repo đọc mọi ID ở cột đầu của `parity/01…08` và tìm trong `prototype/coverage-*.md`: **1.985 / 1.985 ID có chỗ** (sau khi bổ sung 17 ID liên-màn/hạ tầng ở `coverage-09-supplement.md`). Mỗi file coverage phân biệt rõ "vẽ thành control" và "hạ tầng — không vẽ" (provider, socket, cache, timer, helper, test); con số từng mảng ở đầu mỗi file. Tổng 39 artboard ≈ 22.100 dòng; 9 file coverage ≈ 2.700 dòng.

Kiểm tra tự động khác: `artifact.mjs check` 0 problems; không artboard nào thiếu `support.js`/banner mẫu; không emoji (ký hiệu dingbat đã thay bằng SVG/chữ); các nhóm Kế toán/Tổ chức/Kỳ lương đã chạy thêm smoke `renderVals()` qua mọi tổ hợp vai trò × trạng thái, không lỗi runtime.

## 5. Những gì prototype cố ý giữ nguyên (chờ câu trả lời §5 của ma trận)
- Nav/tab bar: cùng `NAV_ITEMS` và mảng vai trò hôm nay; chỉ đổi thứ tự/nhóm theo TARGET-IA §3. MANAGER/EMPLOYEE vẫn bị chặn ở đăng nhập (`?`).
- ACCOUNTANT ở Bảng điều khiển / Chấm công / Thư viện ảnh: vẽ trạng thái "Không có quyền" nêu `resolveScope` thay số 0 (`?`, câu 2).
- IT vào được `/leaves`, `/reports`, `/organization`, `/accounts` qua URL: giữ, có banner `?` (câu 3).
- Điều chỉnh lương: vẽ ở `PayrollAdjust` với chip "? PY-ADJ hay KT-CXL" (câu 4); đường vào từ `Worklist` cũng có.
- Hai màn ghép ngân hàng gộp thành `Reconcile` (KT-DS) + `Worklist` (KT-CXL); "gỡ ghép" là ĐỀ XUẤT (câu 5).
- Mọi nút "Ghi nhận trực tiếp" (Cashflow, Worklist, Reconcile "Tạo hồ sơ mới", Entries POST) mang ĐANG HỎNG kèm giải thích `AccountingEntry_check` (tài liệu 30, câu 6) — migration chưa áp dụng.
- Quy tắc duyệt kế toán `canApproveNow=true`/`selfApproval:false` giữ hiện trạng (`?`, câu 7); ngày công chuẩn 28 vs ngày−2 hiện cả hai (`?`, câu 8); năng lực backend không có UI vẽ ĐỀ XUẤT, không thêm đường vào thật (câu 9); file không mount không vẽ, chỉ ghi (câu 10).
- Payroll: duyệt độc lập, người lập ≠ người duyệt, SUPER_ADMIN duy nhất duyệt điều chỉnh — không đổi. Token/HMAC chỉ hiện "đã cấu hình/chưa".

## 6. Không thể hiện trong prototype (ghi ở mục cuối mỗi coverage)
Hành vi runtime thuần (phím tắt toàn cục, Esc/focus trap, đếm ngược, polling, clipboard, kéo-thả, tải/nộp tệp, sinh Excel), hiệu ứng 3D/chuyển động (vẽ tĩnh có nhãn SH-GFX), ảnh/tile bản đồ thật (placeholder), giới hạn số lượng lớn (dữ liệu mẫu nhỏ + ghi chú), chuỗi nguyên văn bị test grep (phải copy đúng khi triển khai).

## 7. Bước tiếp theo (chưa làm, chờ duyệt)
1. Chủ sản phẩm duyệt prototype (và trả lời câu 1–6 của ma trận nếu muốn prototype phản ánh quyết định thay vì hiện trạng).
2. Giai đoạn 4 — triển khai từng màn vào Next.js với API thật, theo thứ tự: khung chung → Kế toán → Công & Lương → phần còn lại; mỗi màn: thay test grep-markup bằng test hành vi trước, rồi đối chiếu từng dòng coverage, kiểm 4 vai trò, responsive/keyboard/a11y, regression; xóa `design-c.css` khi màn Kế toán cuối cùng chuyển xong. Không chạm DB/migration/API/RBAC trừ khi được duyệt riêng (thẻ việc M2).

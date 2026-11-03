# 07 — Kế toán (`/accounting/*`, AC) · Calm Enterprise

Ngày: 2026-11-03. Mảng 07 theo `_RULES.md`, ma trận `parity/07-accounting.md` (415 ID), coverage `prototype/coverage-07a/07b`, TARGET-IA §2.3. Giữ 100 % chức năng; không đổi API/RBAC/DB; không commit.

## 1. File

Viết tắt (đường dẫn tương đối `apps/web-admin/src/`): **SH** `components/accounting/AccountingShell.tsx` (mới) · **CSS** `components/accounting/accounting-calm.css` (mới) · **AW** `components/accounting/AccountingWorkspace.tsx` · **TI** `TaskInbox.tsx` · **EW** `EntryWizard.tsx` · **FS** `FourStatusBar.tsx` · **HT** `HistoryTrail.tsx` · **BR** `BankReconciliation.tsx` · **SIP** `StatementImportPanel.tsx` · **AC** `AccountCatalog.tsx` · **BC** `BankConnectionsPanel.tsx` · **CF** `CashflowLive.tsx` · **WL** `BankWorklist.tsx` · **CD** `CofounderDashboard.tsx` · **GP** `app/accounting/guide/page.tsx` · **TY** `components/accounting/types.ts`.

| Loại | File | Nội dung |
|---|---|---|
| **Thêm** | SH | `AccountingSubTabs` (thanh tab phụ 7 mục dùng CSS `calm-subtabs` của primitive; "Tổng quan"/"Hồ sơ" là nút đổi module tại chỗ trên `/accounting` vì không thêm query), `AccountingShell` (khung + vùng trang cuộn riêng), `useWorklistCount` (chip "Cần xử lý (n)" = `GET /accounting/tasks` qua `operationalFetch` 30 s, chỉ khi vai trò được phép), `requestAccountingModule`/`takeRequestedModule` (mở "Hồ sơ" từ màn khác không cần URL), `AccountingForbidden`/`AccountingChecking` (StateBlock chung AC-008/009), `ACCOUNTING_ROLES`. |
| **Thêm** | CSS | Lớp `acct-*` theo từ vựng artboard (head/eyebrow/title/lead, card/grph/row, metric, alert/notice/warn/info, input/textarea/label/field/fieldset/check, btn + primary/danger/ghost/sm, seg, tabs, table-wrap/table/table-foot, dl, steps, details, shield, drawer-wide) chỉ dùng `var(--calm-*)`; khối tương thích tạm **chỉ** cho class Tailwind tối của `GuidePanel` (ngoài mảng). |
| Sửa | TY | `inputStyle="acct-input"`, `buttonStyle="acct-btn"`, `primaryStyle="acct-btn acct-btn--primary"`, thêm `dangerStyle`, `smallStyle` — mọi control kế toán đổi skin một lần; tên export giữ nguyên. |
| Sửa | AW, TI, EW, FS, HT, BR, SIP, AC, BC, CF, WL, CD, GP | Markup/bố cục theo artboard; mọi state/handler/fetch di chuyển nguyên; bỏ `import accounting.css/design-c.css` và class `fp-accounting`/`fp-bank`; `<dialog>`/dialog tự viết → `Drawer`; trạng thái → `StateBlock`; chip → `Chip`. |
| Sửa | 7 `app/accounting/**/page.tsx` | Gỡ `fp-legacy` + `<main>` lồng; bọc `<AccountingShell section=…>` (AW tự render shell). URL không đổi; không query mới. |
| **Không đụng** | `accounting.css`, `design-c.css` | Không còn component kế toán nào import (chỉ `payroll/WorkPayWorkspace.tsx` — mảng khác tự gỡ). |
| Test | không thêm/xóa | Mọi test grep nguồn của mảng vẫn pass nguyên văn (giữ đúng chuỗi/shape bị grep). |

## 2. Ánh xạ ma trận → code (đủ 415 ID)

Quy ước: trạng thái = ma trận; "ĐH" = ĐANG HỎNG giữ nguyên hành vi; dòng hạ tầng/logic gom. Test: WT = `tests/`.

### §4.1 Khung, quyền, điều hướng (AC-001…030)
| ID | Trạng thái | Chỗ trong code mới | Test bảo vệ | Ghi chú |
|---|---|---|---|---|
| AC-001 | ĐỔI CHỖ | `app/accounting/page.tsx` → AW:646 `shell()` (`role="region" aria-label="Không gian Kế toán"` + `AccountingSubTabs`); module/filter/page/search/month vẫn state nội bộ (AW:80-84) | WT financial-role-gating | Không `?tab=`/`?id=` (C-08) |
| AC-002 | CẦN LÀM RÕ | BR không có cổng quyền client; 403 hiện ở banner `role="alert"` BR:44 | — | Giữ hôm nay |
| AC-003 | ĐỔI CHỖ | `accounts/page.tsx:4` shell `settings`; AC:120-122 (`AccountingChecking`/`AccountingForbidden` câu "…xem danh mục tài khoản."); BC:83 vai trò khác vẫn `null` (một khối/trang) | WT account-catalog, bank-connections | |
| AC-004 | ĐỔI CHỖ | CF:97-98 `AccountingForbidden sentence="Chỉ Kế toán và SUPER_ADMIN được xem dòng tiền."` | WT cashflow-live | Câu riêng giữ |
| AC-005 | ĐH → StateBlock | CD:68-69 `return null` → `AccountingForbidden` | — | Chỉ đổi hiển thị, không đổi quyền |
| AC-006 | ĐH → StateBlock | WL:91-92 như trên | — | như trên |
| AC-007 | CẦN LÀM RÕ | GP:15 công khai, không gate; bọc shell `settings` | — | C-22 |
| AC-008 | GỘP | SH:172 `AccountingChecking` "Đang kiểm tra quyền kế toán…" (StateBlock loading); AW:490, CF/WL/CD/AC khi `role===null` | — | |
| AC-009 | GỘP | SH:154 `AccountingForbidden`: nêu vai trò + câu màn + "IT là vai trò hỗ trợ kỹ thuật, không có quyền tài chính." + "Về Bảng điều khiển"; AW:491 kèm lỗi `/context` | WT financial-role-gating (literal ở AC:…, AW giữ regex role) | Lỗi mạng/5xx `/context` vẫn rơi vào cùng khối như hôm nay (chỉ thêm chữ lỗi) |
| AC-010 | GIỮ NGUYÊN | AW:170 `request("/context")` → `actor` | AT | |
| AC-011 | GỘP | AW:658-661 eyebrow "Kế toán › Tổng quan/Hồ sơ", h1 "Tổng quan" / "Hồ sơ · <module>", lead = `currentModule.description` | — | |
| AC-012 | ĐỔI CHỖ | AW:663-676 `type="month"` min/max, `disabled={busy}` → `setMonth`+`setPage(0)` | AT | Giá trị rỗng: như hôm nay (không chặn thêm) |
| AC-013 | ĐỔI CHỖ | AW:688 link "Hướng dẫn bằng hình ảnh" → `/accounting/guide`; thêm AC:137/145 | — | |
| AC-014…017 | ĐỔI CHỖ | SH:39-46 thanh tab phụ: Đối soát `/accounting/bank`, Thiết lập `/accounting/accounts`, Dòng tiền `/accounting/cashflow`, Cần xử lý (n) `/accounting/worklist`; AW:737 link "Việc với sao kê →" | WT m2-worklist-cofounder (`href="/accounting/worklist"`) | n = `useWorklistCount` SH:56 |
| AC-018 | GỘP | AW:734 "Theo dõi tiền cấp & báo cáo →" `/accounting/cofounder`; tab "Báo cáo" SH:45 | WT m2 (`href="/accounting/cofounder"`) | Route cofounder giữ, mở CD |
| AC-019…023 | GỘP | AW:695-706 `nav aria-label="Nghiệp vụ kế toán"` = `acct-seg` 5 module `aria-pressed` → `switchModule` AW:464; overview = TaskInbox + Số liệu (AW:720-768); payroll ẩn "Lập hồ sơ" AW:880; mặc định kind AW:259-265 | AT | Nhãn module giữ `types.ts` |
| AC-024 | ĐỔI CHỖ | AW:677-686 "Tải lại" `disabled={busy‖loading}` | — | |
| AC-025 | ĐỔI CHỖ | AW:708-712 `role="alert" acct-alert` khi `mode==="closed"` | — | |
| AC-026 | ĐỔI CHỖ | AW:713-717 `role="status" acct-notice`; xóa khi `switchModule` AW:469 | — | Câu giữ (C-02) |
| AC-027 | GIỮ NGUYÊN | AW:150-162 `reset` (`purgeLocalDrafts`, generation, `allowed=false`) + listener `auth-logout`/`auth-account-changed` AW:185-194 | WT entry-wizard | |
| AC-028 | GIỮ NGUYÊN | AW:124-144 `request()` timeout 20 s, đổi phiên, `code/existing/similar` | — | |
| AC-029 | GIỮ NGUYÊN | AW:116-118 `listSequence/detailSequence`, dùng ở AW:200-233, 241-257 | — | |
| AC-030 | ĐỔI CHỖ | AW:1007-1013 `acct-shield` câu nguyên văn | — | C-02 |

### §4.2 Tổng quan (AC-031…045)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-031 | GỘP | TI:94 `request("/tasks")`; TI:121 `<h2>` "Cần xử lý hôm nay" + Chip tổng; TI:130 câu "…Hệ thống không chuyển tiền." | WT task-inbox-readonly | Chỉ đọc, không tự làm mới |
| AC-032 | ĐỔI CHỖ | TI:118 `<GuidePanel topicId="finance-home" autoOpen/>` | WT guide-foundation | |
| AC-033 | ĐỔI CHỖ | TI:124 "Tải lại" `aria-label="Tải lại danh sách việc"` | — | |
| AC-034 | ĐỔI CHỖ | TI:133 StateBlock loading "Đang tải danh sách việc…"; TI:136 lỗi `role="alert"`; TI:141 không quyền; TI:145 rỗng "Không có việc cần xử lý." + "Kiểm tra lúc HH:mm." | WT task-inbox-readonly | 4 câu giữ |
| AC-035 | ĐỔI CHỖ | TI:152-166 `acct-grph`: tiêu đề, Chip tổng, "Bước tiếp theo do:", "Xem tất cả (n)" chỉ `SEE_ALL_FILTER` | WT task-inbox-readonly | |
| AC-036 | ĐỔI CHỖ | TI:166 `group.hint` | AT | |
| AC-037 | ĐỔI CHỖ | TI:170-200 hàng việc đủ trường (Còn/Còn giải trình, Quá hạn đỏ, Người lập, Mã, Đang chờ, since, Lý do) | — | |
| AC-038 | CẦN LÀM RÕ | TI:110-114 ENTRY → `onOpenEntry`; BANK → `router.push("/accounting/bank")` không chọn dòng; PAYROLL_ADJUSTMENT không nút | — | C-05/C-08 |
| AC-039 | GIỮ NGUYÊN | TI:53-60 `SEE_ALL_FILTER` → AW:723-726 `setFilter` | WT task-inbox-readonly | C-15 |
| AC-040…044 | GỘP/ĐỔI CHỖ | AW:740-763 `acct-metrics` 5 ô (`cashTotal` AW:470) | AT | Nhãn giữ; chú thích ô 1-2 theo artboard |
| AC-045 | ĐỔI CHỖ | AW:764-768 câu nguyên văn | WT task-inbox-readonly | |

### §4.3 Loại việc (AC-046…055)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-046…055 | ĐỔI CHỖ / CẦN LÀM RÕ (048, 054) | TI:150-209 render mọi nhóm server trả về (tiêu đề/hint/owner/nút nhãn server); nhóm lương chỉ hiện khi server trả (SA) — không có nút (AC-048/049); "Xem tất cả" → chip AW | AT accounting-tasks-http | Không gộp vào `/accounting/worklist` (API khác) — giữ ở Tổng quan |

### §4.4 Lương (AC-056…062)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-056 | ĐỔI CHỖ | AW:790-800 card "Phiếu lương đã phát hành · MM/YYYY" + câu quy trình nguyên văn; `payroll-sources` chỉ khi module=payroll AW:211-213 | AT | |
| AC-057 / AC-321 | ĐỔI CHỖ / GIỮ NGUYÊN | AW:801-806 link `/timesheets?month=&tab=payroll` | WT financial-role-gating | |
| AC-058 | ĐỔI CHỖ | AW:818-829 hàng phiếu | — | |
| AC-059 | ĐỔI CHỖ | AW:830-838 "Lập hồ sơ thanh toán" → `startForm("PAYROLL", source)` (prefill AW:267-275) | AT | |
| AC-060 | ĐỔI CHỖ | AW:834 "Mở hồ sơ thanh toán" → `openDetail(source.entryId)` | — | |
| AC-061 | ĐỔI CHỖ | AW:842-846 StateBlock empty "Chưa có phiếu đã phát hành trong kỳ." + "Hãy hoàn tất Công & Lương trước." | — | |
| AC-062 | CẦN LÀM RÕ | AW:848-851 chú 500 | — | C-14 |

### §4.5 Danh sách hồ sơ (AC-063…090)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-063 | ĐỔI CHỖ | AW:771-787 `<details>` "Các bước vận hành · <module>" (`<ol aria-label="Các bước vận hành">`) — gập mặc định | — | C-02 |
| AC-064 | GỘP | AW:857-861 tiêu đề bảng | — | |
| AC-065 | ĐỔI CHỖ | AW:862-867 chú thích phạm vi theo `filter` | — | |
| AC-066 | ĐỔI CHỖ | AW:868-877 `type="search" aria-label="Tìm hồ sơ kế toán" maxLength=100`, debounce 300 ms AW:86-92 | AT | |
| AC-067 | ĐỔI CHỖ | AW:878-889 "Lập hồ sơ" (ẩn payroll; aria nêu kind mặc định); cũng ở trạng thái rỗng AW:982-983 | WT entry-wizard | |
| AC-068 | ĐỔI CHỖ | AW:891 `<GuidePanel topicId="entry-list"/>` | WT guide-foundation | C-02 |
| AC-069…075 | ĐỔI CHỖ | AW:892-908 `acct-seg role="group"` chip `aria-pressed`; `visibleFilters` AW:500-508; `filterCount` AW:492-499 | AT | |
| AC-076 | ĐỔI CHỖ | AW:910-912 StateBlock loading "Đang tải hồ sơ…" (`role="status"`) | — | |
| AC-077 | ĐỔI CHỖ | AW:916-928 bảng 4 cột + sr-only "Thao tác", `scope="col"`; không sort; trong `overflow-x-auto` | — | Không thêm cột "Loại" (nhãn đã ở ô 1) |
| AC-078…081 | ĐỔI CHỖ | AW:931-960 ô 1-4 | — | |
| AC-082 | ĐỔI CHỖ | AW:961-968 "Mở hồ sơ →" → `openDetail(row.id)` | AT | |
| AC-083 | ĐỔI CHỖ | AW:977-985 StateBlock empty "Chưa có hồ sơ phù hợp" (chỉ khi `!loading && !rows.length`); lỗi ở banner riêng | — | Rỗng tách khỏi lỗi |
| AC-084 / AC-085 | ĐỔI CHỖ | AW:987-1005 "Trang N · 50 hồ sơ/trang", Trước/Sau (`!page`/`!hasMore`) | — | |
| AC-086…089 | GIỮ NGUYÊN | FS:31-47 logic 4 chip; FS:42-46 `dimension="Hồ sơ/Thanh toán/Ghi sổ/Đối chiếu hồ sơ"`; màu → `calm-chip` FS:12-17 | WT task-inbox-readonly | |
| AC-090 | ĐỔI CHỖ | FS:41 compact (bảng, AW:950) / đầy đủ (drawer, AW:1113) | — | |

### §4.6 Khung drawer (AC-091…096)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-091 | ĐỔI CHỖ | AW:1015-1023 `<Drawer open={mode!=="closed"} width=780 className="acct-drawer-wide">` (`role="dialog" aria-modal`, Esc → `closeDialog` chỉ khi `!busy`, cuộn trong, sheet đáy mobile) | — | `<dialog>`/`showModal` bỏ |
| AC-092 | ĐỔI CHỖ | AW:241-257 `openDetail(id, tab)`; gọi từ hàng, TaskInbox, phiếu lương, sau lưu/thao tác | AT | Chưa `?id=` (C-08) |
| AC-093 | ĐỔI CHỖ | AW:620-635 `drawerTitle`/`drawerEyebrow` 3 chế độ; Drawer `aria-labelledby` tự sinh | — | |
| AC-094 | ĐỔI CHỖ | AW:1056-1066 "Quay lại hồ sơ" (form/action khi có `detail`) | — | |
| AC-095 | ĐỔI CHỖ | AW:1021 `closeLabel="Đóng hồ sơ"` (nút × của Drawer; không hỏi, autosave EW:69) | — | Nút × không `disabled` khi busy nhưng `onClose` bị chặn |
| AC-096 | ĐỔI CHỖ | AW:1069-1073 banner lỗi trong drawer | — | |

### §4.7 Wizard (AC-097…125)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-097 | ĐỔI CHỖ | AW:259-282 `startForm` (`blank()` AW:52 UUID, `date=today()`, kind theo module) | WT entry-wizard | |
| AC-098 | GIỮ NGUYÊN | AW:1076-1081 banner khôi phục `role="status"` + "Tiếp tục bản đó"/"Bỏ bản đó" (`restorable` AW:280-281) | WT entry-wizard | |
| AC-099 / AC-R11 / AC-H14 | GIỮ NGUYÊN | EW:67-71 autosave 400 ms (`saveLocalDraft`), `entryForm.ts` TTL/purge | WT entry-wizard | C-17 |
| AC-100 | GIỮ NGUYÊN | EW:103-117 `<ol class="acct-steps" aria-label="Các bước lập hồ sơ">` bước qua = `<button>`, `aria-current="step"` | WT entry-wizard | |
| AC-101 | GIỮ NGUYÊN | EW:118-121 `<h3 tabIndex={-1}>` "Bước n/4" + `heading.current?.focus()` EW:73; `STEP_HELP` EW:23-28 | WT entry-wizard | C-02 |
| AC-102 | GIỮ NGUYÊN | EW:125-144 select loại (PAYROLL chỉ prefill; khóa khi sửa) + `KIND_HELP` | WT entry-wizard | |
| AC-103 | GIỮ NGUYÊN | EW:145 `TextField` "Nội dung (ghi ngắn gọn)" max 200 | WT | |
| AC-104 | GIỮ NGUYÊN | EW:147 "Người nhận lương" disabled | AT | |
| AC-105 | GIỮ NGUYÊN | EW:225 `/parties?q&limit=8` 200 ms; câu lỗi EW:233 | AT | |
| AC-106 | GIỮ NGUYÊN | EW:289-297 kết quả (tên, MST, "đã dùng n lần"); rỗng EW:314 | — | |
| AC-107 | GIỮ NGUYÊN | EW:298-305 gợi ý "Thêm “…” vào danh mục (đã gõ tay trên n hồ sơ cũ)" | AT | |
| AC-108 | GIỮ NGUYÊN | EW:306-312 "+ Thêm mới “…”"; `create()` EW:241-260 PARTY_EXISTS/PARTY_SIMILAR | AT | AC-324 không thêm |
| AC-109 | GIỮ NGUYÊN | EW:315-320 checkbox `acct-check` (chỉ Thu/Chi) | WT entry-wizard | |
| AC-110 | GIỮ NGUYÊN | EW:321-337 `role="alert"` gần trùng + 2 nút | AT | |
| AC-111 | GIỮ NGUYÊN | EW:262-281 thẻ đối tượng đã chọn ("Tên nhập tay…", "Thêm vào danh mục", "Đổi") | — | Không "Sửa đối tác" (ĐỀ XUẤT) |
| AC-112 | GIỮ NGUYÊN | EW:358-376 "Số tiền (VND)" `groupDigits/digitsOnly` ≤ 12 | WT, AT | |
| AC-113 / AC-114 | GIỮ NGUYÊN | EW:377-388 "Ngày phát sinh" / "Hạn thanh toán" (chỉ công nợ) | WT | |
| AC-115 | GIỮ NGUYÊN | EW:389-394 datalist `/categories` EW:348 | AT | |
| AC-116 | GIỮ NGUYÊN | EW:395-398 "Kho / công trình" ≤ 200 | WT | |
| AC-117 | GIỮ NGUYÊN | EW:399 "Sửa hồ sơ sẽ đưa hồ sơ về bản nháp để duyệt lại." (`acct-info`) | AT | |
| AC-118 / AC-119 | GIỮ NGUYÊN | EW:159-170 2 textarea (≤ 2000 / ≤ 500) + hint | WT | |
| AC-120 | GIỮ NGUYÊN | EW:443-452 `Review` 7 hàng + "Sửa" + câu kết nguyên văn | WT | C-02 |
| AC-121 | GIỮ NGUYÊN | EW:406-421 `/entries/duplicate-check` + `role="alert"` EW:432-441 | AT | |
| AC-122 / AC-123 | GIỮ NGUYÊN | EW:174-186 chân Hủy / "← Quay lại (giữ nguyên dữ liệu)" / "Tiếp: … →" / "Lưu bản nháp"; Enter = `<form onSubmit>` EW:95-102 | WT entry-wizard | |
| AC-124 | GIỮ NGUYÊN | AW:339-360 `saveDraft` POST/PUT (`toRequestBody(draft, editing ? detail!.entry.version : undefined)`), `clearLocalDraft` sau phản hồi, mở drawer tab INFO | WT entry-wizard, AT | |
| AC-125 | GIỮ NGUYÊN | EW:187-191 `role="alert"` "Còn n mục cần hoàn thiện…" | WT | |

### §4.8–4.9 Chi tiết hồ sơ (AC-126…151)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-126 | ĐỔI CHỖ | AW:1099-1111 4 `acct-metric` | — | |
| AC-127 | ĐỔI CHỖ | AW:1113 `<FourStatusBar entry={e}/>` | WT task-inbox-readonly | |
| AC-128 / AC-R08 | ĐỔI CHỖ | AW:1115-1122 `nextStep` → `acct-info` "Bước tiếp theo (việc của bạn/người khác làm)" | WT guide-foundation | |
| AC-129 | ĐỔI CHỖ | AW:1124 `<GuidePanel topicId="entry-detail"/>` | WT guide-foundation | |
| AC-130 | ĐỔI CHỖ | AW:1125-1127 "Người lập: … · Phiên bản n. Duyệt chỉ cho phép…" | — | |
| AC-131 | ĐỔI CHỖ | AW:1128-1150 `role="tablist"` 6 `role="tab" aria-selected aria-controls` (`DETAIL_TABS` AW:76), `tabpanel` AW:1151-1156; nhảy tab sau thao tác AW:373-380 | — | Nhãn "Thông tin"/"Tiền" theo artboard |
| AC-132 | ĐỔI CHỖ | AW:1158-1178 `<dl class="acct-dl">` 8 mục | — | |
| AC-133 | ĐỔI CHỖ | AW:1180-1208 checklist 4 mục (`Checklist` AW:1975 Chip Đạt/Chưa) | — | C-02 |
| AC-134 | ĐỔI CHỖ | AW:1209-1214 `role="alert"` REJECTED | — | |
| AC-135 | ĐỔI CHỖ | AW:1219-1223 tiêu đề + quy tắc 5 tệp/2 MB | — | |
| AC-136 | ĐỔI CHỖ | AW:1225-1238 "Tải ↓" → `download()` AW:413 (`GET /documents/:id`) | AT | |
| AC-137 | ĐỔI CHỖ | AW:1242-1248 StateBlock empty "Chưa có chứng từ." | — | |
| AC-138 | ĐỔI CHỖ | AW:1250-1263 `input type="file" accept=…` disabled khi busy/≥5; ẩn CANCELLED; `upload()` AW:389 (2 MB, version) | AT | C-18 |
| AC-139 | ĐỔI CHỖ | AW:1268-1283 tiêu đề + lối tắt Ghi nhận/Quyết toán (cùng closure `act.pay/settle`) | — | |
| AC-140 | ĐỔI CHỖ | AW:1286-1342 thẻ dòng tiền (Bút toán điều chỉnh/Nhận hoàn ứng/Đã thu/Đã chi; đã đảo `acct-warn`); rỗng AW:1344 | — | |
| AC-141 | ĐỔI CHỖ | AW:1319-1339 "Báo sai sót / đề nghị điều chỉnh →" → `startAction("adjustment", "adjustments", … MOVEMENT)` | AT | |
| AC-142 | ĐỔI CHỖ | AW:1348-1357 3 ô tạm ứng | — | |
| AC-143 | ĐỔI CHỖ | AW:1359-1407 thẻ quyết toán (Chip Đã ghi nhận/Đã điều chỉnh); rỗng AW:1408 | — | |
| AC-144 | ĐỔI CHỖ | AW:1385-1404 "Đề nghị điều chỉnh →" (SETTLEMENT) | AT | |
| AC-145 | ĐỔI CHỖ | AW:1412-1415 chú 200 dòng | — | |
| AC-146 | ĐỔI CHỖ | AW:1418-1442 thẻ yêu cầu (Chip trạng thái 3 nhãn); rỗng AW:1485-1490 | — | |
| AC-147 | ĐỔI CHỖ | AW:1443-1446 "Bạn là người đề nghị, cần tài khoản khác duyệt." | AT | |
| AC-148 / AC-149 | ĐỔI CHỖ | AW:1448-1482 "Kiểm tra & duyệt" / "Từ chối" → `adjustment-decision` APPROVE/REJECT | AT | |
| AC-150 | ĐỔI CHỖ | AW:1493-1499 `<HistoryTrail>`; HT:48-100 nhãn hành động + Chip mã, giờ vi-VN, người, trường, diff trước→sau | AT | |
| AC-151 | ĐỔI CHỖ | HT:103-109 "Tải lịch sử cũ hơn" → `loadMoreHistory` AW:432 (`?offset=`, khử trùng id) | AT | |

### §4.10 Thao tác tiếp theo (AC-152…166)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-152 | ĐỔI CHỖ | Tab ACTIONS AW:1501-1672 (tiêu đề + chú "Mỗi thao tác kiểm tra lại…"); nút chính ghim chân Drawer AW:1024-1051 (`primary` AW:610-619, cùng điều kiện) + "Thao tác khác" → tab ACTIONS | — | Cột phải ≥ lg → tab |
| AC-153 | ĐỔI CHỖ | AW:1511-1518 "Sửa thông tin nháp" → `startEdit` AW:286 (`editable` AW:488) | AT | |
| AC-154 | ĐH (giữ) | AW:517-523 `act.post` `{ action: "POST" }`; nút "Ghi nhận" AW:1519-1527 (+ ghim) | WT m2-worklist-cofounder | Không sửa, không ký hiệu (C-01) |
| AC-155 / AC-M04 | ĐỔI CHỖ / GIỮ NGUYÊN | AW:525-531 `act.submit` SUBMIT; `{e.kind === "PAYROLL" && (` AW:1529-1538 | WT m2 | KHÔNG ĐỔI |
| AC-156 | ĐỔI CHỖ | AW:533-539 `act.cancel` CANCEL; nút `dangerStyle` AW:1540-1546 | — | |
| AC-157 | ĐỔI CHỖ | AW:1550-1553 chữ maker SUBMITTED (`acct-warn`) | — | |
| AC-158 / AC-159 | ĐỔI CHỖ | AW:541-555 `act.approve`/`act.reject`; nút AW:1556-1573 (chỉ ≠ maker) | AT | C-03 |
| AC-160 | ĐỔI CHỖ | AW:557-565 `act.pay` (`payments`); `canPay` AW:607; nút AW:1578-1587 + tab Tiền + ghim | AT | C-04 |
| AC-161 | ĐỔI CHỖ | AW:566-577 `act.settle` (`settlements`, EXPENSE mặc định); `canSettle` AW:608 | AT | |
| AC-162 | ĐỔI CHỖ | AW:578-585 `act.reconcile` (`reconcile`, balance); nút AW:1597-1604 | AT | C-19 |
| AC-163 | ĐỔI CHỖ | AW:586-593 `act.refresh` REFRESH_PAYROLL; điều kiện AW:1606-1619 | AT | |
| AC-164 | ĐỔI CHỖ | AW:1620-1636 chữ CANCELLED + `act.restore` RESTORE (maker) | — | |
| AC-165 | ĐỔI CHỖ | AW:1637-1642 chữ non-maker DRAFT/REJECTED | — | C-02 |
| AC-166 | ĐỔI CHỖ | AW:1643-1668 "Kiểm tra chứng từ"/"Xem lịch sử"/"Tải lại hồ sơ" (+ "Tải lại hồ sơ" ở chân drawer AW:1040-1049) | — | |

### §4.11 Form xác nhận (AC-167…176)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-167 | ĐỔI CHỖ | AW:1682-1696 `acct-warn` help + 3 ô; defaults `startAction` AW:310-337 (UUID, version, today, remaining, BANK); dòng "Mặc định: …" AW:1885-1887 | — | |
| AC-168 | GIỮ NGUYÊN | AW:1698-1718 select "Loại xử lý" | AT | |
| AC-169 | GIỮ NGUYÊN | AW:1720-1745 "Số tiền thực tế (VND)" `pattern="[1-9][0-9]{0,11}"` + caption | AT | |
| AC-170 | GIỮ NGUYÊN | AW:1747-1767 "Ngày ghi nhận / điều chỉnh" `type="date"` (không thêm `max` — client như hôm nay) | — | |
| AC-171 | GIỮ NGUYÊN | AW:1769-1805 "Phương thức" + "Mã giao dịch / số phiếu (không trùng)" | AT | |
| AC-172 | GIỮ NGUYÊN | AW:1808-1824 textarea lý do thiếu chứng từ | AT | |
| AC-173 | GIỮ NGUYÊN | AW:1826-1845 "Số còn lại đã đối chiếu (VND)" `pattern="[0-9]{1,12}"` | AT | |
| AC-174 | GIỮ NGUYÊN | AW:1846-1883 textarea reason/note ≤ 1000, `required` theo loại (+ hint "Bắt buộc với loại thao tác này.") | AT | |
| AC-175 | GIỮ NGUYÊN | AW:1889-1917 fieldset 2 checkbox `required`; nút khóa `busy‖!checked‖!checkedMoney` AW:1927 | — | |
| AC-176 | ĐỔI CHỖ | AW:1919-1933 chân "Quay lại kiểm tra" / "Xác nhận · <title>"; `executeAction` AW:362-387 nhảy tab | AT | |

### §4.12 Đối soát `/accounting/bank` (AC-177…218) — BR
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-177 | ĐỔI CHỖ | BR:38 eyebrow "Kế toán › Đối soát", h1 "Đối soát", lead cũ | — | |
| AC-178 | ĐỔI CHỖ | BR:38 month "Kỳ sao kê" (from/to đầu-cuối tháng, rỗng bỏ qua, page 0) | AT | |
| AC-179 | ĐỔI CHỖ | BR:38 "Hướng dẫn ↗" → `/accounting/guide#doi-soat`; BR:39 "Tìm đúng giao dịch" | — | |
| AC-180 / 181 | ĐỔI CHỖ | BR:41 `<details class="acct-details">` "Bộ lọc nâng cao": Từ ngày / Đến ngày | AT | |
| AC-182 | ĐỔI CHỖ | BR:41 "Hôm nay · Chưa đối soát" (không reset bộ lọc khác) | — | Nhãn hôm nay giữ |
| AC-183 | ĐỔI CHỖ | BR:40 ô tìm aria giữ; debounce 300 ms BR:23 | AT | |
| AC-184 | CẦN LÀM RÕ | BR:41 "Số tài khoản (sao kê cũ)" aria "Lọc tài khoản ngân hàng" | — | C-10 |
| AC-185 | GỘP | BR:41 select "Trạng thái đối soát" + dải `acct-seg` BR:42 cùng `state` | AT | |
| AC-186 | ĐỔI CHỖ | BR:40 select "Lọc theo tài khoản đã khai báo" (`accounts?all=1` BR:18) | — | Lỗi danh mục vẫn nuốt im |
| AC-187 / 188 | ĐỔI CHỖ | BR:41 Chiều / Loại (7 nhãn `classLabels`) | WT statement-import | |
| AC-189 | ĐỔI CHỖ | BR:40 "Xuất Excel · mọi trang" (`exportExcel` BR:25 y nguyên); link "Báo cáo" → `/accounting/cofounder` BR:39; CD:85 link ngược "Xuất Excel giao dịch" → `/accounting/bank` | AT | Không tạo route mới |
| AC-190…193 | GỘP | BR:34-35, 42 `acct-seg` 5 nút `aria-pressed` | AT | AC-193 không gỡ khớp (C-07) |
| AC-194 | GỘP | BR:42 "Chưa phân loại: n" + link "Cần xử lý" → `/accounting/worklist` | AT | |
| AC-195 | ĐỔI CHỖ | BR:42 dòng tổng nguyên văn | AT | C-08 |
| AC-196 | CẦN LÀM RÕ | BR:43 dải nguồn chữ cố định | — | C-08 |
| AC-197 / AC-315 (DS) | ĐỔI CHỖ | BR:44 `acct-alert role="alert"` (server text + `errorWithFix`) / `acct-notice role="status"` | WT guide-foundation | SIP vẫn in chữ thô |
| AC-198 | ĐỔI CHỖ | BR:38 "Nhập sao kê" → `Drawer` 720 BR:67 chứa SIP; `onImported` → `setPage(0); load()` | — | Drawer không tự đóng (giữ thông điệp) |
| AC-199 / 200 | ĐỔI CHỖ | BR:45 "Giao dịch cần xử lý" · "50 dòng / trang" · "n giao dịch · Trang n" | AT | |
| AC-201 / 202 | ĐỔI CHỖ | BR:45 Trước/Sau | AT | |
| AC-203 | ĐỔI CHỖ | BR:46 thanh chọn nhiều (7 nhãn, Áp dụng/Bỏ chọn); `classify` BR:30 | AT | Không xóa chọn khi đổi trang (như hôm nay) |
| AC-204 | ĐỔI CHỖ | BR:47 đoạn "Phân loại … không đối soát." | — | |
| AC-205 | ĐỔI CHỖ | BR:48-65 bảng 9 cột `acct-table`, "(tự sinh)" BR:56, không sort | — | Cột Số dư luôn hiện |
| AC-206 | ĐỔI CHỖ | BR:54 checkbox "Chọn giao dịch <ref>" | — | |
| AC-207 | GỘP | BR:60 select hàng nhãn hợp chiều → `classify([id])`; đã khớp "Theo hồ sơ thu/chi" | AT | |
| AC-208 | ĐỔI CHỖ | BR:61 3 trạng thái | — | |
| AC-209 | ĐỔI CHỖ | BR:62 "Đối soát" → drawer khớp | — | |
| AC-210 | ĐỔI CHỖ | BR:66 StateBlock empty "Chưa có sao kê trong kỳ." + nút "Nhập sao kê" chỉ khi `!rows.length && !error` | — | Rỗng tách khỏi lỗi |
| AC-211 | GỘP | BR:68 `Drawer` "Ghép giao dịch <ref>" (Esc chỉ khi `!busy`, focus do Drawer); câu quy tắc nguyên văn | — | Chỉ nguồn `GET /bank` (C-07) |
| AC-212 / 213 | GỘP | BR:68 select "Khoản thu chi" (lọc client cùng tiền+chiều — AC-R14), "Khoản chi trước/sau" | — | |
| AC-214 / 215 | GỘP | BR:68 "Căn cứ đối soát" + checkbox nguyên văn | — | |
| AC-216 / AC-M08 | GỘP | BR:68 "Xác nhận khớp" `disabled={busy‖!confirm‖!movement‖!note.trim()}` → `POST /bank/:id/match` | AT | Không gỡ khớp |
| AC-217 | GỘP | BR:68 "Đóng" + × | — | Không "Để sau" |
| AC-218 / AC-H01 | ĐH (giữ) | BR:16 `preview`, BR:32 `file()`, BR:33 `template()` — mã chết giữ, không gọi | — | Không "Tải mẫu" |

### §4.13 Bộ nhập sao kê (AC-219…231) — SIP
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-219 | GIỮ NGUYÊN | SIP:198 chữ giới thiệu | — | C-08 |
| AC-220 | GIỮ NGUYÊN | SIP:185 StateBlock empty + link 'Mở "Tài khoản & quỹ"' → `/accounting/accounts` (đích AC:129 `#tai-khoan`); SIP:180 StateBlock loading thay `null` | — | Chỉ đổi hiển thị |
| AC-221 | GIỮ NGUYÊN | SIP:200-201 select tài khoản | WT statement-import | |
| AC-222 | GIỮ NGUYÊN | SIP:207 `input[type=file] accept=".xlsx,.csv"`; `onFile` SIP:105-148 (5 MB, SHA-256 SIP:110) | WT | C-16 |
| AC-223 | GIỮ NGUYÊN | SIP:216-235 Bước 1 | WT | |
| AC-224 | GIỮ NGUYÊN | SIP:141,155 `acct-stmt-map:<accountId>` | WT | C-17 |
| AC-225 | GIỮ NGUYÊN | SIP:238-247 Bước 2 `role="status" aria-live` | WT | |
| AC-226 | GIỮ NGUYÊN | SIP:250-270 bảng 8 cột | WT | |
| AC-227 / AC-R12 | GIỮ NGUYÊN | SIP:78-103 dry-run 250 ms, chunk 500; xem trước 300 SIP:258 | AT, WT | |
| AC-228 | GIỮ NGUYÊN | SIP:272 nút xác nhận (`canConfirm` SIP:191); `confirm()` SIP:159-177 | AT | |
| AC-229 / 230 | GIỮ NGUYÊN | SIP:273-274 | — | |
| AC-231 | GIỮ NGUYÊN | SIP:282-287 `<details>` lần nhập gần đây (`GET /bank/imports?accountId` SIP:49) | — | |

### §4.14 Tài khoản & quỹ (AC-232…254) — AC
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-232 | ĐỔI CHỖ | AC:130-136 eyebrow/h1 "Tài khoản & quỹ tiền"/lead/link "Không gian Kế toán"; nav "Mục Thiết lập" AC:145 | WT account-catalog | |
| AC-233 | ĐỔI CHỖ | AC:138 "Thêm tài khoản" → Drawer AC:210 | — | |
| AC-234 | ĐỔI CHỖ | AC:148-156 card "Đọc trước khi thêm" nguyên văn | WT account-catalog | |
| AC-235 | ĐỔI CHỖ | AC:161-163 checkbox | — | |
| AC-236 | ĐỔI CHỖ | AC:167-174 StateBlock empty "Chưa có tài khoản nào." | WT | |
| AC-237 | ĐỔI CHỖ | AC:178-205 thẻ `acct-dl` | WT | |
| AC-238 | ĐỔI CHỖ | AC:201-203 `acct-warn` "Còn thiếu" | WT | C-25 |
| AC-239 / 240 | ĐỔI CHỖ | AC:191-192 Sửa / Ngừng dùng-Bật lại (`toggleActive` AC:106-118) | — | |
| AC-241 | ĐỔI CHỖ | AC:210-287 Drawer 520; `save()` AC:83-105 (`await request(` trước `setNotice(`) | WT account-catalog | |
| AC-242…250 | GIỮ NGUYÊN | AC:231-267 các trường | WT | |
| AC-246 | CẦN LÀM RÕ | AC:248-250 | — | C-09 |
| AC-251 | ẨN THEO QUYỀN | AC:268-272 `disabled={!canDecideTreatment}` + hint; `toBody` chỉ SA | WT, AT | |
| AC-252 | GIỮ NGUYÊN | AC:216-220 footer Hủy / Lưu tài khoản (`form={formId}`) | — | |
| AC-253 | GIỮ NGUYÊN | AC:274-282 cảnh báo trùng + 2 nút | WT | |
| AC-254 | GIỮ NGUYÊN | AC:283 đếm lỗi | WT | |

### §4.15 Kết nối ngân hàng (AC-255…268) — BC
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-255 | ẨN THEO QUYỀN | BC:86-97 (SA "Thêm kết nối"; ACCOUNTANT dòng "Chỉ SUPER_ADMIN…") | WT bank-connections | |
| AC-256 | ĐỔI CHỖ | BC:99-107 card thông tin + banner | WT | |
| AC-257 / AC-323 | ẨN THEO QUYỀN / GIỮ NGUYÊN | BC:112-120 banner khóa một lần (giá trị do server trả một lần, như hôm nay) | WT | Không "Sao chép" |
| AC-258 | ĐỔI CHỖ | BC:123 StateBlock empty | — | |
| AC-259 | GỘP | BC:124-168 thẻ kết nối (Chip `connectionLabel`, dl, Mã API/Khóa webhook "đã cấu hình/chưa/không dùng"); rút gọn CF:122-150 | WT bank-connections, cashflow-live, sync-summary | Token/HMAC không bao giờ in |
| AC-260 | ĐỔI CHỖ | BC:148-152 chip cảnh báo | WT sync-summary | |
| AC-261 | GỘP | BC:153-155 "Đồng bộ ngay" (cả hai vai trò) — **không** thêm ở CF (hôm nay không có) | AT | Giữ như hôm nay |
| AC-262…265 | ẨN THEO QUYỀN | BC:158-161 → Drawer kích hoạt BC:236-281, Tạm dừng, Bật lại, Drawer "Đổi phạm vi" BC:302-317 (`releaseExisting:false`) | AT | |
| AC-266 | ẨN THEO QUYỀN | BC:236-281 (`type="password"` mã API + TOKEN_WARNING; `run()` BC:249-255) | WT | |
| AC-267 | ẨN THEO QUYỀN | BC:171-234 Drawer "Thêm kết nối" (`authMode` luôn HMAC) | WT, AT | |
| AC-268 | ẨN THEO QUYỀN | BC:162, 283-300 Drawer "Ngắt kết nối" `disabled={busy ‖ !cut.sure ‖ !cut.reason.trim()}` | WT | |

### §4.16 Dòng tiền (AC-269…283) — CF
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-269 | ĐỔI CHỖ | CF:107-117 h1 "Dòng tiền", lead `anyLive`, 2 link | WT cashflow-live | |
| AC-270 | GIỮ NGUYÊN | CF:72-76 30 s (4 lời gọi CF:60) | — | C-23 |
| AC-271 | GỘP | CF:122-150; rỗng CF:129 | WT | |
| AC-272 / AC-H11 | ĐỔI CHỖ | CF:148 checkbox; CF:151 banner `role="status"`; `sandbox=1` CF:59 | WT | |
| AC-273 / C-11 | ĐỔI CHỖ | CF:157-161 + chú "Kỳ luôn là tháng hiện tại (UTC+7)" | — | Không bộ chọn kỳ |
| AC-274…277 | ĐỔI CHỖ/GỘP | CF:162-165 | — | |
| AC-278 | ĐỔI CHỖ | CF:166-167 tile link → worklist / bank | — | |
| AC-279 / AC-R17 | ĐỔI CHỖ | CF:171-191 (`Số dư theo sổ: {summary.bookBalance.reason}` CF:174; "Ngân hàng chưa báo số dư" CF:182) | WT | |
| AC-280 | ĐỔI CHỖ | CF:193-203 | — | |
| AC-281 | GỘP | CF:206-227 (+ checkbox yếu CF:209) | WT | |
| AC-282 | ĐỔI CHỖ | CF:231-245 Drawer xác nhận; `disabled` nguyên văn CF:234; `confirmPair()` CF:82-95 | WT | |
| AC-283 | ĐỔI CHỖ | CF:247-255 | — | |

### §4.17 Việc với sao kê (AC-284…295) — WL
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-284 | ĐỔI CHỖ | WL:95-106 h1 "Cần xử lý", lead nguyên văn, Tải lại, link bank/cofounder | WT m2 | |
| AC-285 | ĐỔI CHỖ | WL:113-130 nhóm 1 (`LineRow` WL:35-48 module-level) | WT m2 | Tiêu đề hôm nay giữ |
| AC-286 / AC-R13 | GỘP | WL:118-125 select `labelsFor` + "Phân loại" | AT | |
| AC-287 | ĐỔI CHỖ | WL:132-146 nhóm 2 + `actionFor(l).text` | AT | |
| AC-288 / 289 / AC-M01 | ĐH (giữ) | WL:139 nút (disabled khi ≠ COMPANY; `id: crypto.randomUUID(), f: blankPost`); Drawer form WL:148-173 (`await call(…/create-entry` trước `setNotice`) | WT m2 | C-01 |
| AC-290 | GỘP | WL:140, Drawer khớp WL:175-194 (`candidates` ±10 ngày; `disabled={busy ‖ !match.sure ‖ !match.note.trim()}`) | WT m2 | Chưa gộp vật lý với BR (C-07) |
| AC-291 | ĐỔI CHỖ | WL:141 "Phân loại lại" | AT | |
| AC-292 / AC-M02 | GỘP | WL:198-207 thẻ Tiền cấp / Chuyển nội bộ chỉ đọc | AT | Không "Mở" (C-26) |
| AC-293 | ĐỔI CHỖ | WL:34 `Stage` (`lineStages`) | WT m2 | |
| AC-294 / AC-M05 | ĐỔI CHỖ | WL:44 cảnh báo vàng; WL:139 disabled | — | |
| AC-295 | ĐỔI CHỖ | WL:209-212 nhóm hồ sơ chưa thấy (không bấm) | — | C-26 |

### §4.18 Tiền cấp / Báo cáo (AC-296…310) — CD (tab "Báo cáo")
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-296 | ĐỔI CHỖ | CD:75-87 h1 "Báo cáo: tiền đã cấp, đã chi và chưa quyết toán", lead, link worklist/cashflow | WT m2 | ACCOUNTANT vẫn xem (C-12) |
| AC-297 | ĐỔI CHỖ | CD:82 select khoảng (RANGES) | WT m2 | |
| AC-298 | GIỮ NGUYÊN | CD:62 `setInterval(() => { if (!document.hidden) void load(); }, 30_000)` | WT m2 | |
| AC-299…302 | ĐỔI CHỖ/GỘP | CD:95-123 (`data-testid` funded/remaining/unsettled) | WT m2 | |
| AC-303 / 304 | ĐỔI CHỖ | CD:127-133 bảng | WT m2 | |
| AC-305 | GỘP | CD:137-141 "Phân loại ngay" → `/accounting/worklist`; AW:737 | WT m2 | |
| AC-306 | GỘP | CD:142-144 Chip mã/tông | WT m2 | |
| AC-307 / AC-R16 | GỘP | CD:147-153; CF:122-150 | WT sync-summary | |
| AC-308 | ĐỔI CHỖ | CD:155-157 7 ô | WT m2 | |
| AC-309 / AC-M03 | ĐỔI CHỖ | CD:159-173 bảng số dư sổ vs ngân hàng; blockers Chip; rỗng "Chưa đủ dữ liệu" | WT m2 | |
| AC-310 | ĐỔI CHỖ | CD:175-177 Ghi chú | — | |

### §4.19 Hướng dẫn (AC-311…315)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-311 | ĐỔI CHỖ | GP:15 "← Quay lại Không gian Kế toán" → `/accounting`, h1, 2 câu | — | |
| AC-312 | ĐỔI CHỖ | GP:15 `<nav id="muc-luc" aria-label="Mục lục hướng dẫn kế toán">` 10 anchor hash giữ | — | |
| AC-313 / AC-H17 | CẦN LÀM RÕ | GP:3-13 10 chương nguyên văn, ảnh `/accounting-guide/v1/*.png` | — | C-02/C-22 |
| AC-314 | GIỮ NGUYÊN | GuidePanel ở TI:118 (`finance-home`), AW:891 (`entry-list`), AW:1124 (`entry-detail`); cơ chế `fp_guide_v1` không đổi | WT guide-foundation | |
| AC-315 | GIỮ NGUYÊN (mở rộng) | `errorWithFix` ở AW:72, BR:44, CF, BC | WT guide-foundation | |

### §4.20 Điều hướng toàn cục (AC-316…322)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-316 / 317 / 318 | ĐỔI CHỖ / GIỮ NGUYÊN | `config/navItems.ts` (mảng 02, không đụng) | WT financial-role-gating | C-28 |
| AC-319 | ĐỔI CHỖ | `CalmHeader` "Kế toán nội bộ" (02) + eyebrow "Kế toán › <màn>" ở từng h1 | — | |
| AC-320 / AC-H03 | ĐH (giữ) | `Sidebar.tsx` không đụng | WT financial-role-gating | |
| AC-321 | GIỮ NGUYÊN | AW:801-806 | WT | |
| AC-322 | GIỮ NGUYÊN | `/reconciliation` (mảng PY) | — | C-19 |

### §4.21 Chỉ backend / nền (AC-323…332)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| AC-323 | GIỮ NGUYÊN | URL trong BC:115 | AT | |
| AC-324 / 325 / 326 / 327 / 331 | CHƯA CÓ UI | không thêm UI, không thêm API | — | |
| AC-328 / AC-H02 | GIỮ NGUYÊN | server | AT | |
| AC-329 / 330 | GIỮ NGUYÊN | nền; chú BC:320, CF:122-150 | AT | |
| AC-332 | GIỮ NGUYÊN | SYS-AUD (mảng khác) | AT | C-24 |

### §11.1 Quy tắc (AC-R01…R21) — logic không đổi
| ID | Chỗ |
|---|---|
| AC-R01 | TY `money`, EW `groupDigits/digitsOnly`, AW:1723 pattern |
| AC-R02 | TY `today()` |
| AC-R03 | TY `balance`; AW:960, TI:178-184 |
| AC-R04 | TY `paymentLabel`; AW:557-565 nhãn thu/chi |
| AC-R05 | FS:31-47 |
| AC-R06 / R07 | AW:486-488 `isMaker/editable`, điều kiện nút AW:607-619, 1511-1636 |
| AC-R08 | `nextStep.ts`, AW:1116 |
| AC-R09 | AW:492-496 |
| AC-R10 | TI:53-60 |
| AC-R11 | `entryForm.ts`, AW:280-281 |
| AC-R12 | `statementImport.ts`, SIP |
| AC-R13 | `worklistLogic.ts`/`statementImport.ts`, WL:118, BR:60 |
| AC-R14 | BR:68 |
| AC-R15 | `cashflowLogic.ts`, CF:99/133, BC:127 |
| AC-R16 | `cofounderLogic.ts`, CD:147 |
| AC-R17 | CF:171-191, CD:159-173 |
| AC-R18 | TI:130, AW:764, AW:1010, CF/CD câu trung thực |
| AC-R19 | `connectionsLogic.ts`, BC:184/247 |
| AC-R20 | TI:178-184 |
| AC-R21 | AW:86 (300 ms), AW:129 (20 s), CF:72/CD:62 (30 s), EW:69 (400 ms), EW:235 (200 ms), SIP:78 (250 ms) |

### §11.2 Bất biến M2 (AC-M01…M14) — không đổi
| ID | Chỗ |
|---|---|
| M01 | WL:139-173 |
| M02 | WL:198-207 |
| M03 | hạ tầng server; CF/CD chữ "giữ kín" |
| M04 | AW:1529-1538 (PAYROLL chỉ SUBMIT/APPROVE) |
| M05 | WL:44, 139 |
| M06 | CF:59, 151 |
| M07 | hạ tầng |
| M08 | BR:68 |
| M09 | AW:321 `version` mọi payload; AW:385 upload `version`; AC/BC `version` |
| M10…M14 | server |

### §10 Mục ẩn (AC-H01…H18)
| ID | Chỗ |
|---|---|
| H01 | BR:16,32,33 (mã chết giữ) |
| H02 | server |
| H03 | `Sidebar.tsx` không đụng |
| H04 | EW:197 `clearDraftAfterSave`, `entryForm.filledFields` giữ |
| H05 | CHƯA CÓ UI — không thêm |
| H06 | BC:189 `authMode` HMAC (C-13) |
| H07 | BC:197 |
| H08 / H09 | BC:204, 213 |
| H10 | lỗi server qua `errorWithFix` BC:109 |
| H11 | CF:148-151 |
| H12 | BC:309 `releaseExisting:false` |
| H13 | server |
| H14 | EW:69, SIP:141, GuidePanel |
| H15 | **đã chuyển**: không còn component nào import `design-c.css`/`accounting.css` (C-20 = Calm) |
| H16 | SH + CSS (drawer/sheet, `.acct-table-wrap`/`overflow-x-auto`, lưới 1 cột < 768) |
| H17 | GP ảnh public |
| H18 | DB |

### §12 CẦN LÀM RÕ (C-01…C-30) — tất cả giữ hiện trạng
| ID | Chỗ giữ nguyên |
|---|---|
| C-01 | AW:517-523 "Ghi nhận"; WL:139-173 "Tạo hồ sơ từ giao dịch" — vẫn bấm được, không ký hiệu |
| C-02 | AW:713 banner, AW:771 bước, EW:451 câu kết, EW:23-28 trợ giúp, AW:1204 checklist 4, AW:1637 non-maker, GP chương |
| C-03 | AW:1556-1573 |
| C-04 | AW:1578 |
| C-05 | TI nhóm lương không nút |
| C-06 | AW:790, 1606 |
| C-07 | BR:68 / WL:175 hai drawer khớp riêng |
| C-08 | TI:113, BR:42-43, SIP:198; không `?tab=/?id=/?line=` |
| C-09 | AC:248 |
| C-10 | BR:25, 41 |
| C-11 | CF:157 |
| C-12 | CD:75 |
| C-13 | không UI cho API-only |
| C-14 | AW:848 |
| C-15 | AW:492, TI:55 |
| C-16 | SIP:110 |
| C-17 | EW:69, SIP:141, GuidePanel |
| C-18 | AW:1250 |
| C-19 | AW:1597, FS:46 |
| C-20 | Baseline = Calm (CSS mới); 2 file cũ chờ xóa |
| C-21 | ngoài phạm vi |
| C-22 | GP công khai |
| C-23 | CF:72, CD:62, SH:61 (chip đếm cache 30 s) |
| C-24 | SYS-AUD |
| C-25 | AC:201, CD:159 |
| C-26 | WL:198-212 không bấm |
| C-27 | `payroll-authority.test.ts` (nay pass) |
| C-28 | `navItems.ts` |
| C-29 | login |
| C-30 | TI nhóm BANK_UNMATCHED theo server |

## 3. Danh sách thay đổi hành vi

**Không có thay đổi API / payload / quyền / logic.** Khác biệt chỉ ở hiển thị (ghi để người điều phối biết):
1. AC-005, AC-006 (và `role===null` ở CF/WL/CD/AC): `null`/trang trắng → `StateBlock` "Không có quyền truy cập" / "Đang kiểm tra quyền kế toán…" (yêu cầu đề bài; không đổi vai trò được phép).
2. AC-220, SIP khi `accounts===null`: `null` → StateBlock loading.
3. AC-210, AC-083: trạng thái rỗng không còn hiện khi đang có lỗi (nguyên tắc 6 của TARGET-IA).
4. AC-198: `StatementImportPanel` mount khi mở drawer "Nhập sao kê" (hôm nay luôn mount trong `<details>` gập) → `GET /accounts`, `GET /bank/imports?accountId` gọi lúc mở drawer (cùng URL); state nhập mất khi đóng drawer.
5. AC-017: chip "Cần xử lý (n)" gọi thêm `GET /accounting/tasks` (chỉ đọc, `operationalFetch` cache 30 s, chỉ khi vai trò được phép) ở mọi màn KT; trên `/accounting` TaskInbox vẫn gọi riêng như hôm nay.
6. AC-091/AC-095: Drawer thay `<dialog>`: nút × không `disabled` khi busy nhưng `onClose` bị chặn khi busy (Esc cũng vậy) — kết quả như hôm nay; Drawer không trap Tab (bản `<dialog>`/focus-trap thủ công của BR có).

## 4. Cố ý giữ nguyên dù prototype khác
1. "Tổng quan"/"Hồ sơ" trên thanh tab phụ là nút đổi module tại chỗ (không `?tab=`), từ màn khác dùng bộ nhớ module-level — vì không thêm query (đề bài).
2. Không gộp TaskInbox/"Sai lệch" vào `/accounting/worklist`, không gộp hai drawer "Khớp" (BR ↔ WL), không "Đồng bộ ngay" trên Dòng tiền, không bảng giao dịch 4 đoạn trên Dòng tiền, không seg lọc nhanh/popover "Bộ lọc"/"Thêm" — tất cả cần API hoặc trộn luồng khác nhau (C-07, AC-261).
3. Không ship mọi ĐỀ XUẤT/CHƯA CÓ UI: Gỡ khớp, Để sau, Tải mẫu, Gắn chân còn lại, Gỡ ghép tiền cấp, Ghi chú phân loại, Sửa đối tác, Sao chép khóa, Xử lý hàng đợi, Lịch sử đồng bộ, `releaseExisting`, chọn `authMode`, tách Tiền mặt/Chuyển khoản, cột "Loại", bộ chọn kỳ dòng tiền, deep-link.
4. Nhãn cũ giữ khi test grep hoặc chưa quyết: "Hôm nay · Chưa đối soát", "Trạng thái đối soát", tiêu đề nhóm worklist "1. Chưa phân loại", mọi câu C-02 (lập→duyệt).
5. Thiết lập không có 3 tab thật: hai panel xếp dọc + nav anchor; Hướng dẫn vẫn route riêng công khai.
6. Mỗi màn vẫn có `<h1>` riêng (như hôm nay và artboard) dù `CalmHeader` cũng có `<h1>` "Kế toán nội bộ".
7. GuidePanel (ngoài mảng) giữ nguyên, màu đổi qua khối tương thích `.acct …` trong CSS — gỡ khi GuidePanel chuyển Calm.

## 5. Checklist kiểm tra bằng mắt (người điều phối)
- **Mọi màn, ADMIN/IT**: thanh tab phụ 7 mục hiện; `/accounting`, `/worklist`, `/cashflow`, `/cofounder`, `/accounts` → một khối "Không có quyền truy cập" nêu vai trò + câu màn + câu IT + "Về Bảng điều khiển"; `/bank` → khung + banner đỏ 403; `/guide` mở được. Không có chip "Cần xử lý (n)".
- **ACCOUNTANT/SUPER_ADMIN `/accounting`**: chip (n) trên "Cần xử lý"; eyebrow/h1 "Tổng quan"; Kỳ tra cứu, Tải lại, Hướng dẫn; seg 5 module (bấm "Hồ sơ" trên thanh tab → Thu & Chi; "Tổng quan" quay lại); TaskInbox (GuidePanel tự mở 1 lần, Tải lại, 4 trạng thái, nhóm + nút nhãn server, "Xem tất cả" đổi chip); Số liệu 5 ô + chú thích + 2 link; bảng hồ sơ (tìm 300 ms, chip trạng thái đếm, Lập hồ sơ, Mở hồ sơ, Trước/Sau, rỗng, loading); Lương: card phiếu + link `/timesheets?month&tab=payroll`; khiên.
- **Drawer hồ sơ**: 4 ô, 4 chip, Bước tiếp theo, GuidePanel, 6 tab (Thông tin/Chứng từ/Tiền/Điều chỉnh/Lịch sử/Thao tác tiếp theo), nút chính ghim chân đúng theo trạng thái × maker (DRAFT maker: Ghi nhận / lương: Kiểm tra & gửi duyệt; SUBMITTED ≠ maker: Kiểm tra & duyệt; APPROVED: Ghi nhận đã thu/chi tiền; ADVANCE: Quyết toán; CANCELLED maker: Khôi phục), "Thao tác khác", "Tải lại hồ sơ"; Esc/× không đóng khi đang xử lý; mobile = sheet đáy.
- **Wizard**: banner khôi phục, 4 bước (bước qua bấm được, focus tiêu đề), tìm đối tượng/thêm mới/gần trùng/không đối tượng, số tiền gộp chấm, hạn chỉ công nợ, datalist nhóm, cảnh báo trùng, Hủy/Quay lại/Tiếp/Lưu, tóm tắt lỗi.
- **Form xác nhận**: help + 3 ô, trường theo loại, 2 checkbox khóa nút, "Quay lại kiểm tra", sau xác nhận nhảy đúng tab.
- **`/bank`, `/accounts`, `/cashflow`, `/worklist`, `/cofounder`, `/guide`**: xem checklist chi tiết từng màn trong báo cáo fork (đã kiểm: seg 5 nút, Bộ lọc nâng cao, drawer nhập/khớp; drawer form tài khoản, select bookTreatment khóa với ACCOUNTANT, nút SA; dải số/đồng bộ/xác nhận tiền cấp; nhóm 1-2 + drawer tạo hồ sơ/khớp; 7 card báo cáo + link Xuất Excel; mục lục 10 anchor).
- **Mobile 360–767**: một cột, bảng cuộn ngang, chip tab phụ cuộn ngang, drawer = sheet, nút ≥ 44 px.

## 6. Kết quả xác minh (`apps/web-admin`)
| Kiểm tra | Kết quả |
|---|---|
| `npx tsc --noEmit -p .` | exit 0, 0 lỗi |
| 10 test mảng (financial-role-gating, task-inbox-readonly, guide-foundation, entry-wizard, account-catalog, statement-import, cashflow-live, bank-connections, m2-worklist-cofounder, sync-summary) | PASS |
| `npm test` (24 file, mảng khác đã thêm 6) | 22 pass; **2 fail không thuộc mảng**: `calm-organization.test.ts`, `calm-accounts.test.ts` (màn `/organization`, `/accounts` — không tham chiếu `accounting`) |
| `npm run test:all` | 55 file · 53 pass · 2 fail (cùng 2 file trên); `payroll-authority`, `work-pay-review` nay pass |
| Xem thật | chưa (không khởi động server theo §0) |

## 7. Điều đã bỏ qua & rủi ro
- Bỏ qua: xem thật trên trình duyệt; không gộp hai luồng "Khớp"; không cột "Loại"; không `?tab=`/`?id=`.
- Rủi ro: chưa xem thật nên bố cục drawer 780 px/sheet đáy, `acct-seg` nhiều chip trên 360 px và khối tương thích GuidePanel chỉ được kiểm bằng CSS; `Drawer` không trap Tab; `useWorklistCount` thêm 1 GET/màn; nếu `GuidePanel` chuyển Calm, gỡ khối tương thích cuối `accounting-calm.css`; 2 file CSS cũ chờ người điều phối xóa sau khi `WorkPayWorkspace.tsx` gỡ import.

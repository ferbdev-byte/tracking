# 06 — Công & Lương (PY-*) · Calm Enterprise

Ngày: 2026-11-03. Mảng 06 (`/timesheets`, `/payroll`, `/payroll/[id]`, `/reconciliation`) chuyển sang khung Calm theo `_RULES.md` (§0, §0b Ponytail), ma trận `parity/06-payroll-timesheets.md` (332 ID), coverage 06a/06b, artboard `Timesheets`, `DailyReconciliation`, `PayrollPeriods`, `PayrollDetail`, `PayrollImport`, `PayrollAdjust`, `TimesheetsMobile`, RBAC §4.5 (duyệt độc lập — không đổi).

## 1. File đã thêm / sửa (tất cả trong `apps/web-admin`)

| Loại | File | Nội dung |
|---|---|---|
| **Thêm** | `src/components/calm/payroll/calm-payroll.css` | CSS dùng chung mảng 06 (`py-*`: khung, field, card, seg `aria-pressed`, bảng, lưới ngày ghim, rowlink, kv, kpi, menu `<details>`, modal 6000, alert, skeleton), chỉ token `--calm-*`; responsive ≤ 767 px, chạm 44 px (`pointer: coarse`), reduced-motion. |
| Sửa | `src/components/payroll/WorkPayWorkspace.tsx` | Viết lại markup theo artboard Timesheets; **bỏ import** `accounting/accounting.css` + `design-c.css`; `SubTabs` cho 2 tab (click thường chặn để giữ `changeContext` = `router.replace`, bỏ `?date`, reset chọn/trang/tra cứu; Ctrl/Cmd/chuột giữa mở tab mới); `StateBlock` cho loading/lỗi/không có quyền; `Drawer` "Chi tiết công hệ thống" thay `<dialog>`; mọi state/handler/fetch giữ nguyên. |
| Sửa | `src/components/payroll/PayrollPeriods.tsx` | Markup Calm; `<details class="py-menu">` "Thêm" thay "Thiết lập & thao tác khác"; `StateBlock` cho từ chối / lỗi / loading / rỗng; bảng kỳ; modal tạo kỳ `py-modal`. Logic, fetch, `standardWorkDays={28}`, `?prepare=1` giữ nguyên. |
| Sửa | `src/components/payroll/DailyReconciliation.tsx` | H1 → `h2` vùng (GỘP PY-041); KPI tile thường (không `cursor-pointer`, không TiltCard/glow); `StateBlock` lỗi/rỗng; `Chip` trạng thái; GSAP 12 dòng giữ. |
| Sửa | `src/components/TimesheetExportModal.tsx` | Modal `py-modal` (`role="dialog" aria-modal aria-labelledby`, × `aria-label="Đóng xuất bảng công"`), seg chế độ `aria-pressed`; toàn bộ validate/fetch/ánh xạ lỗi/tên file giữ nguyên. |
| Sửa | `src/app/payroll/[id]/page.tsx` | Markup Calm (StateBlock, Chip, kpi, bảng `overflow-x:auto`, modal thu hồi `py-modal`); gỡ `fp-legacy` ở cả 4 return; giữ nguyên handler/API/chuỗi (kể cả `data?.signedUrl`, `res.readySlips`, `salaryFileType === 'pdf'` — ĐANG HỎNG giữ). |
| Sửa (re-skin) | `TimesheetImportModal.tsx`, `SalaryProfileImportModal.tsx`, `SalaryFilesUploadModal.tsx` | Chỉ `className`/`style`: overlay `py-modal-bg`, panel `py-modal`, `calm-btn`, `py-inp`, `calm-chip`, `py-alert`. Kiểm bằng so sánh token sau khi bỏ className/style/import: **giống HEAD 100 %** (SFU: thêm 1 biến width + 1 icon size). |
| Sửa (ĐỔI CHỖ) | `SlipSalaryItemsModal.tsx` | Modal → `Drawer` (title "Chi tiết khoản lương nhân viên", × `aria-label="Đóng chi tiết khoản lương"`, backdrop/Esc đóng, chân "Đóng"); nội dung, bảng khoản, Sửa/Đặt lại, form sửa (sub-modal z 6100) y nguyên. |
| Sửa | `PayrollGuide.module.css` | Chỉ màu/viền/radius sang token (`<dialog>` top-layer vẫn kế thừa biến). `PayrollGuide.tsx` **không đổi** (test `payroll-guide` mini-renderer). |
| Sửa | `src/app/{timesheets,payroll,reconciliation}/page.tsx` | Gỡ `<div class="fp-legacy">`; fallback Suspense giữ (`role="status"` chỉ ở `/timesheets`). |
| Không đổi | `lib/workPayReview.ts`, `lib/auth.ts`, `lib/payrollApi.ts`, `timesheetParser.ts`, `PayrollPreparation/Receipt/Workflow.tsx`, `payrollGuideContent.*` | — |
| Sửa test | `tests/payroll-authority.test.ts`, `tests/work-pay-review.test.cjs` | 2 test fail sẵn ở mốc vì kỳ vọng **IT** được xem lương; sửa kỳ vọng cho đúng `lib/auth.ts` hôm nay (IT = false, khớp `financial-role-gating` + RBAC §4.5). **Không đổi `lib/auth.ts`.** |
| **Thêm** test | `tests/calm-payroll.test.ts` (vào `package.json` `test`) | Render thật `react-dom/server` + mock module: khung, ?tab=, đối soát, modal xuất, kỳ lương, chi tiết kỳ, và grep nguồn (bỏ CSS kế toán/fp-legacy, hợp đồng URL, 28 vs tháng−2, luồng ĐANG HỎNG giữ nguyên). |

Chưa làm (đúng yêu cầu): PY-ADJ không thêm UI/API; `/prepare-salary`, `PayrollPreparation` vẫn không mount; `WorkPayWorkspace.module.css` thành file chết (không xóa).

## 2. Ánh xạ ma trận → code

Viết tắt: WPW = `src/components/payroll/WorkPayWorkspace.tsx`, DR = `…/DailyReconciliation.tsx`, TEM = `src/components/TimesheetExportModal.tsx`, PP = `…/PayrollPeriods.tsx`, PD = `src/app/payroll/[id]/page.tsx`, TIM/SPIM/SIM/SFU = 4 modal cùng thư mục, PG = `…/PayrollGuide.tsx`, CSS = `calm-payroll.css`. Test: CP = `tests/calm-payroll.test.ts`, PU = `payroll-usability.test.cjs`, PGt = `payroll-guide.test.cjs`, FRG = `financial-role-gating.test.ts`, WPR = `work-pay-review.test.cjs`, PRP = `payroll-run-parser.test.cjs`, SPC = `salary-profile-contract.test.cjs`, PPrep = `payroll-preparation.test.cjs`, PA = `payroll-authority.test.ts`. "GN" = giữ nguyên hành vi.

### 4.A Khung workspace (PY-WS)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| PY-001 | GN | WPW:33-35 (`monthRange` / `getTodayDateStringGMT7`) | WPR, CP 1 | |
| PY-002 | GN | WPW:38 `resolveWorkPayTab` | PU, CP 2 | |
| PY-003 | GN | `app/timesheets/page.tsx:5` (`role="status"`), payroll/reconciliation `page.tsx:5` | CP 7 | |
| PY-004 | GN | WPW:118-121 | CP 1 | |
| PY-005 | GN | WPW:123-124 `onInput → changeContext` (WPW:50-56 `router.replace`) | CP 1, CP 7 | |
| PY-006 | ẨN THEO QUYỀN | WPW:100 `tabs.filter(… hydrated && canViewPayroll …)` → SubTabs; `aria-current` theo `tab === 'payroll'` | FRG 4, CP 1 | Thứ tự tab theo artboard (Kiểm tra chấm công trước) |
| PY-007 | GN | WPW:131 SubTabs `aria-current="page"` cho month/review | CP 1 | Icon ẩn < 768 px qua CSS SubTabs |
| PY-008 | GN | WPW:126 `<PayrollGuide key={tab} section={tab} />` (hydrated) | PGt | |
| PY-009 / PY-010 | GN | WPW:143-144 seg `aria-pressed` | CP 1 | |
| PY-011 | CẦN LÀM RÕ (giữ) | WPW:145 `reviewDayCount` đếm ngày | CP 1 | Hai cách đếm giữ (PY-R11) |
| PY-012 | GN | WPW:135-139 `<details>` + link `?tab=payroll` | CP 1 | |
| PY-013 | GN | WPW:148-149 (`toLocaleLowerCase('vi')` WPW:76, reset trang) | CP 1 | |
| PY-014 | GN | WPW:152 "Tải lại" → `reload` | CP 1 | |
| PY-015 | GN | WPW:153 + `exportData` WPW:87-95 | CP 1 | Để trên toolbar (không gom vào "Thêm") |
| PY-016 | GN | WPW:58-74 `GET /admin/timesheet-range` | work-metrics-overtime | |
| PY-017 | GN | WPW:69 | — | |
| PY-018 | GN | WPW:156-158: 403 → `StateBlock forbidden` trong `role="alert"`; khác → `StateBlock error` (`role="alert"`) | CP 1 | Thêm nút "Thử lại"/"Về Bảng điều khiển" của StateBlock (UI, không đổi logic) |
| PY-019 | GN | WPW:159 `StateBlock loading` (`role="status"`) | CP 1 | |
| PY-020 | GN | WPW:162-165 | CP 1 | |
| PY-021 | GN | WPW:167-184 bảng tổng hợp, 30/trang | CP 1 | Cột "Cần xác nhận" = Chip "{n} dấu hiệu" |
| PY-022 | GN | WPW:180 | — | |
| PY-023 | GN | WPW:185 | CP 1 (chuỗi) | |
| PY-024 | GN | WPW:186-202 `.py-grid` (CSS: sticky, 65vh) | — | |
| PY-025 | GN | WPW:197 `.py-cell` + `aria-label` + `•` | — | |
| PY-026 | GN | WPW:197 `.py-none` `title` | — | |
| PY-027 | GN | WPW:203 | — | |
| PY-028 | GN | WPW:206 | — | |
| PY-029 | GN | WPW:211-215 `.py-rowlink` + Chip lý do | WPR | |
| PY-030 | GN | WPW:211 | — | |
| PY-031 | GN | WPW:207 (`aria-expanded`), đóng khi đổi ngữ cảnh WPW:53 | — | |
| PY-032 | CẦN LÀM RÕ (giữ) | WPW:209 `<DailyReconciliation key={month} initialDate=…>` | CP 7 | DR không còn H1 (xem PY-041) |
| PY-033 | GN | WPW:219-221 `aria-label="Phân trang dữ liệu công"` | — | |
| PY-034 | GN | WPW:223 | CP 1 (câu §11.4) | |
| PY-035 | ĐỔI CHỖ | WPW:231-253 `DayDetail` = `Drawer` (role=dialog, 8 dòng `dl.py-kv`, chân) | — | Nội dung y nguyên; mở chỉ khi `selected.date.startsWith(month)` WPW:226 |
| PY-036 | GN | Drawer × `closeLabel="Đóng chi tiết ngày công"` (focus đầu), Esc | — | |
| PY-037 | GN | WPW:245 link `/employees/{id}?date=` | — | |
| PY-038 | GN | WPW:50-56 `changeContext` | CP 7 | |
| PY-039 | GN | CSS `@media (max-width: 767.98px)`, SubTabs chip mobile, Drawer → sheet | — | kiểm bằng mắt |
| PY-040 | GN | WPW:20-21 `dynamic` (fallback "Đang mở các kỳ lương…" `role="status"`) | CP 2 | |

### 4.B Đối soát ngày (PY-DR)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| PY-041 | GỘP | DR:120-121 `h2` + "Reconciliation Report" | CP 3 | Không còn H1 thứ hai |
| PY-042 | GN | DR:127-128 | CP 3 | |
| PY-043 | CẦN LÀM RÕ (giữ) | DR:83-87 (UTC) + DR:132,140 | CP 3 | |
| PY-044 / PY-045 | GN | DR:137 / DR:139 | CP 3 | |
| PY-046 | GN | DR:64-81 `GET /admin/reconciliation?date=` | — | |
| PY-047 | GN | DR:148 `StateBlock error` "Lỗi tải dữ liệu" + `<pre>` thô + "Thử lại" | — | |
| PY-048 | GN | DR:96-99, 151-156 `.py-kpi` | CP 3 | KPI không còn `cursor-pointer` (PY-H07) |
| PY-049 / PY-050 / PY-051 | GN | DR:164 / DR:168-174 / DR:178 (`role="status"`) | CP 3 | |
| PY-052 | GN | DR:182-190 `py-table--sticky`; ô nhân sự DR:211-219 | CP 3 | |
| PY-053 | GN | DR:26-31 + DR:209, Chip DR:223 | — | |
| PY-054 / PY-055 / PY-056 | GN | DR:226-234 / DR:237-251 / DR:255-258 | — | |
| PY-057 | GN | DR:43-52, 193 (6 `SkeletonRow`) | CP 3 | |
| PY-058 | GN | DR:196-205 `StateBlock empty` + "Xóa bộ lọc" | — | Minh họa SpaceCrate bỏ (artboard) |
| PY-059 | GN | DR:105-114 GSAP | — | |

### 4.C Modal Xuất bảng công (TEM)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| PY-060 | GN | TEM:42-58 (`/admin/employees`), 180-191 | CP 4 | |
| PY-061 … PY-065 | GN | TEM:215-221 seg / 226-230 / 232-242 / 245-254 / 256-269 | CP 4 | |
| PY-066 | GN | TEM:273-280 | CP 4 | |
| PY-067 | GN | TEM:85-101 | — | |
| PY-068 | GN | TEM:117-171, 289-300 | — | |
| PY-069 | GN | TEM:119-160 | — | |
| PY-070 | GN | TEM:163 | — | |
| PY-071 | GN | TEM:193 (× `aria-label`), 287 ("Hủy" disabled khi loading); không Esc/backdrop | CP 4 | |

### 4.D Danh sách kỳ (PP)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| PY-072 | ẨN THEO QUYỀN | PP:166-178 `StateBlock forbidden` (copy "…hoặc IT được cấp quyền" giữ) + "Quay lại Bảng điều khiển" | FRG | |
| PY-073 | GN | PP:186-189 | CP 5 | |
| PY-074 | GN | PP:193 (`canPrepare`) | CP 5 | |
| PY-075 | GN | PP:194-200 `<details class="py-menu">` nhãn "Thêm" | CP 5 | `<details>` giữ (disclosure) |
| PY-076 / PY-098 | GN | PP:197, 413-420 | CP 5 | |
| PY-077 | ẨN THEO QUYỀN | PP:198 (`isSuperAdmin`) | PA, CP 5 | |
| PY-078 | GN | PP:203 | CP 5 | |
| PY-079 | GN | PP:82-102, 104-111 | — | |
| PY-080 | GN | PP:206 `StateBlock error` + "Thử lại" | — | |
| PY-081 / PY-082 | GN | PP:216 / PP:228-237 | CP 5 | |
| PY-083 | GN | PP:113-124 | — | |
| PY-084 | GN | PP:243 `StateBlock loading` 5 dòng | CP 5 | Khung xương không còn nhãn cột |
| PY-085 / PY-086 / PY-087 | GN | PP:245-254 `StateBlock empty` + action | — | "Chờ người có quyền lập kỳ": nhãn giữ, không mở modal |
| PY-088 | GN | PP:259-269 | — | |
| PY-089 | GN | PP:276-278 (row click) + PP:303 (`stopPropagation`) | — | |
| PY-090 | GN | PP:292-294 Chip + "Phiếu lương: …" | — | |
| PY-091 / PY-092 | GN | PP:303 / PP:298 | — | |
| PY-093 / PY-094 | ẨN THEO QUYỀN / GN | PP:316-393 modal `py-modal--md` / PP:127-139 | — | |
| PY-095 / PY-096 | ẨN THEO QUYỀN / GN | PP:145-153 | — | |
| PY-097 | ĐANG HỎNG (giữ) | PP:398-409 `standardWorkDays={28}` + `?prepare=1` | PRP, CP 7 | |

### 4.E Chi tiết kỳ (PD)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| PY-099 | ẨN THEO QUYỀN | PD:352-363 `StateBlock forbidden` + "Quay lại trang chủ" | FRG | |
| PY-100 | GN | PD:367-372 `StateBlock loading` | CP 6 | |
| PY-101 | GN | PD:375-389 | — | |
| PY-102 | GN | PD:118-135 | — | |
| PY-103 | GN | PD:408 | PGt | |
| PY-104 | GN | PD:399-405 | — | |
| PY-105 / PY-106 | GN | PD:392, 407 Chip / PD:415-430 | — | |
| PY-107 / PY-108 | GN | PD:435-438 / PD:441-451 | — | |
| PY-109 | CẦN LÀM RÕ (giữ) | PD:455-463 (`totals.readySalaryCount === 0`, `setIsPublishSalaryModalOpen(true)`) | PU | |
| PY-110 … PY-113 | ẨN THEO QUYỀN | PD:467-520 theo `isSuperAdmin && status` | — | |
| PY-114 | GN | PD:525-530 (`role="alert"`, chỉ `message`) | — | |
| PY-115 … PY-120 | GN | PD:533-563 `.py-kpi`; `totals` PD:147-186 | PU (R09) | |
| PY-121 | GN | PD:567-583 | — | |
| PY-122 | CẦN LÀM RÕ (giữ) | PD:586-595 | — | |
| PY-123 | GN | PD:599-607 | — | |
| PY-124 | ĐANG HỎNG (giữ) | PD:612-622 tooltip "Số ngày trong tháng - 2" | CP 7 | |
| PY-125 / PY-126 | GN | PD:636-647 | — | |
| PY-127 / PY-128 / PY-129 | GN | PD:655-661 / PD:660-662 / PD:668-676 | — | |
| PY-130 / PY-131 | ĐANG HỎNG (giữ) | PD:685-688 (`=== 'pdf'`) / PD:188-203 (`data?.signedUrl`) | CP 7 | |
| PY-132 / PY-133 / PY-134 | GN | PD:703-716 / PD:719-733 / PD:214-234, 971-977 | — | |
| PY-135 / PY-136 / PY-137 / PY-138 | GN | PD:627-632, 740-765 / PD:750-757 / PD:768-776 / PD:778 | — | |
| PY-139 | CẦN LÀM RÕ (giữ) | PD:782-793 | — | |
| PY-140 | GN | PD:803-836 | — | "➔" → "→" (artboard) |
| PY-141 / PY-142 | ẨN THEO QUYỀN / GN | PD:845-867 ConfirmModal / PD:273-294 | PU | ConfirmModal là portal chung (tối) — chưa đổi |
| PY-143 / PY-144 | ẨN THEO QUYỀN | PD:875-889 / PD:894-902 | — | |
| PY-145 | ẨN THEO QUYỀN | PD:905-962 modal thu hồi `py-modal` | — | |
| PY-146 / PY-147 | GN / ĐANG HỎNG (giữ) | PD:982-1016 / PD:238-255 (`res.readySlips`) | PU; CP 7 | |
| PY-148 / PY-149 | GN / ĐANG HỎNG (giữ) | PD:964-970 / PP:407 (`?prepare=1` không ai đọc) | — | |
| PY-150 | GN | CSS responsive, bảng `py-table-wrap` | — | |

### 4.F Nhập bảng công (TIM) — chỉ re-skin
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| PY-151 | GN | TIM:104-105 | — | |
| PY-152 … PY-167 | GN | TIM:329 / 369 (drop) / 145,149 / 404 / 425 / 443 / 480 / 491 / 517-527 / 568 / 592-619 / 637 / 725-758 / 252 / 770 / 297-300 | PRP | Nhãn, handler, `disabled` y nguyên (so khớp token = HEAD) |
| PY-168 … PY-171 | GN | server (không đổi) | — | |
| PY-172 … PY-180 | GN / PY-179 ĐANG HỎNG (giữ) | `lib/timesheetParser.ts` (không đổi) | PRP | |

### 4.G Hồ sơ lương (SPIM) — chỉ re-skin
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| PY-181 … PY-202 | GN (PY-192 CẦN LÀM RÕ, PY-198 ĐANG HỎNG — giữ) | SPIM:219-221 / 546 / 569 / 182 / 610 / 630 / 647 / 658 / 296 / 691-694 / 757 / 799 / 810 / 823 / 846 / 882 / 903 / 932 / 469 / 976 / 1012 | SPC | Token = HEAD |
| PY-203 | CHƯA CÓ UI | — (không thêm) | SPC | |
| PY-204 | GN | SIM:131 câu nhắc | — | |

### 4.H Drawer phiếu (SIM)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| PY-205 | ĐỔI CHỖ | SIM:105 `<Drawer … closeLabel="Đóng chi tiết khoản lương">` | — | backdrop/×/Đóng/Esc |
| PY-206 … PY-212 | GN | SIM:131 / 140 / 177 / 229 / 271 (form, PATCH) / 83 (reset, confirm) / 258 | payroll-p0-hardening (BE) | |

### 4.I Đính kèm phiếu lương (SFU) — chỉ re-skin
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| PY-213 … PY-221 | GN (PY-214, 218, 219, 220 ĐANG HỎNG — **giữ nguyên lời gọi**) | SFU:170 / 208 / 83 / 225 / 98 / 264 / 327-130 (`assignSalaryFileApi` URL cũ) / 363 (`uploadResult.matched`) / 423 | CP 7 (`uploadResult.matched`) | |

### 4.J Hướng dẫn (PG)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| PY-222 … PY-228 | GN | PG:58 (`aria-haspopup="dialog"`), 60, 62, 63, 65 — chỉ CSS module đổi màu | PGt | |
| PY-229 / PY-230 | CẦN LÀM RÕ (giữ) | `payrollGuideContent.json`, `payrollGuideContent.ts` không đổi | PGt | |

### 4.K Chưa mount · 4.L Endpoint · 4.M Liên khu vực · §10 · §11 · §12
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| PY-231 … PY-242 | CẦN LÀM RÕ / ĐANG HỎNG (giữ) | `PayrollPreparation/Receipt/Workflow.tsx`, `payrollRunApi.ts`, BE — không đổi, không mount | PPrep, PU | |
| PY-243 … PY-272 | GN / CHƯA CÓ UI (PY-245, 251, 255, 257, 261, 262-265, 269 không thêm) | `lib/payrollApi.ts` + BE không đổi; caller như bảng 4.D/4.E/4.F/4.G/4.I | SPC, BE tests | PY-ADJ: không chừa UI (mặc định) |
| PY-273 … PY-276 | GN | Shell (`CalmBottomTabBar`, `CalmRail`, palette, `ROUTE_TITLES`) — mảng 01 | calm-rail, calm-bottom-tab-bar, calm-header | |
| PY-277 … PY-280 | GN | SH-NOTI / Kế toán (mảng khác) — link `/payroll/{id}`, `/timesheets?month=&tab=payroll` vẫn đúng | — | |
| PY-H01 | GN | `app/reconciliation/page.tsx` + WPW:50-56 | PU | |
| PY-H02 | CẦN LÀM RÕ | `Sidebar.tsx` không đụng | FRG | |
| PY-H03 | CHƯA CÓ UI | `payrollApi.ts` wrapper không caller | SPC | |
| PY-H04 / PY-H05 / PY-H06 / PY-H11 | CẦN LÀM RÕ (giữ) | PD:85-89 (`details` không render) / PP:294 / TIM / BE | — | |
| PY-H07 | ĐANG HỎNG → UI | DR:151-156 KPI là `div` tĩnh (không `cursor-pointer`) | CP 3 | Không có handler trước đây → không đổi hành vi |
| PY-H08 | GN | WPW:37-38, 100, 126 (`hydrated`) | CP 1 | |
| PY-H09 / PY-H10 | GN | WPW chỉ đọc `month/date/tab`; không localStorage/flag/polling | CP 7 | |
| PY-R01 … PY-R13 | GN | parser/BE/WPW/PD như trên (PY-R10 WPR; R11 WPW:145,176; R12 WPW:33-35; R13 `PAGE_SIZE` WPW:27) | WPR, PRP | |
| PY-R14 … PY-R30 | GN **KHÔNG ĐỔI** | BE + nút theo `isSuperAdmin`/`canPrepare` ở PD/PP; không đổi | accounting-payroll-authority, payroll-p0-*, payroll-adjustments-http | |
| PY-C01 … PY-C25 | CẦN LÀM RÕ (giữ) | Không đổi (PY-C09: 2 test sửa kỳ vọng IT = không, copy panel PP giữ "…hoặc IT được cấp quyền") | PA, WPR, FRG | |

## 3. Thay đổi hành vi — **rỗng**
Không có. Ghi nhận các khác biệt chỉ ở lớp UI: (a) StateBlock thêm nút Thử lại/Về Bảng điều khiển ở trạng thái lỗi/từ chối của tab chấm công; (b) Drawer thêm Esc/backdrop cho "Chi tiết khoản lương" (trước chỉ backdrop/×) và "Chi tiết công hệ thống" (trước `<dialog>` đã có Esc); (c) KPI đối soát bỏ `cursor-pointer` (không có handler); (d) "➔" → "→" lịch sử; (e) click tab bằng Ctrl/Cmd mở tab mới (trước là button).

## 4. Checklist kiểm bằng mắt (người điều phối)
- **Vai trò**: SUPER_ADMIN (đủ tab, Thêm › Tạo kỳ, Xóa/Phát hành/Thu hồi/Mở lại); ACCOUNTANT (tab Lập & gửi lương, không có Tạo kỳ/Xóa/Phát hành bảng công; vẫn Phát hành phiếu lương); ADMIN/IT (không tab Lập & gửi lương; `/payroll` → panel "Quyền truy cập bị từ chối"; `/payroll/[id]` → panel từ chối "Quay lại trang chủ"); IT không thấy guide payroll.
- **/timesheets** (month): Kỳ làm việc đổi → URL `?month=&tab=`; 3 chế độ (`aria-pressed`); bảng tổng hợp → "Xem từng ngày →" chuyển lưới; lưới ghim cột/đầu, ô có `•` nền vàng → Drawer phải (mobile sheet đáy, × focus, Esc, link nhân viên); tìm kiếm; Tải lại; Xuất công hệ thống toàn kỳ (file `Cong-he-thong-YYYY-MM.xlsx`); phân trang khi > 30; 403 → panel "Không có quyền xem công từ app"; lỗi khác → StateBlock lỗi.
- **/reconciliation** (review): danh sách cần xác nhận; "Tra cứu ca / số lần check-in từng ngày" mở khối đối soát (h2, KPI, bảng, lọc, Xuất bảng công → modal: Theo tháng/Khoảng ngày, 31 ngày, phòng ban, nhân viên, Tải file → tự đóng 1,5 s; Hủy disabled khi tạo; không Esc).
- **/payroll** (payroll): Bắt đầu · Tải Excel (TIM 28 công); Thêm › Hồ sơ lương (SPIM) / Tạo kỳ trống (SA); tìm/lọc; rỗng → "Nhập Excel để bắt đầu"; dòng kỳ → `/payroll/[id]`.
- **/payroll/[id]**: breadcrumb về `?tab=payroll`; chip trạng thái; 5 KPI; bảng phiếu (Xem & Sửa khoản → Drawer, Sửa/Đặt lại khi lương chưa phát hành; file: PDF/Ảnh, Xem trước (ĐANG HỎNG: toast lỗi), Thay/Đính kèm file đơn); Nhập bảng chấm công (DRAFT) / "Đã khóa chấm công"; Đính kèm phiếu lương (SFU, bước kết quả ĐANG HỎNG giữ); Phát hành phiếu lương → ConfirmModal (portal tối, chưa đổi); Thu hồi (lý do ≥ 3); Lịch sử.
- **Mobile 360–390 px**: tab chip cuộn ngang, toolbar wrap, lưới kéo ngang, Drawer thành sheet, modal dính đáy, chạm ≥ 44 px.

## 5. Kết quả xác minh (`apps/web-admin`)
| Kiểm tra | Kết quả |
|---|---|
| `npx tsc --noEmit -p .` | exit 0, 0 lỗi |
| `npm test` (có `calm-payroll`) | pass |
| `npm run test:all` | 59 file · PASS 59 · FAIL 0 (2 fail sẵn `payroll-authority`, `work-pay-review` nay pass vì sửa kỳ vọng IT theo `lib/auth.ts`) |
| Parity 4 modal (token sau khi bỏ className/style/import so với HEAD) | TIM, SPIM: 0 khác; SIM: chỉ chrome Drawer; SFU: 1 biến width + 1 icon size |
| Xem thật trong trình duyệt | **chưa** (không khởi động server theo §0) |

## 6. Bỏ qua / rủi ro
- Chưa xem bằng mắt trong trình duyệt (mobile/desktop) và chưa chạy `next build`; `ConfirmModal`, toast (portal dùng chung) vẫn tối trong khung sáng.
- CSS `py-*`/`calm-*` không nằm trong `@layer` nên thắng utility Tailwind cùng thuộc tính — khi chỉnh tiếp modal cần dùng `!` hoặc class riêng; `WorkPayWorkspace.module.css` thành file chết.

# 04 — Tổ chức: Phòng ban & Đội nhóm (`ORG-ST` /organization) + Tài khoản (`ORG-ACC` /accounts)

Ngày: 2026-11-03. Chuyển hai màn sang Calm Enterprise theo `_RULES.md` (kể cả §0b Ponytail), ma trận `parity/04-organization-accounts.md` (241 ID), coverage `coverage-04-org.md`, artboard `Organization.dc.html` / `Accounts.dc.html`. Không đổi API / RBAC / business logic; không commit.

## 1. File

| Loại | File | Nội dung |
|---|---|---|
| Sửa | `src/app/organization/page.tsx` (532) | Container: **mọi state / handler / fetch giữ nguyên văn** (5 GET `Promise.allSettled`, 403 → `isForbidden`, CRUD phòng/đội/phân công, `handleExecuteDelete`). Thêm: `viewerRole` (JWT), `sourceStatus`/`syncedAt` (chip đồng bộ từng nguồn), banner cục bộ → `useToast()` (OA-071 GỘP), dialog xóa → `ConfirmModal` chung (OA-070 GỘP). Gỡ `fp-legacy`. Tab vẫn là state nội bộ (CLARIFY 2 giữ). |
| **Thêm** | `src/components/organization/OrganizationPageView.tsx` (820) | View thuần (props → markup): trạng thái (`StateBlock`), thẻ Tổ chức gốc + 4 ô, dải đồng bộ, tablist, tab Cấu trúc (`OrganizationStructureTab`), tab Người phụ trách (`OrganizationManagersTab`), 4 drawer form (`OrgNameDrawer`, `DepartmentDrawer`, `TeamDrawer`, `AssignManagerDrawer`). |
| **Thêm** | `src/components/organization/organizationLogic.ts` | Logic thuần tách từ trang: lọc ô tìm, mở rộng phòng, phụ trách, nhãn ứng viên, đội đầu, tiêu đề xác nhận, trạng thái nguồn. |
| Sửa | `src/app/accounts/page.tsx` (463) | Container: **mọi state / handler giữ nguyên văn** (SWR `peekOperationalCache`/`operationalFetch`, tạo, trạng thái, GPS, xóa, reset, retention khóa, `confirmConfig` mount chết). Thêm `isForbidden` khi `GET /admin/accounts` 403 (OA-079). `alert` → toast (OA-119 GỘP). Gỡ `fp-legacy`. |
| **Thêm** | `src/components/calm/org/AccountsPageView.tsx` (604) | View thuần: tablist 4 tab, `AccountsTable` (thanh công cụ + bảng), `CreateAccountDrawer`, `ResetPasswordDrawer`, `RetentionPanel`, tab Ma trận / Lịch ca. |
| **Thêm** | `src/components/calm/org/accountsLogic.ts` | `Account`, `filterAccounts` (y nguyên predicate), badge vai trò, phòng/đội legacy, `resolveTeamOnDepartmentChange`. |
| **Thêm** | `src/components/calm/org/accountAssignmentLogic.ts` | `validateAssignmentTeam`, `buildAssignmentPayload`, `saveAccountAssignment` (cùng URL/PUT/payload/timeout 15 s/kiểm token như hôm nay). |
| Sửa | `src/components/AccountAssignmentEditor.tsx` | `<dialog>` → `FormDrawer` "Phòng ban & đội nhóm" (Esc đóng như `<dialog>`, khóa khi đang lưu); cùng select/nhãn/cảnh báo/lỗi `role="alert"`/nút. |
| **Thêm** | `src/components/calm/org/FormDrawer.tsx` | Drawer form dùng lại lớp `calm-drawer-*`: **không** đóng khi Esc (mặc định) / bấm nền — giữ hành vi modal hôm nay (OA-072, Q15). |
| **Thêm** | `src/components/calm/org/ButtonTabs.tsx` | Tablist đổi panel tại chỗ (`role=tab`, `aria-selected`, roving tabindex, ←/→/Home/End) — cùng chuẩn với `LucianSlidingTabs`. |
| **Thêm** | `src/components/calm/org/org.css` | Toàn bộ style của hai màn qua token `--calm-*`; responsive ≤ 768, chạm ≥ 44 px, reduced-motion. |
| Sửa (màu) | `ui/LucianPermissionMatrix.tsx` + `lucian-184.css` | Màu qua token; thêm trạng thái rỗng "Không có tính năng khớp … / Xóa tìm kiếm" (OA-121). Nội dung 11 dòng × 5 cột giữ nguyên. |
| Sửa (màu) | `ui/LucianAuditConfirmModal.tsx` + `lucian-110.css`; `ui/LucianWeeklyAvailability.tsx` + `lucian-109-avail.css`; `ui/LucianScheduleConflictResolver.tsx` + `lucian-110-conflict.css`; `ui/LucianPasswordStrength.tsx`; `lucian-031.css`; `lucian-109.css` | Chỉ màu (class Tailwind cứng → class trong CSS cùng số / token). Markup, props, logic, chuỗi không đổi. `LucianCustomSelect`, `LucianCodeCopyWidget` (dùng ở `/audit-log`): chỉ CSS. |
| Không đụng | `Organization3DGraph.tsx`, `OrganizationGuide.tsx`, `organizationGuideContent.json`, `lib/organizationApi.ts` | Giữ nguyên. |
| **Thêm** test | `tests/calm-organization.test.ts` (11 nhóm), `tests/calm-accounts.test.ts` (14 nhóm) | Render thật `react-dom/server` + mock module (như `calm-rail.test.ts`) + logic thuần + hợp đồng runtime của container. Đã thêm vào `package.json` `test`. |
| Sửa test | `tests/account-assignment.test.cjs` | Cùng khẳng định (validate đội thuộc phòng, URL `/admin/accounts/:id/profile`, PUT, `departmentId/teamId/department:null`, không `role`, gate SUPER_ADMIN) trỏ vào `accountAssignmentLogic.ts` + `AccountsPageView.tsx`. `organization-guide.test.cjs` không đổi (`<OrganizationGuide section={activeTab} />` vẫn ở page.tsx). |

Viết tắt bên dưới: **OP** = `src/app/organization/page.tsx`, **OV** = `src/components/organization/OrganizationPageView.tsx`, **OL** = `organizationLogic.ts`, **AP** = `src/app/accounts/page.tsx`, **AV** = `src/components/calm/org/AccountsPageView.tsx`, **AL** = `accountsLogic.ts`, **AAE** = `AccountAssignmentEditor.tsx`, **AAL** = `accountAssignmentLogic.ts`, **TO** = `tests/calm-organization.test.ts` (số = nhóm), **TA** = `tests/calm-accounts.test.ts`, **GN** = giữ nguyên hành vi.

## 2. Ánh xạ ma trận → code (241 ID)

### 4.A Điểm vào / khung chung
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| OA-001, OA-002, OA-003, OA-004, OA-005, OA-006 | GN | Khung chung mảng 01 (`navItems.ts`, `CalmRail`, `CalmBottomTabBar`, `LucianCommandPalette`, `CalmHeader.ROUTE_TITLES`) — không sửa | `nav-items`, `calm-rail`, `calm-bottom-tab-bar`, `calm-header` | |
| OA-007, OA-009 | GN / CẦN LÀM RÕ | `/help`, `adminGuide.ts` — ngoài mảng | `workspace-ux` | Q24 giữ |
| OA-008 | GN | `Sidebar.tsx` không mount, không sửa | `financial-role-gating` | |

### 4.B /organization — khung, hướng dẫn, tải
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-010 | GN + hiện trạng thái nguồn | OP:134 `Promise.allSettled` 5 GET y nguyên; OP:141 `setSourceStatus` (OL:25 `settledToSourceState`); OV:766 dải `.calm-org-sync` chip "Tổ chức/Phòng ban/Đội ngũ/Phân công: đã tải·lỗi·403", "Tài khoản: n" | TO 4, 7, 11 | API không đổi; lỗi dept/team/manager không còn bị nuốt khỏi UI. `getCandidateUsers` vẫn nuốt lỗi (lib không đổi) → chip Tài khoản hiện số đếm. |
| OA-011 | GN | OV:689 `<h1>` + phụ đề | TO 4 | |
| OA-012…017 | GN | OP:404 `guide={<OrganizationGuide section={activeTab} />}` (component + GuideViewer không đổi; key theo tab) | `organization-guide` | |
| OA-018 | GN | OV:699 nút "Làm mới" (`title/aria-label="Làm mới dữ liệu"`, khóa khi `loading`, chữ ẩn `< sm`) → `loadAllData` | TO 3, 4 | |
| OA-019 | GN (StateBlock) | OV:708 `StateBlock kind="forbidden"` "Không Có Quyền Truy Cập (403)", nêu `system.manage` + vai trò người xem, "Kiểm tra lại quyền", link "Về Bảng điều khiển"; OP:152-158 điều kiện 403 y nguyên | TO 1, 11; `organization-ui-logic` | |
| OA-020 | GN (StateBlock) | OV:726 `kind="error"` "Lỗi Tải Dữ Liệu" + nguyên văn + "Thử lại" | TO 2 | |
| OA-021 | GN | OV:738-741 "Tổ chức gốc" + tên / "Đang tải..." | TO 4 | Lần tải đầu (chưa có org) thêm `StateBlock loading` OV:730 |
| OA-022 | GN → drawer | OV:743 "Sửa tên" → OP:405 `onEditOrg` → `OrgNameDrawer` | TO 4, 9 | |
| OA-023 | ĐANG HỎNG giữ | OV:749-764 4 ô; "Cập nhật" = `formatViDate(organization?.updatedAt)` → "—" | TO 4 | Q11 |
| OA-024, OA-025 | GN + ARIA tablist | OV:776 `ButtonTabs` "Cấu trúc (N)" / "Người phụ trách (N)", `role=tablist/tab`, panel `role=tabpanel`; state `activeTab` OP:73 (không URL) | TO 4, 11 | CLARIFY 2 giữ |
| OA-026 | GN | OV:787 `.calm-org-callout` nguyên văn | TO 4 | |

### 4.C /organization — tab Cấu trúc
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-027 | GN | OV:62-70 ô tìm; OL:76-91 `departmentMatchesQuery`/`filterDepartments` (cùng biểu thức `toLocaleLowerCase('vi')`), OL:96 `isDepartmentExpanded` (đang tìm → mở) | TO 5, 6, 7 | |
| OA-028, OA-029 | GN; 3D = hàng tùy chọn | OV:73-82 seg `aria-pressed` "Cấu trúc" / "Sơ đồ 3D (tùy chọn)"; mặc định `tree` OP:75; 3D chỉ mount khi chọn: OV:90 section + OP:418 `<Organization3DGraph …/>` lazy (`dynamic`, placeholder "Đang dựng sơ đồ không gian 3D...") | TO 5, 6 | |
| OA-030 | GN → drawer | OV:83 "Thêm Phòng Ban" → `openCreateDeptModal` OP:210 | TO 5 | |
| OA-031 | GN | OV:98-105 "Chưa có phòng ban nào" + "Tạo Phòng Ban Đầu Tiên" | TO 6 | |
| OA-032 | GN | OV:110-114 "Không tìm thấy đơn vị phù hợp." + "Xóa tìm kiếm" | TO 6 | |
| OA-033 | GN + a11y | OV:125 header phòng = `<button class="calm-org-rowbtn" aria-expanded aria-controls>`; chevron `.on`; OL:100 `toggleDepartmentExpanded` (cùng quy tắc `!== false`), không lưu | TO 5, 6, 7 | Nút hành động là sibling → không cần `stopPropagation` |
| OA-034 | GN | OV:133-145 avatar 2 ký tự, tên, chip "{teams} Đội ngũ • {users} Nhân sự" (đếm từ `/accounts` gồm vô hiệu), chú thích | TO 5 | |
| OA-035 | GN → drawer | OV:150-158 "Thêm Team" (`aria-label="Thêm đội ngũ vào phòng ban này"`) → `openCreateTeamModal(dept.id)` | TO 5 | |
| OA-036 | GN → drawer | OV:160-167 icon "Sửa tên phòng ban" | TO 5 | |
| OA-037 | GN → ConfirmModal chung | OV:169-176 icon "Xóa phòng ban" → OP:426 `setDeleteConfirm({type:'department', description: DEPARTMENT_DELETE_NOTE})` | TO 5; OL const | 409 BE không đổi |
| OA-038 | GN | OV:183 "Phụ trách phòng: …/Chưa phân công" (OL:110) | TO 5, 7 | |
| OA-039 | GN | OV:185-194 `<details><summary>Xem {n} nhân sự trong phòng</summary>` + lưới; OL:126 `userTeamLabel` | TO 5 | Không hành động theo người (Q19/Q29 giữ) |
| OA-040 | GN | OV:197-201 rỗng đội + "+ Thêm đội ngũ đầu tiên" | TO 5 | |
| OA-041 | GN | OV:205-215 thẻ đội: tên, "Phụ trách: …", "{n} nhân sự" | TO 5 | |
| OA-042 | GN → drawer | OV:217-225 "Sửa tên đội ngũ" → `openEditTeamModal` (phòng chỉ đọc trong drawer) | TO 5, 9 | Q29 giữ |
| OA-043 | GN → ConfirmModal | OV:226-234 "Xóa đội ngũ" → OP:437 `TEAM_DELETE_NOTE` | TO 5 | |
| OA-044 | GN | OP:25-34 `dynamic(…, { loading })` placeholder 520 px cùng chuỗi | TO 11 (page src) | |
| OA-045, OA-047, OA-048, OA-049, OA-050, OA-051 | GN | `Organization3DGraph.tsx` không sửa; props `onSelectDepartment/onSelectTeam/onCreateDepartment` nối OP:418-425 | — (như mốc) | OA-H11 nhãn mặc định giữ |
| OA-046, OA-052 | CẦN LÀM RÕ giữ | `SceneCanvas` không đổi; không thêm dự phòng khi gfx off | — | Q14 |

### 4.D /organization — tab Người phụ trách
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-053 | GN | OV:261-262 H2 + mô tả | TO 8 | |
| OA-054 | GN → drawer | OV:264 "Gán người phụ trách" → `openAssignManagerModal` OP:302 (chọn sẵn người đầu, phòng đầu, đội đầu — y nguyên) | TO 8 | |
| OA-055 | GN | OV:271-277 rỗng + câu nghiệp vụ + "Tạo Phân Công Đầu Tiên" | TO 8 | |
| OA-056 | GN | OV:280-290 bảng 5 cột trong `.calm-org-table-wrap` (overflow-x, min-width 720); không sort/lọc/phân trang | TO 8 | |
| OA-057 | GN | OV:297-305 chữ cái đầu (dự phòng "MG" — OL:134), tên, `@username` | TO 8 | |
| OA-058 | GN | OV:309 `Chip` "Phòng ban" (info) / "Đội ngũ (Team)" (warn) theo `departmentId` (OL:139) | TO 8 | Màu theo Calm |
| OA-059 | GN | OV:315-316 tên đích + "ID: <uuid>" (dự phòng id thô) | TO 8 | |
| OA-060 | ĐANG HỎNG giữ | OV:318 `formatViDate(assignment.createdAt)` → "—" | TO 8 | Q11 |
| OA-061 | GN → ConfirmModal | OV:320-328 "Hủy phân công" `title="Thu hồi quyền quản lý"` → OP:448 `setDeleteConfirm({type:'manager', description: revokeDescription(...)})` → "Xác Nhận Thu Hồi" | TO 7, 8 | |

### 4.E /organization — modal & phản hồi
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-062 | ĐỔI CHỖ (drawer) | OV:352 `OrgNameDrawer` "Đổi Tên Tổ Chức", "Tên Tổ Chức *", X/"Hủy"/"Lưu Thay Đổi"/"Đang lưu...", lỗi inline `role=alert`; OP:187 `handleUpdateOrg` y nguyên (validate + toast) | TO 9, 11 | |
| OA-063 | ĐỔI CHỖ | OV:396 `DepartmentDrawer` "Thêm Phòng Ban Mới"/"Chỉnh Sửa Phòng Ban", "Tạo Mới"/"Cập Nhật"; OP:224 `handleSaveDepartment` (chèn đầu, toast) | TO 9, 11 | |
| OA-064 | ĐỔI CHỖ | OV:443 `TeamDrawer`: select khi tạo / `readonly` khi sửa, "Tên Đội Ngũ (Team Name) *", "Tạo Đội Ngũ"/"Cập Nhật"; OP:269 `handleSaveTeam` (2 câu validate) | TO 9, 11 | |
| OA-065 | CẦN LÀM RÕ giữ | OV:553-559 select mọi tài khoản `Tên (@username) - [ROLE]` (OL:150) | TO 9 | Q12 |
| OA-066 | ĐỔI CHỖ | OV:562-575 fieldset 2 radio `name="scopeType"` XOR; `createManagerAssignment` không đổi | TO 9; `organization-ui-logic` | |
| OA-067 | CẦN LÀM RÕ giữ | OV:580-587 "Chọn Phòng Ban Quản Lý *" → `onDeptChange = setAssignDeptId` (không chạm `assignTeamId`) | TO 9 | Q13 giữ hiện trạng |
| OA-068 | ĐỔI CHỖ | OV:591-611 "Lọc Theo Phòng Ban" → OP:499 reset đội về đội đầu (cùng code); "Chọn Đội Ngũ (Team) *"; thông báo + khóa Xác Nhận khi phòng không có đội | TO 9 | |
| OA-069 | ĐỔI CHỖ | OV:536-545 "Hủy"/"Xác Nhận"/"Đang phân công..."; OP:312 `handleAssignManager` (3 validate, POST rồi GET, toast) | TO 9, 11 | |
| OA-070 | GỘP (ConfirmModal) | OP:511 `<ConfirmModal>` title `deleteConfirmTitle` "Xác Nhận Xóa"/"Xác Nhận Thu Hồi", tên trong ngoặc kép, hộp mô tả, "Hủy Bỏ"/"Xác Nhận"; OP:355 `handleExecuteDelete` y nguyên (không xóa lạc quan, đóng + toast "Thao tác không thành công") | TO 7, 11; `organization-ui-logic` | ConfirmModal chung đóng ngay khi bấm Xác Nhận → nhãn "Đang xử lý..." không còn hiển thị được (dialog đã đóng); kết quả về qua toast. |
| OA-071 | GỘP (toast) | OP:87-90 `showNotification` → `showToast(message, type, title)` — mọi lời gọi giữ nguyên | TO 11 | |
| OA-072 | CẦN LÀM RÕ giữ | `FormDrawer.tsx:42` `closeOnEscape = false`, nền không `onClick` — chỉ X / Hủy đóng | TO 10 | Q15 |
| OA-073 | GN | Không polling/socket/phím tắt mới | — | |

### 4.F /accounts — danh sách, bộ lọc, hành động dòng
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-074 | GN | AP:20 `peekOperationalCache`, AP:103 `fetchAccountsAndHierarchy` (`operationalFetch` + dept/team `.catch(() => [])`), `invalidateOperationalCache` sau mỗi mutation (6 chỗ), `getUserInfo()` trong effect AP:98 | TA 14 | |
| OA-075 | GN | AV:505-506 H1 + "Account Management" | TA 1 | |
| OA-076 | GN (+ tab 4) | AV:524 `ButtonTabs` "Tài khoản (N)" (N chưa lọc) / "Ma trận quyền" / "Lịch ca & Giờ rảnh" / "Lưu trữ dữ liệu" (icon khóa); state `activeTab` AP | TA 1 | `LucianSlidingTabs` → tablist Calm cùng ARIA/phím (OA-152) |
| OA-077 | ẨN THEO QUYỀN | AV:511 "Thêm Nhân Viên" chỉ khi tab Tài khoản và `viewerRole === 'SUPER_ADMIN'` (userInfo vẫn đọc trong effect — OA-H12) | TA 2 | |
| OA-078 | GN (StateBlock) | AV:557 `kind="loading"` khi `loading` (không hiện khi có cache: `loading` khởi tạo `!cachedAccounts`) | TA 6 | |
| OA-079 | GN + trạng thái 403 | AV:559 `kind="error"` "Lỗi tải dữ liệu" + nguyên văn + "Thử lại"; **mới**: AP:112 `res.status === 403` → `isForbidden` → AV:541 `kind="forbidden"` "Không có quyền (403)" nêu `users.manage` + vai trò, "Kiểm tra lại quyền" | TA 6, 14 | API không đổi |
| OA-080 | GN | AV:79-85 ô tìm; AL:52 `filterAccounts` (predicate sao chép nguyên văn: username/id/fullName/employeeCode) | TA 4, 5 | |
| OA-081 | CẦN LÀM RÕ giữ | AV:88 `LucianCustomSelect` "Lọc theo vai trò" (AL:25 options); EMPLOYEE vẫn rớt bộ lọc "Người dùng" | TA 5 | Q25 / OA-H13 |
| OA-082 | GN | AV:89 "Lọc theo trạng thái" | TA 4, 5 | |
| OA-083 | GN | AV:90-95 "Lọc theo phòng ban" (khớp `departmentId`) | TA 4, 5 | |
| OA-084 | GN | AV:97 `Chip info` "{đã lọc} Tài khoản" | TA 3, 4 | |
| OA-085 | GN | AV:104-116 bảng 7/6 cột trong `.calm-org-table-wrap` (min-width 1040); không sort/phân trang/bulk; chân bảng "Hiển thị n / N" | TA 2, 3 | |
| OA-086 | GN | AV:121-125 ảnh (`resolveAvatarUrl` prefix API_URL) hoặc 2 chữ cái (AL:88) | TA 3 | |
| OA-087, OA-150 | GN | AV:131-135 `LucianInlineCopyPill` `#MÃNV` / `@username` (component không đổi, chỉ CSS màu) | TA 3 | |
| OA-088 | GN | AV:118, 140-152 tên phòng + chip đội, "—", dự phòng `acc.department` legacy (AL:97) | TA 3 | Q28 giữ |
| OA-089 | ẨN THEO QUYỀN | AV:154 `viewerRole === 'SUPER_ADMIN' && <AccountAssignmentEditor …>` | TA 2; `account-assignment` | |
| OA-090 | ẨN THEO QUYỀN → drawer | AAE:35-50 `FormDrawer` "Phòng ban & đội nhóm": select "Chưa gán phòng"/"Chưa gán đội" (khóa tới khi chọn phòng), cảnh báo, lỗi `role=alert`, "Hủy"/"Lưu phòng/đội"/"Đang lưu…"; AAL:28 `saveAccountAssignment` (PUT …/profile, `department:null`, không role, kiểm token) | `account-assignment`; TA 13 | Esc đóng (như `<dialog>` hôm nay) trừ khi đang lưu |
| OA-091 | GN | AV:158-166 khiên tím ADMIN/SUPER ADMIN/IT, text thô còn lại, EMPLOYEE → "USER" (AL:79-86) | TA 3, 5 | |
| OA-092 | ẨN THEO QUYỀN | AV:110 cột + AV:169-180 nút "BẬT"/"TẮT" (`aria-pressed`, cùng `title`) → AP:224 `handleToggleTrackingWithoutShift` y nguyên | TA 2 | |
| OA-093 | GN | AV:183 Chip "ACTIVE"/"DISABLED" | TA 3 | |
| OA-094 | GN | AV:185 `formatViDate(acc.createdAt)` vi-VN | TA 3 | |
| OA-095 | GN | AV:189 `<a href="/employees/:id" title="Hồ sơ nhân viên">` icon user-plus | TA 2, 3 | Q20 giữ |
| OA-096 | GN | AV:192 "Đổi mật khẩu" trên mọi dòng → `setResetId` | TA 2 | FE hiện, BE 403 |
| OA-097 | ĐỔI CHỖ (drawer) | AV:352 `ResetPasswordDrawer` "Cấp lại mật khẩu", "Nhập mật khẩu mới cho tài khoản <username>", `LucianPasswordStrength` "Mật khẩu mới *", "Xác Nhận Đổi"; AP:279 `handleResetPassword` (lỗi cố định) | TA 11 | |
| OA-098 | GN | AV:195-202 "Vô hiệu hóa"/"Kích hoạt" trên mọi dòng → `toggleStatus` | TA 2 | |
| OA-099 | GN | AP:172-197 `LucianAuditConfirmModal` "Vô hiệu hóa tài khoản", `{isActive:false, reason}`, toast | TA 12 | Q22/Q23 giữ |
| OA-100 | GN | AP:200-218 kích hoạt không xác nhận | TA 14 (page src) | |
| OA-101 | GN | AV:204 "Xóa tài khoản" → AP:248 `handleDeleteAccount` (modal đỏ, DELETE, 409 → toast lỗi) | TA 2, 12 | |
| OA-102 | GN | AV:212-217 dòng rỗng "Không tìm thấy tài khoản" colSpan 7/6 | TA 4 | |

### 4.G /accounts — form tạo
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-103 | ĐỔI CHỖ (drawer) | AV:254 `CreateAccountDrawer` "Thêm Nhân Viên Mới"; AP:128 `handleCreateAccount` y nguyên (payload gồm `phone:''`, `email:''`, `role: newPosition`, reset + refetch, không toast, không khóa nút) | TA 10 | |
| OA-104 | GN | AV:293 "Username *" placeholder `nv_nguyenvan_a`, `required` | TA 10 | Q21 |
| OA-105 | GN | AV:296 "Họ và Tên" | TA 10 | |
| OA-106, OA-148 | GN | AV:300 `LucianPasswordStrength` "Mật khẩu khởi tạo *" (component không đổi; màu thang qua token) | TA 10 | Q5 |
| OA-107 | GN | AV:302-303 "Mã NV" (`text-transform: uppercase`; AP:138 trim+upper) | TA 10 | |
| OA-108 | GN | AV:306-312 select 3 vai trò + gợi ý "Chỉ SUPER_ADMIN được cấp hoặc đổi vai trò." | TA 10 | Q2 |
| OA-109 | GN | AV:316-323 "Phòng ban" "-- Chưa gán phòng ban --"; AP:393 đổi phòng → `resolveTeamOnDepartmentChange` (AL:103, cùng quy tắc) | TA 5, 10 | |
| OA-110 | GN | AV:325-333 "Đội ngũ (Team)" khóa tới khi chọn phòng, 2 placeholder | TA 10 | |
| OA-111 | CẦN LÀM RÕ giữ | Không có ô SĐT/email/chức vụ; state `newPhone`/`newEmail` vẫn gửi `''` (AP:139-140) | TA 10 (page src) | Q24 |
| OA-112 | GN | AV:286 "Tạo Tài Khoản" (submit) | TA 10 | |
| OA-113 | GN | AP:380 `onClose: () => setIsCreating(false)` — X/Đóng không reset nháp | TA 10 | |

### 4.H /accounts — lưu trữ, dialog, phản hồi
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-114 | ẨN THEO QUYỀN (khóa) | AV:394 `RetentionPanel` tab "Lưu trữ dữ liệu": "Bảo trì dữ liệu (Data Retention)", câu "Xóa lịch sử location và attendance cũ…" (giữ nguyên văn), chip "UI khóa", nút "Dọn dẹp GPS cũ" → drawer | TA 9 | Thẻ chuyển từ tab Tài khoản sang tab riêng (coverage QĐ 6); vẫn hiện cho mọi vai trò |
| OA-115 | ẨN THEO QUYỀN (khóa) | AV:412-452 drawer "Dọn dẹp dữ liệu GPS": 2 gạch đầu dòng, "Số ngày giữ lại" (min 1, mặc định 30), "Hủy bỏ"/"Dọn dẹp GPS"/"Đang dọn dẹp..."; AP:302 `handleRetention` y nguyên (validate ≥ 90, fetch vẫn comment, báo "đang được khóa tạm thời…") | TA 9 | Q6 |
| OA-116, OA-H01 | ĐANG HỎNG giữ | AP:437 `<ConfirmModal>` với `confirmConfig` vẫn mount, không gì mở | TA 14 (page src) | |
| OA-117, OA-153 | GN | `LucianAuditConfirmModal.tsx` không đổi logic (notice, textarea lý do, checkbox, đếm ngược 3 s, bấm nền đóng, luôn đóng sau onConfirm); chỉ màu `lucian-110.css` | TA 12 | OA-H05/Q31 giữ |
| OA-118, OA-155 | GN | `useToast().showToast(message, type, title)` ở cả hai trang | TA 11; TO 11 | |
| OA-119 | GỘP | AP:296 `showToast('Đã đặt lại mật khẩu thành công', 'success', 'Thành công')` thay `alert` | TA 11 | |

### 4.I /accounts — Ma trận quyền (tĩnh)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-120 | GN | AV:576 `<LucianPermissionMatrix />`; tiêu đề + badge "Backend Enforced (Chỉ hiển thị)" không đổi | TA 7 | |
| OA-121 | GN + rỗng | `LucianPermissionMatrix.tsx:298` trạng thái rỗng "Không có tính năng khớp "…"" + "Xóa tìm kiếm"; lọc không đổi | TA 7 | |
| OA-122…OA-134 | GN / CẦN LÀM RÕ giữ | `MATRIX_DATA` (:32) 11 dòng, 5 cột, pill, guard + file:line, chú giải, câu "API Gateway" — **nội dung không đổi**; chỉ màu | TA 7 | Q10; không thêm cột ACCOUNTANT / ký hiệu `?` ra UI |

### 4.J /accounts — Lịch ca & Giờ rảnh
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-135 | ĐANG HỎNG giữ | AP:432-433 `scheduleUserId={accounts[0]?.id}`, tên từ `accounts[0]`; AV:581-588 bố cục 2 cột `.calm-org-schedule` | TA 8 | Q7 — không thêm bộ chọn |
| OA-136, OA-137, OA-138, OA-139, OA-140, OA-H04 | GN / ĐANG HỎNG giữ | `LucianWeeklyAvailability.tsx` logic không đổi (GET/PUT thay thế toàn bộ, lưới T2–T6 8–11/13–16, "Đặt lại" tooltip Esc không handler, "Tổng: N giờ", footer, "Lưu giờ rảnh"); chỉ đổi class màu | TA 8; `schedule.test` (API) | Q9 |
| OA-141…OA-147 | GN / CẦN LÀM RÕ giữ | `LucianScheduleConflictResolver.tsx` logic không đổi (tuần, cặp xung đột đầu, dời ca + xác nhận, hoàn tác, cảnh báo giờ rảnh, 2 trạng thái rỗng); chỉ class màu | TA 8 | Q8, Q30 |

### 4.K UI primitives
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-148 | GN | `LucianPasswordStrength.tsx:18` chỉ màu thang → token | TA 10 | |
| OA-149 | GN | `LucianCustomSelect.tsx` không đổi; `lucian-031.css` chỉ bóng | TA 4 | |
| OA-150 | GN | xem OA-087 | | |
| OA-151 | GN | `LucianCodeCopyWidget.tsx` không đổi; `lucian-109.css` chỉ màu (dùng ở `/audit-log`) | — | |
| OA-152 | GN (component đổi, chuẩn giữ) | `ButtonTabs.tsx:33` tablist + ←/→/Home/End, roving tabindex | TA 1 | |
| OA-153 | GN | xem OA-117 | | |
| OA-154 | GN | OP:69 / AP:336 `useSurfaceMotion(motionScope, !loading, 'organization' / 'accounts')`; `data-fp-motion-scope` + `data-fp-motion="panel"` trên thẻ | `workspace-motion` | |
| OA-155 | GN | xem OA-118 | | |

### 4.L–4.N Backend / khóa quyền / audit (hạ tầng — không đổi)
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-156, OA-157, OA-158, OA-160, OA-161, OA-162, OA-163, OA-169, OA-170, OA-171 | GN / ẨN THEO QUYỀN / CHƯA CÓ UI / CẦN LÀM RÕ / ĐANG HỎNG — giữ | Ngoài hai trang (EMP, DB-DRW, SYS, SH-SET, mobile) — không sửa; FE không thêm đường gọi mới | — | |
| OA-159 | GỘP | Chỉ control OA-092; không UI qua `/profile` | TA 2 | |
| OA-164, OA-165, OA-166, OA-167 | GN | `lib/organizationApi.ts` không đổi; dùng tại OP | `organization-ui-logic`, gap004-* (API) | OA-H07 không thêm drawer chi tiết |
| OA-168 | CHƯA CÓ UI — không thêm | Geofence vẫn chỉ ở Dashboard (tạo); không có section/drawer geofence ở ORG-ST (theo yêu cầu mảng) | — | Q19 |
| OA-172 | CẦN LÀM RÕ giữ | UI retention khóa (OA-114/115); endpoint không đụng | — | Q6 |
| OA-173, OA-174, OA-175, OA-176, OA-177, OA-178, OA-179, OA-180, OA-181 | GN logic BE — không đổi | — | authorization/account-security (API) | Q2/Q3/Q4/Q27 |
| OA-182…OA-195 | GN logic BE — không đổi | FE: `system.manage` nêu ở OA-019, `users.manage` ở OA-079; tab Lịch ca không gate | TO 1; TA 6 | |
| OA-196…OA-209 | GN audit/push/socket BE — không đổi | — | audit-metadata, account-security (API) | |

### §10 Ẩn / có điều kiện / legacy
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| OA-H01 | ĐANG HỎNG giữ | xem OA-116 | TA 14 | |
| OA-H02 | CHƯA CÓ UI — không thêm | Không ô SĐT/email/chức vụ, không "Chế độ chấm công" trong drawer tạo | TA 10 | Q24 |
| OA-H03 | ẨN THEO QUYỀN giữ | xem OA-115 | TA 9 | |
| OA-H04 | ĐANG HỎNG giữ | `LucianWeeklyAvailability` `readOnly` chưa dùng, Esc không handler | TA 8 | |
| OA-H05 | CẦN LÀM RÕ giữ | `LucianAuditConfirmModal` không reset giữa hai lần mở | TA 12 | Q31 |
| OA-H06 | CẦN LÀM RÕ giữ | OA-023/060 "—" | TO 4, 8 | Q11 |
| OA-H07 | CHƯA CÓ UI — không thêm | `GET /:id` không gọi | — | |
| OA-H08 | GN | `Sidebar.tsx`, `adminGuide.ts` không đụng | `financial-role-gating` | |
| OA-H09 | CẦN LÀM RÕ | ngoài web-admin | — | Q16 |
| OA-H10 | CẦN LÀM RÕ giữ | Drawer không Esc/bấm nền (`FormDrawer`); ô tìm không tác dụng trên 3D; không dự phòng gfx off | TO 10 | Q14/Q15 |
| OA-H11 | GN | `Organization3DGraph.tsx:206` nhãn mặc định "FieldPulse Inc." | — | |
| OA-H12 | GN | `userInfo`/`viewerRole` đọc trong effect (AP:98, OP:183) → control chỉ-SA hiện sau lần vẽ đầu | TA 2 (role null → ẩn) | |
| OA-H13 | ĐANG HỎNG giữ | AL:60-63 "Người dùng" chỉ `role === 'USER'` | TA 5 | Q25 |
| OA-H14 | GN BE | — | — | |
| OA-H15 | GN | Không feature flag / storage mới | TO 11; TA 14 | |
| OA-H16 | GN | Không phím tắt mới (ngoài ←/→/Home/End của tablist vốn có ở `LucianSlidingTabs`) | — | |

### §12 CLARIFY (OA-Qxx) — tất cả giữ hiện trạng
| ID | Chỗ | Ghi chú |
|---|---|---|
| OA-Q01 | OA-019 màn 403 nêu `system.manage` (nav vẫn hứa ADMIN vào được — không đổi) | Q1 |
| OA-Q03 | Hành động dòng hiện cho mọi dòng với mọi vai trò (TA 2); editor chỉ SA | Q3 |
| OA-Q04, OA-Q05, OA-Q17, OA-Q21, OA-Q22, OA-Q23, OA-Q26, OA-Q27 | Không đổi BE/FE; không ký hiệu ra UI | |
| OA-Q07, OA-Q09 | OA-135/140 giữ `accounts[0]` và lưu thay thế toàn bộ (TA 8) | |
| OA-Q19 | Không geofence / kéo-thả / chuyển người ở ORG-ST (TO 5 caption không có hành động theo người) | |
| OA-Q20 | `<a href>` + icon user-plus giữ (TA 3) | |
| OA-Q28 | Dự phòng `department` legacy giữ (TA 3); editor vẫn gửi `department:null` (`account-assignment`) | |
| OA-Q29 | Drawer sửa đội: phòng `readonly` (TO 9) | |

## 3. Thay đổi hành vi

**Rỗng** về API / payload / quy tắc vai trò / chuỗi thông điệp / storage. Ghi nhận các điểm "cùng khả năng, khác vỏ" theo đúng trạng thái ma trận:
- OA-070 (GỘP): `ConfirmModal` chung đóng ngay khi bấm "Xác Nhận" (hành vi của primitive), nên nhãn "Đang xử lý..." không còn thấy được; kết quả thành công/lỗi vẫn về qua toast, không xóa lạc quan.
- OA-071 / OA-119 (GỘP): banner 6 s và `alert()` → toast chung (`LucianStackingToast` tự tắt theo cơ chế của nó).
- OA-079: thêm trạng thái "Không có quyền (403)" riêng (ma trận yêu cầu, API không đổi) — trước đây 403 rơi vào thẻ lỗi chung.
- OA-010: thêm dải chip đồng bộ từng nguồn (ma trận yêu cầu); không gọi thêm API.
- OA-076/152: `LucianSlidingTabs` → `ButtonTabs` (cùng `role=tablist/tab`, `aria-selected`, roving tabindex, ←/→/Home/End); thẻ retention chuyển vào tab thứ 4 "Lưu trữ dữ liệu".
- OA-090: `<dialog>` native → `FormDrawer` (Esc vẫn đóng trừ khi đang lưu; bấm nền không đóng như `<dialog>`).

**Phát hiện (chưa sửa, giữ hành vi hôm nay):** `/accounts` không xóa `error` cũ khi bấm "Thử lại" (`fetchAccountsAndHierarchy` không `setError('')`) → sau khi tải lại thành công thẻ lỗi vẫn hiện tới khi đổi tab/tải lại trang. Sửa = 1 dòng `setError('')` ở đầu hàm, chờ người điều phối quyết.

## 4. Checklist kiểm tra bằng mắt (người điều phối)

/organization — SUPER_ADMIN (và IT): header "Phòng ban & Đội nhóm" + phụ đề; nút "Xem hướng dẫn bằng hình ảnh" mở dialog hướng dẫn theo tab (đổi tab → đóng); "Làm mới" quay icon + khóa; thẻ Tổ chức gốc + "Sửa tên" → drawer phải (mobile: sheet đáy), bấm nền/Esc **không** đóng, X/Hủy đóng, rỗng → "Tên tổ chức không được để trống.", lưu → toast; 4 ô số (Cập nhật "—"); dải "Đồng bộ lúc HH:MM" 5 chip xanh; tab Cấu trúc (N)/Người phụ trách (N) đổi bằng chuột và ←/→; ghi chú SUPER_ADMIN; ô tìm (gõ tên nhân sự → chỉ phòng chứa người đó, tự mở; "zzz" → "Không tìm thấy đơn vị phù hợp." + Xóa tìm kiếm); seg "Cấu trúc"/"Sơ đồ 3D (tùy chọn)" — 3D mặc định ẩn, chọn → canvas 520 px, bấm quả cầu → drawer sửa; "Thêm Phòng Ban" → drawer, tạo xong chèn đầu + toast; header phòng bấm mở/đóng (chevron), "Thêm Team" (phòng chọn sẵn), bút, thùng rác → ConfirmModal "Xác Nhận Xóa" (Hủy Bỏ / Xác Nhận đỏ), 409 → toast "Thao tác không thành công"; "Phụ trách phòng:", "Xem n nhân sự trong phòng" (details); thẻ đội bút/thùng rác; rỗng đội "+ Thêm đội ngũ đầu tiên". Tab Người phụ trách: "Gán người phụ trách" → drawer (radio Phòng ban/Đội ngũ, đổi "Lọc Theo Phòng Ban" reset đội, phòng không đội → cảnh báo + Xác Nhận khóa), bảng 5 cột cuộn ngang ở 360 px, "Hủy phân công" → "Xác Nhận Thu Hồi". ADMIN không có `system.manage` / ACCOUNTANT gõ URL: StateBlock "Không Có Quyền Truy Cập (403)" nêu `system.manage` + vai trò, "Kiểm tra lại quyền", "Về Bảng điều khiển". Tắt API: "Lỗi Tải Dữ Liệu" + Thử lại. Lần tải đầu: skeleton.

/accounts — SUPER_ADMIN: "Thêm Nhân Viên" (chỉ tab Tài khoản) → drawer đủ trường, X giữ nháp, rỗng → lỗi inline, tạo xong đóng + danh sách mới; cột "GPS Ngoài ca" BẬT/TẮT → toast; "Đổi phòng/đội" → drawer, Esc đóng, đội khóa tới khi chọn phòng, đội sai phòng → "Đội phải thuộc phòng đã chọn.", lưu → danh sách mới. ADMIN/IT: không 3 control trên; vẫn đủ 4 icon hành động mỗi dòng; dòng BE từ chối → toast lỗi đúng thông điệp BE. Mọi vai trò: tìm/3 bộ lọc (listbox mở bằng ↓, chọn bằng Enter, Esc đóng), chip đếm, pill sao chép → toast "Đã chép", bảng cuộn ngang ở 360 px, "Không tìm thấy tài khoản"; "Đổi mật khẩu" → drawer, "Xác Nhận Đổi" → toast "Đã đặt lại mật khẩu thành công"; "Vô hiệu hóa" → modal audit (đếm 3 s, checkbox, lý do), "Kích hoạt" không xác nhận; "Xóa tài khoản" → modal đỏ. Tab Ma trận quyền: 11 dòng, tìm "zzz" → "Không có tính năng khớp" + Xóa tìm kiếm. Tab Lịch ca & Giờ rảnh: 2 khối cạnh nhau (xếp dọc ở mobile), lưới 40 ô vẽ bằng kéo, "Lưu giờ rảnh". Tab Lưu trữ dữ liệu: thẻ khóa + "Dọn dẹp GPS cũ" → drawer, 30 → "Số ngày phải từ 90 trở lên.", 100 → "Tính năng này đang được khóa tạm thời…". ACCOUNTANT: "Không có quyền (403)" nêu `users.manage`. Tắt API: "Lỗi tải dữ liệu" + Thử lại.

## 5. Kết quả xác minh (tại `apps/web-admin`)

| Kiểm tra | Kết quả |
|---|---|
| `npx tsc --noEmit -p .` | exit 0, **0 lỗi** |
| `npm test` (20 file, +2 mới) | exit 0, tất cả pass |
| `npm run test:all` | **59 pass · 0 fail** (2 fail sẵn `payroll-authority`, `work-pay-review` đã pass ở mốc hiện tại — không do mảng này) |
| Xem thật trong trình duyệt | **Chưa** (không được khởi động dev server) — xác minh bằng render `react-dom/server` + tsc |

## 6. Bỏ qua / rủi ro

- Bỏ qua: menu "Thêm" phụ của artboard, phân trang ĐỀ XUẤT, section/drawer Geofence ĐỀ XUẤT, bộ chọn nhân viên Lịch ca ĐỀ XUẤT, cột Accountant `?` — đều ngoài ma trận GIỮ NGUYÊN hoặc bị yêu cầu mảng cấm thêm.
- Rủi ro: chưa xem bằng mắt; `GuideViewer` (PayrollGuide, mảng khác) và `ConfirmModal`/`LucianStackingToast` render trong `.fp-calm` với token sáng — nếu CSS module của chúng có màu cứng, cần người điều phối rà khi chạy dev server. `OrganizationPageView.tsx` (820 dòng) và `AccountsPageView.tsx` (604) gộp nhiều component trong một file theo §0b — dài nhưng không có abstraction thừa.

# Coverage 04 — Tổ chức: Phòng ban & Đội nhóm `/organization`, Tài khoản `/accounts`

Ngày: 2026-11-03. Nguồn: `docs/ui-redesign/parity/04-organization-accounts.md` (241 dòng: OA-001…209, OA-H01…H16, 16 dòng OA-Qxx). Artboard: `Organization.dc.html` (ORG, mã IA `ORG-ST`) và `Accounts.dc.html` (ACC, mã IA `ORG-ACC`) trong `designs/fieldpulse-accounting-screens/project/`. Cả hai là PAGE desktop 1360×960, gốc fluid, rail + header copy nguyên văn từ `Shell.dc.html`.

Ký hiệu cột Artboard: ORG = Organization, ACC = Accounts, SH = thuộc khung chung (Shell/ShellDialogs/Help — mảng 01 vẽ), EMP/DB/SYS = artboard của mảng khác. "Role switcher" = seg 5 vai trò (SUPER_ADMIN / ADMIN / ACCOUNTANT / IT / IT + developer) ở hàng banner mẫu của cả hai artboard. "Seg trạng thái" = Bình thường · Trống · Lỗi · Không có quyền · Đang tải (cả hai artboard đều có vì có danh sách/bảng). Toast = `div.toast role="status"` ở đáy artboard, có nút × (thay banner cục bộ / alert).

## 4.A Điểm vào / khung chung (OA-001 … OA-009)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-001 | ORG, ACC (rail) | Rail › nhóm "Tổ chức" › "Phòng ban & Đội nhóm" (`cur:'page'` trong ORG); lọc theo role switcher đúng `NAV_ITEMS` (SA, ADM); dòng phụ dưới H1 ghi "IT/ACCOUNTANT gõ URL vẫn vào được (không guard route)" | Rail copy từ Shell; với IT/ACC mục biến mất khỏi rail nhưng trang vẫn vẽ (đúng hành vi hôm nay) |
| OA-002 | ORG, ACC (rail) | Rail › "Tài khoản" (`cur:'page'` trong ACC) | như OA-001 |
| OA-003 | SH (ShellMobile) | Sheet "Thêm" của mobile — mảng 01 vẽ; không có artboard mobile cho 04 | ghi nhận: Tổ chức/Tài khoản chỉ nằm trong sheet "Thêm", không là tab chính |
| OA-004 | SH (Shell › bảng lệnh) | Lệnh "Phòng ban & Đội nhóm" — mảng 01 vẽ `SH-CMD`; nút "Tìm kiếm nhanh... Ctrl K" ở header ORG/ACC là đường vào | |
| OA-005 | SH (Shell › bảng lệnh) | Lệnh "Tài khoản" — như OA-004 | |
| OA-006 | ORG, ACC | Header `.top` › `<h1>` 18 px "Phòng ban & Đội nhóm" / "Tài khoản" (đúng map route → tiêu đề của inventory/01 §3.6), crumb "Tổ chức" | |
| OA-007 | SH (Help) | Mục trợ giúp — mảng 01 vẽ `Help.dc.html`; ORG giữ câu nghiệp vụ "Cấp role hệ thống … dành cho SUPER_ADMIN" (OA-026) khớp "Chỉ SUPER_ADMIN cấp role" | |
| OA-008 | — | hạ tầng — không vẽ (`Sidebar.tsx` legacy không render; rail mới là bản thay thế) | |
| OA-009 | SH (Help) | `adminGuide.ts` chương 10/11 — nội dung tham chiếu, mảng 01; ACC › drawer "Thêm Nhân Viên Mới" › khối "SĐT · Email · Chức vụ" `? Q24` thể hiện mâu thuẫn tài liệu ↔ form | CẦN LÀM RÕ Q24 đặt `?` tại ACC |

## 4.B `/organization` — khung trang, hướng dẫn, tải dữ liệu (OA-010 … OA-026)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-010 | ORG | Trạng thái Đang tải: skeleton thẻ Tổ chức gốc + 4 ô + cây (ghi "5 GET song song"); trạng thái Bình thường: dải `.sync` "Đồng bộ lúc 09:42 · Tổ chức ✓ · Phòng ban ✓ · Đội ngũ ✓ · Phân công ✓ · Tài khoản ✓"; trạng thái Lỗi: cùng dải với chip đỏ/vàng từng nguồn | Nguyên tắc 6: lỗi dept/team/manager/accounts không còn bị nuốt — hiện chip theo nguồn; API không đổi |
| OA-011 | ORG | `main` › H1 24 px "Phòng ban & Đội nhóm" + dòng phụ "Nhân sự · Người phụ trách · Phạm vi quản lý" | |
| OA-012 | ORG | Hàng H1 › nút "Xem hướng dẫn bằng hình ảnh" (`title="Hướng dẫn bằng hình ảnh: Phòng ban & Đội nhóm"`, `aria-haspopup="dialog"`) → drawer Hướng dẫn; cũng có trong menu "Thêm" › "Tải hướng dẫn (.html)"; đổi tab (`setStruct`/`setMgr`) đóng drawer hướng dẫn | id hướng dẫn theo tab: select danh mục trong drawer |
| OA-013 | ORG | Drawer Hướng dẫn › select "Các phần Tổ chức" (2 mục: Cấu trúc 6 bước / Người phụ trách 4 bước) | |
| OA-014 | ORG | Drawer Hướng dẫn › `<ol class="steps">` "01…06" / "01…04" đúng 10 tên bước của `organizationGuideContent.json`; thẻ bước hiện Thao tác + hộp "Kết quả cần kiểm tra" | Bước 5 ghi chú "(bước gốc gọi cột "Phòng ban & Đội nhóm" — Q24)" |
| OA-015 | ORG | Drawer Hướng dẫn › nút "Phóng to ảnh"/"Thu gọn ảnh" (`aria-pressed`, đổi chiều cao khung ảnh 160 → 320 px) + chú thích "Ảnh giao diện với tên và dữ liệu minh họa; không phải dữ liệu nhân viên thật." | Ảnh PNG thật không nhúng (placeholder `.gimg`) |
| OA-016 | ORG | Drawer Hướng dẫn › `<a class="btn">` "Tải hướng dẫn (.html)" + chú thích đường dẫn `/organization-guide/huong-dan-to-chuc.html · bản offline nhúng 10 PNG` | href `#` vì file tĩnh ngoài canvas |
| OA-017 | ORG | Drawer Hướng dẫn › footer "Đóng, không tự hiện lại" · "Trước" (disabled ở bước 1) · "Tiếp" (disabled ở bước cuối) · "Đã hiểu, bắt đầu thao tác"; X `aria-label="Đóng hướng dẫn tổ chức"`; caption "Esc · focus về nút mở" | Esc/focus là hành vi runtime, chỉ ghi chú |
| OA-018 | ORG | Hàng H1 › nút "Làm mới" (`title`/`aria-label="Làm mới dữ liệu"`, icon RefreshCw) → chuyển trạng thái Đang tải + toast; trong trạng thái Lỗi/403 là nút "Thử lại"/"Kiểm tra lại quyền" | Dòng phụ H1 ghi "không polling, không socket" |
| OA-019 | ORG | Seg trạng thái › "Không có quyền": card "Không Có Quyền Truy Cập (403)" nêu `system.manage`, câu "hiện khi bất kỳ GET … trả 403", vai trò bị từ chối ADMIN (Q1 `?`) + ACCOUNTANT, nút "Kiểm tra lại quyền" + "Về Bảng điều khiển" | Role switcher ADMIN/ACCOUNTANT thêm banner vàng nhắc chọn trạng thái này |
| OA-020 | ORG | Seg trạng thái › "Lỗi": card `role="alert"` "Lỗi Tải Dữ Liệu" + nguyên văn lỗi + "Thử lại" + chip đồng bộ từng nguồn | |
| OA-021 | ORG | Section `.card` "Tổ chức gốc" › H2 tên tổ chức "Công ty Mẫu (mẫu)"; trạng thái Đang tải hiện "Đang tải..." | |
| OA-022 | ORG | Thẻ Tổ chức gốc › nút "Sửa tên" → drawer "Đổi Tên Tổ Chức"; caption "PUT /admin/organization · không audit"; cũng trong menu "Thêm" › "Đổi Tên Tổ Chức" | |
| OA-023 | ORG | 4 ô `.stat` "Phòng ban" / "Đội ngũ" / "Phân công" / "Cập nhật"; ô "Cập nhật" = "—" + `mk broken ĐANG HỎNG` + caption "Organization không có updatedAt (Q11)" | ĐANG HỎNG giữ ý định |
| OA-024 | ORG | `.tabs role="tablist"` › tab "Cấu trúc (N)" (`aria-selected`) | N = số phòng ban |
| OA-025 | ORG | `.tabs` › tab "Người phụ trách (N)" | N = số phân công |
| OA-026 | ORG | Ghi chú tĩnh dưới dải tab (viền trái navy, nền tint) nguyên văn "Người phụ trách chỉ được gán phạm vi phòng ban/đội nhóm. Cấp role hệ thống là thao tác riêng tại Tài khoản, dành cho SUPER_ADMIN." | luôn hiển thị ở trạng thái Bình thường/Trống |

## 4.C `/organization` — tab Cấu trúc (OA-027 … OA-052)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-027 | ORG | Tab Cấu trúc › `input type=search` "Tìm phòng ban, đội nhóm, nhân sự…" (label ẩn); lọc trong `renderVals` bằng `toLocaleLowerCase('vi')` khớp tên phòng / tên đội / họ tên + username; phòng khớp tự mở (`open = q ? true : …`); caption ghi "không lọc đội bên trong; không tác dụng trên sơ đồ 3D `?`" | Logic khớp giữ nguyên |
| OA-028 | ORG | Seg "Chuyển dạng xem" › "Cấu trúc" (mặc định, `aria-pressed`) | |
| OA-029 | ORG | Seg › "Sơ đồ 3D (tùy chọn)"; menu "Thêm" › "Hiện đồ thị 3D" / "Ẩn đồ thị 3D (về dạng cây)" | Mặc định gọn (cây); 3D là hàng tùy chọn theo IA |
| OA-030 | ORG | Toolbar tab Cấu trúc › nút `.pri` "+ Thêm Phòng Ban" → drawer "Thêm Phòng Ban Mới" | |
| OA-031 | ORG | Trạng thái Trống (seg) › cây: card "Chưa có phòng ban nào" + "Tạo Phòng Ban Đầu Tiên" | |
| OA-032 | ORG | Gõ tìm không khớp (vd "zzz") › card "Không tìm thấy đơn vị phù hợp." + "Xóa tìm kiếm" (`clearQ`) | `noMatch = có phòng && không phòng nào khớp` |
| OA-033 | ORG | Header phòng = `<button class="rowbtn" aria-expanded>` bấm mở/đóng; chevron `.chev.on` xoay 90°; mặc định mở (`open` map); không lưu | |
| OA-034 | ORG | Header phòng: `.av` 2 ký tự in hoa, tên 15 px, chip "{teams} Đội ngũ • {users} Nhân sự", caption tĩnh "Mở phòng để xem đội và nhân sự" | `users` đếm cả tài khoản vô hiệu (dữ liệu mẫu có "Phạm D (mẫu) · đã vô hiệu") |
| OA-035 | ORG | Header phòng › nút "+ Thêm Team" (`aria-label="Thêm đội ngũ vào phòng ban này"`) → drawer "Thêm Đội Ngũ Mới" với select phòng chọn sẵn | |
| OA-036 | ORG | Header phòng › nút icon bút `aria-label="Sửa tên phòng ban"` → drawer "Chỉnh Sửa Phòng Ban" | |
| OA-037 | ORG | Header phòng › nút icon thùng rác `aria-label="Xóa phòng ban"` → ConfirmModal "Xác Nhận Xóa" + hộp "Lưu ý: Không thể xóa phòng ban nếu còn đội ngũ, nhân sự hoặc người quản lý được gán." (ghi BE 409 thứ tự đội → nhân sự → người quản lý) | ConfirmModal dùng chung (OA-070) |
| OA-038 | ORG | Thân phòng › dòng "Phụ trách phòng: <tên / Chưa phân công>" | |
| OA-039 | ORG | Thân phòng › `<button aria-expanded>` "Xem {n} nhân sự trong phòng" → lưới `.staff` (tên + "Miền Bắc" / "Chưa vào đội nhóm" / "Đội chưa xác định"); caption "Không có hành động theo người ở đây … chuyển người qua Tài khoản › Đổi phòng/đội `?`" | Q19/Q29 |
| OA-040 | ORG | Phòng "Hành chính" (không đội) › card nét đứt "Phòng ban này chưa có đội ngũ (Team) nào." + "+ Thêm đội ngũ đầu tiên" | |
| OA-041 | ORG | Thẻ đội `.team`: avatar 2 ký tự, tên, "Phụ trách: … · {n} nhân sự" | |
| OA-042 | ORG | Thẻ đội › icon bút `aria-label="Sửa tên đội ngũ"` → drawer "Chỉnh Sửa Đội Ngũ" (ô "Phòng Ban Trực Thuộc *" readonly + `? Q29`) | |
| OA-043 | ORG | Thẻ đội › icon thùng rác `aria-label="Xóa đội ngũ"` → ConfirmModal "Xác Nhận Xóa" + "Lưu ý: Không thể xóa đội ngũ nếu còn nhân sự hoặc người quản lý được gán." | |
| OA-044 | ORG | Seg trạng thái "Đang tải" khi đang ở dạng 3D › card "Đang dựng sơ đồ không gian 3D..." + skeleton 520 px | |
| OA-045 | ORG | Dạng 3D › `.scene` (gradient navy, SVG đường nối) với nút gốc vàng + nhãn tên tổ chức (`rootLabel`), 3 quả cầu phòng (xanh), 4 quả cầu đội (tím), nhãn `.tag` kiểu billboard | Vẽ 2D giả 3D; nhãn mặc định "FieldPulse Inc." ghi ở OA-H11 |
| OA-046 | ORG | Góc dưới scene: gợi ý "Kéo chuột để xoay · Cuộn để thu phóng" + `mk ask ? Q14` | CẦN LÀM RÕ: `pointer-events:none` của SceneCanvas — không mô phỏng orbit |
| OA-047 | ORG | CSS `.node:hover .ball{transform:scale(1.25); box-shadow: vòng sáng}` | phụ thuộc Q14 |
| OA-048 | ORG | Quả cầu phòng = `<button class="node" aria-label="Chỉnh Sửa Phòng Ban: …">` → drawer "Chỉnh Sửa Phòng Ban" | |
| OA-049 | ORG | Quả cầu đội = `<button class="node" aria-label="Chỉnh Sửa Đội Ngũ: …">` → drawer "Chỉnh Sửa Đội Ngũ" | Chú giải ghi "không tạo đội / xóa / phụ trách từ 3D" |
| OA-050 | ORG | `.legend` "Tổ chức" (vàng) / "Phòng ban" (xanh) / "Đội ngũ" (tím) | |
| OA-051 | ORG | Trạng thái Trống + dạng 3D › overlay "Chưa có phòng ban nào" + "Tạo Phòng Ban Đầu Tiên" trên scene | |
| OA-052 | ORG | Seg "Giả lập chất lượng đồ họa" › "Đồ họa: tắt" → scene chỉ gradient 240 px + ghi chú hành vi hôm nay (không nút, không danh sách thay thế, tạm dừng khi tab ẩn) `? Q14` + nút "Xem dạng Cấu trúc thay thế" (đề xuất dự phòng) | CẦN LÀM RÕ; SH-GFX là của mảng 01 |

## 4.D `/organization` — tab Người phụ trách (OA-053 … OA-061)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-053 | ORG | Tab Người phụ trách › H2 "Người phụ trách & Phạm vi" + mô tả "Chọn người phụ trách một phòng ban hoặc một đội nhóm. Mỗi phân công chỉ áp dụng cho một phạm vi." | |
| OA-054 | ORG | Tab Người phụ trách › nút `.pri` "Gán người phụ trách" → drawer (mở sẵn người đầu, phạm vi "Phòng ban", phòng đầu; phạm vi đội → đội đầu) | |
| OA-055 | ORG | Trạng thái Trống › card "Chưa có phân công quản lý nào" + câu nghiệp vụ "Chỉ định các Quản lý phụ trách … xem dữ liệu GPS, báo cáo và phê duyệt …" + "Tạo Phân Công Đầu Tiên" | |
| OA-056 | ORG | Bảng (hộp `overflow-x:auto`, min-width 720) cột "Người phụ trách" / "Loại Phạm Vi (Scope)" / "Phạm vi được phân công" / "Ngày thiết lập" / "Thao tác"; caption "Không sort/lọc/phân trang (như hôm nay)" | |
| OA-057 | ORG | Ô người: `.av` chữ cái đầu (dòng mẫu 3 dùng dự phòng "MG" khi không có tên), tên đậm, `@username` | |
| OA-058 | ORG | Badge `chip info` "Phòng ban" / `chip warn` "Đội ngũ (Team)" theo `scope` | Xanh/tím gốc → tint/amber của hệ màu Calm; ý nghĩa giữ |
| OA-059 | ORG | Ô đích: tên phòng/đội + dòng mono "ID: <uuid mẫu>"; caption "UUID giữ trong ô đích, có thể chuyển vào drawer chi tiết nếu cần gọn" | |
| OA-060 | ORG | Cột "Ngày thiết lập" header kèm `mk broken ĐANG HỎNG`; mọi ô "—"; caption "ManagerAssignment không có createdAt (Q11)" | |
| OA-061 | ORG | Ô thao tác › nút `.dng` "Hủy phân công" (`title="Thu hồi quyền quản lý"`) → ConfirmModal "Xác Nhận Thu Hồi" (ghi 403 tự thu hồi; ngắt socket; không audit) → toast "Đã thu hồi phân công …" | |

## 4.E `/organization` — modal & phản hồi (OA-062 … OA-073)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-062 | ORG | Drawer `aside.panel` "Đổi Tên Tổ Chức": ô "Tên Tổ Chức *" (giá trị hiện tại), dòng validate "Tên tổ chức không được để trống.", ghi "BE lưu chuỗi chưa trim; không audit", nút X / "Hủy" / "Lưu Thay Đổi" → toast "Đã cập nhật tên tổ chức thành công." | ĐỔI CHỖ modal → drawer |
| OA-063 | ORG | Drawer phòng ban: tiêu đề "Thêm Phòng Ban Mới" / "Chỉnh Sửa Phòng Ban" theo `mode`; ô "Tên Phòng Ban *"; validate "Vui lòng nhập tên phòng ban."; "Không kiểm tra trùng tên"; nút "Tạo Mới" / "Cập Nhật" → toast `Đã tạo/cập nhật phòng ban "…"`; caption "mục mới chèn đầu danh sách" | ĐỔI CHỖ |
| OA-064 | ORG | Drawer đội ngũ: "Thêm Đội Ngũ Mới" / "Chỉnh Sửa Đội Ngũ"; "Phòng Ban Trực Thuộc *" = select khi tạo (chọn sẵn phòng gọi) / input readonly khi sửa; "Tên Đội Ngũ (Team Name) *"; 2 câu validate; nút "Tạo Đội Ngũ" / "Cập Nhật" → toast | ĐỔI CHỖ |
| OA-065 | ORG | Drawer "Gán người phụ trách" › select "Nhân Sự Được Phân Công *" 5 option `Tên (@username) - [ROLE]` gồm SUPER_ADMIN, ADMIN (đã vô hiệu), USER; `mk ask ? Q12` + caption "gồm vô hiệu, mọi vai trò; tự chọn mình → 403; không chặn trùng; scope chỉ tác dụng với MANAGER" | CẦN LÀM RÕ Q12 |
| OA-066 | ORG | Drawer phân công › 2 `label.radio` "Phòng ban — Toàn bộ phòng" / "Đội ngũ (Team) — Một đội cụ thể" (`name="scope"`, XOR qua state `scope`); nhãn "XOR nghiêm ngặt — BE 400 nếu gửi cả hai" | ĐỔI CHỖ |
| OA-067 | ORG | Phạm vi phòng › select "Chọn Phòng Ban Quản Lý *" + `? Q13` + caption "Không chạm assignTeamId — … có thể gửi teamId cũ" | CẦN LÀM RÕ Q13 |
| OA-068 | ORG | Phạm vi đội › select "Lọc Theo Phòng Ban" (`setTfDept`, caption "Đổi phòng → reset đội về đội đầu") + "Chọn Đội Ngũ (Team) *"; chọn "Hành chính" (không đội) → banner "Phòng ban này chưa có đội ngũ nào…" và nút "Xác Nhận" `disabled` | ĐỔI CHỖ; logic reset đội trong `renderVals` |
| OA-069 | ORG | Drawer phân công › footer "Hủy" / "Xác Nhận" (khóa khi không có đội); dòng `.err` 3 câu validate + quy tắc BE (400 XOR / 403 tự gán / không kiểm MANAGER / không kiểm đội thuộc phòng / ngắt socket); caption "POST rồi GET lại → toast "Đã phân công phạm vi quản lý thành công."" → toast khi bấm | ĐỔI CHỖ; "Đang phân công..." không mô phỏng |
| OA-070 | ORG | `div.ovl > div.dlg role="dialog"` ConfirmModal dùng chung: tiêu đề "Xác Nhận Xóa" / "Xác Nhận Thu Hồi", tên trong ngoặc kép, hộp mô tả vàng, "Hủy Bỏ" / "Xác Nhận" (đỏ) → toast "Đã xóa … / Đã thu hồi …"; caption "Lỗi (409/403) → đóng + banner "Thao tác không thành công" (chuỗi tiếng Anh từ BE); không xóa lạc quan" | GỘP vào `SH-SUP › ConfirmModal`; "Đang xử lý..." không mô phỏng |
| OA-071 | ORG | `div.toast role="status"` ở đáy: nội dung + "tự tắt 6 s" + nút × (1 thông điệp, thay banner xanh/đỏ) | GỘP sang toast chung |
| OA-072 | ORG | Mọi drawer (Tổ chức / Phòng ban / Đội ngũ / Phân công) và ConfirmModal có `mk ask "? Esc/bấm nền (Q15)"` ở header; drawer hướng dẫn ghi "Esc · focus về nút mở" (khác biệt hiện có) | CẦN LÀM RÕ Q15; prototype không bắt phím |
| OA-073 | ORG, ACC | ORG: dòng phụ H1 "không polling, không socket" + dải đồng bộ "bấm Làm mới để cập nhật"; ACC: dòng phụ H1 "stale-while-revalidate 30 s; không realtime"; menu "Thêm" › "Làm mới danh sách (SWR 30 s)" | Không thêm cơ chế mới |

## 4.F `/accounts` — danh sách, bộ lọc, hành động dòng (OA-074 … OA-102)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-074 | ACC | Dòng phụ H1 (SWR 30 s), trạng thái Đang tải caption "Skeleton chỉ hiện khi không có cache … revalidate 30 s", trạng thái Lỗi caption "Lỗi GET departments/teams (system.manage) bị nuốt → ô phòng/đội hiện text legacy", menu "Thêm" › "Làm mới danh sách" (= `invalidateOperationalCache`); role switcher IT/ADMIN vẫn thấy dòng SA/IT trong bảng (phản hồi không lọc theo vai trò) | API không đổi |
| OA-075 | ACC | `main` › H1 24 px "Tài khoản & Phân quyền" + dòng phụ "Account Management" | |
| OA-076 | ACC | `.tabs role="tablist"` "Tài khoản (N)" / "Ma trận quyền" / "Lịch ca & Giờ rảnh" / "Lưu trữ dữ liệu 🔒 (icon khóa SVG)"; N = tổng chưa lọc (`nAll`) | Tab thứ 4 là nơi mới cho thẻ retention (OA-114) |
| OA-077 | ACC | Hàng H1 › nút `.pri` "Thêm Nhân Viên" chỉ render khi role switcher = SUPER_ADMIN; vai trò khác hiện `mk role THEO QUYỀN · SUPER_ADMIN` + chữ ""Thêm Nhân Viên" chỉ SUPER_ADMIN (FE/BE khớp)"; caption dưới banner vai trò ghi "hiện sau lần vẽ đầu vì userInfo trong effect → trạng thái đang tải vai trò" | ẨN THEO QUYỀN qua switcher |
| OA-078 | ACC | Seg trạng thái › "Đang tải": card skeleton toolbar + 5 dòng, `aria-busy` | |
| OA-079 | ACC | Seg trạng thái › "Lỗi": card `role="alert"` "Lỗi tải dữ liệu" + "Không thể tải danh sách tài khoản." + nguyên văn + "Thử lại"; caption "Hôm nay 403 cũng rơi vào thẻ này → bản mới tách trạng thái Không có quyền"; seg › "Không có quyền": card "Không có quyền (403)" nêu `users.manage`, ACCOUNTANT bị từ chối, ADMIN xem được nhưng hành động 403 (Q3) | Trạng thái 403 mới theo nguyên tắc 6; chọn ACCOUNTANT ở switcher tự chuyển seg sang "Không có quyền" |
| OA-080 | ACC | Toolbar › `input type=search` "Tìm tài khoản..." lọc client trên `username, id, fullName, employeeCode` (caption ghi "không email/SĐT/phòng/đội") | |
| OA-081 | ACC | Toolbar › select "Lọc theo vai trò" ("Tất cả Vai trò" / "Quản trị viên" = ADMIN+SA+IT / "Người dùng" = chỉ `USER`) + `mk ask ? Q25`; caption ghi dòng EMPLOYEE không lọc được + `mk broken ĐANG HỎNG` | CẦN LÀM RÕ Q25; logic lọc giữ y nguyên (dòng "Hoàng E (mẫu)" EMPLOYEE biến mất khi chọn "Người dùng") |
| OA-082 | ACC | Toolbar › select "Lọc theo trạng thái" (Tất cả / "Đang hoạt động" / "Đã vô hiệu hóa") | |
| OA-083 | ACC | Toolbar › select "Lọc theo phòng ban" (Tất cả + 3 phòng; khớp `departmentId`, không lọc đội; dòng legacy không có departmentId bị loại) | |
| OA-084 | ACC | Toolbar › `chip info` "{đã lọc} Tài khoản" | |
| OA-085 | ACC | Bảng (hộp `overflow-x:auto`, min-width 1040) cột "Tài khoản" / "Phòng ban / Đội ngũ" / "Vai trò" / "GPS Ngoài ca" (class `none` khi không phải SA) / "Trạng thái" / "Ngày tạo" / "Thao tác"; chân bảng "thứ tự createdAt desc · không sort / chọn dòng / bulk / xuất nhập (như hôm nay)" + phân trang `mk new ĐỀ XUẤT` (nút ‹ › disabled, "1 / 1") | Phân trang là đề xuất theo yêu cầu mảng, không có hôm nay |
| OA-086 | ACC | Ô tài khoản: `.av` 2 chữ cái (không ảnh thật), tên đậm | `avatarUrl` không mô phỏng (ảnh ngoài canvas) |
| OA-087 | ACC | Ô tài khoản › `button.pill` `#<MÃNV>` (`title="Sao chép mã nhân viên"`, ẩn khi không có mã) và `@<username>` ("Sao chép username") → toast "Đã chép: …" | Clipboard API thật không gọi; "Không thể sao chép" ghi ở đây |
| OA-088 | ACC | Ô phòng/đội: icon tòa nhà + tên phòng + `chip mute` đội; "—" khi không có; dòng legacy "Phòng Kinh doanh (cũ)" hiện kèm `mk ask ? legacy` | Q28 |
| OA-089 | ACC | Ô phòng/đội › `button.btn.ghost` "Đổi phòng/đội" (class `none` khi không phải SA) → drawer "Phòng ban & đội nhóm" | ẨN THEO QUYỀN qua switcher; Q3 ghi trong drawer |
| OA-090 | ACC | Drawer "Phòng ban & đội nhóm — <tên>" (`mk role THEO QUYỀN · SA`): select "Phòng ban" ("Chưa gán phòng" + 3 phòng), "Đội nhóm" ("Chưa gán đội", `disabled` tới khi chọn phòng, option theo phòng), banner cảnh báo đổi người quản lý + ngắt socket + push, `div.err role="alert"` thông điệp cố định (ẩn), caption `department:null` `? Q28` + "FE ẩn với ADMIN/IT nhưng BE cho phép `? Q3`"; "Hủy" / "Lưu phòng/đội" → toast | ĐỔI CHỖ dialog → drawer |
| OA-091 | ACC | Ô vai trò: `span.shield` tím (icon khiên) cho ADMIN / "SUPER ADMIN" / IT; `.shield.plain` xám cho còn lại; EMPLOYEE hiển thị "USER" (`roleText`) | |
| OA-092 | ACC | Cột "GPS Ngoài ca" (chỉ SA) › nút "BẬT"/"TẮT" (`aria-pressed`, `title="Bật/Tắt theo dõi vị trí khi không có ca chấm công (trong khung giờ cho phép)"`) → đổi ngay, toast kèm "audit USER_TRACKING_WITHOUT_SHIFT_CHANGE" | ẨN THEO QUYỀN qua switcher; không xác nhận |
| OA-093 | ACC | Ô trạng thái `chip ok` "ACTIVE" / `chip dng` "DISABLED" (đổi sau vô hiệu/kích hoạt trong prototype) | |
| OA-094 | ACC | Ô "Ngày tạo" dd/mm HH:mm (mẫu) | múi giờ trình duyệt — ghi nhận |
| OA-095 | ACC | Ô thao tác › `<a class="btn sm ibtn" href="Employee.dc.html" title="Hồ sơ nhân viên">` icon user-plus; caption dưới bảng "Sửa vai trò / hồ sơ nằm ở Hồ sơ nhân viên (icon user-plus + thẻ <a> tải trang `? Q20`)" | Link tới artboard mảng 02 (chưa tồn tại lúc check — bỏ qua theo §6.3) |
| OA-096 | ACC | Ô thao tác › icon chìa khóa `title="Đổi mật khẩu"` trên mọi dòng (kể cả dòng mình / SA / IT) → drawer "Cấp lại mật khẩu"; dòng BE từ chối có `mk role "BE 403"` (title = thông điệp BE) | Giữ FE hiện, BE 403 (quyết định riêng) |
| OA-097 | ACC | Drawer "Cấp lại mật khẩu": "Nhập mật khẩu mới cho tài khoản @<username>", ô "Mật khẩu mới *" (LucianPasswordStrength: Hiện/Ẩn, thang 4 mức "Khá 3/4", 4 quy tắc), banner đỏ "Máy chủ sẽ từ chối: …" khi dòng bị chặn, caption `? Q27` khi là dòng mình, `.err` "Lỗi khi đặt lại mật khẩu" + quy tắc BE (không thu hồi phiên; audit chỉ IT thấy `? Q17`), "Hủy" / "Xác Nhận Đổi" → toast thành công hoặc toast đỏ 403 | ĐỔI CHỖ modal → drawer; alert → toast (OA-119) |
| OA-098 | ACC | Ô thao tác › icon nguồn `title`/`aria-label` "Vô hiệu hóa" (dòng ACTIVE) / "Kích hoạt" (dòng DISABLED) | |
| OA-099 | ACC | Vô hiệu → `LucianAuditConfirmModal` (ovl/dlg viền amber): "Vô hiệu hóa tài khoản", text "…Người dùng sẽ bị thu hồi phiên đăng nhập ngay lập tức." + `mk ask ? Q23`, notice audit, textarea "Lý do xác nhận (ghi chú xác nhận, không lưu vào DB)" `? Q22`, checkbox bắt buộc, nút "Chờ xác nhận (3s)" → "Vô hiệu hóa ngay"; xác nhận → chip DISABLED + toast "Đã vô hiệu hóa tài khoản @… thành công · audit USER_LOCK · reason bị BE bỏ qua" hoặc toast đỏ "Lỗi trạng thái" (400 self / 403) | |
| OA-100 | ACC | Dòng DISABLED › "Kích hoạt": không xác nhận, đổi chip ACTIVE + toast "Đã kích hoạt lại tài khoản @… (không xác nhận; không ngắt socket; token cũ hợp lệ lại)"; dòng bị chặn → toast đỏ 403 | |
| OA-101 | ACC | Ô thao tác › icon thùng rác `.dng` "Xóa tài khoản" → `LucianAuditConfirmModal` viền đỏ "Xóa tài khoản vĩnh viễn", text "LƯU Ý AN NINH: …", `mk ask` "409 → hướng dẫn vô hiệu hóa thay thế; xóa cứng", nút "Xác nhận xóa tài khoản"; xác nhận → dòng biến mất + toast "Đã xóa tài khoản vĩnh viễn … audit USER_DELETE"; caption dưới bảng "Không có chốt "SUPER_ADMIN cuối cùng" `? Q4`" | |
| OA-102 | ACC | Dưới `<table>`: "Không tìm thấy tài khoản" khi `shown.length === 0` (trạng thái Trống hoặc lọc rỗng) | colSpan thay bằng div toàn chiều ngang |

## 4.G `/accounts` — form tạo tài khoản (OA-103 … OA-113)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-103 | ACC | Drawer `aside.panel` "Thêm Nhân Viên Mới" (header ghi "X đóng giữ nháp (không reset)"); `.err` cuối: "Chặn khi rỗng … lỗi inline từ BE · không khóa nút khi gửi (chưa chặn gửi đôi) · POST /admin/accounts: SA only, role ∈ USER/MANAGER/ADMIN, createdById = actor, audit USER_CREATE"; "Tạo Tài Khoản" → đóng + toast ghi "hôm nay đóng + reset form + refetch, không toast" | ĐỔI CHỖ modal → drawer |
| OA-104 | ACC | Drawer tạo › "Username *" placeholder "nv_nguyenvan_a" + caption "Unique toàn cục giữa các tổ chức; 409 "Username already exists" `? Q21`" | |
| OA-105 | ACC | Drawer tạo › "Họ và Tên" (tùy chọn) | |
| OA-106 | ACC | Drawer tạo › "Mật khẩu khởi tạo *": input `type=password/text`, nút "Hiện mật khẩu"/"Ẩn mật khẩu" (`aria-pressed`), `.meter` 4 vạch "Chưa nhập", 4 quy tắc, caption "chỉ tham khảo, không chặn `? Q5`" | |
| OA-107 | ACC | Drawer tạo › "Mã NV" (`text-transform:uppercase`, caption "uppercase + trim ở FE và BE; không unique") | |
| OA-108 | ACC | Drawer tạo › select "Vai trò" 3 option "USER - Nhân viên" / "MANAGER - Quản lý" / "ADMIN - Quản trị" + gợi ý "Chỉ SUPER_ADMIN được cấp hoặc đổi vai trò." + "SA/IT/ACCOUNTANT không cấp được ở đâu `? Q2`" | |
| OA-109 | ACC | Drawer tạo › select "Phòng ban" ("-- Chưa gán phòng ban --" + 3 phòng, `setCDept`); caption "Đổi phòng xóa đội nếu không thuộc" | |
| OA-110 | ACC | Drawer tạo › select "Đội ngũ (Team)" `disabled` tới khi chọn phòng; option đầu "-- Chọn phòng ban trước --" / "-- Không gán Team --" + đội theo phòng | |
| OA-111 | ACC | Drawer tạo › card nét đứt "SĐT · Email · Chức vụ `? Q24`" với 3 input disabled + caption "form thật gửi phone:'' / email:'' và không có ô — thêm ô hay sửa tài liệu" | CẦN LÀM RÕ Q24 |
| OA-112 | ACC | Drawer tạo › footer nút `.pri` "Tạo Tài Khoản" | "chưa chặn gửi đôi" ghi ở `.err` |
| OA-113 | ACC | Drawer tạo › nút X + caption "X đóng giữ nháp (không reset)"; footer "Đóng" | Giá trị gõ không lưu trong prototype (không state cho chữ) |

## 4.H `/accounts` — lưu trữ dữ liệu, dialog, phản hồi (OA-114 … OA-119)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-114 | ACC | Tab "Lưu trữ dữ liệu" › section "Bảo trì dữ liệu (Data Retention)" + chip "🔒 UI khóa" (SVG) + `mk role THEO QUYỀN · users.manage` + `? Q6`; nút đỏ "Dọn dẹp GPS cũ" `disabled`; ghi chú "hôm nay hiện cho mọi vai trò, cả khi đang tải/lỗi; text "attendance" sai"; cũng vào từ menu "Thêm" › "Lưu trữ dữ liệu (khóa)" | ẨN THEO QUYỀN (khóa UI như hôm nay) |
| OA-115 | ACC | Tab Lưu trữ › card "Dọn dẹp dữ liệu GPS": 2 gạch đầu dòng nguyên văn, "Số ngày giữ lại" (`type=number min=1 value=30`, hậu tố "ngày", disabled), `.err` "Số ngày phải từ 90 trở lên" + câu "Tính năng này đang được khóa tạm thời…" + "fetch bị comment", nút "Hủy bỏ" / "Dọn dẹp GPS" disabled | Vẽ inline thay drawer vì luôn khóa; "Đang dọn dẹp..." không mô phỏng |
| OA-116 | ACC | Caption dưới bảng tài khoản: "ConfirmModal (requireMatch) mount nhưng không bao giờ mở `ĐANG HỎNG` → ý định chuyển về ConfirmModal chung" | ĐANG HỎNG; ConfirmModal chung được dùng ở ACC cho "Dời ca" (OA-144) |
| OA-117 | ACC | `LucianAuditConfirmModal` = `div.ovl > div.dlg` dùng cho OA-099/101: icon tam giác, notice "Thao tác nhạy cảm: Máy chủ hệ thống sẽ tự động ghi nhật ký kiểm toán (Audit Log) phía server cho hành động này.", textarea "Lý do xác nhận …" (placeholder nguyên văn), checkbox "Tôi đã kiểm tra kỹ thông tin và chịu trách nhiệm về thao tác này", nút "Chờ xác nhận (3s)" (disabled) → nhãn hành động khi tick, "Hủy bỏ"; caption "đếm ngược / checkbox / lý do không reset giữa hai lần mở `? Q31`; luôn đóng sau onConfirm kể cả lỗi; bấm nền đóng" | Đếm ngược 3 s thay bằng khóa theo checkbox (không timer trong artboard) |
| OA-118 | ACC | `div.toast` (tiêu đề đậm + nội dung + ×, biến thể `.dng` cho lỗi) dùng cho mọi phản hồi | GIỮ NGUYÊN qua toast chung |
| OA-119 | ACC | Drawer "Cấp lại mật khẩu" › caption "Thành công → toast "Đã đặt lại mật khẩu thành công" (thay alert chặn — GỘP)"; bấm "Xác Nhận Đổi" → toast | GỘP alert → toast |

## 4.I `/accounts` — tab "Ma trận quyền" (tĩnh) (OA-120 … OA-134)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-120 | ACC | Tab Ma trận › section H2 "Ma trận Phân quyền Vai trò", `chip info` "Backend Enforced (Chỉ hiển thị)" (`title="Chính sách bảo mật kiểm tra trực tiếp ở API Backend"`), `chip warn` "? không phải nguồn sự thật — tài liệu tĩnh, lệch BE ở nhiều dòng (Q10)"; caption cuối "Không gọi API" | Giữ là tài liệu; chip `?` theo yêu cầu mảng |
| OA-121 | ACC | Tab Ma trận › `input type=search` "Tìm tính năng..." lọc tên + nhóm + mô tả; trạng thái rỗng mới "Không có tính năng khớp "…"" + "Xóa tìm kiếm" + caption "Trạng thái rỗng mới theo nguyên tắc 6" | |
| OA-122 | ACC | Bảng `.mx` cột "Tính năng & Tác vụ" / "Super Admin" / "Admin" / "Manager" / "IT DevOps" / "Employee" + cột "Accountant `? không có cột`" (mọi ô "—"); pill `chip ok/info/warn/mute` "Toàn quyền" / "Đơn vị" / "Chỉ xem" / "Không có" với `title` tooltip nguyên văn; mỗi dòng in nhóm, mô tả, guard (mono xanh), file:line, và dòng `.err` lệch BE | CẦN LÀM RÕ Q10 — cột ACCOUNTANT thêm dưới dạng `?` |
| OA-123 | ACC | Dòng "Bản đồ trực tiếp (Live Map)" — FULL/FULL/SCOPED/VIEW/NONE, guard `requirePermission('tracking.live') & ('tracking.view')`, `mk ask ? Q10`, ghi "Guard tracking.live không tồn tại trong admin.ts" | |
| OA-124 | ACC | Dòng "Lịch sử lộ trình di chuyển" — `tracking.history`, admin.ts:61-63 (không `?`) | khớp BE |
| OA-125 | ACC | Dòng "Đối soát chấm công & Báo cáo" — `reports.view`, `? Q10` "IT qua mọi requirePermission → Chỉ xem thấp hơn thực tế" | |
| OA-126 | ACC | Dòng "Phê duyệt đơn nghỉ phép" — `leave.approve`, IT NONE, `? Q10` "IT ghi NONE nhưng BE cho qua" | |
| OA-127 | ACC | Dòng "Báo cáo & Xuất file thống kê" — `reports.view` (không `?`) | |
| OA-128 | ACC | Dòng "Lịch ca & Giờ rảnh" — `schedule.manage`, MGR SCOPED, `? Q10` "Code chỉ ranh giới tổ chức … perm chỉ cấp SA, ADM" | |
| OA-129 | ACC | Dòng "Cơ cấu Phòng ban & Đội nhóm" — `system.manage`, `? Q10` "IT NONE sai; ADMIN FULL chỉ đúng khi có grant DB (Q1)" | |
| OA-130 | ACC | Dòng "Quản lý Tài khoản & Nhân sự" — `users.manage`, `? Q10` "ADMIN không tạo/cấp vai trò …; IT làm được với USER/MANAGER/ADMIN" | |
| OA-131 | ACC | Dòng "Nhật ký kiểm toán (Audit Log)" — "Controller 3-tier check (IT > SUPER_ADMIN > ADMIN)", SA FULL / ADM VIEW / IT FULL (không `?`) | |
| OA-132 | ACC | Dòng "Giám sát Tài nguyên & Sức khỏe Máy chủ" — "Role check: authUser.role === 'IT'", `? Q10` "Gate thật là cờ developer" | |
| OA-133 | ACC | Dòng "Quản lý Phiên đăng nhập (Session Revoke)" — IT FULL, sessions.ts:179-181 (không `?`) | |
| OA-134 | ACC | Chân section: "Chú giải:" 4 pill (Toàn quyền / Đơn vị (Department/Team) / Chỉ xem / Không có, có `title`) + câu "Mọi vi phạm quyền hạn sẽ lập tức bị chặn bằng mã lỗi 403 Forbidden tại API Gateway." + `? không có API Gateway — 403 từ Express middleware (Q10)` | |

## 4.J `/accounts` — tab "Lịch ca & Giờ rảnh" (OA-135 … OA-147)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-135 | ACC | Tab Lịch ca › card đầu: select "Nhân viên" `mk new ĐỀ XUẤT` + `mk broken ĐANG HỎNG` (8 tài khoản, mặc định tài khoản mới nhất = `accounts[0]`), caption nguyên văn hành vi `userId = accounts[0]?.id`, không bộ chọn, danh sách rỗng → người gọi, `? Q7`; ghi quyền `schedule.manage` (SA, ADM; IT bypass; ACCOUNTANT 403); bố cục 2 cột (giờ rảnh trái / xung đột phải) | ĐANG HỎNG giữ ý định; bộ chọn là đề xuất |
| OA-136 | ACC | Lưới giờ rảnh: `slots` map `dayOfWeek-hour` (mẫu 7 ô đã lưu); caption "slot cuối tuần / 12–13 h / ≥ 17 h / lẻ 30' đã có trong DB không hiển thị" | Quy tắc map giữ nguyên |
| OA-137 | ACC | Section H2 "Đăng ký giờ sẵn sàng làm việc (<tên>)", hint "Nhấn hoặc kéo chuột qua các ô…", `.grid` T2…T6 × 8:00…11:00, 13:00…16:00; ô = `<button class="cell" aria-pressed aria-label="T2 lúc 8:00">✓</button>` bấm để đảo; `? Q9` phạm vi lưới | Kéo (pointer paint) không mô phỏng — chỉ bấm từng ô |
| OA-138 | ACC | Header lưới › nút "Đặt lại" (`title="Xóa toàn bộ (Esc)"`) chỉ hiện khi ≥ 1 ô (`sc-if avAny`) + `mk broken "Esc không có handler"` | OA-H04 |
| OA-139 | ACC | Header lưới › `chip info` "Tổng: N giờ" (= số ô) | |
| OA-140 | ACC | Chân lưới: "● Có thay đổi chưa lưu" (vàng) / "Đã đồng bộ máy chủ" (xanh) theo `dirty`; nút `.pri` "Lưu giờ rảnh" (disabled khi không đổi) + `mk broken ĐANG HỎNG`; `.err` "PUT … xóa hết rồi tạo lại → mất slot cuối tuần/ngoài lưới; không chặn rời tab; mỗi ô 1 dòng 60'; audit SCHEDULE_AVAILABILITY_UPDATE (Q9)"; bấm Lưu → toast "Đã lưu giờ sẵn sàng làm việc vào hệ thống" | "Đang lưu..." không mô phỏng |
| OA-141 | ACC | Section xung đột › caption "GET /admin/schedule/shifts?from&to&userId (tuần = now − getDay() + 1, giờ trình duyệt; Chủ nhật nhảy sang tuần sau; chỉ cặp xung đột đầu; không tải lại sau xử lý `? Q30`)" | CẦN LÀM RÕ Q30 |
| OA-142 | ACC | Seg "Giả lập dữ liệu ca (bản mẫu)" › "Chưa có ca": "Chưa có ca nào trong khoảng thời gian này" + "Không tìm thấy ca làm việc nào trong tuần của nhân sự được chọn." + caption "Không có dữ liệu mẫu khi DB không có ca"; "Không xung đột": "Lịch làm việc đồng bộ, không có xung đột" + "Tất cả 4 ca … tách biệt rõ ràng." | |
| OA-143 | ACC | Section H2 "Xử lý xung đột ca làm việc (Shift Conflict Resolver)"; badge `chip` "Trùng ca" (đỏ) / "Đã giải quyết" (xanh) / "Không xung đột" / "Chưa có ca"; helper text nguyên văn; `.tl` timeline tick 06:00…16:00, khối `.fixed` "Ca sáng (mẫu) · 08:00–12:00", khối `.moving` "Khảo sát tuyến (mẫu) · 10:00–14:00", vùng `.ovlp` đỏ; dòng "Gợi ý giờ mới = kết thúc ca cố định, cùng thời lượng → 12:00–16:00" | |
| OA-144 | ACC | Nút `.pri` "Dời ca sang 12:00 →" → ConfirmModal chung `div.ovl` "Xác nhận tự động dời ca làm việc" (ghi 409/422, GMT+7, qua nửa đêm, không giờ rảnh → cho phép + cảnh báo) → "Dời ca" → khối moving dời sang 12:00–16:00, badge "Đã giải quyết", toast (hoặc toast "Cảnh báo" khi giả lập chưa đăng ký giờ rảnh); caption "PUT /admin/schedule/shifts/:id/reschedule · audit SHIFT_RESCHEDULE" | |
| OA-145 | ACC | Sau thành công › nút "Hoàn tác lịch cũ" (không xác nhận) + caption "PUT …/reschedule giờ gốc, lý do "Điều phối viên hoàn tác về lịch ban đầu" · giờ gốc chỉ trong state, mất khi tải lại · có thể 409/422" → trả khối về 10:00–14:00 + toast "Hoàn tác" | |
| OA-146 | ACC | Checkbox giả lập "nhân viên chưa đăng ký giờ rảnh" → banner vàng `role="status"` "Nhân viên chưa đăng ký giờ rảnh, hệ thống không kiểm tra được" | |
| OA-147 | ACC | Section xung đột › caption "Không có endpoint tạo/sửa/hủy WorkShift — ca lấy từ đâu `? Q8`" | CẦN LÀM RÕ Q8 — không vẽ UI lập ca |

## 4.K UI primitives dùng trên hai trang (OA-148 … OA-155)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-148 | ACC | `LucianPasswordStrength` trong drawer tạo ("Chưa nhập", 0/4) và drawer cấp lại mật khẩu ("Khá", 3/4): input `autocomplete="new-password"`, nút "Hiện mật khẩu"/"Ẩn mật khẩu" (`aria-pressed`, state `pwShown` dùng chung), `.meter` 4 vạch, `ul.rules` 4 quy tắc, `? Q5` | Độ mạnh tĩnh theo giá trị mẫu, không tính theo gõ |
| OA-149 | ACC | 3 `select.inp` trên toolbar; caption "3 bộ lọc là listbox WAI-ARIA (mũi tên/Home/End/Enter/Esc)" | Dùng `<select>` gốc thay custom listbox |
| OA-150 | ACC | `button.pill` (OA-087) → toast "Đã chép: …" | Icon check 2 s không mô phỏng |
| OA-151 | SYS (AuditLog) | `LucianCodeCopyWidget`/`LucianCodeCopyBox` — không dùng ở 04; mảng 05 vẽ `SYS-AUD › drawer chi tiết` | ghi nhận |
| OA-152 | ACC | `.tabs role="tablist"` 4 tab (`aria-selected`) | Phím mũi tên/Home/End là runtime |
| OA-153 | ACC | `LucianAuditConfirmModal` — xem OA-117 | |
| OA-154 | — | hạ tầng — không vẽ (`useSurfaceMotion` hoạt ảnh vào trang, reduced-motion) | SH-GFX mảng 01 |
| OA-155 | ORG, ACC | `div.toast role="status"` chung (ORG dùng cùng kiểu; ACC thêm tiêu đề + biến thể `.dng`) | `ToastProvider`/`LucianStackingToast` |

## 4.L Khả năng backend trong phạm vi (OA-156 … OA-181)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-156 | ACC (+ EMP) | Drawer "Phòng ban & đội nhóm" = một phần `PUT …/profile`; banner vai trò ADMIN ghi "Sửa hồ sơ qua PUT profile được dù editor ẩn (Q3)"; phần hồ sơ còn lại (tên, SĐT, email, chức vụ, mã NV, vai trò) thuộc `EMP` (mảng 02) | không audit sửa hồ sơ — ghi ở caption drawer |
| OA-157 | EMP | Đổi vai trò — `EMP › hồ sơ nhân sự › vai trò`; ACC chỉ có gợi ý "Chỉ SUPER_ADMIN được cấp hoặc đổi vai trò." trong drawer tạo và caption "Sửa vai trò / hồ sơ nằm ở Hồ sơ nhân viên" | ẨN THEO QUYỀN SA — mảng 02 vẽ |
| OA-158 | EMP (đề xuất) | ACC › drawer tạo › card "Chế độ chấm công `ĐỀ XUẤT` `SA / IT · attendance.exempt.manage`" (seg NORMAL/EXEMPT + ô ghi chú) thể hiện phần tạo (OA-H02); sửa sau khi tạo thuộc `EMP` | CHƯA CÓ UI — đề xuất tại drawer tạo; phần sửa để mảng 02 |
| OA-159 | ACC | Cột "GPS Ngoài ca" (OA-092) là control duy nhất; đường `PUT …/profile` không thêm UI | GỘP |
| OA-160 | EMP | Tải ảnh đại diện — mảng 02; ACC ô tài khoản dùng chữ cái, caption Q26 không đặt ở ACC | ghi nhận |
| OA-161 | EMP | `GET /admin/roles` nuôi bộ chọn vai trò ở `EMP`; ACC drawer tạo dùng 3 option cố định (USER/MANAGER/ADMIN) | ẨN THEO QUYỀN SA |
| OA-162 | DB (DB-DRW) | Ngày nghỉ miễn chấm công — mảng 02 | ghi cho đủ |
| OA-163 | SYS (Sessions) | Force-logout — mảng 05; ACC banner vai trò IT + developer ghi "thu hồi phiên thật sự nằm ở /sessions"; drawer cấp lại mật khẩu ghi "không thu hồi phiên" | ẨN THEO QUYỀN IT |
| OA-164 | ORG | Thẻ Tổ chức gốc + drawer "Đổi Tên Tổ Chức" (caption "PUT /admin/organization · không audit") | |
| OA-165 | ORG | Cây phòng ban + drawer phòng ban + ConfirmModal (caption POST/PUT/DELETE, 409 thứ tự, không audit) | `GET /:id` → OA-H07 |
| OA-166 | ORG | Thẻ đội + drawer đội ngũ (caption "POST (cần phòng hợp lệ) · PUT chỉ tên · DELETE 409") | |
| OA-167 | ORG | Tab Người phụ trách + drawer phân công (caption 403 tự gán/thu hồi; "scope chỉ có tác dụng với MANAGER `? Q12`") | |
| OA-168 | ORG | Section "Geofence toàn tổ chức (N) `ĐỀ XUẤT` `? Q19`" dưới cây: danh sách geofence (tên, mô tả polygon/bán kính, chip "Đang bật"/"Đã tắt", nút "Sửa" / "Bật"/"Tắt" / "Xóa"), link "Tạo trên bản đồ" → `Dashboard.dc.html`; drawer "Geofence: <tên> `ĐỀ XUẤT`": bản đồ placeholder `.map` (lưới + đường SVG) với `<polygon>` + tâm, ô Tên * / Mô tả / Bán kính (m) / Tâm lat / Tâm lng / Polygon (GeoJSON) / checkbox "Đang bật (isActive)", caption "PUT/DELETE · system.manage · audit GEOFENCE_UPDATE/DELETE · BE không validate tọa độ · không gán phòng/đội/người"; "Xóa geofence" → ConfirmModal; "Lưu geofence" → toast; bật/tắt trong danh sách → toast; menu "Thêm" › "Hiện/Ẩn mục Geofence" | CHƯA CÓ UI → ĐỀ XUẤT; tạo (POST) vẫn ở `DB-MAP` |
| OA-169 | SH (ShellDialogs › Cài đặt) | `SH-SET` — mảng 01; ORG/ACC chỉ có mục "Cài đặt hệ thống `?`" trong menu tài khoản (copy Shell) | CẦN LÀM RÕ Q18 — không vẽ ở 04 |
| OA-170 | SYS (SystemHealth) / SH-SET | mảng 05/01 | ẨN THEO QUYỀN cờ developer |
| OA-171 | — | ngoài web-admin — không vẽ (route terms chưa mount) | ĐANG HỎNG ghi nhận; Q16 |
| OA-172 | ACC | Tab Lưu trữ › banner vàng "Endpoint `DELETE /admin/data/retention?days=N` vẫn sống: users.manage (không giới hạn SUPER_ADMIN), 90..3650 ngày, xóa toàn bộ Location cũ, không audit. Giữ / gỡ / siết? `? Q6`" | CẦN LÀM RÕ Q6; UI khóa |
| OA-173, OA-174, OA-175 | — | hạ tầng — không vẽ (`loadAuthContext`, `requirePermission`, `resolveScope`); ACC banner vai trò ghi "ADMIN thấy cả SA/IT" (phản hồi không lọc theo vai trò) và ACCOUNTANT bị deny | logic không đổi |
| OA-176 | ACC | Quy tắc `canManageAccountRole` thể hiện qua nhãn `mk role "BE 403"` trên dòng (IT ↔ SA/ACC/IT; ADMIN ↔ IT/SA) và banner đỏ "Máy chủ sẽ từ chối: …" trong drawer cấp lại mật khẩu / AuditConfirmModal (`blockFor` trong `renderVals`) | logic không đổi, chỉ mô phỏng thông điệp |
| OA-177 | ACC | Quy tắc người tạo: với ADMIN chỉ dòng "Lê Văn C (mẫu)" (createdBy = ADMIN) không có nhãn; dòng `createdById = null` (Hoàng E, it_admin, vongoccuong) hiện "403 Tài khoản cũ cần được gán người quản lý…" | logic không đổi |
| OA-178 | ACC | Tự bảo vệ: dòng của chính mình → "BE 400" ("Cannot disable/delete your own account"); drawer cấp lại mật khẩu dòng mình → caption `? Q27`; caption bảng "Không có chốt SUPER_ADMIN cuối cùng `? Q4`"; ORG drawer phân công ghi 403 tự gán, ConfirmModal thu hồi ghi 403 tự thu hồi | khoảng trống Q4/Q27 |
| OA-179 | ACC | Drawer tạo › caption dưới "Vai trò": "SA/IT/ACCOUNTANT không cấp được ở đâu `? Q2`"; không vẽ màn "Vai trò & Phân quyền" | CẦN LÀM RÕ Q2 — không thêm màn |
| OA-180, OA-181 | — | hạ tầng — không vẽ (script `sync-org-permissions.js`, seed `schedule.manage`); ACC tab Lịch ca ghi "cấp SA, ADM" | |

## 4.M Khóa quyền và phạm vi gate (OA-182 … OA-195)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-182 | ACC | `users.manage` nêu ở trạng thái "Không có quyền (403)", tab Lưu trữ (`mk role THEO QUYỀN · users.manage`), ma trận dòng "Quản lý Tài khoản & Nhân sự" | logic không đổi |
| OA-183 | ORG, ACC | `system.manage` nêu ở ORG trạng thái 403, banner ADMIN/ACCOUNTANT, section Geofence; ACC ma trận dòng "Cơ cấu Phòng ban & Đội nhóm" + trạng thái Lỗi (dept/team nuốt lỗi) | logic không đổi; Q1 |
| OA-184 … OA-189, OA-191 … OA-193 | — | hạ tầng — không vẽ (`users.view`, `reports.view`, `tracking.history`, `tracking.view`, `tracking.live`/`checkin.view`/`attendance.view` khóa chết, `checkin.create`, `attendance.exempt.manage`, `leave.*`, `report.*`); ACC ma trận quyền liệt kê các khóa dùng làm guard của dòng tương ứng; `attendance.exempt.manage` xuất hiện ở card "Chế độ chấm công" (OA-158) | logic không đổi, khu vực khác |
| OA-190 | ACC | `schedule.manage` nêu ở tab Lịch ca (caption card đầu) và ma trận dòng "Lịch ca & Giờ rảnh" | |
| OA-194, OA-195 | ACC | Caption chip "? không phải nguồn sự thật" + dòng ma trận ghi kiểm inline (SA only tạo tài khoản / list role / đổi role / cờ GPS); banner vai trò nêu "duy nhất SUPER_ADMIN: tạo tài khoản, đổi vai trò, GPS" | ma trận tĩnh không mô tả — Q10 |

## 4.N Sự kiện audit / push / socket (OA-196 … OA-209)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-196 | ACC | Drawer tạo › `.err` "audit USER_CREATE" | hiển thị ở `SYS-AUD` (mảng 05) |
| OA-197 | ACC | AuditConfirmModal xóa → toast "… audit USER_DELETE" | |
| OA-198 | ACC | AuditConfirmModal vô hiệu → toast "… audit USER_LOCK · reason bị BE bỏ qua"; kích hoạt → toast (USER_UNLOCK ngầm) | Q22 |
| OA-199 | ACC | Drawer cấp lại mật khẩu › `.err` "audit USER_PASSWORD_RESET (chỉ IT thấy trong Nhật ký `? Q17`)" | |
| OA-200, OA-201 | EMP | `USER_ROLE_CHANGE`, `USER_ATTENDANCE_MODE_CHANGE` ghi từ `PUT …/profile` — mảng 02/05 | ghi nhận |
| OA-202 | ACC | Nút GPS → toast "audit USER_TRACKING_WITHOUT_SHIFT_CHANGE" | |
| OA-203 | ORG | Section/drawer Geofence › caption "audit GEOFENCE_UPDATE / GEOFENCE_DELETE"; toast bật/tắt/lưu/xóa nêu tên sự kiện | |
| OA-204 | ACC | Tab Lịch ca › `.err` "audit SCHEDULE_AVAILABILITY_UPDATE" và caption "audit SHIFT_RESCHEDULE"; toast tương ứng | |
| OA-205 | SYS | `USER_FORCE_LOGOUT` / `MOBILE_TERMS_ACCEPTED` — mảng 05; ngoài 04 | |
| OA-206 | ORG, ACC | Khoảng trống audit ghi tại chỗ: ORG caption "không audit" ở thẻ Tổ chức gốc, drawer phòng/đội, ConfirmModal, drawer phân công, drawer Đổi Tên; ACC drawer "Phòng ban & đội nhóm" ("không audit"), tab Lưu trữ ("không audit") | Q17 |
| OA-207 | SYS (AuditLog) | Ma trận hiển thị audit theo vai trò — mảng 05; ACC ma trận dòng "Nhật ký kiểm toán" tóm tắt 3 tầng | |
| OA-208 | ACC | Drawer "Phòng ban & đội nhóm" › banner "push "Thay đổi phòng ban"" + toast sau lưu | push "Thay đổi chức vụ" thuộc EMP |
| OA-209 | ORG, ACC | ORG: drawer phân công + ConfirmModal thu hồi ghi "ngắt socket"; ACC: AuditConfirmModal vô hiệu/xóa toast "ngắt socket", kích hoạt "không ngắt socket", drawer phòng/đội "socket của nhân viên bị ngắt" | `settings:updated` thuộc SH-SET |

## §10 Ẩn / có điều kiện / legacy (OA-H01 … OA-H16)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-H01 | ACC | Caption dưới bảng "ConfirmModal (requireMatch) mount nhưng không bao giờ mở `ĐANG HỎNG`" (= OA-116); ORG dùng ConfirmModal chung cho mọi xóa/thu hồi (OA-070) | |
| OA-H02 | ACC | Drawer tạo › card "Chế độ chấm công `ĐỀ XUẤT`" (NORMAL/EXEMPT + ghi chú, nhãn SA / IT · attendance.exempt.manage, caption "form hôm nay không gửi (OA-H02)") + card "SĐT · Email · Chức vụ `? Q24`" | CHƯA CÓ UI → ĐỀ XUẤT |
| OA-H03 | ACC | Tab Lưu trữ dữ liệu (OA-114/115) + banner Q6 | ẨN THEO QUYỀN |
| OA-H04 | ACC | Nút "Đặt lại" `title="Xóa toàn bộ (Esc)"` + `mk broken "Esc không có handler"`; `.err` dưới lưới "Prop readOnly chưa ai dùng — có thể dùng cho vai trò chỉ xem" | ĐANG HỎNG |
| OA-H05 | ACC | AuditConfirmModal › caption "đếm ngược / checkbox / lý do không reset giữa hai lần mở `? Q31`" | CẦN LÀM RÕ |
| OA-H06 | ORG | Ô "Cập nhật" (OA-023) và cột "Ngày thiết lập" (OA-060) cùng `ĐANG HỎNG` + "(Q11)" | CẦN LÀM RÕ Q11 |
| OA-H07 | ORG | Caption OA-059 "UUID … có thể chuyển vào drawer chi tiết nếu cần gọn"; drawer chi tiết phòng/đội riêng **không vẽ** (không bắt buộc) — drawer sửa đã có ID/tên | CHƯA CÓ UI, không bắt buộc — ghi nhận |
| OA-H08 | — | hạ tầng — không vẽ (`Sidebar.tsx`, `adminGuide.ts` legacy) | |
| OA-H09 | — | ngoài web-admin — không vẽ (`terms.ts` chưa mount) | Q16 |
| OA-H10 | ORG | Header mọi drawer `? Esc/bấm nền (Q15)`; caption ô tìm "không tác dụng trên sơ đồ 3D `?`"; seg "Đồ họa: tắt" + nút "Xem dạng Cấu trúc thay thế" | CẦN LÀM RÕ Q14/Q15 |
| OA-H11 | ORG | Nút gốc 3D nhãn `rootLabel` = tên tổ chức mẫu; coverage ghi: khi thiếu tên FE dùng "FieldPulse Inc." (không vẽ chuỗi mặc định để tránh nhầm số liệu thật) | ghi nhận |
| OA-H12 | ACC | Caption dưới banner vai trò: "Control chỉ-SUPER_ADMIN … hiện sau lần vẽ đầu … → bản mới có trạng thái đang tải vai trò (skeleton nút)" | skeleton nút không vẽ riêng (dùng trạng thái Đang tải chung) |
| OA-H13 | ACC | Caption bộ lọc vai trò + `mk broken ĐANG HỎNG`; dữ liệu mẫu có dòng EMPLOYEE "Hoàng E (mẫu)" hiển thị "USER" nhưng rớt khỏi bộ lọc "Người dùng" | ĐANG HỎNG giữ ý định (Q25) |
| OA-H14 | — | hạ tầng — không vẽ (`createAccount` truy vấn role EMPLOYEE, rủi ro 500 khi seed thiếu) | |
| OA-H15 | — | hạ tầng — không vẽ (không feature flag; `fieldpulse_gfx_setting` → seg "Đồ họa" giả lập ở ORG) | |
| OA-H16 | — | hạ tầng — không vẽ (không phím tắt mới; Ctrl/Cmd+K giữ ở header; hover 3D ở OA-047) | |

## §12 Câu CLARIFY chưa gắn dòng tính năng (OA-Qxx)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| OA-Q01 | ORG | Role switcher ADMIN/ACCOUNTANT → banner vàng `role="status"` "quyền system.manage không được seed/migration nào cấp → GET/POST ở trang này trả 403 … `? Q1`"; trạng thái 403 nêu "nav vẫn hứa vào được, Q1" | Q1 |
| OA-Q03 | ACC | Banner vai trò ADMIN ("Khóa / xóa / đặt lại mật khẩu chỉ với tài khoản do mình tạo … nút vẫn hiện, BE trả 403 … Sửa hồ sơ qua PUT profile được dù editor ẩn (Q3)"); nhãn `BE 403` theo dòng; trạng thái 403 đoạn ADMIN `? Q3`; drawer phòng/đội caption `? Q3` | Q3 — giữ nguyên hành vi + ghi chú (RBAC-CROSS-CHECK §3) |
| OA-Q04 | ACC | Caption dưới bảng "Không có chốt "SUPER_ADMIN cuối cùng" `? Q4`"; banner SUPER_ADMIN "thao tác được mọi dòng kể cả SUPER_ADMIN khác và IT" | Q4 |
| OA-Q05 | ACC | Drawer cấp lại mật khẩu: `? Q5` cạnh thang độ mạnh + `.err` "không thu hồi phiên"; drawer tạo `? Q5`; toast kích hoạt "token cũ hợp lệ lại" | Q5 |
| OA-Q07 | ACC | Tab Lịch ca › select "Nhân viên `ĐỀ XUẤT` `ĐANG HỎNG`" + caption `? Q7` | Q7 |
| OA-Q09 | ACC | Lưới giờ rảnh: caption phạm vi lưới `? Q9`; `.err` dưới nút Lưu "(Q9)" | Q9 |
| OA-Q17 | ACC | Drawer cấp lại mật khẩu `.err` "(chỉ IT thấy trong Nhật ký `? Q17`)"; khoảng trống audit ghi "không audit" ở ORG/ACC (OA-206) | Q17 |
| OA-Q19 | ORG | Section Geofence `? Q19` + caption "không gán phòng/đội/người"; lưới nhân sự caption "Không có hành động theo người … chuyển người qua Tài khoản › Đổi phòng/đội `?`" | Q19 |
| OA-Q20 | ACC | Caption dưới bảng "(icon user-plus + thẻ <a> tải trang `? Q20`)"; link giữ icon user-plus và `<a href>` | Q20 |
| OA-Q21 | ACC | Drawer tạo › caption "Username *" `? Q21` | Q21 |
| OA-Q22 | ACC | AuditConfirmModal › nhãn textarea `? Q22 — BE bỏ qua reason`; toast vô hiệu ghi "reason bị BE bỏ qua" | Q22 |
| OA-Q23 | ACC | AuditConfirmModal vô hiệu › `mk ask "? Q23 — thực tế: request kế 403 + ngắt socket, không set sessionsRevokedAt"` | Q23 |
| OA-Q26 | EMP | Avatar multer trước requirePermission — thuộc `EMP` (mảng 02); không vẽ ở ACC | Q26 |
| OA-Q27 | ACC | Drawer cấp lại mật khẩu › caption khi chọn dòng mình "endpoint admin không chặn self reset … `? Q27`" (dòng vongoccuong với role SUPER_ADMIN; it_admin với IT) | Q27 |
| OA-Q28 | ACC | Ô phòng/đội dòng legacy `? legacy`; drawer phòng/đội caption "`department:null` — xóa nhãn legacy `? Q28`" | Q28 |
| OA-Q29 | ORG | Drawer "Chỉnh Sửa Đội Ngũ" › "Phòng Ban Trực Thuộc *" readonly + caption "không chuyển đội sang phòng khác ở UI lẫn API `? Q29`" | Q29 |

Tổng: 209 + 16 + 16 = 241 ID, mỗi ID có một hàng (các hàng gộp hạ tầng liệt kê rõ ID).

## Quyết định thiết kế / giả định

1. **Một mục tiêu chính mỗi màn.** ORG: cây phòng ban/đội (tab Cấu trúc) là mục tiêu; thẻ Tổ chức gốc + 4 ô số liệu nằm trên như dải tóm tắt; mọi form (org / phòng / đội / phân công / geofence / hướng dẫn) là `aside.panel` phải; xóa/thu hồi là ConfirmModal chung. ACC: bảng tài khoản là mục tiêu; tạo / cấp lại mật khẩu / đổi phòng-đội là drawer; vô hiệu/xóa giữ `LucianAuditConfirmModal` (dialog giữa màn, vì có đếm ngược + checkbox).
2. **Đồ thị 3D là hàng tùy chọn** (seg "Sơ đồ 3D (tùy chọn)" + mục trong menu "Thêm"), mặc định dạng cây. Vẽ 2D giả 3D bằng gradient + SVG đường nối + nút tròn có hover ×1,25; quả cầu là `<button>` thật để giữ OA-048/049. Seg "Đồ họa: bật/tắt" giả lập tier `off` và đề xuất nút "Xem dạng Cấu trúc thay thế" (Q14).
3. **Geofence** đặt ở ORG dưới cây như section `ĐỀ XUẤT` (OA-168/Q19): danh sách + drawer sửa/xóa/bật-tắt với bản đồ placeholder SVG polygon; tạo mới vẫn trỏ về bản đồ Bảng điều khiển (`DB-MAP`), đúng ghi chú của ma trận.
4. **Role switcher** trên cả hai artboard. ORG: FE không gate theo vai trò nên switcher chỉ đổi rail + banner cảnh báo 403 cho ADMIN/ACCOUNTANT (Q1) và câu giải thích cho IT. ACC: switcher ẩn/hiện "Thêm Nhân Viên", cột "GPS Ngoài ca", "Đổi phòng/đội" (3 dòng ẨN THEO QUYỀN) và tính nhãn `BE 403/400` theo đúng `canManageAccountRole` + quy tắc người tạo + tự bảo vệ (OA-176…178); chọn ACCOUNTANT tự chuyển seg trạng thái sang "Không có quyền" vì GET 403.
5. **Quyết định của RBAC-CROSS-CHECK §3** được tuân thủ: nút mà BE sẽ 403 (ADMIN trên tài khoản không do mình tạo) **vẫn hiện**, chỉ thêm nhãn và thông báo lỗi dễ hiểu (banner đỏ trong drawer/dialog + toast đỏ khi xác nhận). `DELETE /admin/data/retention` giữ UI khóa (nút/form disabled) + banner Q6.
6. **Tab mới "Lưu trữ dữ liệu"** ở ACC thay cho thẻ retention nằm lẫn trong tab Tài khoản (nguyên tắc 4: ít hơn trên màn chính, vẫn tới được qua tab và menu "Thêm").
7. **Lịch ca & Giờ rảnh**: thêm bộ chọn nhân viên `ĐỀ XUẤT` (đồng thời `ĐANG HỎNG` cho `accounts[0]`), giữ lưới T2–T6/8–11/13–16 y nguyên, "Lưu giờ rảnh" gắn `ĐANG HỎNG` (thay thế toàn bộ slot). Bộ xử lý xung đột có seg giả lập 3 trạng thái dữ liệu + checkbox giả lập "chưa đăng ký giờ rảnh" để hiện đủ OA-142/143/146.
8. **Ma trận quyền** giữ nguyên nội dung tĩnh (11 dòng, 5 cột) + chip "? không phải nguồn sự thật"; thêm cột "Accountant `?`" với mọi ô "—" để lộ thiếu sót Q10 thay vì tự điền; mỗi dòng lệch BE có dòng `.err` ghi lệch.
9. **Phân trang** trong bảng tài khoản chỉ là đề xuất (`ĐỀ XUẤT`, nút disabled "1 / 1") vì hôm nay không có; ghi rõ "thứ tự createdAt desc · không sort / chọn dòng / bulk / xuất nhập".
10. Màu badge phạm vi (xanh/tím gốc) đổi sang `chip info` / `chip warn` của hệ Calm Enterprise; badge vai trò khiên tím giữ sắc tím nhạt riêng (`.shield`) để tách khỏi chip trạng thái.
11. Dữ liệu mẫu: tổ chức "Công ty Mẫu (mẫu)", 3 phòng / 4 đội / 3 phân công / 2 geofence / 8 tài khoản (đủ vai trò SUPER_ADMIN, ADMIN, MANAGER, USER, EMPLOYEE legacy, IT, ACCOUNTANT, một dòng vô hiệu, một dòng legacy không departmentId, ba dòng `createdById = null`).

## Những gì không thể hiện được và lý do

- **Hành vi runtime không có trong artboard tĩnh**: Esc/focus trả về nút mở (OA-017, OA-072), đếm ngược 3 giây thật (OA-117 — thay bằng khóa theo checkbox), tự tắt toast 6 s (OA-071), kéo chuột vẽ nhiều ô (OA-137 — chỉ bấm từng ô), phím mũi tên trên tablist/listbox (OA-149, OA-152), icon check 2 s sau sao chép (OA-150), Clipboard API thật (OA-087), "Đang lưu…/Đang xử lý…/Đang phân công…/Đang dọn dẹp…" (trạng thái nút khi gửi — chỉ ghi chú), orbit/thu phóng 3D (OA-046 — ghi `? Q14`).
- **Ảnh và tệp**: 10 PNG hướng dẫn (OA-014/015) là placeholder `.gimg`; link "Tải hướng dẫn (.html)" (OA-016) trỏ `#` vì file tĩnh nằm ngoài canvas; ảnh đại diện `avatarUrl` (OA-086) thay bằng chữ cái.
- **Thành phần của mảng khác**: sheet "Thêm" mobile (OA-003), bảng lệnh (OA-004/005), `/help` (OA-007/009), Cài đặt (OA-169/170), hồ sơ nhân viên `EMP` (OA-156/157/160/161/Q26), Nhật ký/Phiên (OA-151/163/205/207), ngày nghỉ miễn chấm công `DB-DRW` (OA-162). Hai artboard chỉ có đường vào (link/rail/caption).
- **Drawer chi tiết phòng/đội** nuôi bởi `GET /:id` (OA-H07) không vẽ vì ma trận ghi "không bắt buộc"; drawer sửa đã hiển thị tên/ID.
- **Màn "Vai trò & Phân quyền"** (OA-179, Q2) không vẽ — chưa có quyết định thêm quản lý vai trò; chỉ ghi `? Q2`.
- **Nguồn dữ liệu ca** (OA-147, Q8) không có UI lập ca; bộ xử lý xung đột dùng 2 ca mẫu cố định.
- **Mobile**: mảng 04 không có artboard mobile trong danh sách đăng ký (§5); mọi drawer/dialog được mô tả cho desktop.

## Kết quả `check` (§6.3)

`node .claude/skills/claude-design/scripts/artifact.mjs check designs/fieldpulse-accounting-screens` → 0 issue nêu tên `Organization.dc.html` hoặc `Accounts.dc.html`. Các issue còn lại thuộc `canvas.json` "does not exist" cho artboard của mảng khác chưa viết (Dashboard, Employee, Gallery, Timesheets, Leaves, Reports, AuditLog, Help, Dev, SystemHealth, Sessions…) — bỏ qua theo §6.3.

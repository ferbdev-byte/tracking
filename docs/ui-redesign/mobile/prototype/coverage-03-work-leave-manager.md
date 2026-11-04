# Coverage mobile 03 — Công việc, nghỉ phép, báo cáo ngày, Đội (MANAGER/ADMIN/SUPER_ADMIN/IT)

Nguồn: `docs/ui-redesign/mobile/parity/03-work-leave-manager.md` (97 dòng, MW-001…MW-097). Artboard (canvas `designs/fieldpulse-accounting-screens/project/`): `MobileTasks`, `MobileTaskDetail`, `MobileLeave`, `MobileReport`, `MobileTeam` (đều `.dc.html`, 390×844, fluid). `check`: 0 issue nêu tên 5 file này.

Mọi artboard có: seg vai trò (Nhân viên · MANAGER · ADMIN · SUPER_ADMIN · IT), seg trạng thái (Bình thường · Đang tải · Trống · Lỗi · Không có quyền · Offline / chờ đồng bộ), thanh tab dưới theo `MOBILE-TARGET-IA.md` §1/§5 (Nhân viên: Hôm nay · Ca làm · Công việc · Lương · Tôi; vai trò khác: Đội · Hôm nay · Ca làm · Công việc · Tôi). Nghỉ phép và Báo cáo ngày nằm dưới "Tôi" (tab Tôi sáng, nút Quay lại về `MobileProfile`).

| ID | Artboard | Vị trí / điều khiển | Ghi chú |
|---|---|---|---|
| MW-001 | MobileTasks, MobileTaskDetail | Thanh tab › "Công việc" (sáng) | Mọi vai trò; vị trí 3 (nhân viên) / 4 (vai trò khác) |
| MW-002 | MobileTeam (+ thanh tab mọi artboard) | Thanh tab › "Đội" đứng đầu khi vai trò ≠ Nhân viên; seg vai trò "Nhân viên" → không có tab Đội, màn báo "Tab Đội không có cho Nhân viên" | ẨN THEO QUYỀN; theo §5.1 nay gồm cả SUPER_ADMIN, IT (đổi tên "Giám sát" → "Đội") |
| MW-003 | MobileHome (artboard mảng 02) | Lối tắt "Xin phép" | Không thuộc 5 artboard của mảng này; đích là `MobileLeave` |
| MW-004 | MobileHome (artboard mảng 02) | Lối tắt "Báo cáo" | Như trên; đích là `MobileReport` |
| MW-005 | MobileHome (mảng 02); MobileTeam | Lối tắt "Nhân sự" (vai trò khác Nhân viên) → nay là `MobileTeam › Danh bạ` | ẨN THEO QUYỀN; với vai trò có tab Đội, danh bạ vào thẳng từ tab |
| MW-006 | MobileTeam | Khối "Lối tắt": "Duyệt nghỉ phép (n chờ duyệt)", "Nghỉ phép của tôi", "Báo cáo ngày"; seg "Giám sát · Danh bạ" | Đã chốt §5.1: mọi màn backend cho phép có đường vào; Nghỉ phép/Báo cáo còn ở "Tôi" |
| MW-007 | MobileTasks | Danh sách "Danh sách nhiệm vụ"; dòng "Tải lại mỗi khi mở tab" | — |
| MW-008 | MobileTasks | Trạng thái Offline: dải "Không có mạng · đang xem danh sách lưu trên máy lúc …"; trạng thái Lỗi ghi rõ "Khi đã có bản lưu: hiện danh sách lưu kèm dải báo" | Giữ hành vi dùng cache; nay nói rõ là dữ liệu cũ |
| MW-009 | MobileTasks | Header › nút icon làm mới, aria "Làm mới danh sách nhiệm vụ" | Icon đổi thành mũi tên làm mới (hôm nay là ClipboardList) |
| MW-010 | MobileTasks | Dòng trạng thái "kéo xuống để làm mới"; nút "Làm mới" ở trạng thái Trống | — |
| MW-011 | MobileTasks | Thẻ nhiệm vụ: tên, chip trạng thái, mô tả 2 dòng, thanh tiến độ (xanh khi Hoàn thành), "x/y điểm hẹn", "Tạo dd/mm/yyyy" | Nhãn thống nhất "Đang thực hiện" ở cả danh sách và chi tiết (hôm nay danh sách ghi "Đang xử lý") |
| MW-012 | MobileTasks | Thẻ là `<a href="MobileTaskDetail.dc.html">`, aria "Nhiệm vụ: {tên}, …" | — |
| MW-013 | MobileTasks | Trạng thái Trống: "Chưa có nhiệm vụ" + câu gốc + nút Làm mới | Lỗi/403 không còn hiện thành rỗng (xem Lỗi, Không có quyền) |
| MW-014 | MobileTaskDetail | Header: nút Quay lại (→ MobileTasks), "Chi tiết công việc", phụ đề = tên nhiệm vụ | — |
| MW-015 | MobileTaskDetail | Thẻ thông tin: chip trạng thái, tên, mô tả, tiến độ, ngày tạo | — |
| MW-016 | MobileTaskDetail | Nút chính "Bắt đầu làm" (aria "Bắt đầu làm nhiệm vụ") khi Chờ xử lý | Seg "Trạng thái nhiệm vụ (bản mẫu)" để xem từng bước; ghi chú "Chỉ người được giao mới cập nhật được" |
| MW-017 | MobileTaskDetail | Nút chính "Hoàn thành việc" (aria "Hoàn thành nhiệm vụ") khi Đang thực hiện; Hoàn thành → thẻ "Không có thao tác lùi trạng thái" | Không thêm xác nhận/lùi (không có quyết định) |
| MW-018 | MobileTaskDetail | Thẻ "Các điểm cần đến (5)": danh sách có thứ tự, số/✓, tên, tọa độ 5 số lẻ | Trạng thái Trống thêm câu "Nhiệm vụ này không có điểm cần đến" (hôm nay không có) |
| MW-019 | MobileTaskDetail | Nút "Đánh dấu đã đến" (aria "Đánh dấu đã đến điểm {tên}") trên mỗi điểm chưa đến → chip "Đã đến" | Offline thêm chip "Chờ đồng bộ" |
| MW-020 | MobileTaskDetail | Trạng thái Lỗi: thẻ "Không thể cập nhật trạng thái" (và câu "Không thể cập nhật điểm đến") + "Thử lại" | Thay Alert bằng thẻ trong màn |
| MW-021 | — | hạ tầng — không vẽ | xem hàng hạ tầng |
| MW-022…MW-027 | — | hạ tầng — không vẽ | xem hàng hạ tầng; hệ quả hiển thị: chip "Chờ đồng bộ", dải "n cập nhật công việc chờ đồng bộ" (MobileTasks, MobileTaskDetail) |
| MW-028 | MobileTasks | Thẻ cuối: "Trang Hôm nay có tính các cập nhật công việc vào số mục chờ đồng bộ không?" `?` | CẦN LÀM RÕ; vị trí chính ở MobileHome (mảng 02) |
| MW-029 | MobileLeave | Header › nút Quay lại (→ MobileProfile) | — |
| MW-030 | MobileLeave | Header › nút "+" (aria "Tạo đơn xin nghỉ mới" / "Đóng form tạo đơn") | `leave.create` |
| MW-031 | MobileLeave | Sheet "Tạo đơn xin nghỉ phép": nút X (aria "Đóng bảng chi tiết"), thanh kéo, ghi chú "Đóng bằng X, chạm nền, vuốt xuống, Back không xóa nội dung" | — |
| MW-032 | MobileLeave | Sheet › fieldset "Loại nghỉ phép": 4 radio (Nghỉ ốm / Nghỉ phép năm / Nghỉ không lương / Khác), mặc định Nghỉ phép năm | Loại giữ nguyên sau khi gửi |
| MW-033 | MobileLeave | Sheet › "Từ ngày" ("Chọn ngày bắt đầu"); chọn sau "Đến ngày" thì xóa "Đến ngày" | — |
| MW-034 | MobileLeave | Sheet › "Đến ngày" ("Chọn ngày kết thúc"), ngày trước Từ ngày bị khóa | — |
| MW-035 | MobileLeave | Lịch "Chọn ngày" trong sheet: Tháng trước/sau, "Tháng 11, 2026", T2…CN, ngày khóa gạch ngang, nút đóng | Vẽ trong cùng sheet thay vì modal lồng |
| MW-036 | MobileLeave | Sheet › textarea "Lý do xin nghỉ", placeholder "Nêu rõ lý do nghỉ phép..." | — |
| MW-037 | MobileLeave | Sheet › nút "Gửi đơn xin nghỉ" → đóng sheet, đơn mới "Chờ duyệt" đầu danh sách, thông báo "Đã tạo đơn xin phép" | — |
| MW-038 | MobileLeave | Sheet › ghi chú tự gửi lại 2 lần và "Đã tạo đơn xin phép (từ lần gửi trước)" `?` | CẦN LÀM RÕ (409 sau gửi lại có thể che trùng thật) |
| MW-039 | MobileLeave | Sheet › thẻ "Lỗi gửi đơn" + "Đóng" / "Thử lại" (trạng thái Lỗi: trùng lịch; Offline: "Server đang khởi động hoặc mạng yếu…") | Câu 409/400 của server nên được dịch sang tiếng Việt |
| MW-040 | MobileLeave | Sheet › "Vui lòng nhập đầy đủ từ ngày, đến ngày và lý do" | Lý do chỉ khoảng trắng nay cũng bị chặn (trim) |
| MW-041 | MobileLeave | "Đơn của tôi" + trạng thái Đang tải (3 khung xương) | — |
| MW-042 | MobileLeave | Dòng "tự làm mới mỗi 20 giây khi mở app"; Lỗi/Offline: "không bật hộp thoại lặp lại" | ĐANG HỎNG → đã chốt sửa (§5.4): vẽ hành vi đúng, không gắn ĐANG HỎNG; logic polling là hạ tầng |
| MW-043 | MobileLeave | Dòng "kéo xuống để làm mới" | — |
| MW-044 | MobileLeave | Thẻ đơn: loại, chip (Chờ duyệt / Đã duyệt / Từ chối / Đã hủy), "Từ … — Đến …" (dd/mm/yyyy), lý do 3 dòng | — |
| MW-045 | MobileLeave | Thẻ đơn bị từ chối: khối "Từ chối: {lý do}" | — |
| MW-046 | MobileLeave | Nút "Hủy đơn xin nghỉ" trên đơn Chờ duyệt của mình → sheet "Xác nhận" / "Bạn có chắc chắn muốn hủy đơn này?" / "Hủy" · "Đồng ý" → "Đã hủy đơn xin phép" | Lỗi hủy dùng câu riêng ("Không thể hủy đơn…") thay câu lỗi tải |
| MW-047 | MobileLeave | Trạng thái Trống: "Chưa có đơn xin phép" + câu gốc + nút "Tạo đơn xin nghỉ" | — |
| MW-048 | MobileLeave | Trạng thái Lỗi: thẻ "Không tải được danh sách đơn" + "Server đang khởi động…" + "Đã tự thử lại 1 lần" + "Thử lại"; Không có quyền: 403 `leave.view` | 403 nay có thông báo riêng |
| MW-049 | MobileLeave (vào từ MobileTeam › "Duyệt nghỉ phép") | Seg "Chờ duyệt (n)" › thẻ có tên + phòng/đội, nút "Duyệt" / "Từ chối" → sheet xác nhận; từ chối bắt buộc "Lý do từ chối"; đơn của chính mình hiện "không tự duyệt được" | Đã chốt §5.2 (MANAGER trong phạm vi được gán); ADMIN/SUPER_ADMIN/IT phạm vi toàn tổ chức; vẽ như hành vi mới, không gắn ĐỀ XUẤT |
| MW-050 | MobileLeave | Ô chọn mỗi thẻ + "Chọn tất cả (n)"; thanh "Đã chọn n đơn · tối đa 50" với "Duyệt (n)" / "Từ chối (n)" / "Bỏ chọn"; sheet báo bỏ qua đơn của mình/không còn chờ | Backend có `POST /leaves/bulk-decision` → vẽ theo yêu cầu "hàng loạt nếu backend hỗ trợ" |
| MW-051 | MobileLeave | "Đơn của tôi" chỉ hiện đơn của chính mình với mọi vai trò; đơn người khác chỉ ở "Chờ duyệt", có tên | ĐANG HỎNG → đã chốt sửa; không gắn ĐANG HỎNG |
| MW-052 | MobileReport | Header: Quay lại (→ MobileProfile), "Báo cáo ngày" | — |
| MW-053 | MobileReport | Thẻ "Báo cáo hôm nay" + textarea "Nhập nội dung công việc và kết quả hôm nay..." | — |
| MW-054 | MobileReport | Chip "Đã gửi lúc 17:05 (có thể sửa)" / "Chưa gửi"; dòng "Thứ Ba, 03/11/2026 · giờ Việt Nam"; điền sẵn chỉ báo cáo của chính mình (ghi chú cho ADMIN/SUPER_ADMIN/IT) | ĐANG HỎNG → đã chốt sửa (ngày VN, không lấy báo cáo người khác) |
| MW-055 | MobileReport | Nút "Lưu báo cáo hôm nay" → chip đổi giờ gửi, lịch sử cập nhật | — |
| MW-056 | MobileReport | "Vui lòng nhập nội dung báo cáo" khi ô rỗng | — |
| MW-057 | MobileReport | Thẻ "Lỗi gửi báo cáo" + "Đã tự gửi lại 2 lần" + "Đóng" / "Thử lại" (Lỗi: "Không thể gửi báo cáo…"; Offline: "Server đang khởi động hoặc mạng yếu…") | — |
| MW-058 | MobileReport | Thông báo "Đã lưu báo cáo ngày hôm nay" | — |
| MW-059 | MobileReport | Mục "Lịch sử báo cáo": ngày + thứ + toàn bộ nội dung; Đang tải: khung xương | — |
| MW-060 | MobileReport | Dòng dưới ô: "Đang soạn, chưa lưu. Tự làm mới không ghi đè nội dung bạn đang gõ."; ghi chú lịch sử | ĐANG HỎNG → đã chốt sửa (§5.4); logic polling là hạ tầng |
| MW-061 | MobileReport | "Kéo xuống để làm mới" cạnh tiêu đề lịch sử | — |
| MW-062 | MobileReport | Trạng thái Trống: "Chưa có báo cáo nào" + câu gốc | — |
| MW-063 | MobileReport | Trạng thái Lỗi: "Không tải được lịch sử báo cáo" + "Server đang khởi động…" + "Thử lại" | — |
| MW-064 | MobileReport | Seg "Của tôi · Của đội" (vai trò ≠ Nhân viên) › "Báo cáo của đội · 03/11/2026" `ĐỀ XUẤT`: đã gửi/chưa gửi, tên, giờ gửi, nội dung | CHƯA CÓ UI, chưa có quyết định → ĐỀ XUẤT |
| MW-065 | MobileTeam | Header "Đội", phụ đề "Giám sát đội ngũ · …" | Đổi chữ "Giám sát đội ngũ" → "Đội" theo IA |
| MW-066 | MobileTeam | Header › nút làm mới, aria "Làm mới dữ liệu giám sát" | — |
| MW-067 | MobileTeam | "Kéo xuống để làm mới" (ghi chú dưới danh sách) | — |
| MW-068 | MobileTeam | Khối "Hôm nay" (chỉ số) + "Danh sách nhân viên"; dòng phạm vi (MANAGER: phòng/đội được gán; khác: toàn tổ chức) | — |
| MW-069 | MobileTeam | Trạng thái Lỗi: "Không tải được dữ liệu đội ngũ" / "Không thể kết nối đến máy chủ." + 2 câu còn lại + Thử lại; Không có quyền: "Không có quyền truy cập dữ liệu quản lý." | — |
| MW-070 | MobileTeam | Ô "Tổng nhân sự" `?` + ghi chú lệch lọc IT | CẦN LÀM RÕ |
| MW-071 | MobileTeam | Ô "Đã vào ca" | — |
| MW-072 | MobileTeam | Ô "Tín hiệu cũ" `?` + ghi chú fallback `idle` ngoài giờ | CẦN LÀM RÕ |
| MW-073 | MobileTeam | Ô "Chưa vào ca" (chỉ người chưa bắt đầu ca) + ô riêng "vị trí đang ẩn (riêng tư) / chờ xác nhận chiều" `ĐỀ XUẤT` | Tách riêng tư khỏi "Chưa vào ca" theo yêu cầu |
| MW-074 | MobileTeam | "Danh sách nhân viên (n)" + biểu tượng đang tải khi Đang tải + khung xương | — |
| MW-075 | MobileTeam | Trạng thái Trống: "Chưa có nhân viên" + câu gốc | — |
| MW-076 | MobileTeam | Thẻ nhân viên: avatar chữ cái, tên, "{phòng ban} • {đội}" hoặc "Chưa phân ban" | Thẻ bấm được (xem MW-080) |
| MW-077 | MobileTeam | Chip trạng thái thẻ = nhãn tiếng Việt của máy chủ, đủ 10 loại (Trực tuyến, Vừa cập nhật, Thiết bị vẫn gửi tín hiệu, Tín hiệu cũ, Chưa có tín hiệu GPS, Chờ điểm GPS mới, Tạm dừng để bảo vệ riêng tư, Chưa xác nhận làm việc, Chưa bắt đầu ca, Đã kết thúc ca) | ĐANG HỎNG → đã chốt sửa; nhãn lấy từ `packages/shared-types/src/status.ts` và `tracking-history.controller.ts:278` |
| MW-078 | MobileTeam | Chân thẻ "Check-in hôm nay: n" · "Gần nhất: 08:05" (giờ VN, khác ngày thì "17:31 02/11"; chưa có → "Chưa có") | ĐANG HỎNG → đã chốt sửa |
| MW-079 | MobileTeam | hạ tầng (che vị trí ở máy chủ) — hệ quả: ghi chú "Vị trí bị ẩn trước 07:30, 11:30–13:00, sau 17:30 (trừ tăng ca tới 22:00)"; sheet chi tiết "Vị trí đang ẩn để bảo vệ riêng tư" | Giờ đối chiếu `apps/mobile/src/utils/trackingPolicy.ts:25-28` |
| MW-080 | MobileTeam | Ô "Tìm trong đội" `ĐỀ XUẤT`; bấm thẻ → sheet chi tiết (trạng thái, check-in, gần nhất) + "Lịch sử check-in & ca", "Lộ trình hôm nay" `ĐỀ XUẤT` | CHƯA CÓ UI, chưa có quyết định |
| MW-081 | MobileTeam | Seg "Danh bạ" › tiêu đề "Danh bạ nhân sự" | Không còn nút Quay lại vì nằm trong tab Đội |
| MW-082 | MobileTeam | Danh bạ có dữ liệu (theo phạm vi), Đang tải: 4 khung xương | ĐANG HỎNG → đã chốt sửa (đọc đúng mảng) |
| MW-083 | MobileTeam | Không có quyền (seg Danh bạ): "Bạn không có quyền xem mục này (cần users.view)" + "Quay lại Hôm nay" | ẨN THEO QUYỀN |
| MW-084 | MobileTeam | Lỗi (seg Danh bạ): "Không tải được danh bạ" + "Đã tự thử lại 1 lần sau 2 giây" + Thử lại | — |
| MW-085 | MobileTeam | Ô "Tìm theo tên, mã NV, SĐT..." (lọc trong máy, chạy được) | — |
| MW-086 | MobileTeam | Ghi chú "Kéo xuống để làm mới — từ khóa đang tìm được giữ và áp lại" | ĐANG HỎNG → đã chốt sửa |
| MW-087 | MobileTeam | Thẻ danh bạ: avatar/chữ cái, tên hoặc "Chưa cập nhật", "Mã NV: …" hoặc "Chưa có mã", chip vai trò đúng (Nhân viên, Quản lý, Quản trị viên, Super Admin, IT, Kế toán) | ĐANG HỎNG → đã chốt sửa |
| MW-088 | MobileTeam | Nút gọi `<a href="tel:…">`, aria "Gọi điện thoại cho {tên}"; không có SĐT → "Không có SĐT"; ghi chú "Không thể thực hiện cuộc gọi" | — |
| MW-089 | MobileTeam | "Không tìm thấy nhân viên" + câu gốc khi tìm không khớp / danh bạ rỗng | — |
| MW-090, MW-091 | — | hạ tầng — không vẽ | chuyển động, giảm chuyển động, rung |
| MW-092, MW-093 | — | hạ tầng — không vẽ | đăng xuất khi 401/ACCOUNT_DISABLED; đọc vai trò (vai trò thể hiện qua seg vai trò của bản mẫu) |
| MW-094 | — | hạ tầng — không vẽ | CẦN LÀM RÕ: có xóa cache nhiệm vụ khi đăng xuất không (máy dùng chung) — nên vẽ ở MobileProfile/đăng xuất nếu chốt |
| MW-095 | MobileTasks, MobileTaskDetail | Thẻ cảnh báo "1 cập nhật bị máy chủ từ chối" + "Xem lý do" / "Đã hiểu"; sheet "Cập nhật bị từ chối" (thao tác, giờ bấm, giờ gửi, mã 403 + lý do, "đã gỡ khỏi hàng đợi"); chip "Bị từ chối" trên thẻ; chi tiết: thẻ "Máy chủ từ chối …"; cập nhật lạc quan giữ trên danh sách | CẦN LÀM RÕ trong ma trận nhưng thuộc §3 #12 → đã chốt sửa (§5.4): không xóa im lặng, không "lùi" trạng thái |
| MW-096 | — | hạ tầng — không vẽ | — |
| MW-097 | MobileTasks | Thẻ "Nhiệm vụ do đâu mà có?" `?`: app chỉ xem/cập nhật nhiệm vụ được giao, chưa có API tạo/giao | CẦN LÀM RÕ |
| hạ tầng | — | hạ tầng — không vẽ: MW-021, MW-022, MW-023, MW-024, MW-025, MW-026, MW-027, MW-079 (phần máy chủ), MW-090, MW-091, MW-092, MW-093, MW-094, MW-096 (+ phần logic của MW-038, MW-042, MW-060) | Hành vi nền giữ nguyên; chỉ thể hiện qua trạng thái (chip "Chờ đồng bộ", dải offline, ghi chú tự làm mới) |

Phủ: 97/97 ID — 82 có vị trí trong 5 artboard của mảng này (MW-005, MW-028, MW-079 ở dạng đường vào/ghi chú/hệ quả); MW-003, MW-004 ở `MobileHome` (mảng 02); 13 dòng hạ tầng thuần gom một hàng.

## Quyết định thiết kế / giả định
- Theo `MOBILE-TARGET-IA.md` §5: tab "Đội" cho MANAGER/ADMIN/SUPER_ADMIN/IT; Nghỉ phép, Báo cáo ngày dưới "Tôi" (Quay lại → `MobileProfile`) và có lối tắt ở `MobileTeam`. Các dòng ĐANG HỎNG (MW-042, 051, 054, 060, 077, 078, 082, 086, 087) vẽ hành vi đã sửa, không gắn nhãn ĐANG HỎNG. MW-095 (hàng đợi xóa im lặng, §3 #12) cũng vẽ hành vi đã sửa.
- Duyệt/từ chối (MW-049, MW-050) vẽ như hành vi mới (§5.2 đã chốt; bulk vì backend có `bulk-decision`). Mặc định `MobileLeave` mở với vai trò MANAGER, phần "Chờ duyệt"; huy hiệu tab Đội = số đơn chờ duyệt trong phạm vi (3 với MANAGER, 4 với vai trò toàn tổ chức; các artboard khác ghi cố định 3). Duyệt một đơn cũng qua sheet xác nhận (không hoàn tác).
- Thêm (đánh dấu `ĐỀ XUẤT`): lọc nhiệm vụ theo trạng thái trên máy; ô chỉ số "vị trí đang ẩn / chờ xác nhận chiều"; tìm trong Giám sát và sheet chi tiết nhân viên (MW-080); "Báo cáo của đội" (MW-064).
- Không đánh dấu nhưng khác hôm nay (nhỏ, nêu để duyệt): nhãn "Đang thực hiện" thống nhất; ngày hiện `dd/mm/yyyy` thay vì cắt ISO; Alert đổi thành thẻ/thông báo trong màn; lý do chỉ có khoảng trắng bị chặn; lỗi hủy đơn có câu riêng; trạng thái lỗi/403 không còn hiện như rỗng; icon làm mới đúng nghĩa.
- Giờ riêng tư lấy từ `apps/mobile/src/utils/trackingPolicy.ts` (07:30, 11:30–13:00, 17:30) và quyết định tăng ca tới 22:00. Giờ mẫu trên MobileTeam là 14:20 ngày 03/11/2026 (Thứ Ba).

## Không thể hiện được / lý do
- **Ảnh/tệp trong chi tiết công việc**: không có trong ứng dụng hay máy chủ (inventory §8: nhiệm vụ không có ảnh minh chứng, không có trường tệp). Artboard chỉ ghi "Nhiệm vụ chưa có ảnh minh chứng hay tệp đính kèm" và trỏ sang check-in ảnh ở Ca làm; không vẽ nút tải ảnh để không bịa chức năng.
- **Lọc danh sách công việc** hôm nay không có; vẽ dạng lọc trên máy (`ĐỀ XUẤT`), không có lọc phía máy chủ.
- Kéo để làm mới, vuốt đóng sheet, nút Back Android, rung, chuyển động: là cử chỉ/thiết bị, chỉ ghi bằng chữ.
- Polling 20 giây, tự gửi lại 2 lần, phân loại lỗi hàng đợi: hành vi theo thời gian, chỉ thể hiện qua trạng thái mẫu (seg "Offline / chờ đồng bộ", "Lỗi").
- Gọi điện `tel:` chỉ là liên kết; số trong mẫu là số giả.

# 06 — Lộ trình đề nghị để phê duyệt

Ngày 02/11/2026. **Chưa triển khai bất kỳ thay đổi nào.** Thứ tự dưới đây là đề xuất; chưa ước lượng ngày công vì chưa có quyết định nghiệp vụ và dữ liệu vận hành.

## Kết luận đề nghị

Ưu tiên **quyền và toàn vẹn dữ liệu → thống nhất vòng đời → ngân hàng/khóa kỳ → UX → tối ưu**. Không cần viết lại toàn bộ: giữ transaction, khóa dòng, UUID/hash, partial payment và cơ chế đảo/lịch sử của Accounting; khép các writer cũ có thể vượt các kiểm soát đó.

## Giai đoạn 0 — Chốt căn cứ và chính sách

**Phụ trách đề nghị:** PO + kế toán trưởng + người quản trị triển khai. **Đầu vào:** bộ audit này và snapshot source.

- Xác nhận ma trận quyền ở [04](04-ROLE-PERMISSION-AUDIT.md): IT đọc/giám sát theo scope, không mặc định duyệt/ghi tiền; quyền kế toán theo hành động; SUPER_ADMIN kiểm soát đầy đủ trong org.
- Chốt nguồn lương chuẩn, thu hồi/phát hành, quy trình sửa chứng từ đã phát hành/đã trả, hoàn tiền/đảo lỗi, quyền nhân viên, khóa kỳ và tài khoản ACB thực tế.
- Kiểm chứng chỉ đọc đúng môi trường: version đang deploy, migration/checksum/constraint/index/RLS, bucket privacy, mock flag, backup và dữ liệu thử. Không chạy seed/migration hoặc tạo giao dịch thử ở production để xác minh.
- Chốt phạm vi báo cáo: nội bộ quản lý nghĩa vụ/dòng tiền hay yêu cầu sổ cái kế toán đầy đủ. Không tự bổ sung báo cáo thuế/pháp định từ dữ liệu chưa đủ.

**Điều kiện hoàn tất:** biên bản quyết định nghiệp vụ được duyệt; bằng chứng môi trường có nguồn rõ; danh sách rủi ro nào đang ảnh hưởng deployment hiện tại. Có thể lên kế hoạch sửa P0 rõ ràng song song; các lựa chọn nghiệp vụ chưa chốt không được ngầm quyết định trong code.

## Giai đoạn 1 — Đóng các đường rủi ro P0

**Thứ tự:** F02 (scope file), F01 (quyền IT/tài khoản), F03 (phiếu phát hành), F04/F05 (số tiền), F06 (audit). F02/F01 đều cần ưu tiên đầu; thứ tự nội bộ tùy tính năng nào đang thực sự public trong deployment.

| Nhóm việc | Kết quả cần đạt | Bằng chứng nghiệm thu sau triển khai được duyệt |
|---|---|---|
| Scope file F02 | Target/file/period/employee cùng org, đúng quyền và state | HTTP với JWT/session org A không sửa/xem file org B qua cả hai alias; sai target không ghi DB/Storage |
| Quyền F01 | IT không ghi/duyệt tài chính thường trực; bảo trì tách riêng; SUPER_ADMIN có tầm nhìn tài chính | Ma trận backend từng method/endpoint; gọi API trực tiếp vẫn bị chặn, không chỉ ẩn nút; audit người cấp quyền và thời hạn |
| Bất biến F03 | Mọi writer từ chối sửa phiếu phát hành/đã trả ngoài quy trình | Save/batch/import/override/reset/file đều được kiểm tra; source tiền đã chi không đổi âm thầm; kiểm tra cuộc đua publish với writer |
| Tổng tiền F04/F05 | Item và tổng/net cùng transaction, một quy tắc chuẩn | Hai kết nối đồng thời, lỗi giữa bước, tổng lệch và tiền vượt giới hạn không làm dữ liệu dở dang; tổng bằng khoản mục hoặc điều chỉnh được duyệt |
| Nhật ký F06 | Thay đổi quan trọng luôn có dấu vết bền vững; người kiểm soát đọc được | Lỗi ghi audit có hành vi đã quy định; before/after đủ truy vết; SUPER_ADMIN đọc được audit Payroll và thao tác IT tài chính cùng org |

Không tự sửa số tiền lịch sử để làm test xanh. Nếu dữ liệu thực đã không nhất quán, lập danh sách chênh lệch chỉ đọc và kế hoạch điều chỉnh riêng cho kế toán duyệt.

**Điều kiện qua giai đoạn:** các kịch bản P0 vượt kiểm thử thực DB/HTTP phù hợp trên môi trường cô lập; xác nhận không còn writer thay thế bỏ qua guard; có kế hoạch rollback và phục hồi dữ liệu. Không dùng test controller mock để thay chứng minh routing/auth thực.

## Giai đoạn 2 — Thống nhất nghiệp vụ và xử lý lỗi

**Liên quan:** F07, F10, F11, F12, F13 và rủi ro cấu hình F14.

1. Viết state machine cho bảng công, phiếu lương, nghĩa vụ và tiền; xác định rõ publish/revoke/reopen tác động đối tượng nào. Phát hành phiếu không đồng nghĩa thanh toán.
2. Chuẩn hóa writer/version/date và điều chỉnh nghĩa vụ đã duyệt. Giữ gốc, quan hệ bản điều chỉnh và người phê duyệt; không dùng quyền quản trị để cập nhật trực tiếp không dấu vết.
3. Chốt trả một phần, đảo sai, hoàn ứng, refund thương mại và thất bại. Chỉ xây payment-order/attempt nếu sản phẩm cần quản lý thực thi thanh toán; chưa nối ngân hàng thì mô tả ghi nhận thủ công chính xác.
4. Ownership cho hồ sơ nhân viên và nguồn chứng từ để ngăn lập trùng cùng nghiệp vụ; không mở toàn dữ liệu tài chính cho EMPLOYEE.
5. Sửa phản hồi BigInt, kết quả batch từng dòng, retry tệp và trạng thái chưa xác nhận sau timeout; dọn tệp thừa cần quy trình có thể kiểm tra/khôi phục, không tự xóa trong audit.
6. Chặn cấu hình mock ở production, xác minh storage private và backup; không chỉ dựa vào warning.

**Nghiệm thu mẫu:** nhân viên A không xem hồ sơ B; gửi lại cùng yêu cầu không tăng tiền; batch một phần hiển thị đúng số thành công/lỗi; mất phản hồi sau commit có thể tra cứu an toàn; thu hồi lương/công có kết quả nhất quán với chính sách; sửa sau trả luôn có quy trình điều chỉnh.

## Giai đoạn 3 — Sổ ngân hàng và khóa kỳ có căn cứ

**Liên quan:** F08/F09; phụ thuộc quyết định nguồn tài khoản, số dư và chốt kỳ ở giai đoạn 0.

- Danh mục tài khoản/quỹ, chủ tài khoản, số dư đầu kỳ và nguồn bằng chứng; gắn giao dịch với đúng tài khoản.
- Luồng nhập/đối soát/bỏ ghép/ghép lại có nhật ký; xử lý bank row đã ghép rồi movement bị đảo. Quyết định có hỗ trợ lệnh gộp và phí ngân hàng hay không.
- Phân biệt số ghi sổ và sao kê; chưa có đồng bộ tự động thì công bố độ mới, phạm vi dữ liệu và chênh lệch chưa xử lý.
- Khóa/mở kỳ có người duyệt và quy tắc điều chỉnh ngày cũ; báo cáo snapshot có nguồn và version.
- Chỉ đánh giá tích hợp ACB sau khi biết chủ tài khoản, ứng dụng, hợp đồng/quyền API và tài liệu chính thức. Không thiết kế bằng giả định có API chuyển tiền hoặc đọc số dư.

**Nghiệm thu:** tổng đầu + biến động = cuối theo tài khoản trên dữ liệu đủ; ghép không tạo thêm tiền; cùng bank row/movement không phân bổ trùng; sai account bị chặn theo quy tắc; sửa ghép lưu gốc/người/lý do; kỳ đóng không nhận ghi lùi ngoài quy trình; báo cáo tái tạo được.

## Giai đoạn 4 — Thiết kế lại UX trên nghiệp vụ đã duyệt

**Liên quan:** F15–F19; bắt đầu nghiên cứu tác vụ sớm, nhưng chỉ chốt flow sau khi state/quyền đã thống nhất.

| Ưu tiên tác vụ | Hướng thiết kế | Kiểm chứng với người dùng |
|---|---|---|
| Biết việc tiếp theo | Hàng đợi của tôi, người chịu trách nhiệm, bước tiếp theo theo state/quyền | Nhân viên mới chỉ ra được ai cần xử lý mà không hỏi IT |
| Lập hồ sơ đúng nguồn | Chọn loại nhiệm vụ bằng ngôn ngữ kế toán, chọn party/source, cảnh báo nguồn đã dùng | Không lập EXPENSE mới cho thanh toán PAYABLE/chi phí từ ứng đã có |
| Ghi tiền an toàn | Bằng chứng, tiền thực, số còn lại, partial và lỗi sau timeout rõ | Không ghi lại cùng giao dịch khi chậm mạng; phân biệt duyệt và ghi tiền |
| Bank | Chọn account, preview lỗi từng dòng, tìm candidates phù hợp từ server, sửa ghép có kiểm soát | Tìm/ghép đúng giao dịch ngày cũ và phân biệt khoản cùng số tiền |
| Công & Lương | Luồng hiện tại và luồng chuẩn bị mới được chọn rõ; nối route/component nếu được duyệt | Đi được từ màn kỳ đến preview/save/publish bằng HTTP thật; không chỉ demo component |
| Thuật ngữ | Tách kiểm tra công, đối chiếu nghĩa vụ, đối soát bank, phát hành phiếu và đã trả tiền | Người dùng diễn giải đúng từng trạng thái và thông báo |
| Hướng dẫn | Checklist theo việc, hướng dẫn gần lỗi, ảnh được cập nhật đúng quyền | Hoàn thành tác vụ với người mới/kế toán thật mà không dựa vào ảnh dữ liệu mẫu |

Không mặc định bỏ bước kiểm tra/duyệt để giảm số click. Đo số bước, thời gian hoàn thành, nhập lại và lỗi có ảnh hưởng tiền; PO duyệt mục tiêu cụ thể sau baseline. Không tuyên bố giảm phần trăm thao tác khi chưa đo.

## Giai đoạn 5 — Độ tin cậy vận hành và hiệu năng

**Liên quan:** F20, phần paging của F16 và giới hạn dữ liệu trong [03](03-DATABASE-AND-API-MAP.md).

- CI tài chính chạy riêng các invariant tiền/quyền/state/transaction/idempotency, HTTP integration, migration từ schema phù hợp; kiểm tra từng alias và đường gọi không qua UI.
- Kiểm thử PostgreSQL nhiều kết nối/process cho ghi tiền/ghép/publish, lỗi transaction/audit/timeout; không coi PGlite serial transaction hoặc mock là bằng chứng tải thật.
- Logging có mã yêu cầu và lỗi nội bộ đã lọc bí mật, truy được lỗi “chưa xác nhận”; theo dõi chênh lệch/duplicate/conflict/match bị đảo theo nhu cầu vận hành đã duyệt.
- Đồng bộ tài liệu schema với DDL, inventory constraint/RLS; không tự chạy db push thay migration.
- Đo query tổng hợp, phân trang lịch sử tiền/quyết toán/điều chỉnh/nguồn lương; tối ưu theo tải thật, không thêm cache làm cũ quyền/số tiền trước khi có yêu cầu.
- Diễn tập phục hồi/rollback ở môi trường phù hợp, xác nhận quyền truy cập lịch sử. Không có bằng chứng diễn tập thành công trong đợt audit này.

## Kịch bản nghiệm thu xuyên module đề nghị

1. Thu 5 triệu, thu 3 rồi 2 triệu, retry đúng UUID; tổng vẫn 5, không phát sinh lặp.
2. Hai người cùng ghi 3 triệu vào nghĩa vụ 5 triệu ở cùng version; không được tổng 6 triệu.
3. Duyệt hồ sơ không tạo Movement; ghép sao kê không tạo Movement mới.
4. Ứng 3 triệu, quyết toán 2, hoàn 1; tiền ra chỉ 3 và tiền hoàn 1; expense không tạo OUT lần hai. Đảo khoản chi ứng phải tôn trọng quyết toán/hoàn liên quan.
5. Phiếu nguồn 5 triệu đã phát hành, lập/duyệt/chi; mọi đường sửa nguồn phải tuân thủ chính sách điều chỉnh đã duyệt.
6. Org A thử gán target/file org B, employee xem phiếu người khác, IT gọi approve/payment; không ghi dữ liệu trái quyền.
7. Sao kê nhập lặp hoàn toàn, mã trùng khác nội dung, match sai tiền/chiều/account, hai row tranh một movement và sửa ghép sai; kết quả không trùng hoặc mất dấu vết.
8. Kỳ đóng, ghi lùi ngày, mở lại/điều chỉnh; báo cáo và lịch sử đúng chính sách.
9. Audit insert lỗi, upload xong response mất, batch một phần; giao diện không dẫn người dùng tạo trùng và có căn cứ xác nhận kết quả.
10. Mở luồng chuẩn bị lương từ trang thật, gọi route thật với auth/session thật trên môi trường cô lập; không chỉ gọi controller bằng unit test.

Các kịch bản trên là **tiêu chí đề nghị, chưa chạy trong audit**. Không phát sinh chứng từ hoặc giao dịch thử ở production để nghiệm thu.

## Nội dung cần người dùng phê duyệt

- Thứ tự giai đoạn và ưu tiên P0 nêu trên.
- Ma trận quyền đích, đặc biệt IT và phạm vi ACCOUNTANT/EMPLOYEE.
- Các quyết định nghiệp vụ còn mở trong [02](02-CURRENT-BUSINESS-FLOWS.md) và [05](05-RISKS-AND-GAPS.md).
- Phạm vi đợt tiếp theo: kiểm chứng môi trường chỉ đọc và/hoặc lập đặc tả sửa P0; việc triển khai, migration và production cần phạm vi được cho phép riêng.

**Bàn giao hiện tại dừng ở audit.** Không có commit, sửa source, chạy migration, ghi dữ liệu hay thay cấu hình production trong giai đoạn này.

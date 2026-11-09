# Giai đoạn 4: Chứng từ đầy đủ và phục hồi khi mất mạng (báo cáo)

**Nhánh:** `feat/salary-advance`, worktree `C:\Users\CUONG\w1ux`, nối tiếp Giai đoạn 3 (`563412d3`).
- Giai đoạn 4 là 1 commit riêng.
- Chưa push, chưa deploy, chưa chạy migration production, chưa phát hành OTA.

## 1. Đã làm được gì trên giao diện

| Nơi | Có gì mới |
|---|---|
| **Web › Chứng từ & dữ liệu › Hộp chứng từ chờ gắn** | Tải lên một hay nhiều tệp: ảnh JPG/PNG, PDF, **Excel .xlsx**, **Word .docx**, tối đa 5 MB mỗi tệp. Mỗi tệp hiện 4 trạng thái tách riêng: **Đã nhận file** · **Đã lưu an toàn** · **Chờ gắn hồ sơ / Đã gắn N hồ sơ** · **Chưa sao lưu offline**. Nút “Mở”, nút “Gắn vào hồ sơ”, ô “Xem cả tệp đã gắn” (hiện tên hồ sơ, bấm để mở) |
| **Web › Gắn vào hồ sơ** | Mặc định hiện các hồ sơ đang thiếu chứng từ. Có ô tìm hồ sơ trong tháng theo nội dung hoặc người. Bấm “Gắn vào hồ sơ này” |
| **Web › Hồ sơ** | Chứng từ gắn từ hộp hiện trong tab “Chứng từ” như mọi chứng từ khác, tải về được. Lịch sử ghi “Gắn chứng từ từ hộp chứng từ” |
| **Điện thoại › Chụp chứng từ** | Chụp xong mà chưa biết hồ sơ nào: bấm **“Lưu chờ gắn sau”**. Hoặc chọn **chứng từ đã lưu chờ gắn**, gồm cả tệp tải từ web, rồi gắn vào hồ sơ |
| **Điện thoại › Kế toán** | Dòng “Có N chứng từ đã lưu chờ gắn hồ sơ”. Mục mới **“Chưa gửi xong”**: khoản thu/chi bị mất mạng giữa chừng, bấm “Gửi tiếp” |
| **Điện thoại › Hồ sơ** | Tệp Excel/Word đã gắn hiện đúng tên loại (“Excel · mở trên web”) |

Ảnh trong thư mục này:
- `01-hop-chung-tu-cho-gan.jpg`: web, 2 tệp vừa tải (PDF tên tiếng Việt và Excel), 4 trạng thái.
- `02-da-gan-vao-ho-so.jpg`: web, sau khi gắn PDF vào hồ sơ “Tiền điện tháng 9”.
- `03-ho-so-thay-chung-tu-da-gan.jpg`: web, hồ sơ có chứng từ vừa gắn.
- `04-dien-thoai-gan-chung-tu-cho.jpg`: điện thoại, chọn chứng từ chờ gắn rồi chọn hồ sơ.
- `05-dien-thoai-anh-va-luu-cho-gan.jpg`: điện thoại, ảnh vừa chụp kèm nút “Lưu chờ gắn sau”.

Ảnh 01–03 chụp trên web thử nghiệm thật (http://localhost:3011). Ảnh 04–05 là màn hình app dựng bằng react-native-web, **dữ liệu mẫu**, **không phải ảnh từ điện thoại**.

## 2. Người dùng thao tác thế nào

- **Có biên nhận nhưng chưa biết thuộc hồ sơ nào:**
  - Trên điện thoại: Chụp chứng từ › Chụp ảnh › “Lưu chờ gắn sau”.
  - Trên web: Chứng từ & dữ liệu › Hộp chứng từ › chọn tệp.
- **Gắn sau:**
  - Trên web: “Gắn vào hồ sơ” › chọn hồ sơ.
  - Trên điện thoại: Chụp chứng từ › chọn chứng từ chờ gắn › chọn hồ sơ › “Gắn vào hồ sơ”.
- **Một hóa đơn cho nhiều khoản** (ví dụ một hóa đơn gồm vật tư và vận chuyển): gắn cùng một tệp vào từng hồ sơ. Tệp chỉ lưu một lần.
- **Mất mạng khi đang ghi khoản thu/chi trên điện thoại:**
  - App báo rõ và giữ khoản đó trên máy.
  - Có sóng thì bấm lại, hoặc mở Kế toán › Chưa gửi xong › “Gửi tiếp”.
  - Phần đã lưu trên máy chủ không bị ghi lần hai.

## 3. Số bước giảm

| Việc | Trước | Sau |
|---|---|---|
| Biên nhận chưa rõ hồ sơ | Gửi Zalo, ghi nhớ, sau đó tải lên đúng hồ sơ trên web | Chụp › “Lưu chờ gắn sau”; gắn sau bằng 2 lần chọn |
| Một hóa đơn cho 2 hồ sơ | Tải cùng tệp lên 2 lần (2 bản sao) | Gắn 1 tệp vào 2 hồ sơ, 1 bản lưu |
| Bảng kê Excel, hợp đồng Word làm chứng từ | Không nhận (chỉ JPG/PNG/PDF) | Nhận .xlsx và .docx |
| Mất mạng khi ghi tiền trên điện thoại | Mất nội dung đã nhập, phải nhập lại và tự kiểm xem đã ghi chưa | Nội dung được giữ; bấm “Gửi tiếp” |

## 4. API và database xử lý thế nào

- **Migration `20261115090000_accounting_file_inbox`** (chỉ thêm, chạy lại không lỗi):
  - **Bảng mới `AccountingFile`**: mỗi tệp lưu **một lần cho mỗi công ty**, nhận diện bằng SHA-256 nội dung. Tải lại cùng tệp thì trả về tệp đã có. Tối đa 5 MB. Bật RLS.
  - **Bảng `AccountingDocument` thêm cột `fileId`**: chứng từ của hồ sơ có thể **trỏ tới** một tệp đã lưu thay vì giữ bản sao riêng.
    - Khóa ngoại gồm cả mã công ty, nên không thể trỏ sang tệp của công ty khác.
    - Ràng buộc mới: mỗi chứng từ phải có nội dung hoặc trỏ tới tệp.
    - Danh sách loại tệp được mở rộng thêm Excel/Word, các loại cũ giữ nguyên.
  - Không sửa, xóa hay chuyển dữ liệu cũ nào.
- **Vì gắn tệp chỉ là thêm một dòng chứng từ, mọi thứ đang có tự đúng mà không phải sửa:**
  - số chứng từ của hồ sơ, tối đa 5 chứng từ;
  - luật “có chứng từ hoặc lý do” khi ghi nhận khoản chi;
  - danh sách “Chứng từ còn thiếu”, việc “Bổ sung chứng từ”;
  - tải về trên web (chỉ đổi câu đọc nội dung thành “nội dung riêng, nếu không thì nội dung tệp đã lưu”).
- **API mới (chỉ Kế toán và SUPER_ADMIN, luôn lọc theo công ty):**
  - `POST /accounting/files`: tải lên. Loại tệp xác định từ nội dung, không theo tên; tệp đổi tên giả bị từ chối.
  - `GET /accounting/files`: danh sách chờ gắn, hoặc tất cả kèm hồ sơ đã gắn.
  - `GET /accounting/files/:id`: mở tệp, có ghi nhật ký người xem.
  - `POST /accounting/files/:id/link`: gắn vào hồ sơ.
    - Gửi kèm số phiên bản của hồ sơ; gắn lại lần nữa không đổi gì.
    - Hai người gắn cùng lúc chỉ ra một chứng từ.
    - Hồ sơ đã hủy hoặc đủ 5 chứng từ thì từ chối.
    - Lịch sử hồ sơ ghi “Gắn chứng từ”.
- **Nhật ký:** tải lên ghi `ACCOUNTING_FILE_UPLOAD`, mở tệp ghi `ACCOUNTING_FILE_VIEW` vào AuditLog.
- **Sửa một lỗi có sẵn:** tên tệp tiếng Việt khi tải chứng từ lên hồ sơ trên web bị lỗi chữ (“HÃ³a Ä‘Æ¡n”), do thư viện nhận tệp đọc tên theo bảng mã cũ. Nay tên giữ đúng (“Hóa đơn điện tháng 10.pdf”). Đã có test.

## 5. Web và mobile đã liên thông thật chưa

- **Web ↔ API: đã thử trên trình duyệt với server và database thử nghiệm thật.**
  - Tải 2 tệp, có tên tiếng Việt.
  - Gắn PDF vào hồ sơ “Tiền điện tháng 9”.
  - Mở hồ sơ thấy chứng từ.
- **Điện thoại ↔ API:**
  - Test xác nhận app gửi đúng yêu cầu: lưu chờ gắn kèm nguồn “điện thoại”; gắn tệp có đọc số phiên bản trước.
  - Test HTTP xác nhận máy chủ xử lý đúng.
  - **Chưa thử trên điện thoại thật** (không có emulator).
- **Tệp tải từ web hiện trên điện thoại và ngược lại:** cùng một API danh sách; đã kiểm bằng test.

## 6. Test đã đạt

| Bộ test | Kết quả |
|---|---|
| **Hộp chứng từ, Postgres thật** (`accounting-files-http`, mới) | **10/10 trên cả hai database**: database dựng bằng `db push` và database dựng hoàn toàn từ migration như production (có các ràng buộc CHECK của production). Gồm:<br>• quyền (nhân viên, IT nhận 403)<br>• lưu một lần theo SHA-256<br>• loại tệp theo nội dung (PDF, PNG, Excel, Word nhận; .txt, .xls cũ, tệp đổi tên giả, trên 5 MB từ chối)<br>• tên tiếng Việt<br>• gắn hồ sơ: đủ điều kiện ghi nhận, web mở đúng byte, không có bản sao thứ hai<br>• 1 tệp 2 hồ sơ<br>• gắn lại không đổi; sai phiên bản → 409<br>• gắn đồng thời ra 1 chứng từ<br>• hồ sơ hủy, giới hạn 5<br>• tách công ty |
| **Web hộp chứng từ** (`document-inbox`, mới) | **5/5**: 4 trạng thái (không bao giờ ghi “đã sao lưu offline”), kiểm loại và cỡ tệp, câu kết quả, cam kết gọi API |
| **Mobile kế toán** (`accounting-mobile`) | **17/17**, gồm 3 bài mới: lưu chờ gắn, gắn có số phiên bản, “chưa gửi xong” giữ theo từng người và xóa khi gửi xong |
| Hồi quy | Kết quả ở mục 6b |

### 6b. Hồi quy

**API, database `db push` (`p0test_ux`):** **đều đạt**.
- files 10, mobile-accounting 5, entry-import 13, salary-advance 16
- m2 14, wave1 23, accountant-role 11, tasks 9
- p0-bank 13, privacy 4, parties 21, accounts 15, bank-m1 18
- financial-rbac 16, payroll-p0-realdb 17, payroll-adjustments 11, payroll-p0-hardening 26
- jest payroll-run 8; `tsc` đạt

**API, database dựng từ migration (`p0test_migr`, có ràng buộc như production):**
- files 10, mobile-accounting 5, entry-import 13, salary-advance 16, tasks 9: đạt.
- m2: 13/14. Bài hỏng **tự chèn một hồ sơ lương không có phiếu lương nguồn** để chuẩn bị dữ liệu. Ràng buộc của production (`kind = 'PAYROLL'` khi và chỉ khi có phiếu lương nguồn) chặn đúng việc đó, nên đây là lỗi của bài test cũ (có từ commit production `14f34f79`).
  - Bài này lâu nay vẫn qua vì database `db push` không có ràng buộc đó.
  - Không liên quan Giai đoạn 4. Máy chủ vẫn từ chối ghi lương trực tiếp như cũ.

**Web:**
- `tsc` đạt, production build đạt.
- Trong `npm test`, các bộ đạt: accounting-ux, entry-import, document-inbox, statement-import, cashflow-live, bank-connections, nav-items.
- Chuỗi dừng ở `calm-rail`; `calm-header` cũng hỏng.
  - Hai bộ này chỉ hỏng vì **một phiên làm việc khác đang sửa dở giao diện chung trong cùng worktree** (`CalmRail.tsx`, `CalmHeader.tsx`, `roleLabel.ts` và khoảng 70 file CSS/giao diện, chưa commit).
  - Đã chạy lại `calm-rail` trên code đã commit: đạt.
  - Giai đoạn 4 không đụng các file đó và không commit chúng.
- Các bộ khác đều đạt: calm-bottom-tab-bar, leaves, reports, dialogs, notification-center, organization, accounts, payroll-adjust, dashboard, employee, sys, my-work, money-overview, funder, payment-account, m2-worklist, visual-guides.

**Mobile:**
- `tsc` đạt.
- accounting-mobile 17/17.
- foundation, shell-profile, salary-advance-mobile, push-notifications, mobile-pay, mobile-presentation, mobile-work-team: đạt.

## 7. Phần còn chưa làm

- **Google Sheets, Google Docs, Google Drive 20TB:** chưa làm.
  - Cần đăng nhập Google (OAuth) bằng tài khoản công ty do chủ cấp. Hiện chưa có, nên không tạo kết nối giả.
  - Sheets vẫn dùng cách tải về .xlsx rồi nhập (Giai đoạn 2).
- **Sao lưu offline (SSD):** chưa có Backup Agent xác nhận, nên mọi chỗ đều ghi “Chưa sao lưu offline”.
- **Nhân viên tự gửi biên nhận cho khoản ứng tiền công việc của mình:** chưa làm.
  - Lý do: khoản ứng hiện chỉ ghi tên nhân viên dạng chữ, chưa gắn với tài khoản nhân viên.
  - Làm phần này cần thêm cột gắn tài khoản.
- **Mất mạng:** đã giữ được khoản thu/chi trên điện thoại. Ứng lương theo lô và gửi ảnh vẫn cần mạng (app báo rõ, bấm lại an toàn), chưa có hàng đợi ngoại tuyến cho hai việc này.
- **Bỏ gắn chứng từ khỏi hồ sơ, xóa tệp trong hộp:** không làm (giữ đúng quy tắc không xóa chứng từ nghiệp vụ).
- **Chưa thử trên điện thoại thật**, như Giai đoạn 3.

## 8. Commit

1 commit Giai đoạn 4 trên `feat/salary-advance`; xem `git log --oneline -6`.

## 9. Tự nghiệm thu

- **Web: được ngay.**
  - Mở http://localhost:3011/accounting/data, đăng nhập `accountant`.
  - Phần “Hộp chứng từ chờ gắn” ở cuối trang; đã có sẵn 2 tệp thử (1 PDF đã gắn, 1 Excel đang chờ).
  - Mật khẩu ở mục `password` trong `apps/api-server/scripts/e2e-local.seed.example.json`.
  - Server thử nghiệm đang chạy từ phiên trước; nếu đã tắt, bật lại như hướng dẫn Giai đoạn 1.
- **Điện thoại: chưa được.** Cần deploy API (kèm 4 migration) rồi phát hành OTA.

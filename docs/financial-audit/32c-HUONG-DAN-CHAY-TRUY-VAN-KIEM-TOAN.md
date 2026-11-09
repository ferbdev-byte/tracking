# 32c — Hướng dẫn chạy truy vấn kiểm toán (Supabase SQL Editor)

Đi kèm báo cáo 32. **Chưa có truy vấn nào được chạy.** Chủ doanh nghiệp xem trước và tự chạy. Tôi không cần mật khẩu, connection string hay service role key, và cũng không hỏi chúng.

Có ba file:

| File | Nội dung | Có thay đổi gì không |
|---|---|---|
| [`32a-production-readonly-queries.sql`](32a-production-readonly-queries.sql) | 23 câu `SELECT` (Q01–Q23) cho A1–A5 và L1–L7 | **Không**: chỉ đọc |
| [`32b-optional-readonly-role-DO-NOT-RUN.sql`](32b-optional-readonly-role-DO-NOT-RUN.sql) | Lệnh tạo role chỉ đọc, **đã tách riêng**, mọi dòng đều bị chú thích | Có (đổi quyền). **Không chạy** khi chưa duyệt riêng. Báo cáo 32 không cần đến nó |
| File này | Thứ tự chạy, mỗi câu kiểm tra gì, đánh giá an toàn | — |

---

## 1. Rà soát an toàn toàn bộ file 32a

**Kết quả rà soát nội dung:**
- **Chỉ đọc:** file chỉ có `SELECT`. Không có `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `TRUNCATE`, `CREATE`, `ALTER`, `DROP`, `GRANT`, `REVOKE`, `COPY` hay `DO`.
- **Không khóa ghi:** không có `FOR UPDATE` hay `FOR SHARE`.
- **Không gọi hàm có tác dụng phụ.** Các hàm được dùng: `current_database`, `current_setting`, `now`, `regexp_replace`, `COUNT`, `SUM`, `MIN`, `MAX`, `COALESCE`, `LAG`. Toán tử jsonb `@>` cũng chỉ đọc.
- **Tên bảng và cột:** đã đối chiếu với migration thật trong repo (`20261031…`, `20261102100000`, `20261104090000`, `20261105090000`, `20261107090000`, `20261109090000`). Không có cột nào không tồn tại.
- **Không đọc cột bí mật:** cột `apiTokenEnc`, `webhookSecretEnc`, `accountNumberHash` của `BankConnection` không được đọc. Mật khẩu người dùng cũng không. Bảng `auth.*` của Supabase không bị đụng tới.

**Về khóa:**
- Một câu `SELECT` thường chỉ lấy khóa `ACCESS SHARE`. Khóa này **không chặn** việc ghi bình thường của app (thêm, sửa, xóa).
- Nó chỉ phải chờ khi đang có thao tác giữ khóa `ACCESS EXCLUSIVE`, như migration, `ALTER TABLE` hay `VACUUM FULL`.
- `lock_timeout = 2s` làm câu truy vấn **bỏ cuộc sau 2 giây** thay vì xếp hàng chờ. Như vậy nó không thể kẹt sau một migration và làm chậm các request khác.

**Về hiệu năng:**
- Dữ liệu kế toán của công ty nhỏ (hàng trăm đến vài nghìn dòng).
- `statement_timeout = 15s` cắt mọi câu chạy quá 15 giây.
- Supabase free tier có thể chậm vài giây ở câu đầu tiên. Không ảnh hưởng tới app.

**Về quyền và dữ liệu lộ ra:**
- Kết quả gồm số tiền, ngày, trạng thái, 4 số cuối tài khoản, mã tổ chức và số đếm người theo vai trò.
- **Không có** tên đăng nhập, email, số điện thoại, số tài khoản đầy đủ hay token.
- Riêng Q03 hiện **tên sổ quỹ** đúng như đã lưu. Tên này có thể là họ tên người, ví dụ "ACB LÊ THANH DUY". Chữ số trong tên được che, chỉ còn 4 số cuối.

### 1.1 Đánh giá từng câu

| Câu | Mục | Bảng đọc | Ghi? | Khóa | Chi phí | Dữ liệu trả về |
|---|---|---|---|---|---|---|
| Q01 | Môi trường | — | Không | Không | Rất thấp | Tên DB, trạng thái chỉ đọc, giới hạn thời gian |
| Q02 | Phạm vi | Organization, AccountingEntry, AccountingBankTransaction | Không | ACCESS SHARE | Thấp (đếm theo tổ chức) | Mã tổ chức, số đếm |
| Q03 | A1 | AccountingCashbook | Không | ACCESS SHARE | Rất thấp (1 dòng mỗi tổ chức) | Tên sổ (che số), số dư đầu kỳ, ngày |
| Q04 | A1 | AccountingCashbookHistory | Không | ACCESS SHARE | Rất thấp | Số lần đổi, ngày |
| Q05 | A1, L1 | AccountingCashbook, AccountingMovement, AccountingAccount | Không | ACCESS SHARE | Thấp; `NOT EXISTS` dùng index duy nhất `originalMovementId` | Tổng vào/ra theo tài khoản (4 số cuối) |
| Q06 | A1, L2 | AccountingCashbook, AccountingMovement | Không | ACCESS SHARE | Thấp | Một con số: số dư app đang hiện |
| Q07 | A2 | AccountingAccount | Không | ACCESS SHARE | Rất thấp | 4 số cuối, loại chủ, cách tính vào sổ, số dư đầu kỳ |
| Q08 | A3, L3 | AccountingMovement, AccountingEntry, AccountingBankTransaction | Không | ACCESS SHARE | Thấp; `EXISTS` dùng index duy nhất `movementId` | Số đếm và tổng tiền theo nhóm |
| Q09 | A3, R4 | AccountingMovement, AccountingBankTransaction | Không | ACCESS SHARE | **Trung bình** (nối theo ngày, số tiền, chiều, không có index ghép). Dữ liệu nhỏ nên vẫn nhanh; có timeout | Một số đếm, một tổng tiền |
| Q10 | A3 | AccountingMovement | Không | ACCESS SHARE | Thấp | Số đếm, ngày |
| Q11 | A4, G1 | AccountingBankTransaction, AccountingAccount | Không | ACCESS SHARE | Thấp (nhóm theo cột) | Số đếm, tổng tiền theo tài khoản và mức xác minh |
| Q12 | A4, L6 | như Q11 | Không | ACCESS SHARE | Thấp | Tổng theo nhãn phân loại |
| Q13 | A4, E | như Q11 | Không | ACCESS SHARE | Thấp (`DISTINCT ON` có sắp xếp) | Số dư ngân hàng mới nhất từng tài khoản, ngày |
| Q14 | A4 | như Q11 | Không | ACCESS SHARE | **Trung bình** (hàm cửa sổ `LAG` cần sắp xếp toàn bộ dòng có số dư). Dữ liệu nhỏ | Số chỗ đứt chuỗi số dư |
| Q15 | A4 | như Q11 | Không | ACCESS SHARE | Trung bình (nhóm theo 5 cột) | Số nhóm nghi trùng |
| Q16 | A4 | AccountingBankImport, AccountingAccount | Không | ACCESS SHARE | Rất thấp | Số file, số dòng, ngày |
| Q17 | A5 | AccountingFundingTransfer, AccountingBankTransaction, AccountingAccount | Không | ACCESS SHARE | Thấp | Số khoản cấp, tổng, chiều, bằng chứng |
| Q18 | A5 | AccountingFundingTransfer, AccountingBankTransaction | Không | ACCESS SHARE | Thấp | Một số đếm (đúng phải là 0) |
| Q19 | A5 | như Q17 | Không | ACCESS SHARE | Thấp | Số dòng FUNDING chưa ghép, tổng |
| Q20 | L4, L5 | AccountingFundingTransfer, AccountingBankTransaction, AccountingAccount | Không | ACCESS SHARE | Thấp (4 câu đếm con) | 4 con số |
| Q21 | L6, L7 | AccountingEntry | Không | ACCESS SHARE | Thấp | Số hồ sơ theo loại và trạng thái |
| Q22 | Bối cảnh | BankConnection, AccountingAccount | Không | ACCESS SHARE | Rất thấp | Nhà cung cấp, môi trường, trạng thái (**không** token) |
| Q23 | Bối cảnh | User | Không | ACCESS SHARE | Rất thấp | Số người theo vai trò (**không** tên, email) |

### 1.2 Lưu ý trung thực về tài khoản chạy

**Bạn không dùng tài khoản `postgres` trong app hay terminal.** Tôi không dùng `postgres` để kết nối, và cũng không dùng mật khẩu nào.

Tuy vậy, **SQL Editor trên trang Supabase chạy truy vấn bằng quyền quản trị của dashboard**: mặc định là role `postgres`, do Supabase giữ, bạn không phải nhập. Vì thế lớp an toàn khi chạy trong editor gồm ba thứ:
1. Mỗi câu là `SELECT` thuần, đã rà ở mục 1.
2. Ba dòng bảo vệ ở mục 2 đưa phiên làm việc về chế độ **chỉ đọc**, có giới hạn thời gian và giới hạn chờ khóa.
3. Q01 hiện `read_only = on` để bạn tự kiểm chứng lớp bảo vệ đã có hiệu lực.

Nếu editor có ô chọn **Role**, cứ để mặc định. Nếu muốn có một role chỉ đọc thật sự, lâu dài, xem file 32b, nhưng file đó cần bạn duyệt riêng.

---

## 2. Cách chạy một câu

1. Mở Supabase › chọn đúng project › **SQL Editor** › **New query**.
2. Dán **ba dòng bảo vệ**, rồi dán **một** câu Qxx ngay bên dưới:

   ```sql
   SET statement_timeout = '15s';
   SET lock_timeout = '2s';
   SET default_transaction_read_only = on;
   -- dán câu Qxx ở đây (từ dòng "SELECT" đến dấu chấm phẩy cuối)
   ```
3. Bấm **Run**. Editor hiện kết quả của câu cuối cùng, tức là câu Qxx.
4. Ghi lại kết quả: bấm **Export › CSV**, hoặc chụp màn hình bảng kết quả. Đặt tên theo mã câu, ví dụ `Q05.csv`.
5. Xóa câu Qxx đi (giữ ba dòng bảo vệ), dán câu tiếp theo, rồi lặp lại từ bước 3.

Nếu một câu báo lỗi:
- **`canceling statement due to statement timeout`** hoặc **`lock timeout`:** lớp bảo vệ đã cắt câu đó. Ghi lại lỗi, chạy tiếp câu sau.
- **Lỗi khác:** ghi nguyên văn dòng lỗi rồi gửi cho tôi. Không sửa câu.

Ba dòng bảo vệ tồn tại tới khi đóng tab editor. Nếu sau đó bạn cần ghi dữ liệu trong editor, hãy mở tab mới hoặc chạy `RESET ALL;`.

---

## 3. Thứ tự chạy và mỗi câu kiểm tra gì

**Bước 0: chạy Q01 trước.** Cột `read_only` phải là **`on`**. Nếu không phải `on` thì **dừng lại**, không chạy các câu khác, và báo tôi.

| Thứ tự | Câu | Kiểm tra vấn đề gì | Trả lời mục |
|---|---|---|---|
| 1 | **Q01** | Đúng DB, chế độ chỉ đọc đã bật | Điều kiện an toàn |
| 2 | **Q02** | Tổ chức nào có dữ liệu kế toán, để khoanh phạm vi | A1–A5 |
| 3 | **Q03** | Sổ quỹ đang đặt tên gì, số dư đầu kỳ, từ ngày nào | A1, câu II.4 |
| 4 | **Q04** | Số dư đầu kỳ bị đổi mấy lần | A1 |
| 5 | **Q05** | Sổ quỹ đang cộng tiền **của những tài khoản nào**. Từ 2 dòng trở lên là trộn tài khoản | A1, **L1** |
| 6 | **Q06** | Con số đúng như app đang hiện (Sổ quỹ, Kế toán nhanh) | A1, **L2**, câu II.5 |
| 7 | **Q07** | Đã khai báo những tài khoản nào, loại chủ, cách tính vào sổ, số dư đầu kỳ, còn gì "chưa xác định" | **A2**, câu II.1, II.6 |
| 8 | **Q08** | Bao nhiêu khoản tiền thiếu tài khoản, tổng vào/ra, theo nghiệp vụ, đã ghép sao kê chưa | **A3**, **L3** |
| 9 | **Q09** | Nghi ghi trùng: nhập tay rồi lại tạo từ sao kê | A3, R4 |
| 10 | **Q10** | Bao nhiêu khoản có ô số dư ACB tự gõ | A3 |
| 11 | **Q11** | Sao kê từng tài khoản: nhập tay hay tự động, đã xác minh chưa, chưa phân loại, chưa ghi sổ, khoảng ngày, dòng nhập kiểu cũ | **A4**, G1 |
| 12 | **Q12** | Sao kê theo nhãn: tiền cấp, chi phí, mua hàng, tạm ứng, chuyển nội bộ | A4, L6 |
| 13 | **Q13** | **Số dư ngân hàng** gần nhất từng tài khoản (theo sao kê) | A4, chỉ tiêu E |
| 14 | **Q14** | Chuỗi số dư có bị đứt không (dấu hiệu sót giao dịch) | A4 |
| 15 | **Q15** | Dòng sao kê nghi trùng | A4 |
| 16 | **Q16** | Lịch sử nhập file sao kê | A4 |
| 17 | **Q17** | Tiền cấp đã ghép: số khoản, tổng, chiều, bằng chứng | **A5** |
| 18 | **Q18** | Tiền cấp có bị tính thành thu/chi không (đúng phải là 0) | A5 |
| 19 | **Q19** | Dòng tiền cấp chưa được ghép | A5 |
| 20 | **Q20** | Hai cách tính "đã cấp" và "đã chi" ra số nào | **L4, L5** |
| 21 | **Q21** | Hồ sơ chuyển nội bộ, hồ sơ đang chờ duyệt | **L6, L7** |
| 22 | **Q22** | Có kết nối ngân hàng nào không (chỉ trạng thái) | Bối cảnh |
| 23 | **Q23** | Số người theo vai trò tài chính | Bối cảnh (phân quyền) |

---

## 4. Những gì cần gửi lại để hoàn thiện báo cáo 32

**A. Kết quả truy vấn**
- Gửi 23 bảng kết quả, Q01–Q23, dạng CSV hoặc ảnh chụp, đặt tên theo mã câu.
- Mã tổ chức (cột `org`) có thể che đi nếu muốn. Chỉ cần giữ được việc biết các dòng cùng một tổ chức.
- Câu nào lỗi thì gửi nguyên văn dòng lỗi.

**B. Câu trả lời nghiệp vụ** (từ mục 10 của báo cáo 32; không cần số tài khoản đầy đủ)
1. **Q2:** 4 số cuối tài khoản **người cấp** và tài khoản **kế toán**. Có định nhập sao kê tài khoản người cấp không? Nếu không, có chấp nhận xác minh tiền cấp chỉ bằng chân nhận (kèm ảnh hoặc nội dung chuyển khoản) không?
2. **Q3:** ngày bắt đầu theo dõi tài khoản kế toán, số dư đầu kỳ theo sao kê, và trong đó bao nhiêu là tiền công ty.
3. **Q4:** bản chất khoản cấp: góp vốn, cho công ty mượn, hay tiền của chủ giao kế toán quản lý (hoặc "chưa quyết").
4. **Q5:** kế toán có giao dịch riêng trên tài khoản nhận tiền không?
5. **Q6:** có chi tiền mặt không? Có khi nào kế toán hoàn tiền lại cho người cấp không?
6. **Q7:** ẩn luồng "gửi duyệt" cho khoản thường (chỉ giữ cho lương) được không?
7. **Q8:** có đổi Sổ quỹ ACB cũ thành sổ chỉ đọc "trước ngày …" không, và ngày đó là ngày nào?

**Không** gửi: mật khẩu, connection string, service role key, số tài khoản đầy đủ, sao kê gốc có thông tin người khác.

Có đủ A và B, tôi sẽ cập nhật mục 2 (Production Data Audit) và mục 3 (L1–L7: số lượng, giá trị, có ảnh hưởng thật hay không) của báo cáo 32, và gắn nhãn **[PROD]** cho từng kết luận đã được dữ liệu xác minh. Việc này vẫn không sửa code hay dữ liệu, cho tới khi bạn cho phép.

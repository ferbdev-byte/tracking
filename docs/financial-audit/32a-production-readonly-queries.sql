-- =============================================================================================
-- 32a — CÁC CÂU SELECT KIỂM TOÁN (A1–A5, L1–L7) CHO BÁO CÁO 32
-- CHƯA AI CHẠY. Chủ doanh nghiệp xem trước, rồi tự chạy từng câu theo hướng dẫn 32c.
--
-- File này CHỈ có SELECT. Không có INSERT/UPDATE/DELETE/DDL, không có CREATE/GRANT/ALTER,
-- không gọi hàm có tác dụng phụ, không dùng FOR UPDATE / FOR SHARE.
-- Lệnh tạo role chỉ đọc nằm ở file RIÊNG 32b (không chạy khi chưa duyệt).
--
-- Mỗi câu Qxx chạy độc lập. Trước MỖI câu, chạy kèm 3 dòng bảo vệ (xem 32c, mục 2):
--   SET statement_timeout = '15s';
--   SET lock_timeout = '2s';
--   SET default_transaction_read_only = on;
--
-- Dữ liệu trả về: số tiền, ngày, trạng thái, 4 số cuối tài khoản. Không có mật khẩu, token,
-- số tài khoản đầy đủ, email, số điện thoại, tên người dùng.
-- =============================================================================================


-- Q01 · Môi trường và chế độ chỉ đọc ------------------------------------------------------------
-- Kiểm tra: đúng database production; dòng read_only phải là "on" (3 dòng bảo vệ đã có hiệu lực).
SELECT current_database() AS db,
       current_setting('transaction_read_only') AS read_only,
       current_setting('statement_timeout') AS statement_timeout,
       now() AS checked_at;


-- Q02 · Tổ chức nào có dữ liệu kế toán ---------------------------------------------------------
-- Kiểm tra: tổ chức (chỉ mã, không tên) và số hồ sơ / dòng sao kê, để biết phạm vi kiểm toán.
SELECT o."id" AS org,
       (SELECT COUNT(*) FROM "AccountingEntry" e WHERE e."organizationId" = o."id")::int AS entries,
       (SELECT COUNT(*) FROM "AccountingBankTransaction" b WHERE b."organizationId" = o."id")::int AS bank_lines
FROM "Organization" o
ORDER BY entries DESC;


-- Q03 · [A1] Sổ quỹ ACB (cơ chế A) ------------------------------------------------------------
-- Kiểm tra: sổ quỹ thuộc tổ chức nào, tên tài khoản đang lưu (chữ số bị che, chỉ giữ 4 số cuối),
-- số dư đầu kỳ, ngày bắt đầu.
SELECT c."organizationId" AS org,
       regexp_replace(c."account", '\d(?=\d{4})', '•', 'g') AS account_label,
       c."openingBalance"::text AS opening_balance,
       c."openingDate"::text AS opening_date,
       c."updatedAt" AS last_changed
FROM "AccountingCashbook" c;


-- Q04 · [A1] Lịch sử đổi số dư đầu kỳ của sổ quỹ ---------------------------------------------
-- Kiểm tra: số dư đầu kỳ đã bị đổi bao nhiêu lần, lần đầu và lần cuối khi nào.
SELECT h."organizationId" AS org, COUNT(*)::int AS changes,
       MIN(h."createdAt") AS first_change, MAX(h."createdAt") AS last_change
FROM "AccountingCashbookHistory" h
GROUP BY h."organizationId";


-- Q05 · [A1, L1] Sổ quỹ đang cộng tiền của những tài khoản nào --------------------------------
-- Kiểm tra: đúng các khoản mà công thức sổ quỹ (cashbook.ts currentBalance) đang cộng, TÁCH theo
-- tài khoản mà mỗi khoản đi qua. Có từ 2 dòng tài khoản trở lên = sổ quỹ đang trộn nhiều tài khoản (L1).
SELECT c."organizationId" AS org,
       CASE WHEN m."accountId" IS NULL THEN '(không gắn tài khoản)' ELSE COALESCE(a."accountLast4", '(tài khoản chưa có 4 số cuối)') END AS moved_through,
       COUNT(m."id")::int AS movements,
       COALESCE(SUM(m."amount") FILTER (WHERE m."direction" = 'IN'), 0)::text AS money_in,
       COALESCE(SUM(m."amount") FILTER (WHERE m."direction" = 'OUT'), 0)::text AS money_out
FROM "AccountingCashbook" c
JOIN "AccountingMovement" m
  ON m."organizationId" = c."organizationId" AND m."method" = 'BANK' AND m."kind" <> 'REVERSAL' AND m."date" >= c."openingDate"
 AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId" = m."id")
LEFT JOIN "AccountingAccount" a ON a."id" = m."accountId"
GROUP BY 1, 2
ORDER BY 1, 2;


-- Q06 · [A1, L2] Con số mà Sổ quỹ ACB và Kế toán nhanh đang hiển thị ------------------------
-- Kiểm tra: tính lại đúng số dư app đang hiện, để so với số dư ngân hàng ở Q13.
SELECT c."organizationId" AS org,
       (c."openingBalance" + COALESCE((
          SELECT SUM(CASE WHEN m."direction" = 'IN' THEN m."amount" ELSE -m."amount" END)
          FROM "AccountingMovement" m
          WHERE m."organizationId" = c."organizationId" AND m."method" = 'BANK' AND m."kind" <> 'REVERSAL' AND m."date" >= c."openingDate"
            AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId" = m."id")), 0))::text AS balance_shown_by_app
FROM "AccountingCashbook" c;


-- Q07 · [A2] Danh mục tài khoản (cơ chế B) ---------------------------------------------------
-- Kiểm tra: bao nhiêu tài khoản đã khai báo, 4 số cuối, loại chủ (holderType), cách tính vào sổ
-- (bookTreatment), số dư đầu kỳ, ngày bắt đầu, tài khoản nào còn "chưa xác định".
SELECT a."organizationId" AS org, a."accountLast4" AS last4, a."type", a."bankName",
       a."holderType", a."bookTreatment",
       a."openingBalance"::text AS opening_balance, a."openingDate"::text AS opening_date,
       a."isActive", a."createdAt",
       (a."holderType" = 'UNSPECIFIED') AS holder_unspecified,
       (a."bookTreatment" = 'UNDECIDED') AS treatment_undecided
FROM "AccountingAccount" a
ORDER BY a."createdAt";


-- Q08 · [A3, L3] Khoản tiền có / thiếu tài khoản, theo nghiệp vụ ---------------------------
-- Kiểm tra: tổng khoản BANK/CASH; số khoản có và thiếu accountId; tổng tiền vào/ra của khoản thiếu;
-- theo loại hồ sơ và trạng thái; bao nhiêu khoản đã được ghép với dòng sao kê.
SELECT m."method", (m."accountId" IS NULL) AS no_account, m."kind" AS movement_kind,
       e."kind" AS entry_kind, e."status" AS entry_status,
       COUNT(*)::int AS movements,
       COALESCE(SUM(m."amount") FILTER (WHERE m."direction" = 'IN'), 0)::text AS money_in,
       COALESCE(SUM(m."amount") FILTER (WHERE m."direction" = 'OUT'), 0)::text AS money_out,
       MIN(m."date")::text AS first_date, MAX(m."date")::text AS last_date,
       COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId" = m."id"))::int AS matched_to_bank_line
FROM "AccountingMovement" m
JOIN "AccountingEntry" e ON e."id" = m."entryId" AND e."organizationId" = m."organizationId"
GROUP BY 1, 2, 3, 4, 5
ORDER BY 1, 2, 3, 4, 5;


-- Q09 · [A3, R4] Nghi ghi trùng một khoản chi ------------------------------------------------
-- Kiểm tra: khoản BANK chưa đối soát có CÙNG ngày, số tiền, chiều với một dòng sao kê đã gắn với
-- khoản KHÁC (ví dụ nhập tay rồi lại tạo từ sao kê). Chỉ là "nghi", phải xem từng trường hợp.
SELECT COUNT(*)::int AS suspected_duplicates, COALESCE(SUM(m."amount"), 0)::text AS amount
FROM "AccountingMovement" m
JOIN "AccountingBankTransaction" b
  ON b."organizationId" = m."organizationId" AND b."date" = m."date" AND b."amount" = m."amount" AND b."direction" = m."direction"
 AND b."movementId" IS NOT NULL AND b."movementId" <> m."id"
WHERE m."method" = 'BANK' AND m."kind" <> 'REVERSAL'
  AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" x WHERE x."movementId" = m."id")
  AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId" = m."id");


-- Q10 · [A3] Số khoản có ô "số dư ACB sau giao dịch" do kế toán tự gõ (cơ chế A) ----------
SELECT COUNT(*)::int AS movements_with_typed_bank_balance, MAX(m."date")::text AS last_date
FROM "AccountingMovement" m
WHERE m."bankBalanceAfter" IS NOT NULL;


-- Q11 · [A4, G1] Sao kê theo tài khoản và theo mức xác minh --------------------------------
-- Kiểm tra: mỗi tài khoản có bao nhiêu dòng; nhập tay (MANUAL) hay từ ngân hàng (PROVIDER); đã xác minh
-- hay chưa; tiền vào/ra; chưa phân loại; đã phân loại mà chưa ghi sổ; đã ghi sổ; khoảng ngày.
-- Dòng "(không gắn tài khoản)" = dòng nhập kiểu cũ (G1).
SELECT CASE WHEN b."accountId" IS NULL THEN '(không gắn tài khoản)' ELSE COALESCE(a."accountLast4", '(chưa có 4 số cuối)') END AS last4,
       b."source", b."verification", b."visibility", b."isSandbox", b."scope",
       COUNT(*)::int AS lines,
       COALESCE(SUM(b."amount") FILTER (WHERE b."direction" = 'IN'), 0)::text AS money_in,
       COALESCE(SUM(b."amount") FILTER (WHERE b."direction" = 'OUT'), 0)::text AS money_out,
       COUNT(*) FILTER (WHERE b."classification" = 'UNCLASSIFIED')::int AS unclassified,
       COUNT(*) FILTER (WHERE b."movementId" IS NULL AND b."classification" IN ('REVENUE','EXPENSE','PURCHASE','ADVANCE'))::int AS classified_not_booked,
       COUNT(*) FILTER (WHERE b."movementId" IS NOT NULL)::int AS booked_or_matched,
       MIN(b."date")::text AS first_date, MAX(b."date")::text AS last_date
FROM "AccountingBankTransaction" b
LEFT JOIN "AccountingAccount" a ON a."id" = b."accountId"
GROUP BY 1, 2, 3, 4, 5, 6
ORDER BY 1, 2, 3;


-- Q12 · [A4, L6] Dòng sao kê theo nhãn phân loại -------------------------------------------
-- Kiểm tra: mỗi tài khoản có bao nhiêu tiền cấp (FUNDING), chi phí, mua hàng, tạm ứng, chuyển nội bộ, chưa phân loại.
SELECT CASE WHEN b."accountId" IS NULL THEN '(không gắn tài khoản)' ELSE COALESCE(a."accountLast4", '(chưa có 4 số cuối)') END AS last4,
       b."classification", b."direction",
       COUNT(*)::int AS lines, SUM(b."amount")::text AS amount
FROM "AccountingBankTransaction" b
LEFT JOIN "AccountingAccount" a ON a."id" = b."accountId"
WHERE b."isSandbox" = FALSE
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3;


-- Q13 · [A4, E] Số dư ngân hàng gần nhất theo sao kê ------------------------------------------
-- Kiểm tra: số dư DO NGÂN HÀNG BÁO trên dòng sao kê mới nhất của từng tài khoản, kèm ngày và nguồn.
SELECT DISTINCT ON (b."accountId")
       a."accountLast4" AS last4, b."date"::text AS as_of, b."balanceAfter"::text AS bank_balance, b."source"
FROM "AccountingBankTransaction" b
JOIN "AccountingAccount" a ON a."id" = b."accountId"
WHERE b."balanceAfter" IS NOT NULL AND b."isSandbox" = FALSE
ORDER BY b."accountId", COALESCE(b."occurredAt", b."date"::timestamptz) DESC, b."id" DESC;


-- Q14 · [A4] Chỗ đứt chuỗi số dư (dấu hiệu sót giao dịch) -----------------------------------
-- Kiểm tra: số lần số dư ngân hàng của một dòng KHÔNG bằng dòng trước cộng/trừ số tiền. 0 là tốt.
SELECT a."accountLast4" AS last4, COUNT(*)::int AS balance_breaks
FROM (
  SELECT b."accountId", b."balanceAfter", b."amount", b."direction",
         LAG(b."balanceAfter") OVER (PARTITION BY b."accountId" ORDER BY COALESCE(b."occurredAt", b."date"::timestamptz), b."id") AS prev
  FROM "AccountingBankTransaction" b
  WHERE b."balanceAfter" IS NOT NULL AND b."isSandbox" = FALSE AND b."accountId" IS NOT NULL
) t
JOIN "AccountingAccount" a ON a."id" = t."accountId"
WHERE t.prev IS NOT NULL AND t.prev + CASE WHEN t."direction" = 'IN' THEN t."amount" ELSE -t."amount" END <> t."balanceAfter"
GROUP BY 1;


-- Q15 · [A4] Dòng sao kê nghi trùng -----------------------------------------------------------
-- Kiểm tra: nhóm dòng cùng tài khoản, ngày, số tiền, chiều và nội dung xuất hiện nhiều hơn 1 lần.
SELECT CASE WHEN d."accountId" IS NULL THEN '(không gắn tài khoản)' ELSE COALESCE(a."accountLast4", '(chưa có 4 số cuối)') END AS last4,
       COUNT(*)::int AS duplicate_groups, SUM(d.n - 1)::int AS extra_lines
FROM (
  SELECT b."accountId", COUNT(*) AS n
  FROM "AccountingBankTransaction" b
  WHERE b."isSandbox" = FALSE
  GROUP BY b."accountId", b."date", b."amount", b."direction", b."description"
  HAVING COUNT(*) > 1
) d
LEFT JOIN "AccountingAccount" a ON a."id" = d."accountId"
GROUP BY 1;


-- Q16 · [A4] Lịch sử nhập file sao kê theo tài khoản -----------------------------------------
SELECT a."accountLast4" AS last4, COUNT(*)::int AS files,
       SUM(i."imported")::int AS rows_imported, SUM(i."duplicate")::int AS rows_skipped_as_duplicate,
       MIN(i."createdAt") AS first_import, MAX(i."createdAt") AS last_import
FROM "AccountingBankImport" i
JOIN "AccountingAccount" a ON a."id" = i."accountId"
GROUP BY 1;


-- Q17 · [A5] Tiền cấp đã ghép, theo trạng thái và chiều -------------------------------------
-- Kiểm tra: số khoản cấp, tổng tiền theo trạng thái; tài khoản chân ra / chân vào; khoản không có bằng chứng
-- mạnh (cùng mã tham chiếu ngân hàng); có khoản nào ghép sai chiều không (phải luôn là 0).
SELECT f."status", COUNT(*)::int AS transfers, SUM(f."amount")::text AS amount,
       ao."accountLast4" AS out_last4, ai."accountLast4" AS in_last4,
       COUNT(*) FILTER (WHERE NOT (f."evidence" @> '[{"code":"SAME_BANK_REFERENCE"}]'::jsonb))::int AS without_strong_evidence,
       COUNT(*) FILTER (WHERE f."outTxId" IS NOT NULL AND o."direction" IS DISTINCT FROM 'OUT')::int AS wrong_out_direction,
       COUNT(*) FILTER (WHERE f."inTxId" IS NOT NULL AND i."direction" IS DISTINCT FROM 'IN')::int AS wrong_in_direction
FROM "AccountingFundingTransfer" f
LEFT JOIN "AccountingBankTransaction" o ON o."id" = f."outTxId"
LEFT JOIN "AccountingAccount" ao ON ao."id" = o."accountId"
LEFT JOIN "AccountingBankTransaction" i ON i."id" = f."inTxId"
LEFT JOIN "AccountingAccount" ai ON ai."id" = i."accountId"
GROUP BY 1, 4, 5
ORDER BY 1;


-- Q18 · [A5] Tiền cấp bị tính đồng thời là thu/chi ------------------------------------------
-- Kiểm tra: chân của một khoản cấp mà cũng đã đối soát hoặc sinh hồ sơ thu/chi. Phải là 0.
SELECT COUNT(*)::int AS funding_legs_also_booked
FROM "AccountingFundingTransfer" f
JOIN "AccountingBankTransaction" b ON b."id" IN (f."outTxId", f."inTxId")
WHERE b."movementId" IS NOT NULL;


-- Q19 · [A5] Dòng gắn nhãn tiền cấp (FUNDING) nhưng chưa thuộc khoản cấp nào --------------
SELECT CASE WHEN b."accountId" IS NULL THEN '(không gắn tài khoản)' ELSE COALESCE(a."accountLast4", '(chưa có 4 số cuối)') END AS last4,
       COUNT(*)::int AS lines, SUM(b."amount")::text AS amount
FROM "AccountingBankTransaction" b
LEFT JOIN "AccountingAccount" a ON a."id" = b."accountId"
WHERE b."classification" = 'FUNDING' AND b."isSandbox" = FALSE
  AND NOT EXISTS (SELECT 1 FROM "AccountingFundingTransfer" f WHERE b."id" IN (f."outTxId", f."inTxId"))
GROUP BY 1;


-- Q20 · [L4, L5] Hai định nghĩa "đã cấp" và "đã chi" trên cùng dữ liệu -----------------------
-- Kiểm tra: hai màn Dòng tiền và Báo cáo chủ đang tính "đã cấp", "đã chi" ra số nào (toàn thời gian, dữ liệu thật).
SELECT
 (SELECT COALESCE(SUM(f."amount"), 0) FROM "AccountingFundingTransfer" f WHERE f."status" = 'CONFIRMED')::text AS funded_cashflow_screen,
 (SELECT COALESCE(SUM(b."amount"), 0) FROM "AccountingBankTransaction" b JOIN "AccountingAccount" a ON a."id" = b."accountId"
   WHERE b."direction" = 'IN' AND b."classification" = 'FUNDING' AND a."bookTreatment" = 'COMPANY' AND b."isSandbox" = FALSE AND b."visibility" = 'SHARED')::text AS funded_owner_report,
 (SELECT COALESCE(SUM(b."amount"), 0) FROM "AccountingBankTransaction" b JOIN "AccountingAccount" a ON a."id" = b."accountId"
   WHERE b."direction" = 'OUT' AND a."bookTreatment" = 'COMPANY' AND b."isSandbox" = FALSE AND b."visibility" = 'SHARED'
     AND (b."classification" = 'EXPENSE' OR b."movementId" IS NOT NULL))::text AS spent_cashflow_screen,
 (SELECT COALESCE(SUM(b."amount"), 0) FROM "AccountingBankTransaction" b JOIN "AccountingAccount" a ON a."id" = b."accountId"
   WHERE b."direction" = 'OUT' AND a."bookTreatment" = 'COMPANY' AND b."isSandbox" = FALSE AND b."visibility" = 'SHARED'
     AND b."classification" IN ('EXPENSE','PURCHASE','ADVANCE'))::text AS spent_owner_report;


-- Q21 · [L6, L7] Hồ sơ theo loại, trạng thái, cách ghi ---------------------------------------
-- Kiểm tra: có hồ sơ chuyển nội bộ (TRANSFER_OUT/IN) không; bao nhiêu hồ sơ đang SUBMITTED (chờ duyệt);
-- bao nhiêu ghi trực tiếp (postedDirectly).
SELECT e."kind", e."status", e."postedDirectly",
       COUNT(*)::int AS entries, SUM(e."amount")::text AS amount,
       MIN(e."date")::text AS first_date, MAX(e."date")::text AS last_date
FROM "AccountingEntry" e
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3;


-- Q22 · Bối cảnh: kết nối ngân hàng (KHÔNG đọc cột token/secret) ----------------------------
SELECT c."provider", c."environment", c."status", c."shareScope", a."accountLast4" AS last4
FROM "BankConnection" c
LEFT JOIN "AccountingAccount" a ON a."id" = c."accountId";


-- Q23 · Bối cảnh: số người theo vai trò tài chính (chỉ đếm, không tên) -----------------------
SELECT u."role", COUNT(*)::int AS users, COUNT(*) FILTER (WHERE u."isActive")::int AS active
FROM "User" u
WHERE u."role" IN ('ACCOUNTANT', 'SUPER_ADMIN', 'IT')
GROUP BY 1;

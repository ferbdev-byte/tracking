# Chạy bài kiểm tự động (CI)

GitHub Actions đang tắt vì lỗi thanh toán. Sửa xong thanh toán thì bật bằng 3 bước:

1. `mkdir -p .github/workflows && cp docs/ci/tracking-ci.yml .github/workflows/kiem-thu.yml`
2. `git checkout -b bat-ci && git add .github/workflows/kiem-thu.yml && git commit -m "Bật CI chạy hết bài kiểm" && git push -u origin bat-ci`
3. Mở PR từ nhánh `bat-ci`, chờ dòng "Kiểm thử" xanh rồi gộp.

## Lệnh chạy tay

`npm run test:all` ở gốc kho chạy hết bài kiểm của máy chủ, web và app. Muốn chạy một phần:

- `npm run test:all -- payroll`: chỉ tệp có chữ "payroll" trong tên.
- `npm run test:all -- --app=web-admin`: chỉ phần web.

Kết quả mỗi tệp là PASS, FAIL hay SKIP. SKIP luôn ghi lý do:

- `cần P0_REALDB_URL` hay `cần TEST_DATABASE_URL`: bài cần Postgres thử nghiệm. CI chưa có Postgres nên các bài này chưa chạy trên CI.
- `thiếu PGlite`, `thiếu lucide-react`: hai thư viện chỉ bài kiểm dùng, không nằm trong `package-lock.json`. Cài vào một thư mục ngoài kho rồi trỏ tới bằng đường dẫn đầy đủ:

  ```
  T="$(cd .. && pwd)/test-tools" && npm install --prefix "$T" --legacy-peer-deps @electric-sql/pglite@0.5.13 lucide-react
  ACCOUNTING_TEST_PGLITE="$T/node_modules/@electric-sql/pglite" NODE_PATH="$T/node_modules" npm run test:all
  ```

- `thiếu better-sqlite3 đã biên dịch`: máy chạy Node khác 22 nên thư viện chưa dựng được. Dùng Node 22 như `engines` ghi.

Trên CI, thiếu thư viện kiểm là FAIL chứ không SKIP (`TEST_ALL_REQUIRE_TOOLS=1`).

Lệnh này luôn thay `DATABASE_URL` và `DIRECT_URL` bằng một địa chỉ không có thật. Nhờ vậy bài kiểm nào sót chỗ chưa giả lập cũng không chạm được database thật ghi trong `apps/api-server/.env`.

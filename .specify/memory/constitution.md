# Điều lệ dự án Bảo Long Scrap (FieldPulse)

Điều lệ này tóm lược `CLAUDE.md` ở gốc repo để các bước spec-kit (`/speckit-specify`, `/speckit-plan`,
`/speckit-tasks`, `/speckit-analyze`, `/speckit-implement`) kiểm từng đặc tả, kế hoạch và danh sách việc.
`CLAUDE.md` là nguồn gốc; nếu hai bên khác nhau thì `CLAUDE.md` thắng (xem mục Quản trị điều lệ).

## Nguyên tắc cốt lõi

### I. Hiểu đúng trước khi sửa

Đọc code và trạng thái thật trước, không đoán, và ghi rõ giả định.

- Trước khi sửa phải xem `git status`, nhánh, commit, worktree đang đứng; đọc file sẽ sửa và những chỗ
  gọi tới nó; đọc đặc tả mới nhất của phần việc (`docs/`, báo cáo giai đoạn trước, ghi chú bộ nhớ).
  Hai tài liệu mâu thuẫn thì tài liệu mới hơn thắng.
- Phải dùng lại mẫu sẵn có: web gọi API bằng `authFetch`; tiền đi qua `services/accounting/workflow.ts`;
  thông báo dùng bảng `Notification` và `deliverPushNotification`.
- Có nhiều cách hiểu thì chọn cách an toàn nhất cho tiền và quyền, làm, rồi ghi giả định vào tóm tắt.
  Chỉ đưa ra các lựa chọn khi lựa chọn đó làm thay đổi tiền, quyền hoặc dữ liệu đã phát hành.
- Thấy cách đơn giản hơn yêu cầu thì nói ra kèm lý do, không âm thầm làm khác.
- Chỉ dừng lại hỏi khi: yêu cầu mâu thuẫn hoặc thiếu thông tin có thể làm sai tiền, lương, quyền;
  cần quyền truy cập hoặc bí mật chỉ chủ dự án có; test fail mà không tự sửa được.

Lý do: phần lớn lỗi trước đây đến từ làm theo trí nhớ thay vì đọc code. Phép thử: mọi giả định quan
trọng đều có trong tóm tắt cuối việc.

### II. Đơn giản trước, dùng lại cái đã có

Ít code nhất mà giải đúng vấn đề. Người dùng thao tác đơn giản, hệ thống lo phần phức tạp. Không bao giờ
đơn giản hóa bằng cách bỏ kiểm soát.

- Không thêm tính năng ngoài yêu cầu, không tạo lớp trừu tượng cho code chỉ dùng một lần, không thêm
  "cấu hình cho linh hoạt" khi chưa ai cần. 200 dòng mà 50 dòng làm được thì viết lại.
- Không dựng hệ thống thứ hai: không database vận hành thứ hai, không hệ thống thông báo thứ hai,
  không microservice, không Kafka, Redis, Kubernetes.
- Ghi tiền luôn qua hàm nghiệp vụ sẵn có (`workflow.create` / `transition` / `pay`…), không INSERT
  thẳng vào bảng tiền.
- Không xử lý lỗi cho tình huống không thể xảy ra. Riêng đường ghi tiền bắt buộc có chốt chặn ở
  database (CHECK, unique index, khóa advisory).
- Giao diện: việc thường gặp chỉ một màn hình, không form nhiều bước cho việc đơn giản; không hỏi lại
  thông tin database đã có (chọn người từ danh sách, ngày mặc định hôm nay, mã hồ sơ và mã phiếu tự
  sinh); thông tin phụ để trong "Thêm chi tiết"; hướng dẫn một hai câu ngay tại màn.

Phép thử: kỹ sư giỏi không thấy phức tạp quá; kế toán mới làm được mà không cần IT.

### III. Sửa đúng chỗ, giữ nguyên việc của người khác

Chỉ chạm vào chỗ cần chạm, chỉ dọn những gì mình làm ra.

- Mỗi việc lớn làm trong worktree và nhánh riêng. Không reset, stash, clean, đổi nhánh hay ghi đè
  worktree của việc khác (cây chính `Desktop\tracking`, các worktree `C:\Users\CUONG\w1*`,
  `tracking-baseline`, `tracking-refactor`).
- Chỉ `git add` từng file mình sửa. Không bao giờ commit `apps/mobile/google-services.json`, các file
  `.env*`, migration `20261111090000_accounting_personal_split`.
- File tạm để trong `scratch/` hoặc thư mục scratchpad của phiên và xóa khi xong; file phải tạm đặt
  vào `public/` để thử thì xóa ngay sau khi thử.
- Không tiện tay sửa code, comment hay định dạng bên cạnh; không refactor thứ không hỏng.
- Theo phong cách sẵn có: mọi câu SQL có `organizationId`; route kế toán bọc trong `safe()`; tên biến,
  hàm, file bằng tiếng Anh; chữ trên giao diện bằng tiếng Việt; comment theo ngôn ngữ file đang dùng
  (mặc định tiếng Anh); giữ nguyên kiểu xuống dòng của file (nhiều file là CRLF).
- Sửa bằng script phải neo vào chuỗi chính xác và dừng hẳn nếu không tìm thấy. Nội dung nhiều dòng có
  dấu nháy viết bằng công cụ Write/Edit, không dùng heredoc của shell.
- Code chết không liên quan thì ghi ra, không xóa; code thừa do chính mình tạo ra thì xóa.
- Cố ý đổi chữ trên giao diện thì sửa luôn các test khớp đúng chữ đó, trong cùng commit.

Phép thử: mọi dòng trong diff giải thích được bằng yêu cầu.

### IV. Làm theo mục tiêu kiểm chứng được

Biến việc thành tiêu chí đạt hoặc không đạt, lặp lại đến khi có bằng chứng từ đúng môi trường.

- "Thêm kiểm tra" → viết test cho dữ liệu sai rồi làm cho test đạt. "Sửa lỗi" → viết test tái hiện lỗi
  rồi làm cho test đạt. "Đổi giao diện" → test phần logic, thử trên trình duyệt với dữ liệu thật,
  chụp màn hình.
- Việc liên quan tiền hoặc quyền phải có test HTTP trên Postgres thật đủ các trường hợp: đúng người,
  sai người (403), khác tổ chức (404), bấm hai lần, gửi đồng thời.
- Kế hoạch nhiều bước ghi theo dạng `1. [Bước] → kiểm: [test / lệnh / ảnh chụp]`.
- API: test HTTP chỉ chạy trên database cục bộ có tên chứa `p0test` (biến `P0_REALDB_URL`). Đường ghi
  tiền phải được kiểm trên schema dựng từ migration (PGlite fixture hoặc `migrate deploy`), không chỉ
  trên `db push`.
- Web: chạy cả bộ `npm test` (bộ này dừng ở test lỗi đầu tiên, nên chạy riêng các test phía sau và các
  test ngoài chuỗi), typecheck và `npm run build`; thử bằng trình duyệt tích hợp tại
  `http://localhost:<port>`, không dùng 127.0.0.1.
- Mobile: dùng `tests/*.cjs` và `npx tsc --noEmit` (app không chạy được trên Expo web); camera, push,
  chạy nền và APK chỉ được ghi "đạt" khi đã thử trên thiết bị hoặc emulator.
- Test lỗi phải chạy lại trên commit gốc để tách lỗi cũ khỏi lỗi mới. Không tắt kiểm tra hay viết test
  giả để test qua.

Phép thử: mỗi chữ "đạt" trong báo cáo dẫn tới một lệnh đã chạy hoặc một ảnh chụp.

### V. Tiền và dữ liệu nhạy cảm (KHÔNG THƯƠNG LƯỢNG)

Mỗi khoản tiền được ghi đúng một lần, đúng người, đúng tổ chức, có lịch sử. Đây là hệ thống kế toán và
lương thật; hệ thống không chuyển tiền ngân hàng, chỉ ghi lại việc người dùng đã làm bên ngoài.

- Mọi thao tác ghi phải gửi lại được mà không tạo bản thứ hai: id tạo một lần ở phía người dùng hoặc
  `stableId` (sha256); `ON CONFLICT` hoặc unique index; `pg_advisory_xact_lock` cho thao tác hàng loạt.
- Không ghi đè tiền đã ghi: sửa sai bằng điều chỉnh hoặc bút toán đảo có người duyệt; phiếu lương đã
  phát hành không bao giờ bị sửa; ứng lương không bị trừ hai lần.
- Mỗi lần ghi để lại `AccountingHistory` hoặc `AuditLog`: ai, lúc nào, từ nguồn nào.
- Chỉ báo thành công khi backend đã xác nhận. Không ghi "Đã nhận tiền" hay "đã chuyển khoản" khi chưa
  có bằng chứng.
- Mọi truy vấn lọc theo `organizationId`; không truy cập chéo tổ chức. Không nới quyền cho tiện giao
  diện; không hardcode role hay id tổ chức.
- Đúng vai trò: ACCOUNTANT ghi sổ và chuẩn bị lương nhưng không tự duyệt hay phát hành lương;
  SUPER_ADMIN duyệt; IT chỉ lo kỹ thuật, không có quyền tài chính; nhân viên chỉ thấy dữ liệu của mình.
- Chứng từ, lương và giao dịch tài khoản cá nhân không lộ qua URL, thông báo push hay log. Log ghi mẫu
  route, không ghi giá trị.
- Không tự đoán ai sở hữu tài khoản ngân hàng; không tạo tài khoản ngân hàng giả trên production; không
  cấu hình ACB hay SePay khi chưa có yêu cầu mới.
- Chữ trên giao diện: không dùng "sếp", "co-founder", "đồng sáng lập"; tên người cấp tiền lấy từ hồ sơ
  FUNDING_SOURCE, chưa thiết lập thì ghi "Người cấp tiền"; không dùng mã S1–S11 làm nhãn; phân biệt rõ
  Đã lưu hồ sơ · Đã ghi nhận · Đã ghi tiền · Đã đối soát ngân hàng.

Phép thử: bấm hai lần, mất mạng rồi gửi lại, hai người làm cùng lúc thì sổ vẫn chỉ có một bản ghi.

### VI. Production, bí mật và triển khai (KHÔNG THƯƠNG LƯỢNG)

Được tự push, deploy và chạy migration production, nhưng bước nào cũng phải quay lại được và không đụng
tới bí mật.

- Bí mật: không đọc, in, chép hay commit bí mật trong `.env` hoặc trên dashboard; không chạy prisma hay
  test với `DATABASE_URL` mặc định (dùng database thử nghiệm và `apps/api-server/scripts/safe-prisma.js`);
  không yêu cầu chủ gửi mật khẩu, khóa hay connection string qua chat (chủ tự gõ vào ô nhập ẩn trong
  terminal); bí mật đã xuất hiện trong chat thì không dùng lại, đề nghị chủ tạo bí mật mới.
- Migration: chỉ thêm, không sửa hay xóa dữ liệu cũ; chạy lại không lỗi (`IF NOT EXISTS`); bảng mới bật
  RLS; kiểm dữ liệu cũ có vi phạm ràng buộc mới không; có sẵn cách quay lại; chạy thử trên database thử
  nghiệm trước, kể cả database dựng từ migration (script e2e có thể chưa có migration mới: chạy tay).
- Backup production trước khi migrate bằng `C:\FP-backup-tools\chay-backup.sh` (chủ gõ connection string
  và passphrase vào ô ẩn); có tệp backup và mã SHA-256 rồi mới migrate. Chưa có xác nhận thật thì không
  ghi là đã sao lưu lên Google Drive hay SSD.
- Thứ tự triển khai: push `main` → trên Render bấm Manual Deploy → "Deploy latest commit" (bước build
  chạy `prisma migrate deploy`) → kiểm tra API đã chạy → Vercel tự deploy web từ cùng lần push. Web cần
  API mới thì API phải lên trước.
- Quay lại: web `npx vercel@latest promote <deployment-url> --yes`; API deploy lại commit trước trên
  Render; migration chỉ thêm nên code cũ vẫn chạy được.
- Mobile: chỉ OTA khi không đổi code native
  (`npx eas-cli update --branch production --platform android --environment production`); thêm module
  native thì tăng version, build `eas build --platform android --profile production` (APK) và báo rõ
  nhân viên phải cài APK mới.
- Không làm hỏng GPS, chấm công, BackgroundTasks, CheckinQueue, AttendanceQueue, socket, TokenStorage
  và phiên đăng nhập. Không đổi JWT 365 ngày khi chưa được duyệt.

Phép thử: bản vừa deploy bị lỗi thì quay lại bản trước trong vài phút được, và dữ liệu còn nguyên.

### VII. Báo cáo trung thực, ngắn, bằng tiếng Việt

Nói đúng những gì đã kiểm; chưa kiểm thì nói là chưa kiểm.

- Trao đổi, tài liệu và báo cáo bằng tiếng Việt.
- Sau mỗi giai đoạn trả lời 9 câu: (1) đã làm gì trên giao diện thật; (2) người dùng thao tác thế nào;
  (3) giảm được bao nhiêu bước; (4) API và database xử lý ra sao; (5) web và mobile đã liên thông chưa;
  (6) test nào đạt; (7) phần nào chưa chạy; (8) commit nào; (9) đã tự nghiệm thu được chưa.
- Kèm ảnh chụp (`docs/<khu-vực>/giai-doan-N/`), đường dẫn chạy thử và tài khoản thử. Không ghi mật khẩu;
  chỉ dẫn tới file seed.
- Tách lỗi cũ (có bằng chứng trên commit gốc) khỏi lỗi mới; nêu rủi ro còn lại.
- Không nói đã kết nối, đã đồng bộ, đã sao lưu hay đã thử trên thiết bị khi thực tế chưa làm.
- Mỗi giai đoạn một commit riêng; message nói rõ thay đổi gì.

Phép thử: đọc báo cáo xong, chủ biết ngay mở ở đâu để tự thử và không bị bất ngờ khi thử.

## Ràng buộc kỹ thuật và phạm vi

Cân bằng: cẩn trọng tối đa với tiền, dữ liệu nhân viên và production; việc nhỏ (sửa chữ, một dòng hiển
nhiên) thì dùng phán đoán, không cần làm đủ mọi bước.

- `apps/api-server`: Express + Prisma 5.22 + Postgres (Supabase). Kế toán dùng raw SQL trong
  `src/services/accounting/`, route trong `src/routes/`, migration trong `prisma/migrations/`. Test HTTP
  `tests/*-http.test.ts` (chạy bằng `npx tsx`), test PGlite `tests/*.test.cjs`.
- `apps/web-admin`: Next 16. Kế toán ở `src/app/accounting/` và `src/components/accounting/`.
  Test `tests/*` (chạy bằng `npx tsx` hoặc `node`).
- `apps/mobile`: Expo SDK 57. Màn hình `src/screens/`, API `src/api/`, điều hướng
  `src/navigation/AppNavigator.tsx`. Test `tests/*.cjs` (chạy bằng `node`).
- `packages/shared-types`: kiểu dữ liệu dùng chung, build trước API.
- `docs/`: đặc tả và báo cáo; `designs/`: thiết kế; `.claude/skills/`: skill của dự án;
  `scratch/`: file tạm (đã nằm trong gitignore).
- Chạy thử cả hệ thống ở máy bằng `scripts/dev-e2e-local.cjs` trong `apps/api-server` và
  `apps/web-admin`, với cấu hình `apps/api-server/scripts/e2e-local.seed.example.json`. Sửa tạm file
  cấu hình này thì phải trả lại như cũ trước khi commit.

## Quy trình làm việc và cổng kiểm

- Làm liên tục hết các giai đoạn trong kế hoạch, không hỏi "làm tiếp giai đoạn sau không?". Xong mỗi
  giai đoạn: commit, chạy test, ghi tóm tắt ngắn rồi tự chuyển sang giai đoạn kế tiếp. Chỉ dừng lại hỏi
  trong các trường hợp ở Nguyên tắc I.
- Cổng kế hoạch: mục "Constitution Check" của mỗi `plan.md` phải đối chiếu đủ bảy nguyên tắc I–VII. Một
  vi phạm có lý do phải được ghi trong mục "Complexity Tracking" của `plan.md`. Nguyên tắc V và VI không
  có ngoại lệ, trừ khi chủ dự án quyết định (vì đó là lựa chọn làm thay đổi tiền, quyền hoặc dữ liệu đã
  phát hành).
- Cổng danh sách việc: mỗi việc chạm tới tiền hoặc quyền trong `tasks.md` phải có việc test HTTP tương
  ứng theo Nguyên tắc IV.
- Cổng nghiệm thu: báo cáo cuối giai đoạn theo Nguyên tắc VII; chữ "đạt" nào không dẫn tới lệnh đã chạy
  hoặc ảnh chụp thì không được dùng.
- Áp dụng Nguyên tắc III cho spec-kit: các lệnh `/speckit-*` không được tạo hay đổi nhánh trong cây
  chính; việc lớn theo đặc tả làm trong worktree và nhánh riêng.

## Quản trị điều lệ

- `CLAUDE.md` ở gốc repo là nguồn gốc và là hướng dẫn chạy hằng ngày. Điều lệ này chỉ tóm lược nó cho
  quy trình spec-kit. Nếu hai bên khác nhau thì `CLAUDE.md` thắng, và điều lệ phải được sửa cho khớp.
- Sửa đổi: chủ dự án quyết định. Sửa `CLAUDE.md` trước, rồi chạy `/speckit-constitution` để đồng bộ
  điều lệ, kèm Sync Impact Report ở đầu file để xem lại thay đổi.
- Phiên bản theo semver: MAJOR khi bỏ hoặc định nghĩa lại một nguyên tắc; MINOR khi thêm nguyên tắc,
  thêm mục hoặc mở rộng đáng kể hướng dẫn; PATCH khi chỉ sửa chữ, làm rõ, không đổi nghĩa.
- Tuân thủ: `/speckit-plan`, `/speckit-analyze` và mỗi báo cáo giai đoạn đều đối chiếu với điều lệ.
  Mâu thuẫn với điều lệ thì sửa đặc tả, kế hoạch hoặc danh sách việc, không làm nhẹ nguyên tắc.

**Phiên bản**: 1.0.0 | **Phê chuẩn**: 2026-11-06 | **Sửa đổi lần cuối**: 2026-11-06

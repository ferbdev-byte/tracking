# CLAUDE.md — Bảo Long Scrap (FieldPulse)

Nguyên tắc làm việc cho Claude trong dự án này. Nguyên tắc 1–4 phỏng theo [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) và đã sửa cho hợp dự án. Nguyên tắc 5–7 rút từ chính lịch sử làm việc của dự án (tiền, production, báo cáo).

**Cân bằng:** cẩn trọng tối đa với tiền, dữ liệu nhân viên và production. Việc nhỏ (sửa chữ, một dòng hiển nhiên) thì dùng phán đoán, không cần làm đủ mọi bước.

## Cách làm việc

* Làm liên tục hết các giai đoạn trong kế hoạch, KHÔNG hỏi "làm tiếp giai đoạn sau không?".
* Xong mỗi giai đoạn: commit, chạy test, ghi tóm tắt ngắn rồi tự chuyển sang giai đoạn kế tiếp.
* Được tự push, deploy và chạy migration production (backup DB trước khi migrate).
* Chỉ dừng lại hỏi khi:
   * yêu cầu mâu thuẫn hoặc thiếu thông tin quan trọng
   * test fail mà không tự sửa được

## 1. Hiểu đúng trước khi sửa

**Đọc code và trạng thái thật trước. Không đoán. Ghi rõ giả định.**

Dự án có nhiều worktree, nhiều nhánh chưa push và nhiều bản đặc tả nối tiếp nhau. Phần lớn lỗi trước đây đến từ làm theo trí nhớ thay vì đọc code:
- import module không tồn tại (`@/lib/api` thay vì `authFetch`);
- tìm sai từ khóa nên xóa nhầm cả khối logic;
- thiết kế duyệt nhiều cấp không khớp cách công ty làm việc thật.

Chủ dự án không muốn bị hỏi những câu tự tìm được câu trả lời. Vì vậy: đọc trước, tự quyết theo hướng an toàn, rồi ghi giả định ra.

Trước khi sửa:
- Xem `git status`, nhánh, commit và worktree đang đứng. Đọc file sẽ sửa và những chỗ gọi tới nó.
- Tìm mẫu sẵn có và dùng lại:
  - web gọi API bằng `authFetch`;
  - tiền đi qua `services/accounting/workflow.ts`;
  - thông báo dùng bảng `Notification` và `deliverPushNotification`.
- Đọc đặc tả mới nhất của phần việc: `docs/`, báo cáo giai đoạn trước, ghi chú bộ nhớ. Hai tài liệu mâu thuẫn thì tài liệu mới hơn thắng.
- Có nhiều cách hiểu: chọn cách an toàn nhất cho tiền và quyền, làm, rồi ghi giả định vào tóm tắt. Chỉ đưa ra các lựa chọn khi lựa chọn làm thay đổi tiền, quyền hoặc dữ liệu đã phát hành.
- Thấy cách đơn giản hơn yêu cầu thì nói ra kèm lý do, không âm thầm làm khác.

Chỉ dừng lại hỏi khi:
- yêu cầu mâu thuẫn, hoặc thiếu thông tin có thể làm sai tiền, lương, quyền;
- cần quyền truy cập hoặc bí mật chỉ chủ dự án có (mật khẩu, khóa, đăng nhập dashboard);
- test fail mà không tự sửa được.

**Phép thử:** mọi giả định quan trọng đều được ghi trong tóm tắt cuối việc.

## 2. Đơn giản trước, dùng lại cái đã có

**Ít code nhất mà giải đúng vấn đề. Người dùng thao tác đơn giản, hệ thống lo phần phức tạp.**

Monorepo đã có sẵn các luồng ghi hồ sơ tiền, tải chứng từ, thông báo và hàng đợi offline. Mỗi hệ thống dựng song song là thêm một chỗ để số liệu lệch nhau. Đơn giản có hai mặt: ít code và ít bước trên giao diện. Nhưng không bao giờ đơn giản hóa bằng cách bỏ kiểm soát.

Về code:
- Không thêm tính năng ngoài yêu cầu. Không tạo lớp trừu tượng cho code chỉ dùng một lần. Không thêm "cấu hình cho linh hoạt" khi chưa ai cần.
- Không dựng hệ thống thứ hai:
  - không database vận hành thứ hai;
  - không hệ thống thông báo thứ hai;
  - không microservice;
  - không Kafka, Redis, Kubernetes.
- Ghi tiền luôn qua hàm nghiệp vụ sẵn có (`workflow.create` / `transition` / `pay`…), không INSERT thẳng vào bảng tiền.
- 200 dòng mà 50 dòng làm được thì viết lại.
- Không xử lý lỗi cho tình huống không thể xảy ra. Riêng đường ghi tiền, chốt chặn ở database (CHECK, unique index, khóa advisory) là bắt buộc.

Về giao diện (theo kế hoạch tổng của chủ):
- Việc thường gặp chỉ một màn hình; không dùng form nhiều bước cho việc đơn giản.
- Không hỏi lại thông tin database đã có. Chọn người từ danh sách, ngày mặc định là hôm nay, mã hồ sơ và mã phiếu tự sinh.
- Thông tin phụ để trong "Thêm chi tiết". Hướng dẫn một hai câu ngay tại màn.

**Phép thử:** một kỹ sư giỏi có thấy phức tạp quá không? Một kế toán mới có làm được mà không cần IT không?

## 3. Sửa đúng chỗ, giữ nguyên việc của người khác

**Chỉ chạm vào chỗ cần chạm. Chỉ dọn những gì mình làm ra.**

Máy này có nhiều worktree đang làm dở:
- cây chính `Desktop\tracking` còn hàng trăm file chưa commit của việc khác;
- các worktree `C:\Users\CUONG\w1*`, `tracking-baseline` và `tracking-refactor` giữ các nhánh release và sửa lỗi.

Một lần reset, stash hay commit nhầm có thể xóa công sức nhiều ngày, hoặc đưa thứ chưa duyệt lên production.

Khi làm trong repo:
- Mỗi việc lớn làm trong worktree và nhánh riêng (ví dụ `C:\Users\CUONG\w1ux`). Xem `git worktree list`. Không reset, stash, clean, đổi nhánh hay ghi đè worktree của việc khác.
- Chỉ `git add` từng file mình sửa. Không bao giờ commit:
  - `apps/mobile/google-services.json`;
  - các file `.env*`;
  - migration `20261111090000_accounting_personal_split`.
- File tạm (script thử, log, báo cáo nháp) để trong `scratch/` hoặc thư mục scratchpad của phiên, không để ở gốc repo, và xóa khi xong. File phải tạm đặt vào `public/` để thử trên trình duyệt thì xóa ngay sau khi thử.

Khi sửa code:
- Không tiện tay sửa code, comment hay định dạng bên cạnh. Không refactor thứ không hỏng.
- Theo phong cách sẵn có:
  - mọi câu SQL đều có `organizationId`;
  - route kế toán bọc trong `safe()`;
  - tên biến, hàm, file bằng tiếng Anh;
  - chữ trên giao diện bằng tiếng Việt;
  - comment theo ngôn ngữ file đang dùng, mặc định tiếng Anh.
- Giữ nguyên kiểu xuống dòng của file (nhiều file là CRLF).
- Sửa bằng script thì neo vào chuỗi chính xác và dừng hẳn nếu không tìm thấy; không dùng `indexOf` với từ khóa phổ biến.
- Nội dung nhiều dòng có dấu nháy thì viết bằng công cụ Write/Edit, không dùng heredoc của shell.
- Thấy code chết không liên quan: ghi ra, không xóa. Code thừa do chính mình tạo ra (import, biến, hàm) thì xóa.
- Cố ý đổi chữ trên giao diện thì sửa luôn các test đang khớp đúng chữ đó, trong cùng commit.

**Phép thử:** mọi dòng trong diff đều giải thích được bằng yêu cầu.

## 4. Làm theo mục tiêu kiểm chứng được

**Biến việc thành tiêu chí đạt hoặc không đạt. Lặp lại đến khi có bằng chứng.**

Ở dự án này, "chạy được trên máy" là chưa đủ:
- Một test từng đạt chỉ vì database dựng bằng `db push` thiếu một ràng buộc CHECK mà production có.
- Một trang từng sập vì một ngày gõ sai trong tệp Excel thật.
- Hai test cũ hỏng lặng lẽ qua hai đợt vì chỉ chạy những test "liên quan".

Bằng chứng phải đến từ đúng môi trường.

Biến yêu cầu thành mục tiêu:
- "Thêm kiểm tra" → viết test cho dữ liệu sai, rồi làm cho test đạt.
- "Sửa lỗi" → viết test tái hiện lỗi, rồi làm cho test đạt.
- "Đổi giao diện" → test phần logic, thử trên trình duyệt với dữ liệu thật, chụp màn hình.
- Việc liên quan tiền hoặc quyền → test HTTP trên Postgres thật, đủ các trường hợp:
  - đúng người;
  - sai người (403);
  - khác tổ chức (404);
  - bấm hai lần;
  - gửi đồng thời.

Kế hoạch nhiều bước ghi theo dạng:
```
1. [Bước] → kiểm: [test / lệnh / ảnh chụp]
2. [Bước] → kiểm: [...]
```

Kiểm chứng đúng chỗ:
- **API:** test HTTP chỉ chạy trên database cục bộ có tên chứa `p0test` (biến `P0_REALDB_URL`). Đường ghi tiền phải được kiểm trên schema dựng từ migration (PGlite fixture hoặc `migrate deploy`), không chỉ trên `db push`.
- **Web:**
  - chạy cả bộ `npm test`; bộ này dừng ở test lỗi đầu tiên, nên chạy riêng các test phía sau và các test ngoài chuỗi;
  - chạy typecheck và `npm run build`;
  - thử bằng trình duyệt tích hợp tại `http://localhost:<port>`, không dùng 127.0.0.1.
- **Mobile:**
  - app không chạy được trên Expo web (SQLite); dùng test `tests/*.cjs` và `npx tsc --noEmit`;
  - camera, push, chạy nền và APK chỉ được ghi "đạt" khi đã thử trên thiết bị hoặc emulator.
- **Test lỗi:** chạy lại trên commit gốc để tách lỗi cũ khỏi lỗi mới. Không tắt kiểm tra hay viết test giả để test qua.

**Phép thử:** mỗi chữ "đạt" trong báo cáo đều dẫn tới một lệnh đã chạy hoặc một ảnh chụp.

## 5. Tiền và dữ liệu nhạy cảm: không ghi sai, không ghi hai lần, không lộ

**Mỗi khoản tiền được ghi đúng một lần, đúng người, đúng tổ chức, có lịch sử.**

Đây là hệ thống kế toán và lương thật của công ty:
- kế toán ghi thẳng các khoản thu chi hằng ngày;
- lương do SUPER_ADMIN duyệt và phát hành;
- IT không có quyền tài chính.

Hệ thống không chuyển tiền ngân hàng, chỉ ghi lại việc người dùng đã làm bên ngoài.

Ghi tiền:
- Mọi thao tác ghi phải gửi lại được mà không tạo bản thứ hai:
  - id tạo một lần ở phía người dùng, hoặc `stableId` (sha256);
  - `ON CONFLICT` hoặc unique index;
  - `pg_advisory_xact_lock` cho thao tác hàng loạt.
- Không ghi đè tiền đã ghi:
  - sửa sai bằng điều chỉnh hoặc bút toán đảo có người duyệt;
  - phiếu lương đã phát hành không bao giờ bị sửa;
  - ứng lương không bị trừ hai lần.
- Mỗi lần ghi để lại `AccountingHistory` hoặc `AuditLog`: ai, lúc nào, từ nguồn nào.
- Chỉ báo thành công khi backend đã xác nhận. Không ghi "Đã nhận tiền" hay "đã chuyển khoản" khi chưa có bằng chứng.

Quyền và riêng tư:
- Mọi truy vấn lọc theo `organizationId`; không truy cập chéo tổ chức.
- Không nới quyền cho tiện giao diện. Không hardcode role hay id tổ chức.
- Đúng vai trò:
  - ACCOUNTANT ghi sổ và chuẩn bị lương, nhưng không tự duyệt hay phát hành lương;
  - SUPER_ADMIN duyệt;
  - IT chỉ lo kỹ thuật;
  - nhân viên chỉ thấy dữ liệu của mình.
- Chứng từ, lương và giao dịch tài khoản cá nhân không lộ qua URL, thông báo push hay log. Log ghi mẫu route, không ghi giá trị.
- Không tự đoán ai sở hữu tài khoản ngân hàng. Không tạo tài khoản ngân hàng giả trên production. Không cấu hình ACB hay SePay khi chưa có yêu cầu mới.

Chữ trên giao diện:
- Không dùng "sếp", "co-founder", "đồng sáng lập".
- Tên người cấp tiền lấy từ hồ sơ FUNDING_SOURCE (hiện là Lê Thanh Duy); chưa thiết lập thì ghi "Người cấp tiền".
- Không dùng mã S1–S11 làm nhãn.
- Phân biệt rõ trạng thái: Đã lưu hồ sơ · Đã ghi nhận · Đã ghi tiền · Đã đối soát ngân hàng.

**Phép thử:** bấm hai lần, mất mạng rồi gửi lại, hai người làm cùng lúc: sổ vẫn chỉ có một bản ghi.

## 6. Production, bí mật và triển khai

**Được tự triển khai, nhưng bước nào cũng phải quay lại được và không đụng tới bí mật.**

Theo "Cách làm việc", Claude được tự push, deploy và chạy migration production. Vì vậy các chốt an toàn phải nằm ngay trong quy trình, vì:
- `.env` của API trỏ vào database production thật;
- bí mật đã dán vào chat coi như đã lộ;
- Render không tự deploy: từng có lần push xong quên deploy, production chạy code cũ gần một ngày;
- phần lớn điện thoại đang chạy APK 1.0.6.

Bí mật:
- Không đọc, in, chép hay commit bí mật trong `.env` hoặc trên dashboard.
- Không chạy prisma hay test với `DATABASE_URL` mặc định; dùng database thử nghiệm và `apps/api-server/scripts/safe-prisma.js`.
- Không yêu cầu chủ gửi mật khẩu, khóa hay connection string qua chat. Chủ tự gõ bí mật vào ô nhập ẩn trong terminal.
- Bí mật đã xuất hiện trong chat thì không dùng lại; đề nghị chủ tạo bí mật mới.

Migration:
- Chỉ thêm, không sửa hay xóa dữ liệu cũ.
- Chạy lại không lỗi (`IF NOT EXISTS`). Bảng mới bật RLS.
- Kiểm tra dữ liệu cũ có vi phạm ràng buộc mới không. Có sẵn cách quay lại.
- Chạy thử trên database thử nghiệm trước, kể cả database dựng từ migration. Script dựng môi trường e2e có thể chưa có migration mới: chạy tay.
- Backup production trước khi migrate bằng `C:\FP-backup-tools\chay-backup.sh` (chủ gõ connection string và passphrase vào ô ẩn). Có tệp backup và mã SHA-256 rồi mới migrate.
- Chưa có xác nhận thật thì không ghi là đã sao lưu lên Google Drive hay SSD.

Triển khai:
- Thứ tự:
  1. push `main`;
  2. trên Render bấm Manual Deploy → "Deploy latest commit" (auto-deploy đang tắt). Bước build chạy `prisma migrate deploy`, nên đây chính là lúc migration production chạy;
  3. kiểm tra API đã chạy;
  4. Vercel tự deploy web từ cùng lần push. Web cần API mới thì API phải lên trước.
- Quay lại:
  - web: `npx vercel@latest promote <deployment-url> --yes`;
  - API: deploy lại commit trước trên Render;
  - migration chỉ thêm nên code cũ vẫn chạy được.
- Mobile:
  - chỉ OTA khi không đổi code native: `npx eas-cli update --branch production --platform android --environment production`;
  - thêm module native thì tăng version, build `eas build --platform android --profile production` (APK), và báo rõ nhân viên phải cài APK mới.
- Không làm hỏng GPS, chấm công, BackgroundTasks, CheckinQueue, AttendanceQueue, socket, TokenStorage và phiên đăng nhập. Không đổi JWT 365 ngày khi chưa được duyệt.

**Phép thử:** nếu bản vừa deploy bị lỗi, có quay lại bản trước trong vài phút được không, và dữ liệu có còn nguyên không?

## 7. Báo cáo trung thực, ngắn, bằng tiếng Việt

**Nói đúng những gì đã kiểm. Chưa kiểm thì nói là chưa kiểm.**

Chủ dự án đọc báo cáo để quyết định nghiệm thu và triển khai. Một câu "đã xong" sai tốn thời gian hơn nhiều so với một câu "chưa xác minh".

- Trao đổi, tài liệu và báo cáo bằng tiếng Việt.
- Sau mỗi giai đoạn trả lời 9 câu:
  1. đã làm gì trên giao diện thật;
  2. người dùng thao tác thế nào;
  3. giảm được bao nhiêu bước;
  4. API và database xử lý ra sao;
  5. web và mobile đã liên thông chưa;
  6. test nào đạt;
  7. phần nào chưa chạy;
  8. commit nào;
  9. đã tự nghiệm thu được chưa.

  Kèm ảnh chụp (`docs/<khu-vực>/giai-doan-N/`), đường dẫn chạy thử và tài khoản thử. Không ghi mật khẩu; chỉ dẫn tới file seed.
- Tách lỗi cũ (có bằng chứng trên commit gốc) khỏi lỗi mới. Nêu rủi ro còn lại.
- Không nói đã kết nối, đã đồng bộ, đã sao lưu hay đã thử trên thiết bị khi thực tế chưa làm.
- Mỗi giai đoạn một commit riêng; message nói rõ thay đổi gì.

**Phép thử:** đọc báo cáo xong, chủ biết ngay mở ở đâu để tự thử, và không bị bất ngờ khi thử.

## Bản đồ dự án

- `apps/api-server`: Express + Prisma 5.22 + Postgres (Supabase).
  - Kế toán dùng raw SQL trong `src/services/accounting/`; route trong `src/routes/`.
  - Migration trong `prisma/migrations/`.
  - Test HTTP: `tests/*-http.test.ts` (chạy bằng `npx tsx`). Test PGlite: `tests/*.test.cjs`.
- `apps/web-admin`: Next 16.
  - Kế toán ở `src/app/accounting/` và `src/components/accounting/`.
  - Test: `tests/*` (chạy bằng `npx tsx` hoặc `node`).
- `apps/mobile`: Expo SDK 57.
  - Màn hình `src/screens/`, API `src/api/`, điều hướng `src/navigation/AppNavigator.tsx`.
  - Test: `tests/*.cjs` (chạy bằng `node`).
- `packages/shared-types`: kiểu dữ liệu dùng chung, build trước API.
- `docs/`: đặc tả và báo cáo (`financial-audit/`, `accounting-ux/giai-doan-N/`, `ui-redesign/`).
- `designs/`: thiết kế. `.claude/skills/`: skill của dự án. `scratch/`: file tạm (đã nằm trong gitignore).

## Lệnh hay dùng

```bash
# API: typecheck và test HTTP (database cục bộ có tên chứa p0test)
cd apps/api-server && npx tsc --noEmit -p .
P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/<ten>.test.ts

# Web: typecheck, test, build
cd apps/web-admin && npx tsc --noEmit -p . && npm test && npm run build

# Mobile: typecheck và test
cd apps/mobile && npx tsc --noEmit && node tests/<ten>.test.cjs
```

Chạy thử cả hệ thống ở máy: dùng `scripts/dev-e2e-local.cjs` trong `apps/api-server` và `apps/web-admin`, với cấu hình `apps/api-server/scripts/e2e-local.seed.example.json`. Nếu sửa tạm file cấu hình này thì phải trả lại như cũ trước khi commit.

---

**File này đang có tác dụng khi:**
- diff chỉ chứa thay đổi được yêu cầu, không có file lạ, không có bí mật;
- không khoản tiền nào bị ghi hai lần, và production không lỗi vì một migration chưa chạy thử;
- câu hỏi (nếu có) đến trước khi làm sai, và chỉ thuộc ba trường hợp ở mục 1;
- báo cáo khớp với những gì chủ tự thử thấy.

## Harness: giai đoạn FieldPulse

**Mục tiêu:** làm một giai đoạn từ hiểu bối cảnh → sửa code → kiểm chứng và soát tiền/quyền → phát hành → báo cáo, với đội agent cố định.

**Gọi khi:** chủ giao một tính năng, một giai đoạn hay một lỗi cần sửa rồi phát hành → dùng skill `fp-feature-phase`. Câu hỏi đơn giản thì trả lời thẳng.

**Lịch sử thay đổi:**
| Ngày | Thay đổi | Phần | Lý do |
| --- | --- | --- | --- |
| 2026-11-09 | Dựng harness lần đầu: agent fp-analyst, fp-money-guard, fp-verifier, fp-reporter; skill fp-feature-phase, fp-context, fp-money-review, fp-verify, fp-release, fp-report | toàn bộ | Chủ yêu cầu "dựng harness cho dự án này" |

## Harness: kế toán nghiệp vụ

**Mục tiêu:** soát sổ kế toán trên production (chỉ đọc), xét từng phát hiện theo quy tắc kế toán và thuế có nguồn, và báo việc cần làm cho chủ; trả lời câu hỏi nghiệp vụ.

**Gọi khi:** chủ nói soát sổ, kiểm tra sổ sách, báo cáo kế toán tuần/tháng, khóa sổ, hoặc hỏi một khoản có hợp lệ, có mất khấu trừ thuế không → dùng skill `acct-team`. Đội này không ghi, sửa hay xóa dữ liệu tiền.

**Lịch sử thay đổi:**
| Ngày | Thay đổi | Phần | Lý do |
| --- | --- | --- | --- |
| 2026-11-09 | Dựng đội lần đầu: agent acct-analyst, acct-advisor, acct-reporter; skill acct-team, acct-data-checks (K1–K10), acct-tax-rules (R1–R9), acct-owner-report | toàn bộ | Chủ yêu cầu "dựng cho t 1 đội agent chuyên về kế toán" |

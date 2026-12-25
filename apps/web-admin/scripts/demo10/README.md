# Dữ liệu giả lập 10 người (B239d)

Dữ liệu GIẢ LẬP cho demo Bảng điều khiển nhiều người. Mười người tên "NV Demo 01".."NV Demo 10", không phải người thật.

| Tệp | Việc |
|---|---|
| `src/lib/demo10/teamRoutes.json` | 10 tuyến theo đường thật ở 8 tỉnh/thành miền Nam, 13,6-24,5 km. Đường lấy một lần từ OSRM, © OpenStreetMap contributors, ODbL. Có tên đường OSM tại từng điểm dừng. |
| `src/lib/demo10/team.ts` | `buildDemoTeam(startT, stepMs = 5000)`: bộ phát lại thuần, tất định. Chạy 32-60 km/h, 2-3 lần dừng 3,5-9 phút, demo-03 và demo-08 mất sóng 3 phút. Không gọi mạng. |
| `tests/demo10-replay.test.ts` | Bài kiểm: `npx tsx tests/demo10-replay.test.ts` |
| `scripts/demo10/stop-places.ts` | Chạy một lần, cần mạng: đặt tên điểm dừng bằng OSRM `nearest`, cắt tuyến dài quá 25 km. Không chạy lại khi demo hay test. |
| `scripts/demo10/e2e-preload.cjs`, `mkdb.cjs`, `load-test.ts` | Đo tải trên máy này: 10 người, mỗi người gửi một điểm mỗi 5 giây. |

## Hai trang demo chỉ mở trên máy này

`/employees/demo-vi-tri` và `/employees/demo-10-nguoi` dùng dữ liệu giả lập, có nút Phát lại và dải báo giả lập. Mặc định hai trang trả 404, kể cả trên admin.baolongscrap.vn.

Bật trên máy này:

```bash
cd apps/web-admin && NEXT_PUBLIC_DEMO_PAGES=1 npm run dev
```

- Chỉ giá trị `1` mới bật. Không đặt biến này trên Vercel hay trong tệp `.env` nào.
- Biến được đọc lúc build. Bản build không có biến thì hai trang luôn trả 404.
- Tệp trang tên là `page.demo.tsx`. `next.config.ts` chỉ nhận đuôi này khi có biến, nên bản build thường không có hai đường dẫn và không chứa mã của chúng.
- Cổng chặn nằm ở `src/lib/demoPages.ts` và `layout.tsx` của hai thư mục. Bài kiểm: `npx tsx tests/demo-pages-gate.test.ts`.

## Đo tải (chỉ trên máy này, không dùng Render hay CSDL production)

Đây là bước nặng, phải chờ tới lượt. Ba worktree:
- `D` = worktree chứa thư mục này (`b239-du-lieu`);
- `A` = worktree riêng, tách rời, chứa API cần đo (đầu PR #126);
- `node_modules` của `D` và `A` là junction trỏ sang `b121-chay-thu`, giống worker B239. Gỡ bằng `cmd /c rmdir`.

```bash
# 0. API cần đo
git -C C:/Orca/tracking worktree add --detach C:/Users/Admin/orca/workspaces/tracking/b239d-api origin/de-xuat/b239-api-mobile
# 1. CSDL riêng p0test_b239d_e2e trên Postgres cục bộ 55433, rồi dựng schema và seed (có thêm demo10-01..10)
node D/apps/web-admin/scripts/demo10/mkdb.cjs
cd A && node -r D/apps/web-admin/scripts/demo10/e2e-preload.cjs apps/api-server/scripts/dev-e2e-local.cjs setup
cd A && node -r D/apps/web-admin/scripts/demo10/e2e-preload.cjs apps/api-server/scripts/dev-e2e-local.cjs seed
# 2. Lệch đồng hồ để giờ API rơi vào 09:00 (API từ chối điểm ngoài giờ làm). Bằng 0 nếu đang trong 07:30-11:30.
OFFSET=$(node -e "const n=Date.now(),d=new Date(n+7*3600e3),h=d.getUTCHours()*60+d.getUTCMinutes();console.log(h>=450&&h<=690?0:Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),2)-n+(h>690?86400e3:0))")
# 3. API trên cổng 4240, chỉ nghe 127.0.0.1
cd A && B239_CLOCK_OFFSET_MS=$OFFSET NODE_OPTIONS="--require=C:/Orca/_tam/admin-test-pass/moi-truong/chi-nghe-127.cjs --require=C:/Users/Admin/orca/workspaces/tracking/b239-web/scratch/doi-gio.cjs" \
  node -r D/apps/web-admin/scripts/demo10/e2e-preload.cjs apps/api-server/scripts/dev-e2e-local.cjs
# 4. Đo 5 phút
cd D/apps/web-admin && npx tsx scripts/demo10/load-test.ts --api http://127.0.0.1:4240 --minutes 5 --offset $OFFSET --out <tệp.json>
# 5. Tắt API, gỡ junction, xóa worktree A
```

Script đo:
- độ trễ từ lúc gửi tới lúc người xem nhận sự kiện socket `user_location_update` (cùng đồng hồ máy). Đạt khi phân vị 99 dưới 5 giây và mất không quá 1/100 sự kiện;
- thời gian trả lời HTTP;
- CPU, RAM của tiến trình API (tìm theo cổng đang nghe) và của mọi tiến trình postgres trên máy, mỗi 5 giây. Postgres dùng chung với các phiên khác nên con số chỉ là trần trên;
- số giao dịch và số dòng đọc/ghi của CSDL thử trên mỗi điểm, lấy từ `pg_stat_database`.

## Kết quả đo 25/12/2026 (máy Host, CỤC BỘ, không phải Render)

API của PR #126 (03fe4947) chạy `ts-node-dev --transpile-only` trên cổng 4240. Postgres cục bộ 55433, CSDL `p0test_b239d_e2e`. Chạy 5 phút, 10 người, mỗi người một điểm mỗi 5 giây.
Lúc đo máy còn chạy việc khác (Chrome của phiên khác). CPU cả máy trung bình 23,8, cao nhất 39,5 (24 nhân). Vì vậy độ trễ và CPU theo phần trăm có nhiễu; số giây CPU trên mỗi điểm thì ít phụ thuộc tải máy.

| Chỉ số | Kết quả |
|---|---|
| Điểm gửi / được nhận | 600 / 600 (HTTP 201 cả 600) |
| HTTP | trung vị 13 ms, p90 20 ms, p99 60 ms, cao nhất 163 ms |
| Gửi → người xem nhận socket | trung vị 13 ms, p90 21 ms, p99 60 ms, cao nhất 164 ms; mất 0 sự kiện (mục tiêu dưới 5 s: đạt) |
| CPU tiến trình API | trung bình 2,9% của một nhân, cao nhất 6,7%; 0,015 giây CPU mỗi điểm |
| RAM tiến trình API | 171 MB lúc đầu, cao nhất 175 MB |
| Postgres (mọi tiến trình trên máy, dùng chung) | 0,0045 giây CPU mỗi điểm; RAM tổng 416 MB cho 19 tiến trình |
| CSDL mỗi điểm | 9,1 giao dịch (gần bằng số câu truy vấn, vì Prisma tự commit từng câu), đọc 238 dòng, ghi 1,3 dòng |

Ước lượng cho Render free (CHƯA đo trên Render): 2 điểm/giây × 0,015 giây CPU = 0,03 nhân. Gói free có khoảng 0,1 nhân, nên dùng chừng 30%. Nếu nhân Render chậm hơn máy này 2-3 lần thì lên 60-90%: chạy được nhưng sát. RAM khoảng 175 MB, dưới mức 512 MB. Từ Render tới Supabase, mỗi câu truy vấn tốn thêm vài ms đường mạng, 9 câu mỗi điểm nên HTTP có thể lên khoảng 50-150 ms, vẫn xa mức 5 giây. Đọc 238 dòng mỗi điểm là chỗ đáng xem nếu cần giảm tải. Cần đo lại trên Render sau khi deploy.

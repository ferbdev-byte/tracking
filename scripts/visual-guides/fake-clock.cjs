#!/usr/bin/env node
'use strict';
/**
 * Giờ giả cho việc chụp ảnh hướng dẫn NGOÀI khung giờ GPS (07:30–11:30, 13:00–17:30 giờ Việt Nam). Ngoài khung giờ đó
 * Bảng điều khiển ẩn vị trí nhân viên và API tự kết thúc ca, nên ảnh Bảng điều khiển / Thư viện ảnh sẽ trống.
 * File này lệch `Date` đi GUIDE_CLOCK_OFFSET_MS mili giây, CHỈ dùng cho môi trường thử nghiệm cục bộ:
 *
 *   node scripts/visual-guides/fake-clock.cjs 09:45        # in ra số mili giây lệch để "bây giờ" thành 09:45 hôm nay (giờ VN)
 *   NODE_OPTIONS="--require <đường dẫn tuyệt đối>/scripts/visual-guides/fake-clock.cjs" GUIDE_CLOCK_OFFSET_MS=<số trên> \
 *     node apps/api-server/scripts/dev-e2e-local.cjs       # API thử nghiệm chạy theo giờ giả (cùng biến cho demo-data.cjs và capture.cjs)
 *
 * capture.cjs dùng cùng hàm shiftDate cho trình duyệt, nên web và API cùng một giờ. setTimeout và giờ của Postgres không đổi.
 */
/** Tự chứa (không dùng biến ngoài): capture.cjs gửi nguyên hàm này vào trang bằng addInitScript. */
function shiftDate(offset) {
  const g = globalThis;
  const Real = g.Date;
  if (!offset || Real.__guideShifted) return;
  function Shifted(...args) {
    if (!new.target) return new Real(Real.now() + offset).toString();
    return args.length ? new Real(...args) : new Real(Real.now() + offset);
  }
  Shifted.prototype = Real.prototype;
  Shifted.now = () => Real.now() + offset;
  Shifted.parse = Real.parse;
  Shifted.UTC = Real.UTC;
  Shifted.__guideShifted = true;
  g.Date = Shifted;
}

module.exports = { shiftDate };

if (require.main === module) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(process.argv[2] || '');
  if (!m) { console.error('Dùng: node scripts/visual-guides/fake-clock.cjs HH:MM   (giờ Việt Nam hôm nay)'); process.exit(2); }
  const vn = new Date(Date.now() + 7 * 3600e3);
  const target = Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate(), Number(m[1]) - 7, Number(m[2]));
  console.log(String(target - Date.now()));
} else if (process.env.TRACKING_E2E_LOCAL === '1') {
  // Nạp bằng --require: chỉ lệch giờ trong tiến trình của môi trường e2e cục bộ (dev-e2e-local.cjs đặt TRACKING_E2E_LOCAL=1).
  shiftDate(Number(process.env.GUIDE_CLOCK_OFFSET_MS || 0));
}

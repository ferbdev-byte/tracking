#!/usr/bin/env node
'use strict';
/**
 * Dữ liệu minh họa CHO NGÀY HÔM NAY trong DB thử nghiệm cục bộ (container tracking_e2e), để ảnh hướng dẫn không trống:
 * 3 nhân viên đang trong ca, điểm GPS hôm nay, check-in có ảnh, báo cáo công việc hôm nay. Chạy lại bao nhiêu lần cũng được.
 *
 *   node apps/api-server/scripts/dev-e2e-local.cjs run node ../../scripts/visual-guides/demo-data.cjs
 *
 * Chỉ chạy qua `dev-e2e-local.cjs run` (môi trường e2e). Script tự dừng nếu DATABASE_URL không phải máy cục bộ.
 */
const fs = require('node:fs');
const path = require('node:path');
const apiRoot = path.resolve(__dirname, '../../apps/api-server');
if (process.env.TRACKING_E2E_LOCAL !== '1') {
  console.error('Chỉ chạy qua: node apps/api-server/scripts/dev-e2e-local.cjs run node ../../scripts/visual-guides/demo-data.cjs');
  process.exit(2);
}
require(path.join(apiRoot, 'scripts/lib/assert-local-write-target'))(__filename);
const { PrismaClient } = require(require.resolve('@prisma/client', { paths: [apiRoot] }));

const ORG = 'e2e-org';
const COMPANY = { lat: 9.9786998, lng: 105.1032723 };
const id = (u) => `e2e-user-${u}`;
function vnToday() { const d = new Date(Date.now() + 7 * 3600e3); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() }; }
const vnAt = (hour, minute = 0) => { const t = vnToday(); return new Date(Date.UTC(t.y, t.m, t.d, hour - 7, minute)); };
const vnDate = () => { const t = vnToday(); return new Date(Date.UTC(t.y, t.m, t.d)); };
const day = vnDate().toISOString().slice(0, 10);

/** Ảnh check-in minh họa: SVG phẳng (không phải ảnh người thật), lưu vào kho file cục bộ của API (TEST_MODE_MOCK_STORAGE). */
function demoPhoto(label, hue) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="720" viewBox="0 0 960 720">
<rect width="960" height="720" fill="hsl(${hue},45%,82%)"/><rect y="430" width="960" height="290" fill="hsl(${hue},25%,55%)"/>
<rect x="120" y="210" width="300" height="230" fill="#f8fafc" stroke="#334155" stroke-width="6"/><rect x="170" y="270" width="80" height="80" fill="#93c5fd"/><rect x="290" y="270" width="80" height="80" fill="#93c5fd"/>
<polygon points="100,215 270,110 440,215" fill="#c2410c"/><rect x="560" y="150" width="30" height="290" fill="#475569"/><rect x="520" y="140" width="110" height="24" fill="#475569"/>
<circle cx="800" cy="120" r="54" fill="#fde68a"/><rect x="0" y="620" width="960" height="100" fill="rgba(15,23,42,.72)"/>
<text x="32" y="668" font-family="Arial" font-size="30" fill="#fff">ẢNH MINH HỌA · ${label}</text><text x="32" y="702" font-family="Arial" font-size="22" fill="#cbd5e1">Dữ liệu thử nghiệm, không phải hiện trường thật</text></svg>`;
}

(async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
  const dir = path.join(apiRoot, 'uploads/checkins/guide-demo');
  fs.mkdirSync(dir, { recursive: true });
  try {
    const now = new Date();
    const workers = [['nv01', 0, 'Công trình Khu A', 210], ['nv02', 1, 'Trạm BTS Q1', 150], ['nv03', 2, 'Kho vật tư', 30]];
    for (const [u, idx] of workers) {
      await prisma.attendance.upsert({
        where: { id: `e2e-att-${u}-t` },
        update: { status: 'ACTIVE', startTime: vnAt(8, 4 + idx * 7), endTime: null, lastHeartbeatAt: now },
        create: { id: `e2e-att-${u}-t`, userId: id(u), organizationId: ORG, status: 'ACTIVE', startTime: vnAt(8, 4 + idx * 7), endTime: null,
          startLatitude: COMPANY.lat, startLongitude: COMPANY.lng, startAccuracy: 6, lastHeartbeatAt: now },
      });
      const start = vnAt(8, 10).getTime();
      const end = Math.max(start + 3600e3, now.getTime() - 60e3);
      for (let i = 0; i < 16; i++) {
        const t = new Date(start + ((end - start) * i) / 15);
        const k = 1 + idx * 0.8;
        const lat = COMPANY.lat + Math.sin(i / 3 + idx) * 0.0022 * k;
        const lng = COMPANY.lng + Math.cos(i / 4 + idx) * 0.0022 * k;
        const eventId = `guide-loc-${day}-${u}-${i}`;
        await prisma.location.upsert({ where: { eventId }, update: { deviceTime: t, serverTime: t }, create: { eventId, userId: id(u), organizationId: ORG, latitude: lat, longitude: lng, accuracy: 8 + i, speed: 1.1, heading: (i * 30) % 360, deviceTime: t, serverTime: t } });
      }
    }
    for (const [u, idx, label, hue] of workers) {
      for (let n = 1; n <= 2; n++) {
        const file = `${u}-${n}.svg`;
        fs.writeFileSync(path.join(dir, file), demoPhoto(`${label} · lượt ${n}`, hue + n * 12));
        const t = vnAt(8 + n * 2, 5 + idx * 9);
        const eventId = `guide-chk-${day}-${u}-${n}`;
        await prisma.checkin.upsert({ where: { eventId }, update: { deviceTime: t, serverTime: t, imageUrl: `/uploads/checkins/guide-demo/${file}` },
          create: { eventId, userId: id(u), organizationId: ORG, type: 'REGULAR', latitude: COMPANY.lat + 0.0006 * n, longitude: COMPANY.lng + 0.0005 * idx, accuracy: 6, deviceTime: t, serverTime: t, imageUrl: `/uploads/checkins/guide-demo/${file}`, syncStatus: 'SYNCED' } });
      }
    }
    const reports = [['nv01', 'Sáng: kiểm tra 2 trạm BTS. Chiều: thay nguồn dự phòng trạm Q1.\nVướng mắc: thiếu 1 bộ lưu điện.\nKế hoạch mai: nghiệm thu trạm Q1.'], ['nv02', 'Kéo cáp quang đoạn Khu A (350 m), đo suy hao đạt.\nKế hoạch mai: hàn nối hộp ODF.']];
    for (const [u, content] of reports) {
      await prisma.dailyReport.upsert({ where: { userId_date: { userId: id(u), date: vnDate() } }, update: { content }, create: { id: `guide-report-${u}-${day}`, userId: id(u), organizationId: ORG, date: vnDate(), content, imageUrls: '[]' } });
    }
    console.log(`[guide-demo] ${day}: 3 ca đang làm, 48 điểm GPS, 6 check-in có ảnh minh họa, 2 báo cáo công việc`);
  } finally {
    await prisma.$disconnect();
  }
})().catch((e) => { console.error('[guide-demo] lỗi:', e.message); process.exit(1); });

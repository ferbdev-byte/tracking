#!/usr/bin/env node
'use strict';
/**
 * Tạo bản hướng dẫn tải về (.html, chứa sẵn mọi ảnh, dùng được khi không có mạng) cho từng phần web quản trị,
 * từ đúng nội dung mà nút "Xem hướng dẫn bằng hình ảnh" hiển thị (apps/web-admin/src/components/guide/visualGuideAreas.json).
 * Đồng thời ghi lại width/height của từng bước theo ảnh PNG thật, để nội dung luôn khớp ảnh.
 *
 *   node scripts/visual-guides/generate-offline.cjs
 */
const fs = require('node:fs');
const path = require('node:path');

const web = path.resolve(__dirname, '../../apps/web-admin');
const areas = JSON.parse(fs.readFileSync(path.join(web, 'src/components/guide/visualGuideAreas.json'), 'utf8'));
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10).split('-').reverse().join('/');
const roleNote = (roles) => (roles ? `<p class="role">Dành cho: ${roles.map(escape).join(', ')}</p>` : '');

for (const area of areas) {
  const file = path.join(web, area.content);
  const guides = JSON.parse(fs.readFileSync(file, 'utf8'));
  let resized = false;
  for (const g of guides) for (const s of g.steps) {
    const png = fs.readFileSync(path.join(web, 'public', s.image));
    const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
    if (s.width !== width || s.height !== height) { s.width = width; s.height = height; resized = true; }
  }
  if (resized) fs.writeFileSync(file, JSON.stringify(guides, null, 2) + '\n');

  const chapters = guides.filter((g) => !(area.skipInDownload || []).includes(g.id));
  const links = chapters.map((g) => `<a href="#${escape(g.id)}">${escape(g.title)}</a>`).join('');
  const sections = chapters.map((g) => `<article id="${escape(g.id)}"><h2>${escape(g.title)}</h2>${roleNote(g.roles)}${g.steps.map((s, i) => {
    const bytes = fs.readFileSync(path.join(web, 'public', s.image));
    return `<section><h3>${i + 1}. ${escape(s.title)}</h3>${roleNote(s.roles)}<figure><img width="${s.width}" height="${s.height}" src="data:image/png;base64,${bytes.toString('base64')}" alt="${escape(s.alt)}"><figcaption>Ảnh chụp giao diện thử nghiệm. Khung cam đánh số là chỗ bấm, số khung khớp với các bước bên dưới; tên và số liệu trên ảnh chỉ là minh họa.</figcaption></figure><ol>${s.actions.map((a) => `<li>${escape(a)}</li>`).join('')}</ol><aside><b>Kết quả cần kiểm tra</b><p>${escape(s.check)}</p></aside></section>`;
  }).join('')}</article>`).join('');
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bảo Long Scrap Hub · ${escape(area.title)}</title><style>html{scroll-behavior:smooth}body{max-width:1280px;margin:32px auto;padding:0 24px;font:16px/1.7 system-ui,sans-serif;color:#17202b;background:white}h1{font-size:32px;line-height:1.3}h2{padding-top:24px;color:#0F766E}h3{font-size:24px;margin:24px 0 16px}header p,figcaption,.role{color:#586879}nav{display:flex;gap:12px;flex-wrap:wrap}nav a,button{border:1px solid #d1dae4;padding:10px 14px;border-radius:10px;color:#17202b;background:white;font:inherit;cursor:pointer;text-decoration:none}section{padding:16px 0 32px;border-top:1px solid #dce2e8}li{padding:6px 0}aside{padding:16px;background:#ecf8f2;border-left:4px solid #20835c;border-radius:6px}aside p{margin:6px 0}figure{margin:0}img{display:block;width:100%;height:auto;border:1px solid #ccd5df;border-radius:12px}figcaption{font-size:12px;margin:6px 0}footer{margin:24px 0}@media print{body{margin:0;font-size:11pt}nav,button{display:none}section{break-before:page}figure{break-inside:avoid}img{max-height:470px;object-fit:contain}h3{font-size:19pt}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}</style></head><body><header><p>BLS HUB · HƯỚNG DẪN BẰNG HÌNH ẢNH · CẬP NHẬT ${today}</p><h1>${escape(area.title)}</h1><p>${escape(area.intro)}</p><p>${escape(area.note)}</p><button type="button" onclick="window.print()">In / Lưu PDF</button><nav aria-label="Các phần hướng dẫn">${links}</nav></header>${sections}<footer>Tài liệu chứa sẵn toàn bộ hình ảnh, dùng được khi không có mạng. Trong web, bấm Xem hướng dẫn bằng hình ảnh ở đầu trang để mở lại; hướng dẫn không tự bật.</footer></body></html>`;
  const out = path.join(web, 'public', area.downloadHref);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`${area.area}: ${chapters.reduce((n, g) => n + g.steps.length, 0)} bước, ${(Buffer.byteLength(html) / 1048576).toFixed(1)} MB → public${area.downloadHref}${resized ? ' (đã cập nhật kích thước ảnh)' : ''}`);
}

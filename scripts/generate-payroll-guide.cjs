const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const target = path.join(root, 'apps/web-admin/public/payroll-guide');
const content = path.join(root, 'apps/web-admin/src/components/payroll/payrollGuideContent.ts');
const moduleValue = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(content, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: moduleValue, exports: moduleValue.exports });
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sections = moduleValue.exports.payrollGuideSteps.map((step, index) => {
  const image = fs.readFileSync(path.join(root, 'apps/web-admin/public', step.image));
  return `<section><h2>${index + 1}. ${escape(step.title)}</h2><ol>${step.actions.map(action => `<li>${escape(action)}</li>`).join('')}</ol><p class="check"><b>Kiểm tra:</b> ${escape(step.check)}</p><figure><img src="data:image/png;base64,${image.toString('base64')}" alt="${escape(step.alt)}"><figcaption>Ảnh giao diện với dữ liệu minh họa, không phải mức lương mặc định.</figcaption></figure></section>`;
}).join('');
const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FieldPulse — Hướng dẫn bảng công và phiếu lương</title><style>body{max-width:1000px;margin:40px auto;padding:0 24px;font:16px/1.7 system-ui,sans-serif;color:#17202b;background:#fff}h1{font-size:30px;line-height:1.3}h2{font-size:23px}section{padding:24px 0;border-top:1px solid #d9e0e7}li{padding:5px 0}.check{padding:16px;background:#eef7f2;border-left:4px solid #168458}figure{margin:24px 0}img{display:block;max-width:100%;height:auto;margin:auto;border:1px solid #d9e0e7;border-radius:10px}figcaption{font-size:12px;color:#626f7d;text-align:center}header p{color:#626f7d}@media print{body{margin:0;font-size:11pt}section{break-before:page}figure,img{break-inside:avoid}img{max-height:500px;object-fit:contain}}</style><header><p>FIELDPULSE · HƯỚNG DẪN CHO NGƯỜI THAO TÁC</p><h1>Từ Excel chấm công đến phiếu lương trên mobile</h1><p>8 giờ = 1 công · Chuẩn 28 công · Phát hành dữ liệu và chuyển tiền là hai thao tác riêng.</p><p>Quản trị chuẩn bị tài khoản/mã NV và cấp quyền. Kế toán thiết lập mức lương, đối chiếu và duyệt từng kỳ. Nhân viên chỉ xem dữ liệu đã phát hành cho mình.</p></header>${sections}<footer>Hướng dẫn có thể mở lại trong mục Bảng công. File này chứa đầy đủ ảnh, có thể xem khi không có mạng hoặc in thành PDF.</footer></html>`;
fs.writeFileSync(path.join(target, 'huong-dan-bang-cong.html'), html);
console.log('Standalone illustrated guide generated:', Buffer.byteLength(html), 'bytes');

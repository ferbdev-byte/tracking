#!/usr/bin/env node
/**
 * Tạo tài khoản đăng nhập cho nhân viên trong bảng lương (trừ Phan Vũ Hải và Bùi Nhựt Thịnh), qua API thật,
 * bằng chính tài khoản SUPER_ADMIN của người chạy. Không đọc .env, không chạm cơ sở dữ liệu trực tiếp.
 *
 *   node apps/api-server/scripts/create-staff-accounts.cjs                 # API thật (Render)
 *   API_URL=http://127.0.0.1:4001 node apps/api-server/scripts/create-staff-accounts.cjs   # API thử nghiệm
 *
 * Script hỏi tên đăng nhập + mật khẩu SUPER_ADMIN ngay trong terminal (mật khẩu không hiện), liệt kê kế hoạch,
 * hỏi xác nhận rồi mới tạo. Người đã có tài khoản (trùng họ tên) được bỏ qua. Mật khẩu tạm chỉ in ra terminal.
 */
const readline = require('node:readline');
const { randomInt } = require('node:crypto');

const API = (process.env.API_URL || 'https://tracking-ih70.onrender.com').replace(/\/$/, '');
const STAFF = [
  { fullName: 'Lê Tuấn Anh', department: 'Vận Hành' },
  { fullName: 'Huỳnh Trung Nghĩa', department: 'Vận Hành' },
  { fullName: 'Nguyễn Hải Dương', department: 'Vận Hành' },
  { fullName: 'Đặng Thành Trọng', department: 'Vận Hành' },
  { fullName: 'Trang Kim Lan', department: 'Văn Phòng' },
  { fullName: 'Trần Thanh Bảo', department: 'Văn Phòng' },
  { fullName: 'Võ Ngọc Cường', department: 'Kỹ Thuật' },
];

const plain = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
const slug = (s) => plain(s).replace(/[^a-z0-9]/g, '');
const tempPassword = () => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return Array.from({ length: 10 }, () => a[randomInt(a.length)]).join('') + randomInt(10, 99);
};

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
let muted = false;
const write = rl._writeToOutput.bind(rl);
rl._writeToOutput = (s) => write(muted && !s.startsWith('\r') && s !== '\n' && s !== '\r\n' ? '*' : s);
// Lines are queued so input typed (or piped) before a question is asked is not lost.
const lines = [], waiting = [];
rl.on('line', (line) => { if (waiting.length) waiting.shift()(line); else lines.push(line); });
rl.on('close', () => { while (waiting.length) waiting.shift()(''); });
function ask(question, hidden = false) {
  process.stdout.write(question);
  muted = hidden && !!process.stdin.isTTY;
  return new Promise((resolve) => {
    const done = (answer) => { if (muted) process.stdout.write('\n'); muted = false; resolve(String(answer).trim()); };
    if (lines.length) done(lines.shift()); else waiting.push(done);
  });
}
async function call(path, token, init = {}) {
  const res = await fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${init.method || 'GET'} ${path}: ${res.status} ${body.error || ''}`.trim());
  return body;
}

(async () => {
  console.log(`API: ${API}`);
  const username = await ask('Tên đăng nhập SUPER_ADMIN: ');
  const password = await ask('Mật khẩu: ', true);
  const login = await call('/api/v1/auth/login', null, { method: 'POST', body: JSON.stringify({ username, password }), headers: { 'X-Device-Label': 'create-staff-accounts script' } });
  const token = login.token;
  if (!token) throw new Error('Đăng nhập không trả về phiên.');
  if (login.user && login.user.role !== 'SUPER_ADMIN') throw new Error('Cần tài khoản SUPER_ADMIN.');

  const accounts = await call('/api/v1/admin/accounts', token);
  const list = Array.isArray(accounts) ? accounts : accounts.data || [];
  const departments = await call('/api/v1/admin/departments', token).catch(() => []);
  const deptList = Array.isArray(departments) ? departments : departments.data || [];
  const takenUsernames = new Set(list.map((a) => String(a.username).toLowerCase()));

  const plan = STAFF.map((p) => {
    const existing = list.find((a) => plain(a.fullName) === plain(p.fullName));
    if (existing) return { ...p, skip: `đã có tài khoản "${existing.username}"` };
    let u = slug(p.fullName), n = 2;
    while (takenUsernames.has(u)) u = `${slug(p.fullName)}${n++}`;
    takenUsernames.add(u);
    const dept = deptList.find((d) => plain(d.name) === plain(p.department));
    return { ...p, username: u, departmentId: dept ? dept.id : undefined, deptNote: dept ? p.department : `${p.department} (chưa có phòng ban này, tạo không gán phòng)` };
  });

  console.log('\nKế hoạch:');
  for (const p of plan) console.log(p.skip ? `  - ${p.fullName}: bỏ qua, ${p.skip}` : `  + ${p.fullName} → ${p.username} · vai trò USER · ${p.deptNote}`);
  const todo = plan.filter((p) => !p.skip);
  if (!todo.length) return console.log('\nKhông có ai cần tạo.');
  if ((await ask(`\nTạo ${todo.length} tài khoản? Gõ "co" để xác nhận: `)).toLowerCase() !== 'co') return console.log('Đã hủy, không tạo gì.');

  console.log('\nKết quả (mật khẩu tạm chỉ hiện ở đây, hãy đưa riêng cho từng người và đề nghị đổi khi đăng nhập):');
  for (const p of todo) {
    const pw = tempPassword();
    try {
      await call('/api/v1/admin/accounts', token, { method: 'POST', body: JSON.stringify({ username: p.username, password: pw, fullName: p.fullName, role: 'USER', ...(p.departmentId ? { departmentId: p.departmentId } : {}) }) });
      console.log(`  ✓ ${p.fullName.padEnd(20)} ${p.username.padEnd(18)} ${pw}`);
    } catch (e) {
      console.log(`  ✗ ${p.fullName}: ${e.message}`);
    }
  }
})().catch((e) => { console.error('Lỗi:', e.message); process.exitCode = 1; }).finally(() => rl.close());

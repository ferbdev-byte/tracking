// Trang đăng nhập: Chrome tự điền tô nền ô tên và ô mật khẩu theo màu ô của theme (không còn một mảng màu nhạt đầu ô),
// chữ theo màu chữ của theme; ô mật khẩu đang che giữ trong suốt để lớp chấm bên dưới vẫn thấy.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '../src/components/calm/sys/calm-login.css'), 'utf8');
const rule = sel => { const m = css.match(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\:]/g, '\\$&')}\\s*[,{][^}]*}`)); assert.ok(m, `missing ${sel}`); return m[0]; };

const fill = rule('.cl-input:-webkit-autofill');
assert.match(fill, /box-shadow: inset 0 0 0 1px var\(--calm-border-control\), inset 0 0 0 1000px var\(--calm-surface\)/, 'whole field painted in the theme surface');
assert.match(fill, /-webkit-text-fill-color: var\(--calm-ink\)/, 'text in the theme ink, not the browser colour');
assert.doesNotMatch(fill, /#[0-9a-f]{3,6}\b/i, 'theme variables only');
assert.match(css, /\.cl-input:-webkit-autofill:focus \{[^}]*inset 0 0 0 1px var\(--calm-focus\)/, 'focus ring kept');
const masked = rule('.cl-input.is-masked:-webkit-autofill');
assert.match(masked, /box-shadow: none/);
assert.match(masked, /-webkit-text-fill-color: transparent/, 'the masked password shows only the overlay dots');
assert.ok(css.indexOf('.cl-input.is-masked:-webkit-autofill') > css.indexOf('.cl-input[aria-invalid]:-webkit-autofill'), 'masked rule comes last so it wins');
const input = fs.readFileSync(path.join(__dirname, '../src/components/login/SciFiInput.tsx'), 'utf8');
assert.match(input, /className=\{`cl-input/, 'both login fields use .cl-input');
console.log('PASS: login autofill paints the whole field in the theme colours, masked password stays see-through');

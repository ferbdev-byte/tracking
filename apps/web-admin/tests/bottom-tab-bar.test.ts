import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

console.log('=== KIỂM TRA TOÀN DIỆN BOTTOM TAB BAR (CALM) & KHẮC PHỤC CHẮN CLICK ===\n');

const cssTabbarPath = path.resolve(__dirname, '../src/components/calm/calm-tabbar.css');
const css071Path = path.resolve(__dirname, '../src/components/ui/lucian-071.css');
const snackbarTsxPath = path.resolve(__dirname, '../src/components/ui/LucianUndoSnackbar.tsx');
const pageTsxPath = path.resolve(__dirname, '../src/app/page.tsx');
const tabbarTsxPath = path.resolve(__dirname, '../src/components/calm/CalmBottomTabBar.tsx');

const cssTabbar = fs.readFileSync(cssTabbarPath, 'utf-8');
const css071 = fs.readFileSync(css071Path, 'utf-8');
const snackbarTsx = fs.readFileSync(snackbarTsxPath, 'utf-8');
const pageTsx = fs.readFileSync(pageTsxPath, 'utf-8');
const tabbarTsx = fs.readFileSync(tabbarTsxPath, 'utf-8');

// 1. Kiểm tra z-index phân tầng của Tab Bar (giữ nguyên 3000 → 3100 → 3200)
assert(
  /\.calm-tabbar-wrapper\s*\{[^}]*z-index: 3000;/.test(cssTabbar),
  'FAIL: .calm-tabbar-wrapper phải có z-index: 3000 khớp tiêu chuẩn hệ thống'
);
assert(
  /\.calm-sheet-backdrop\s*\{[^}]*z-index: 3100;/.test(cssTabbar),
  'FAIL: .calm-sheet-backdrop phải có z-index: 3100'
);
assert(
  /\.calm-sheet\s*\{[^}]*z-index: 3200;/.test(cssTabbar),
  'FAIL: .calm-sheet phải có z-index: 3200'
);
assert(
  /\.calm-tabbar-wrapper\s*\{[^}]*position: fixed;/.test(cssTabbar) && cssTabbar.includes('env(safe-area-inset-bottom'),
  'FAIL: Tab bar phải cố định đáy và chừa safe-area'
);
console.log('✓ 1. Z-index phân tầng chuẩn: Tabbar (3000) -> Backdrop (3100) -> Sheet (3200);');

// 2. Kiểm tra triệt tiêu phần tử vô hình đè lên Tab Bar từ LucianUndoSnackbar (071)
assert(
  css071.includes('pointer-events: none;') && css071.includes('visibility: hidden;'),
  'FAIL: .u071-snack khi chưa mở phải có pointer-events: none và visibility: hidden'
);
assert(
  css071.includes('.u071-snack.is-open') &&
  css071.includes('pointer-events: auto;') &&
  css071.includes('visibility: visible;'),
  'FAIL: .u071-snack khi .is-open phải có pointer-events: auto và visibility: visible'
);
assert(
  snackbarTsx.includes('(isOpen || activeAction) &&'),
  'FAIL: LucianUndoSnackbar phải bọc điều kiện render để không mount host DOM thừa'
);
console.log('✓ 2. LucianUndoSnackbar (071) không còn nuốt click: pointer-events: none, visibility: hidden và conditional render;');

// 3. Kiểm tra Slide Over mobile trên trang chủ (page.tsx)
assert(
  pageTsx.includes('pointer-events-none invisible delay-300 lg:visible lg:delay-0'),
  'FAIL: Slide Over mobile trong page.tsx phải có pointer-events-none invisible delay-300 khi đóng để bảo toàn animation'
);
console.log('✓ 3. Slide Over mobile có animation đóng mượt mà (delay-300) và không che khuất đáy màn hình khi đóng;');

// 4. Kiểm tra cấu trúc Link / Button của các tab trong CalmBottomTabBar
assert(
  tabbarTsx.includes('role="tab"'),
  'FAIL: Tabbar item phải có role="tab"'
);
assert(
  tabbarTsx.includes('role="tablist"'),
  'FAIL: Tabbar phải có role="tablist"'
);
assert(
  tabbarTsx.includes('setIsSheetOpen((prev) => !prev)'),
  'FAIL: Nút "Thêm" phải có toggle click handler mở rộng Sheet'
);
assert(
  tabbarTsx.includes('aria-haspopup="dialog"') && tabbarTsx.includes('aria-expanded={isSheetOpen}'),
  'FAIL: Nút "Thêm" phải khai báo aria-haspopup="dialog" + aria-expanded'
);
assert(
  !tabbarTsx.includes('pointer-events: none') && !tabbarTsx.includes('disabled'),
  'FAIL: Tabbar không được chứa cờ vô hiệu hóa sự kiện'
);
console.log('✓ 4. CalmBottomTabBar cấu trúc sự kiện click chuẩn xác, không bị chặn;');

console.log('\n=== TẤT CẢ CÁC KIỂM TRA PHẦN A ĐỀU THÀNH CÔNG 100% ===');

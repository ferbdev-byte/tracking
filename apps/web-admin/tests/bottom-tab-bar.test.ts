import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

console.log('=== KIỂM TRA TOÀN DIỆN BOTTOM TAB BAR & KHẮC PHỤC CHẮN CLICK ===\n');

const css041Path = path.resolve(__dirname, '../src/components/ui/lucian-041.css');
const css071Path = path.resolve(__dirname, '../src/components/ui/lucian-071.css');
const snackbarTsxPath = path.resolve(__dirname, '../src/components/ui/LucianUndoSnackbar.tsx');
const pageTsxPath = path.resolve(__dirname, '../src/app/page.tsx');
const tabbarTsxPath = path.resolve(__dirname, '../src/components/navigation/LucianBottomTabBar.tsx');

const css041 = fs.readFileSync(css041Path, 'utf-8');
const css071 = fs.readFileSync(css071Path, 'utf-8');
const snackbarTsx = fs.readFileSync(snackbarTsxPath, 'utf-8');
const pageTsx = fs.readFileSync(pageTsxPath, 'utf-8');
const tabbarTsx = fs.readFileSync(tabbarTsxPath, 'utf-8');

// 1. Kiểm tra z-index và token của Tab Bar
assert(
  css041.includes('.u041-tabbar-wrapper') && css041.includes('z-index: 3000;'),
  'FAIL: .u041-tabbar-wrapper phải có z-index: 3000 khớp tiêu chuẩn hệ thống'
);
assert(
  css041.includes('.u041-sheet-backdrop') && css041.includes('z-index: 3100;'),
  'FAIL: .u041-sheet-backdrop phải có z-index: 3100'
);
assert(
  css041.includes('.u041-sheet-content') && css041.includes('z-index: 3200;'),
  'FAIL: .u041-sheet-content phải có z-index: 3200'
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

// 4. Kiểm tra cấu trúc Link / Button của các tab trong LucianBottomTabBar
assert(
  tabbarTsx.includes('role="tab"'),
  'FAIL: Tabbar item phải có role="tab"'
);
assert(
  tabbarTsx.includes('onClick={() => setIsSheetOpen((prev) => !prev)}'),
  'FAIL: Nút "Thêm" phải có toggle click handler mở rộng Sheet'
);
assert(
  !tabbarTsx.includes('pointer-events: none') && !tabbarTsx.includes('disabled'),
  'FAIL: Tabbar không được chứa cờ vô hiệu hóa sự kiện'
);
console.log('✓ 4. LucianBottomTabBar cấu trúc sự kiện click chuẩn xác, không bị chặn;');

console.log('\n=== TẤT CẢ CÁC KIỂM TRA PHẦN A ĐỀU THÀNH CÔNG 100% ===');

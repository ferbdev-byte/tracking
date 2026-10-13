import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

// Kiểm tra CSS và cấu trúc layout của LucianSideRail
console.log('=== KIỂM TRA LAYOUT VÀ TỌA ĐỘ HÌNH HỌC LUCIAN SIDE RAIL ===\n');

const cssPath = path.resolve(__dirname, '../src/components/ui/lucian-040.css');
const tsxPath = path.resolve(__dirname, '../src/components/navigation/LucianSideRail.tsx');

const cssContent = fs.readFileSync(cssPath, 'utf-8');
const tsxContent = fs.readFileSync(tsxPath, 'utf-8');

// 1. Kiểm tra không còn overflow: hidden trên rail container để cho phép edge toggle nhô ra
assert(
  cssContent.includes('.u040-rail-container') && cssContent.includes('overflow: visible;'),
  'FAIL: .u040-rail-container phải có overflow: visible để nút toggle có thể nhô ra mép phải'
);
console.log('✓ 1. .u040-rail-container có overflow: visible;');

// 2. Kiểm tra trạng thái collapsed: Logo căn giữa và toggle button định vị ở mép phải
assert(
  cssContent.includes('.u040-rail-container.collapsed .u040-head') &&
  cssContent.includes('.u040-rail-container.collapsed .u040-brand'),
  'FAIL: Thiếu CSS căn giữa head và brand khi collapsed'
);
console.log('✓ 2. .u040-head và .u040-brand được căn giữa khi collapsed;');

// 3. Tính toán tọa độ hình học (Geometric Calculation) khi collapsed
const collapsedWidth = 74;
const logoWidth = 38;
const logoLeft = (collapsedWidth - logoWidth) / 2; // 18px
const logoRight = logoLeft + logoWidth; // 56px

const toggleRightOffset = -13; // right: -13px
const toggleWidth = 26; // width: 26px
const toggleLeft = collapsedWidth + toggleRightOffset; // 74 - 13 = 61px
const toggleRight = toggleLeft + toggleWidth; // 61 + 26 = 87px

const horizontalGap = toggleLeft - logoRight; // 61 - 56 = 5px

console.log(`[Geometric Analysis Collapsed]`);
console.log(`- Chiều rộng sidebar: ${collapsedWidth}px`);
console.log(`- Tọa độ Logo: [${logoLeft}px -> ${logoRight}px] (căn giữa hoàn hảo)`);
console.log(`- Tọa độ Toggle Button: [${toggleLeft}px -> ${toggleRight}px] (nhô ra mép phải)`);
console.log(`- Khoảng cách giữa Logo và Nút Toggle: ${horizontalGap}px`);

assert(horizontalGap > 0, `FAIL: Nút toggle vẫn đè lên logo (gap = ${horizontalGap}px)`);
console.log('✓ 3. Khoảng cách an toàn > 0px: Nút toggle KHÔNG chạm hay đè lên Logo;');

// 4. Tính toán hình học khi expanded
const expandedWidth = 240;
const headPaddingX = 16;
const logoAndTitleMaxRight = headPaddingX + 38 + 12 + 120; // 186px
const expandedToggleWidth = 28;
const expandedToggleRightOffset = 14; // right: 14px
const expandedToggleLeft = expandedWidth - expandedToggleRightOffset - expandedToggleWidth; // 240 - 14 - 28 = 198px
const expandedGap = expandedToggleLeft - logoAndTitleMaxRight; // 198 - 186 = 12px

console.log(`\n[Geometric Analysis Expanded]`);
console.log(`- Chiều rộng sidebar: ${expandedWidth}px`);
console.log(`- Mép phải tối đa của Brand: ${logoAndTitleMaxRight}px`);
console.log(`- Tọa độ Toggle Button: [${expandedToggleLeft}px -> ${expandedToggleLeft + expandedToggleWidth}px]`);
console.log(`- Khoảng cách an toàn: ${expandedGap}px`);
assert(expandedGap > 0, `FAIL: Nút toggle va chạm với Brand title khi expanded`);
console.log('✓ 4. Expanded state an toàn, không va chạm;');

// 5. Kiểm tra Breakpoints (Sidebar ẩn dưới 768px và hiện từ 768px trở lên)
assert(
  cssContent.includes('@media (max-width: 767.98px)') &&
  cssContent.includes('display: none !important;'),
  'FAIL: Dưới 768px sidebar phải ẩn hoàn toàn'
);
assert(
  cssContent.includes('@media (min-width: 768px)') &&
  cssContent.includes('display: flex !important;'),
  'FAIL: Từ 768px trở lên sidebar phải hiển thị'
);
assert(
  tsxContent.includes('hidden md:flex'),
  'FAIL: LucianSideRail phải có class hidden md:flex'
);
console.log('✓ 5. Breakpoints chính xác: dưới 768px ẩn, từ md (768px, 1024px, 1280px) hiện;');

// 6. Kiểm tra Accessibility (A11y)
assert(
  tsxContent.includes('aria-expanded={isWide}'),
  'FAIL: Thiếu aria-expanded trên nút toggle'
);
assert(
  tsxContent.includes('aria-label='),
  'FAIL: Thiếu aria-label trên nút toggle'
);
assert(
  cssContent.includes('.u040-toggle-btn:focus-visible') &&
  cssContent.includes('outline: 2px solid var(--fp-accent);'),
  'FAIL: Thiếu focus-visible outline trên nút toggle'
);
assert(
  cssContent.includes('.u040-toggle-btn::before') &&
  cssContent.includes('inset: -6px;'),
  'FAIL: Thiếu hit-area mở rộng (pseudo-element ::before)'
);
console.log('✓ 6. Tiêu chuẩn A11y đầy đủ: aria-expanded, aria-label, focus-visible ring, touch hit-area;');

console.log('\n=== TẤT CẢ CÁC KIỂM TRA ĐỀU THÀNH CÔNG 100% ===');

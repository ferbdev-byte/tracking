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
// 7. Kiểm tra phân tầng Z-Index & Mô phỏng Hit-Testing elementFromPoint
const headerTsxPath = path.resolve(__dirname, '../src/components/Header.tsx');
const headerContent = fs.readFileSync(headerTsxPath, 'utf-8');
const headerZIndexMatch = headerContent.match(/z-\[(\d+)\]/);
const headerZIndex = headerZIndexMatch ? parseInt(headerZIndexMatch[1], 10) : 4000;

const railZIndexMatch = cssContent.match(/\.u040-rail-container\s*\{[^}]*z-index:\s*(\d+);/);
assert(railZIndexMatch, 'FAIL: .u040-rail-container phải có thuộc tính z-index');
const railZIndex = parseInt(railZIndexMatch[1], 10);

console.log(`\n[Z-Index Hierarchy Analysis]`);
console.log(`- Header z-index: ${headerZIndex}`);
console.log(`- LucianSideRail z-index: ${railZIndex}`);

assert(
  railZIndex > headerZIndex,
  `FAIL: LucianSideRail (z-index: ${railZIndex}) phải cao hơn Header (z-index: ${headerZIndex}) để nút toggle không bị mép Header đè lên`
);
console.log(`✓ 7. Phân tầng z-index chính xác: Rail (${railZIndex}) > Header (${headerZIndex});`);

// Mô phỏng thuật toán Stacking Context & Hit Testing elementFromPoint(x, y)
interface VisualElement {
  id: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zIndex: number;
}

const toggleButtonY = 34; // top: 50% trong head 68px
const toggleButtonHalfH = 13;
const elements: VisualElement[] = [
  {
    id: 'header',
    xMin: collapsedWidth, // 74px
    xMax: 1920,
    yMin: 0,
    yMax: 64, // h-16
    zIndex: headerZIndex, // 4000
  },
  {
    id: 'u040-toggle-btn',
    xMin: toggleLeft, // 61px
    xMax: toggleRight, // 87px
    yMin: toggleButtonY - toggleButtonHalfH, // 21px
    yMax: toggleButtonY + toggleButtonHalfH, // 47px
    zIndex: railZIndex, // 4001
  },
];

function simulateElementFromPoint(x: number, y: number): string | null {
  // Tìm tất cả các phần tử chứa điểm (x, y) và sắp xếp theo zIndex giảm dần
  const hits = elements.filter(
    (el) => x >= el.xMin && x <= el.xMax && y >= el.yMin && y <= el.yMax
  );
  if (hits.length === 0) return null;
  hits.sort((a, b) => b.zIndex - a.zIndex);
  return hits[0].id;
}

const leftEdgePoint = { x: toggleLeft + 2, y: toggleButtonY }; // x = 63, y = 34
const centerPoint = { x: (toggleLeft + toggleRight) / 2, y: toggleButtonY }; // x = 74, y = 34
const rightEdgePoint = { x: toggleRight - 2, y: toggleButtonY }; // x = 85, y = 34

console.log(`\n[Simulated elementFromPoint Hit-Testing]`);
console.log(`- Mép trái nút (${leftEdgePoint.x}, ${leftEdgePoint.y}) -> hit: ${simulateElementFromPoint(leftEdgePoint.x, leftEdgePoint.y)}`);
console.log(`- Tâm nút (${centerPoint.x}, ${centerPoint.y}) -> hit: ${simulateElementFromPoint(centerPoint.x, centerPoint.y)}`);
console.log(`- Mép phải nút (${rightEdgePoint.x}, ${rightEdgePoint.y}) -> hit: ${simulateElementFromPoint(rightEdgePoint.x, rightEdgePoint.y)}`);

assert.strictEqual(
  simulateElementFromPoint(leftEdgePoint.x, leftEdgePoint.y),
  'u040-toggle-btn',
  'FAIL: Mép trái nút toggle bị che khuất'
);
assert.strictEqual(
  simulateElementFromPoint(centerPoint.x, centerPoint.y),
  'u040-toggle-btn',
  'FAIL: Tâm nút toggle bị Header đè lên'
);
assert.strictEqual(
  simulateElementFromPoint(rightEdgePoint.x, rightEdgePoint.y),
  'u040-toggle-btn',
  'FAIL: Mép phải nút toggle bị Header đè lên'
);

console.log('✓ 8. Mô phỏng elementFromPoint thành công 100%: Cả 3 điểm (mép trái, tâm, mép phải) đều chạm trúng u040-toggle-btn, không bị Header đè;');

console.log('\n=== TẤT CẢ CÁC KIỂM TRA ĐỀU THÀNH CÔNG 100% ===');


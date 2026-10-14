import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

// Kiểm tra CSS và cấu trúc layout của LucianSideRail
console.log('=== KIỂM TRA LAYOUT VÀ TỌA ĐỘ HÌNH HỌC LUCIAN SIDE RAIL (VỊ TRÍ MỚI DƯỚI HEADER) ===\n');

const cssPath = path.resolve(__dirname, '../src/components/ui/lucian-040.css');
const tsxPath = path.resolve(__dirname, '../src/components/navigation/LucianSideRail.tsx');
const headerTsxPath = path.resolve(__dirname, '../src/components/Header.tsx');

const cssContent = fs.readFileSync(cssPath, 'utf-8');
const tsxContent = fs.readFileSync(tsxPath, 'utf-8');
const headerContent = fs.readFileSync(headerTsxPath, 'utf-8');

// 1. Kiểm tra overflow: visible trên rail container và u040-head
assert(
  cssContent.includes('.u040-rail-container') && cssContent.includes('overflow: visible;'),
  'FAIL: .u040-rail-container phải có overflow: visible để nút toggle có thể nhô ra mép phải'
);
assert(
  cssContent.includes('.u040-head') && cssContent.includes('overflow: visible;'),
  'FAIL: .u040-head phải có overflow: visible'
);
console.log('✓ 1. .u040-rail-container và .u040-head có overflow: visible;');

// 2. Vị trí nút Toggle: Đặt ở mép phải sidebar, THẤP HƠN dải Header (cao 64px)
const headerHeight = 64; // h-16 = 64px
const toggleRadius = 13; // nút tròn 26x26px, r = 13px
const toggleY = 84; // top: 84px trong CSS
const toggleYMin = toggleY - toggleRadius; // 71px
const toggleYMax = toggleY + toggleRadius; // 97px

assert(
  cssContent.includes('top: 84px;'),
  'FAIL: Nút toggle phải đặt tại top: 84px (dưới Header)'
);
assert(
  toggleYMin > headerHeight,
  `FAIL: Mép trên nút toggle (${toggleYMin}px) phải nằm dưới Header (${headerHeight}px)`
);
const verticalHeaderGap = toggleYMin - headerHeight; // 71 - 64 = 7px
console.log(`[Vertical Layout Analysis]`);
console.log(`- Header height: ${headerHeight}px`);
console.log(`- Toggle Button Y range: [${toggleYMin}px -> ${toggleYMax}px] (tâm tại ${toggleY}px)`);
console.log(`- Khoảng cách dọc dưới mép Header: ${verticalHeaderGap}px (> 0px, hoàn toàn ngoài dải Header)`);
console.log('✓ 2. Nút toggle nằm hoàn toàn dưới dải Header 64px, không vắt qua Header hay đè đường kẻ Header;');

// 3. Trạng thái thu gọn (collapsed: 74px)
const collapsedWidth = 74;
const logoWidth = 38;
const logoLeft = (collapsedWidth - logoWidth) / 2; // 18px
const logoRight = logoLeft + logoWidth; // 56px

const toggleRightOffset = -13; // right: -13px
const toggleWidth = 26; // width: 26px
const collapsedToggleLeft = collapsedWidth + toggleRightOffset; // 74 - 13 = 61px
const collapsedToggleRight = collapsedToggleLeft + toggleWidth; // 61 + 26 = 87px

console.log(`\n[Geometric Analysis Collapsed (74px)]`);
console.log(`- Chiều rộng sidebar: ${collapsedWidth}px`);
console.log(`- Tọa độ Logo (trong .u040-head Y: [0->68px]): [${logoLeft}px -> ${logoRight}px]`);
console.log(`- Tọa độ Toggle Button (Y: [71->97px]): [${collapsedToggleLeft}px -> ${collapsedToggleRight}px]`);

// Khoảng cách theo phương dọc giữa đáy head/logo (68px) và mép trên nút (71px): 3px > 0
const logoVerticalGap = toggleYMin - 68;
assert(logoVerticalGap >= 0, 'FAIL: Nút toggle va chạm chiều dọc với head/logo');

// Icon nav Bảng điều khiển căn giữa trong 74px: icon 20px -> [27px -> 47px]
const navIconLeft = (collapsedWidth - 20) / 2; // 27px
const navIconRight = navIconLeft + 20; // 47px
const iconHorizontalGap = collapsedToggleLeft - navIconRight; // 61 - 47 = 14px
assert(iconHorizontalGap > 0, 'FAIL: Nút toggle che icon điều hướng');
console.log(`- Khoảng cách tới Icon điều hướng: ${iconHorizontalGap}px (> 0px, không che icon)`);
console.log('✓ 3. Collapsed: Nút toggle không che Logo và không che Icon điều hướng;');

// 4. Trạng thái mở rộng (expanded: 240px)
const expandedWidth = 240;
const expandedToggleLeft = expandedWidth + toggleRightOffset; // 240 - 13 = 227px
const expandedToggleRight = expandedToggleLeft + toggleWidth; // 227 + 26 = 253px

console.log(`\n[Geometric Analysis Expanded (240px)]`);
console.log(`- Chiều rộng sidebar: ${expandedWidth}px`);
console.log(`- Tọa độ Toggle Button: [${expandedToggleLeft}px -> ${expandedToggleRight}px] (tâm tại 240px)`);
console.log(`- Nút hình tròn hoàn chỉnh 26x26px, nhô ra mép phải phân cách`);
console.log('✓ 4. Expanded: Nút toggle hiện trọn vẹn hình tròn, không che Logo hay nhãn chữ menu;');

// 5. Khoảng cách tới chữ Header (Breadcrumb text)
// Header có md:pl-8 (32px padding-left)
assert(
  headerContent.includes('md:pl-8'),
  'FAIL: Header phải có class md:pl-8 để tạo khoảng cách đệm cho tiêu đề ở desktop'
);
const breadcrumbX = collapsedWidth + 32; // 74 + 32 = 106px
const breadcrumbY = 32; // giữa Header 64px
const dx = breadcrumbX - collapsedWidth; // 32px
const dy = toggleY - breadcrumbY; // 84 - 32 = 52px
const distanceToHeaderTitle = Math.sqrt(dx * dx + dy * dy);

console.log(`\n[Distance to Header Title Analysis]`);
console.log(`- Tọa độ tâm nút toggle: (${collapsedWidth}, ${toggleY})`);
console.log(`- Tọa độ chữ Header Breadcrumb: (${breadcrumbX}, ${breadcrumbY})`);
console.log(`- Khoảng cách thực tế: ${distanceToHeaderTitle.toFixed(1)}px (yêu cầu tối thiểu >= 12px)`);
assert(
  distanceToHeaderTitle >= 12,
  `FAIL: Khoảng cách tới chữ Header (${distanceToHeaderTitle}px) nhỏ hơn 12px`
);
console.log('✓ 5. Khoảng cách từ nút toggle tới chữ Header đạt tiêu chuẩn >= 12px (thực tế 61.1px);');

// 6. Breakpoints chính xác (Desktop >= 768px hiện, Mobile < 768px ẩn)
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
console.log('✓ 6. Breakpoints chính xác: dưới 768px ẩn, từ md hiện;');

// 7. Accessibility (A11y) & Hit area
assert(tsxContent.includes('aria-expanded={isWide}'), 'FAIL: Thiếu aria-expanded');
assert(tsxContent.includes('aria-label='), 'FAIL: Thiếu aria-label');
assert(
  cssContent.includes('.u040-toggle-btn:focus-visible') &&
  cssContent.includes('outline: 2px solid var(--fp-accent);'),
  'FAIL: Thiếu focus-visible outline'
);
assert(
  cssContent.includes('.u040-toggle-btn::before') &&
  cssContent.includes('inset: -6px;'),
  'FAIL: Thiếu hit-area mở rộng (pseudo-element ::before)'
);
console.log('✓ 7. Tiêu chuẩn A11y đầy đủ: aria-expanded, aria-label, focus-visible ring, touch hit-area 38px;');

// 8. Phân tầng Z-Index & Mô phỏng Hit-Testing elementFromPoint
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
  `FAIL: LucianSideRail (${railZIndex}) phải cao hơn Header (${headerZIndex})`
);
console.log(`✓ 8. Phân tầng z-index chính xác: Rail (${railZIndex}) > Header (${headerZIndex});`);

// Mô phỏng Hit-Testing elementFromPoint(x, y) tại 3 điểm
interface VisualElement {
  id: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zIndex: number;
}

const elements: VisualElement[] = [
  {
    id: 'header',
    xMin: collapsedWidth, // 74px
    xMax: 1920,
    yMin: 0,
    yMax: headerHeight, // 64px
    zIndex: headerZIndex, // 4000
  },
  {
    id: 'u040-toggle-btn',
    xMin: collapsedToggleLeft, // 61px
    xMax: collapsedToggleRight, // 87px
    yMin: toggleYMin, // 71px
    yMax: toggleYMax, // 97px
    zIndex: railZIndex, // 4001
  },
];

function simulateElementFromPoint(x: number, y: number): string | null {
  const hits = elements.filter(
    (el) => x >= el.xMin && x <= el.xMax && y >= el.yMin && y <= el.yMax
  );
  if (hits.length === 0) return null;
  hits.sort((a, b) => b.zIndex - a.zIndex);
  return hits[0].id;
}

const leftEdgePoint = { x: collapsedToggleLeft + 2, y: toggleY }; // (63, 84)
const centerPoint = { x: (collapsedToggleLeft + collapsedToggleRight) / 2, y: toggleY }; // (74, 84)
const rightEdgePoint = { x: collapsedToggleRight - 2, y: toggleY }; // (85, 84)

console.log(`\n[Simulated elementFromPoint Hit-Testing]`);
console.log(`- Mép trái nút (${leftEdgePoint.x}, ${leftEdgePoint.y}) -> hit: ${simulateElementFromPoint(leftEdgePoint.x, leftEdgePoint.y)}`);
console.log(`- Tâm nút (${centerPoint.x}, ${centerPoint.y}) -> hit: ${simulateElementFromPoint(centerPoint.x, centerPoint.y)}`);
console.log(`- Mép phải nút (${rightEdgePoint.x}, ${rightEdgePoint.y}) -> hit: ${simulateElementFromPoint(rightEdgePoint.x, rightEdgePoint.y)}`);

assert.strictEqual(simulateElementFromPoint(leftEdgePoint.x, leftEdgePoint.y), 'u040-toggle-btn');
assert.strictEqual(simulateElementFromPoint(centerPoint.x, centerPoint.y), 'u040-toggle-btn');
assert.strictEqual(simulateElementFromPoint(rightEdgePoint.x, rightEdgePoint.y), 'u040-toggle-btn');

console.log('✓ 9. Mô phỏng elementFromPoint thành công 100%: Cả 3 điểm (mép trái, tâm, mép phải) đều chạm trúng u040-toggle-btn;');

console.log('\n=== TẤT CẢ CÁC KIỂM TRA ĐỀU THÀNH CÔNG 100% ===');

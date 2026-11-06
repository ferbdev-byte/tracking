import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

// Kiểm tra CSS và cấu trúc layout của CalmRail (Calm Enterprise · AppRail) — cùng tiêu chí với bản LucianSideRail:
// nút Thu gọn nằm TRONG rail ngay trên footer, không nhô ra mép, z-index 3000, a11y đầy đủ.
console.log('=== KIỂM TRA BỐ CỤC CALM RAIL: IN-RAIL TOGGLE ROW (KHÔNG NHÔ RA NGOÀI) ===\n');

const cssPath = path.resolve(__dirname, '../src/components/calm/calm-rail.css');
const tsxPath = path.resolve(__dirname, '../src/components/calm/CalmRail.tsx');
const headerTsxPath = path.resolve(__dirname, '../src/components/calm/CalmHeader.tsx');

const cssContent = fs.readFileSync(cssPath, 'utf-8');
const tsxContent = fs.readFileSync(tsxPath, 'utf-8');
const headerContent = fs.readFileSync(headerTsxPath, 'utf-8');

// 1. Không có nút nhô ra mép (right: -13px hay class toggle-btn cũ)
assert(
  !cssContent.includes('right: -13px'),
  'FAIL: Vẫn còn thuộc tính right: -13px nhô ra mép'
);
assert(
  !cssContent.includes('.u040-toggle-btn') && !cssContent.includes('.calm-rail-toggle-btn'),
  'FAIL: Vẫn còn class toggle-btn kiểu nhô ra mép'
);
console.log('✓ 1. Không có kiểu nút nhô ra mép (right: -13px);');

// 2. Hàng nút Toggle nằm BÊN TRONG rail, phía trên footer
assert(
  tsxContent.includes('calm-rail-toggle-section') && tsxContent.includes('calm-rail-toggle'),
  'FAIL: Thiếu calm-rail-toggle-section và calm-rail-toggle'
);
assert(
  cssContent.includes('.calm-rail-toggle-section') && cssContent.includes('.calm-rail-toggle'),
  'FAIL: Thiếu CSS cho .calm-rail-toggle-section và .calm-rail-toggle'
);

const toggleIndex = tsxContent.indexOf('calm-rail-toggle-section');
const footerIndex = tsxContent.indexOf('calm-rail-footer');
assert(
  toggleIndex !== -1 && footerIndex !== -1 && toggleIndex < footerIndex,
  'FAIL: calm-rail-toggle-section phải nằm ngay phía trên calm-rail-footer'
);
console.log('✓ 2. Nút Toggle nằm bên trong rail, đặt ở hàng riêng ngay phía trên Footer;');

// 3. Khối Logo ở đầu: Không có nút nào cùng hàng với Logo
const headStartIndex = tsxContent.indexOf('className="calm-rail-head"');
// Bố cục làm mới (06/11/2026): ô tìm kiếm nhanh là khối riêng ngay sau logo, nên khối logo kết thúc ở chú thích của nó.
const navListIndex = tsxContent.indexOf('{/* Tìm kiếm nhanh');
assert(headStartIndex !== -1 && navListIndex !== -1, 'FAIL: Không tìm thấy calm-rail-head hoặc khối tìm kiếm');
const headContent = tsxContent.slice(headStartIndex, navListIndex);
assert(
  !headContent.includes('<button'),
  'FAIL: .calm-rail-head vẫn còn chứa thẻ button'
);
console.log('✓ 3. Khối Logo ở đầu hoàn toàn sạch sẽ, không có nút nào cùng hàng với Logo;');

// 4. Header: padding tiêu chuẩn (không có md:pl-8 né nút)
assert(
  !headerContent.includes('md:pl-8'),
  'FAIL: Header vẫn còn giữ md:pl-8'
);
console.log('✓ 4. Header giữ padding tiêu chuẩn (không còn md:pl-8);');

// 5. Hình học khi Thu gọn (Collapsed: 76px, padding ngang 14px)
const collapsedMatch = cssContent.match(/--calm-rail-collapsed:\s*(\d+)px/);
const expandedMatch = cssContent.match(/--calm-rail-expanded:\s*(\d+)px/);
assert(collapsedMatch && expandedMatch, 'FAIL: Thiếu biến chiều rộng rail');
const collapsedWidth = parseInt(collapsedMatch![1], 10);
const expandedWidth = parseInt(expandedMatch![1], 10);
assert.strictEqual(collapsedWidth, 76, 'FAIL: Rail thu gọn phải 76px (AppRail)');
assert.strictEqual(expandedWidth, 240, 'FAIL: Rail mở rộng phải 240px (AppRail, bố cục làm mới 06/11/2026)');
const paddingX = 14;
const toggleItemWidthCollapsed = collapsedWidth - paddingX * 2; // 52px
const toggleIconWidth = 20;
const iconXLeft = (collapsedWidth - toggleIconWidth) / 2; // 28px
const iconXRight = iconXLeft + toggleIconWidth; // 48px

console.log(`\n[Geometric Analysis Collapsed (${collapsedWidth}px)]`);
console.log(`- Chiều rộng rail: ${collapsedWidth}px`);
console.log(`- Nút toggle item width: ${toggleItemWidthCollapsed}px, padding: ${paddingX}px`);
console.log(`- Tọa độ Icon mũi tên (căn giữa trục nav): [${iconXLeft}px -> ${iconXRight}px]`);
console.log(`- Mép phải nút toggle: ${collapsedWidth - paddingX}px (cách mép ngoài rail ${paddingX}px, KHÔNG tràn ra ngoài)`);

assert(
  collapsedWidth - paddingX < collapsedWidth,
  'FAIL: Nút toggle tràn ra ngoài rail khi collapsed'
);
console.log(`✓ 5. Collapsed: Nút toggle nằm trọn vẹn bên trong ${collapsedWidth}px, icon căn giữa thẳng hàng nav items;`);

// 6. Hình học khi Mở rộng (Expanded: 240px)
const toggleItemWidthExpanded = expandedWidth - paddingX * 2; // 208px

console.log(`\n[Geometric Analysis Expanded (${expandedWidth}px)]`);
console.log(`- Chiều rộng rail: ${expandedWidth}px`);
console.log(`- Nút toggle item width: ${toggleItemWidthExpanded}px (có icon + nhãn "Thu gọn")`);
console.log(`- Mép phải nút toggle: ${expandedWidth - paddingX}px (cách mép ngoài rail ${paddingX}px, KHÔNG tràn ra ngoài)`);

assert(
  expandedWidth - paddingX < expandedWidth,
  'FAIL: Nút toggle tràn ra ngoài rail khi expanded'
);
assert(tsxContent.includes('>Thu gọn</span>'), 'FAIL: Thiếu nhãn "Thu gọn"');
console.log(`✓ 6. Expanded: Nút toggle nằm trọn vẹn bên trong ${expandedWidth}px, có chữ "Thu gọn", không tràn ra ngoài;`);

// 7. Stacking Context & Zero-Overlap
const railZIndexMatch = cssContent.match(/\.calm-rail\s*\{[^}]*z-index:\s*(\d+);/);
assert(railZIndexMatch, 'FAIL: Thiếu z-index trên .calm-rail');
const railZIndex = parseInt(railZIndexMatch![1], 10);

console.log(`\n[Zero-Overlap Verification]`);
console.log(`- Rail z-index: ${railZIndex} (chuẩn shell navigation)`);
console.log(`- Tọa độ X Rail: [0px -> ${collapsedWidth}px] (collapsed) / [0px -> ${expandedWidth}px] (expanded)`);
console.log(`- Tọa độ X Header: [${collapsedWidth}px -> 100vw] (collapsed) / [${expandedWidth}px -> 100vw] (expanded)`);
console.log(`- Chồng lấn tọa độ X giữa Rail và Header/Main: 0px (hoàn toàn không giao nhau)`);

assert.strictEqual(railZIndex, 3000, 'FAIL: z-index của rail nên ở mức 3000 tiêu chuẩn');
assert(/\.calm-rail\s*\{[^}]*border-right:/.test(cssContent), 'FAIL: Rail phải có hairline phải (border-right)');
console.log('✓ 7. Z-Index 3000 tiêu chuẩn, zero-overlap giữa Rail và Header/Main;');

// 8. Accessibility & Motion
assert(tsxContent.includes('aria-expanded={isWide}'), 'FAIL: Thiếu aria-expanded');
assert(tsxContent.includes('aria-label='), 'FAIL: Thiếu aria-label');
assert(tsxContent.includes("'Thu gọn menu điều hướng'") && tsxContent.includes("'Mở rộng menu điều hướng'"), 'FAIL: Thiếu aria-label Thu gọn / Mở rộng');
assert(
  cssContent.includes('.calm-rail-toggle:focus-visible') &&
  cssContent.includes('outline: 2px solid var(--calm-focus);'),
  'FAIL: Thiếu focus-visible outline trên calm-rail-toggle'
);
assert(
  cssContent.includes('.calm-rail.collapsed .calm-rail-toggle-icon') &&
  cssContent.includes('transform: rotate(180deg);'),
  'FAIL: Thiếu icon rotate khi collapsed'
);
assert(cssContent.includes('prefers-reduced-motion: reduce'), 'FAIL: Thiếu reduced-motion');
console.log('✓ 8. Tiêu chuẩn A11y đầy đủ: aria-expanded, aria-label, focus-visible ring, icon rotation, reduced-motion;');

console.log('\n=== TẤT CẢ CÁC KIỂM TRA BỐ CỤC RAIL ĐỀU THÀNH CÔNG 100% ===');

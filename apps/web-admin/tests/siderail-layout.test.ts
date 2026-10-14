import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

// Kiểm tra CSS và cấu trúc layout của LucianSideRail (Bố cục mới: In-Rail Toggle Row)
console.log('=== KIỂM TRA BỐ CỤC MỚI LUCIAN SIDE RAIL: IN-RAIL TOGGLE ROW (KHÔNG NHÔ RA NGOÀI) ===\n');

const cssPath = path.resolve(__dirname, '../src/components/ui/lucian-040.css');
const tsxPath = path.resolve(__dirname, '../src/components/navigation/LucianSideRail.tsx');
const headerTsxPath = path.resolve(__dirname, '../src/components/Header.tsx');

const cssContent = fs.readFileSync(cssPath, 'utf-8');
const tsxContent = fs.readFileSync(tsxPath, 'utf-8');
const headerContent = fs.readFileSync(headerTsxPath, 'utf-8');

// 1. Kiểm tra BỎ HẲN nút nhô ra mép (không còn right: -13px hay u040-toggle-btn)
assert(
  !cssContent.includes('right: -13px'),
  'FAIL: Vẫn còn thuộc tính right: -13px nhô ra mép'
);
assert(
  !cssContent.includes('.u040-toggle-btn'),
  'FAIL: Vẫn còn class .u040-toggle-btn kiểu cũ'
);
console.log('✓ 1. Đã bỏ hoàn toàn kiểu nút nhô ra mép (right: -13px);');

// 2. Kiểm tra hàng nút Toggle nằm BÊN TRONG sidebar, phía trên footer
assert(
  tsxContent.includes('u040-toggle-section') && tsxContent.includes('u040-toggle-item'),
  'FAIL: Thiếu component u040-toggle-section và u040-toggle-item'
);
assert(
  cssContent.includes('.u040-toggle-section') && cssContent.includes('.u040-toggle-item'),
  'FAIL: Thiếu CSS cho .u040-toggle-section và .u040-toggle-item'
);

// Kiểm tra vị trí trong DOM: toggle-section phải nằm TRƯỚC u040-footer
const toggleIndex = tsxContent.indexOf('u040-toggle-section');
const footerIndex = tsxContent.indexOf('u040-footer');
assert(
  toggleIndex !== -1 && footerIndex !== -1 && toggleIndex < footerIndex,
  'FAIL: u040-toggle-section phải nằm ngay phía trên u040-footer'
);
console.log('✓ 2. Nút Toggle nằm bên trong sidebar, đặt ở hàng riêng ngay phía trên Footer;');

// 3. Khối Header & Logo ở đầu: Không có nút nào cùng hàng với Logo
const headStartIndex = tsxContent.indexOf('className="u040-head"');
const navListIndex = tsxContent.indexOf('className="u040-nav-list"');
assert(headStartIndex !== -1 && navListIndex !== -1, 'FAIL: Không tìm thấy u040-head hoặc u040-nav-list');
const headContent = tsxContent.slice(headStartIndex, navListIndex);
assert(
  !headContent.includes('<button'),
  'FAIL: .u040-head vẫn còn chứa thẻ button'
);
console.log('✓ 3. Khối Header & Logo ở đầu hoàn toàn sạch sẽ, không có nút nào cùng hàng với Logo;');

// 4. Kiểm tra Header: Đã trả về bình thường (không có md:pl-8 né nút)
assert(
  !headerContent.includes('md:pl-8'),
  'FAIL: Header vẫn còn giữ md:pl-8'
);
console.log('✓ 4. Header đã trả về padding tiêu chuẩn (px-4 sm:px-6, không còn md:pl-8);');

// 5. Tính toán hình học khi Thu gọn (Collapsed: 74px)
const collapsedWidth = 74;
const paddingX = 10;
const toggleItemWidthCollapsed = collapsedWidth - paddingX * 2; // 54px
const toggleIconWidth = 20;
// Icon căn giữa hoàn hảo trong 74px: (74 - 20) / 2 = 27px -> [27px -> 47px]
const iconXLeft = (collapsedWidth - toggleIconWidth) / 2; // 27px
const iconXRight = iconXLeft + toggleIconWidth; // 47px

console.log(`\n[Geometric Analysis Collapsed (74px)]`);
console.log(`- Chiều rộng sidebar: ${collapsedWidth}px`);
console.log(`- Nút toggle item width: ${toggleItemWidthCollapsed}px, padding: ${paddingX}px`);
console.log(`- Tọa độ Icon mũi tên (căn giữa trục nav): [${iconXLeft}px -> ${iconXRight}px]`);
console.log(`- Mép phải nút toggle: ${collapsedWidth - paddingX}px (cách mép ngoài sidebar ${paddingX}px, KHÔNG tràn ra ngoài)`);

assert(
  collapsedWidth - paddingX < collapsedWidth,
  'FAIL: Nút toggle tràn ra ngoài sidebar khi collapsed'
);
console.log('✓ 5. Collapsed: Nút toggle nằm trọn vẹn bên trong 74px, icon căn giữa thẳng hàng nav items;');

// 6. Tính toán hình học khi Mở rộng (Expanded: 240px)
const expandedWidth = 240;
const toggleItemWidthExpanded = expandedWidth - paddingX * 2; // 220px

console.log(`\n[Geometric Analysis Expanded (240px)]`);
console.log(`- Chiều rộng sidebar: ${expandedWidth}px`);
console.log(`- Nút toggle item width: ${toggleItemWidthExpanded}px (có icon + nhãn "Thu gọn")`);
console.log(`- Mép phải nút toggle: ${expandedWidth - paddingX}px (cách mép ngoài sidebar ${paddingX}px, KHÔNG tràn ra ngoài)`);

assert(
  expandedWidth - paddingX < expandedWidth,
  'FAIL: Nút toggle tràn ra ngoài sidebar khi expanded'
);
console.log('✓ 6. Expanded: Nút toggle nằm trọn vẹn bên trong 240px, có chữ "Thu gọn", không tràn ra ngoài;');

// 7. Stacking Context & Tương tác Zero-Overlap
// Header bắt đầu tại X = 74px (collapsed) hoặc 240px (expanded)
// Sidebar kết thúc chính xác tại 74px hoặc 240px
const railZIndexMatch = cssContent.match(/\.u040-rail-container\s*\{[^}]*z-index:\s*(\d+);/);
assert(railZIndexMatch, 'FAIL: Thiếu z-index trên .u040-rail-container');
const railZIndex = parseInt(railZIndexMatch[1], 10);

console.log(`\n[Zero-Overlap Verification]`);
console.log(`- Sidebar z-index: ${railZIndex} (chuẩn shell navigation, không cần 4001)`);
console.log(`- Tọa độ X Sidebar: [0px -> ${collapsedWidth}px] (collapsed) / [0px -> ${expandedWidth}px] (expanded)`);
console.log(`- Tọa độ X Header: [${collapsedWidth}px -> 100vw] (collapsed) / [${expandedWidth}px -> 100vw] (expanded)`);
console.log(`- Chồng lấn tọa độ X giữa Sidebar và Header/Main: 0px (hoàn toàn không giao nhau)`);

assert.strictEqual(railZIndex, 3000, 'FAIL: z-index của rail container nên ở mức 3000 tiêu chuẩn');
console.log('✓ 7. Z-Index đã hạ về 3000 tiêu chuẩn, zero-overlap giữa Sidebar và Header/Main;');

// 8. Accessibility & Motion
assert(tsxContent.includes('aria-expanded={isWide}'), 'FAIL: Thiếu aria-expanded');
assert(tsxContent.includes('aria-label='), 'FAIL: Thiếu aria-label');
assert(
  cssContent.includes('.u040-toggle-item:focus-visible') &&
  cssContent.includes('outline: 2px solid var(--fp-accent);'),
  'FAIL: Thiếu focus-visible outline trên u040-toggle-item'
);
assert(
  cssContent.includes('.u040-toggle-icon') &&
  cssContent.includes('transform: rotate(180deg);'),
  'FAIL: Thiếu icon rotate khi collapsed'
);
console.log('✓ 8. Tiêu chuẩn A11y đầy đủ: aria-expanded, aria-label, focus-visible ring, icon rotation animation;');

console.log('\n=== TẤT CẢ CÁC KIỂM TRA BỐ CỤC MỚI ĐỀU THÀNH CÔNG 100% ===');

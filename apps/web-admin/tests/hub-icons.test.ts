import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as icons from '../src/icons';

// The hub's own icon set (src/icons): every icon draws, picks the right drawing for its size, and every name the screens import exists.
console.log('=== HUB ICONS ===\n');

const names = Object.keys(icons);
assert.ok(names.length >= 140, `at least 140 icons, got ${names.length}`);
for (const name of names) {
  const Icon = (icons as Record<string, React.ElementType>)[name];
  for (const size of [14, 20]) {
    const html = renderToStaticMarkup(React.createElement(Icon, { size }));
    assert.ok(html.startsWith('<svg') && html.includes('viewBox="0 0 256 256"'), `${name} is an svg on the 256 grid`);
    assert.ok(/<path d="M[^"]+"/.test(html), `${name} has a path at ${size}px`);
    assert.ok(html.includes(`width="${size}"`) && html.includes(`height="${size}"`), `${name} takes the size`);
    assert.ok(html.includes('fill="currentColor"') && html.includes('aria-hidden="true"'), `${name} uses the text colour and is hidden from screen readers`);
  }
}
console.log(`✓ 1. ${names.length} icons draw at 14px and 20px, in currentColor, hidden from screen readers by default`);

const tinted = (props: Record<string, unknown>) => renderToStaticMarkup(React.createElement(icons.Banknote, props)).includes('opacity="0.2"');
assert.equal(tinted({ size: 20 }), true, '17px and up: the duotone drawing (with the soft tinted area)');
assert.equal(tinted({ size: 17 }), true);
assert.equal(tinted({}), true, 'no size: 24px, duotone');
assert.equal(tinted({ size: 16 }), false, 'under 17px: the bold drawing');
assert.equal(tinted({ className: 'size-4 text-red-500' }), false, 'a Tailwind size class under 17px also gives the bold drawing');
assert.equal(tinted({ className: 'w-6 h-6' }), true);
assert.equal(tinted({ size: 20, strokeWidth: 2.5 }), false, 'a heavy stroke request gives the bold drawing');
assert.equal(tinted({ size: 14, weight: 'duotone' }), true, 'weight forces a drawing');
console.log('✓ 2. Small icons are bold, larger ones duotone; strokeWidth >= 2.25 and `weight` override it');

const labelled = renderToStaticMarkup(React.createElement(icons.Bell, { 'aria-label': 'Thông báo', className: 'x' }));
assert.ok(labelled.includes('aria-label="Thông báo"') && !labelled.includes('aria-hidden'), 'a labelled icon is announced');
assert.ok(labelled.includes('class="hub-icon hub-icon-bell x"'), 'class: hub-icon, the glyph name, then the caller classes');
console.log('✓ 3. A labelled icon is not hidden; classes are kept');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}
const src = path.resolve(__dirname, '../src');
let importSites = 0;
for (const file of walk(src)) {
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(!/from ['"]lucide-react['"]/.test(text), `${path.relative(src, file)} must import icons from '@/icons'`);
  for (const match of text.matchAll(/import\s+\{([^}]*)\}\s+from\s+['"]@\/icons['"]/g)) {
    importSites++;
    for (const part of match[1].split(',')) {
      const name = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim();
      if (!name || name === 'HubIcon' || name === 'HubIconProps') continue;
      assert.ok(name in icons, `${path.relative(src, file)} imports "${name}", which the icon set does not have (add it in scripts/generate-hub-icons.cjs)`);
    }
  }
}
assert.ok(importSites >= 90, `the screens import from '@/icons' (${importSites} import statements)`);
console.log(`✓ 4. Every icon name the screens import exists (${importSites} import statements); nothing imports lucide-react any more`);

console.log('\n=== HUB ICONS PASS ===');

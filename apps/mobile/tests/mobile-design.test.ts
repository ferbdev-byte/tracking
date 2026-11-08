import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { calm, palette, brand, tintPairs, tints, hero } from '../src/theme/designTokens';
import { FONT, appFontStyle } from '../src/theme/fonts';
import { lightColors, darkColors } from '../src/theme/colors';
const yaml = require('yaml');

// 1. DESIGN.md, the code tokens and the shared design system (tokens.json) agree.
const source = fs.readFileSync(path.join(__dirname, '../DESIGN.md'), 'utf8');
const design = yaml.parse(source.split('---')[1]);
assert.deepEqual(design.colors, calm, 'DESIGN.md and actual mobile Calm palette must agree');
const tokens = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../designs/fieldpulse-accounting/project/tokens.json'), 'utf8'));
const camel = (name: string) => name.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
const fromSystem: Record<string, string> = {};
for (const token of tokens.color.tokens) fromSystem[camel(token.name)] = token.value.light;
assert.deepEqual(calm, fromSystem, 'mobile Calm tokens must equal designs/fieldpulse-accounting tokens.json');

// 2. Legacy keys only resolve to Calm values (no stray colours left from the dark theme).
const allowed = new Set<string>([...Object.values(calm), 'transparent', palette.overlay, palette.overlayLight]);
for (const [key, value] of Object.entries(palette)) assert.ok(allowed.has(value), `palette.${key}=${value} is not a Calm token`);
assert.ok(/^rgba\(18, 26, 43, /.test(palette.overlay), 'scrim is ink-based');
assert.deepEqual(lightColors, palette, 'theme colours expose the Calm palette');
assert.equal(darkColors, lightColors, 'dark theme is deferred: dark-mode devices keep readable Calm values');

// 3. Contrast: every text/background pair the app uses meets 4.5:1.
function luminance(hex: string) {
  const rgb = hex.slice(1).match(/../g)!.map(value => parseInt(value, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
const ratio = (a: string, b: string) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const pairs: [string, string][] = [
  [palette.textPrimary, palette.background], [palette.textSecondary, palette.surface], [palette.textTertiary, palette.background],
  [palette.textMuted, palette.backgroundSubtle], [palette.textSecondary, palette.surfaceElevated], [palette.textTertiary, palette.surfaceElevated],
  [palette.textInverted, palette.primary], [palette.textInverted, palette.primaryDark], [palette.primary, palette.primaryGlow], [palette.primary, palette.surface],
  [palette.success, palette.successLight], [palette.warning, palette.warningLight], [palette.danger, palette.dangerLight], [palette.info, palette.infoLight],
  [palette.success, palette.surface], [palette.warning, palette.surface], [palette.danger, palette.surface],
  [palette.textInverted, palette.success], [palette.textInverted, palette.warning], [palette.textInverted, palette.danger],
  [palette.workText, palette.workSurface], [palette.workSecondary, palette.workSurface], [palette.workMuted, palette.workSurfaceDeep],
  [calm.inkSubtle, calm.canvas], [calm.inkSubtle, calm.surfaceSunken], [calm.inkMuted, calm.surfaceSunken],
];
// Owner 06/11/2026 ("ko dùng màu cam, màu của web hiện tại khá ổn"; taste-skill redesign): the old Direction A keys stay for
// existing callers but every one is a Calm token (no orange, no violet, no tint per feature), and the pairs they draw still read.
for (const [key, value] of Object.entries(brand)) assert.ok((Object.values(calm) as string[]).includes(value), `brand.${key}=${value} is not a Calm token`);
for (const key of ['coral', 'blue', 'teal', 'violet', 'dotOvertime'] as const) assert.equal(brand[key], calm.navy, `brand.${key}: navy is the one accent`);
pairs.push([brand.onCoral, brand.coral], [brand.onCoral, brand.coralHover], [brand.coralHover, brand.coralTint], [brand.sky, calm.surface], [brand.sky, calm.canvas], [calm.onNavy, calm.navy],
  [brand.blue, brand.blueTint], [brand.teal, brand.tealTint], [brand.violet, brand.violetTint], [calm.onNavy, brand.badge], [calm.ink, brand.tealTint], [calm.inkMuted, brand.blueTint],
  [brand.dotActive, calm.surface], [brand.dotBreak, calm.surface], [calm.navy, calm.navyTint], [calm.inkMuted, calm.surface]);
for (const [text, background] of pairs) assert.ok(ratio(text, background) >= 4.5, `${text} on ${background} must meet normal text contrast (${ratio(text, background).toFixed(2)})`);
assert.ok(ratio(calm.borderControl, calm.surface) >= 3, 'control border is 3:1 on surface');
assert.ok(ratio(calm.focus, calm.canvas) >= 3 && ratio(calm.focus, calm.surface) >= 3, 'focus ring is 3:1');

// 3b. Figure tiles take the web's tints by meaning (owner 06/11/2026, option 3): the same pairs as the web's calm-accent.css,
// mixed by the web's tile recipe, never orange or peach in the app, every text on a tile still 4.5:1.
const accentCss = fs.readFileSync(path.join(__dirname, '../../web-admin/src/components/calm/calm-accent.css'), 'utf8');
for (const [name, pair] of Object.entries(tintPairs)) {
  const web = accentCss.match(new RegExp(`data-accent="${name}"\\]\\s*\\{\\s*--acc:\\s*(#[0-9A-Fa-f]{6});\\s*--acc-bg:\\s*(#[0-9A-Fa-f]{6})`));
  assert.ok(web, `the web defines the ${name} tint`);
  assert.deepEqual([pair.fg, pair.bg], [web![1].toUpperCase(), web![2].toUpperCase()], `${name} tint equals the web's`);
}
assert.ok(/calm-acc-tile \{[^}]*--acc-bg\) 40%, var\(--calm-surface\)[^}]*--acc\) 22%, var\(--calm-line\)/.test(accentCss), 'web tile recipe is still bg 40 % / border 22 %');
const allTints = JSON.stringify(tints).toUpperCase();
assert.ok(!('orange' in tintPairs) && !allTints.includes('C2410C') && !allTints.includes('FFE7DA'), 'no orange or peach anywhere in the app');
const mix = (a: string, b: string, p: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, '0')).join('').toUpperCase();
for (const [name, tint] of Object.entries(tints)) {
  assert.equal(tint.tile, mix(tint.bg, calm.surface, 0.4), `${name}: tile = acc-bg 40 % into white`);
  assert.equal(tint.border, mix(tint.fg, calm.line, 0.22), `${name}: border = acc 22 % into the line`);
  for (const text of [tint.fg, calm.ink, calm.inkMuted, calm.warningText, calm.dangerText]) assert.ok(ratio(text, tint.tile) >= 4.5, `${text} on the ${name} tile (${ratio(text, tint.tile).toFixed(2)})`);
  assert.ok(ratio(tint.fg, tint.bg) >= 4.5, `${name} icon on its square`);
}

// 3c. App v2 navy band (owner 06/11/2026: "làm lại hoàn toàn giao diện app … khá đi"): every word and status hue on the
// band reads 4.5:1, on the navy ground and on the band's inner chips; the band ground is the web's navy.
assert.equal(hero.ground, calm.navy, 'the band is the web navy');
for (const bg of [hero.ground, hero.chip]) for (const fg of [hero.ink, hero.inkMuted, hero.live, hero.pause, hero.overtime]) {
  assert.ok(ratio(fg, bg) >= 4.5, `${fg} on the navy band ${bg} (${ratio(fg, bg).toFixed(2)})`);
}
assert.ok(ratio(hero.idle, hero.ground) >= 3, 'a still (idle) dot is 3:1 on the band');
assert.ok(ratio(calm.navy, calm.surface) >= 4.5, 'navy text on the white pill button');

// 3d. Type (owner 09/11/2026: the web's look): Geist, the web's font, in four weights, nothing under 13 px, the attendance clock
// under 48 px (no landing-page figures).
// (typography.ts imports react-native, which this runner cannot load: read its roles from the source.)
const typeSource = fs.readFileSync(path.join(__dirname, '../src/theme/typography.ts'), 'utf8');
const roles = [...typeSource.matchAll(/^\s+(\w+): f\(FONT\.(\w+), (\d+), (\d+)/gm)].map(([, key, weight, size, line]) => ({ key, weight, size: +size, line: +line }));
assert.ok(roles.length >= 18, 'every role but mono is set through f(FONT.…)');
assert.ok(roles.every(r => r.weight in FONT && r.size >= 13 && r.size < 48 && r.line >= r.size * 1.2), `type sizes 13..47 with room for Vietnamese marks: ${roles.map(r => `${r.key} ${r.size}/${r.line}`).join(', ')}`);
assert.deepEqual([appFontStyle({ fontWeight: '700' }, false), appFontStyle({}, false), appFontStyle({}, true), appFontStyle({ fontFamily: 'monospace', fontWeight: '600' }, false)],
  [{ fontFamily: FONT.bold, fontWeight: 'normal' }, { fontFamily: FONT.regular }, null, null], 'weight picks the family; nested text inherits; monospace is left alone');
for (const file of ['Regular', 'Medium', 'SemiBold', 'Bold']) assert.ok(fs.statSync(path.join(__dirname, `../assets/fonts/Geist-${file}.ttf`)).size > 100000, `${file} font file shipped`);
assert.deepEqual(Object.values(FONT), ['Geist-Regular', 'Geist-Medium', 'Geist-SemiBold', 'Geist-Bold'], 'the app uses the web font');
assert.match(fs.readFileSync(path.join(__dirname, '../assets/fonts/OFL.txt'), 'utf8'), /Geist Project Authors[\s\S]*SIL Open Font License/, 'the licence shipped is the font licence');
// The web's shapes: buttons 8, cards 12, sheets 16 (radius.ts imports nothing, so it loads here).
const { radius } = require('../src/theme/radius');
assert.deepEqual([radius.control, radius.card, radius.sheet, radius.xs], [8, 12, 16, 6], 'the web radii');

// 4. Foundation files use tokens only: no raw hex colours.
const foundation = ['src/navigation/AppNavigator.tsx', 'src/navigation/TabBar.tsx', 'src/components/FieldHeader.tsx', 'src/components/FieldButton.tsx', 'src/components/FieldCard.tsx',
  'src/components/FieldEmptyState.tsx', 'src/components/FieldStatusBadge.tsx',
  ...fs.readdirSync(path.join(__dirname, '../src/components/ui')).map(file => `src/components/ui/${file}`)];
for (const file of foundation) {
  const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.doesNotMatch(text, /['"]#[0-9a-fA-F]{3,8}['"]|rgba?\(/, `${file} must use theme tokens, not raw colours`);
}
console.log(`PASS: Calm palette = DESIGN.md = tokens.json, legacy keys mapped, ${pairs.length} contrast pairs, token-only foundation files`);

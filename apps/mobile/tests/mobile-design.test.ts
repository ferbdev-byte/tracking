import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { calm, palette, brand, tintPairs, tints, hero, fresh, FRESH, stateBlocks, sky, glass as glassLayer, outdoorStatus } from '../src/theme/designTokens';
import { UI_KIEU } from '../src/theme/uiKieu';
import { FONT, appFontStyle } from '../src/theme/fonts';
import { lightColors, darkColors } from '../src/theme/colors';
import { isFigureText } from '../src/utils/figure';
import { UI_HUONG } from '../src/theme/uiHuong';
import { bloomLook, bloomSky } from '../src/theme/bloom';
const yaml = require('yaml');
const { worst } = require('./glass-ground.cjs');
// hướng H (owner 02/01/2027 13:16, Liquid Glass ít màu): the status squares are the plain glass (designTokens lookStatus)
const H = UI_KIEU === 'd' && UI_HUONG === 'h';

// 1. DESIGN.md, the code tokens and the shared design system (tokens.json) agree.
const source = fs.readFileSync(path.join(__dirname, '../DESIGN.md'), 'utf8');
const design = yaml.parse(source.split('---')[1]);
assert.deepEqual(design.colors, calm, 'DESIGN.md and actual mobile Calm palette must agree');
const tokens = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../designs/fieldpulse-accounting/project/tokens.json'), 'utf8'));
const camel = (name: string) => name.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
const fromSystem: Record<string, string> = {};
for (const token of tokens.color.tokens) fromSystem[camel(token.name)] = token.value.light;
assert.deepEqual(calm, fromSystem, 'mobile Calm tokens must equal designs/fieldpulse-accounting tokens.json');

// 2. Legacy keys only resolve to Calm values or direction B's fresh palette (owner 09/11/2026, chosen on the Claude Design
// canvas designs/fieldpulse-app-tre-trung): no stray colours.
// B240d: the shipped kiểu C also brings its own status words and tints.
const allowed = new Set<string>([...(Object.values(calm) as string[]), ...(Object.values(fresh) as string[]), ...(Object.values(outdoorStatus) as string[]), 'transparent', palette.overlay, palette.overlayLight, ...(H ? [bloomLook.hue.plain.bg] : [])]);
for (const [key, value] of Object.entries(palette)) assert.ok(allowed.has(value), `palette.${key}=${value} is not a Calm, fresh or kiểu C status token`);
assert.equal(palette.navy, fresh.teal, 'the one action colour is the deep teal');
assert.equal(palette.canvas, fresh.ground, 'the ground is the warm paper');
assert.equal(palette.surface, fresh.card, 'cards are cream sheets');
assert.ok(/^rgba\(23, 20, 15, /.test(palette.overlay), 'scrim is ink-based');
assert.deepEqual(lightColors, palette, 'theme colours expose the Calm palette');
assert.equal(darkColors, lightColors, 'dark theme is deferred: dark-mode devices keep readable Calm values');

// 3. Contrast: every text/background pair the app uses meets 4.5:1.
function luminance(hex: string) {
  const rgb = hex.slice(1).match(/../g)!.map(value => parseInt(value, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
const hexRatio = (a: string, b: string) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// hướng H: words on glass (rgba) are measured over every ground of the sky the glass floats on (tests/glass-ground.cjs)
const ratio = (a: string, b: string): number => (/^rgba\(/.test(b) ? worst(a, b, bloomSky) : hexRatio(a, b));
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
for (const [key, value] of Object.entries(brand)) assert.ok(([...Object.values(calm), ...Object.values(fresh)] as string[]).includes(value), `brand.${key}=${value} is not a Calm or fresh token`);
for (const key of ['coral', 'blue', 'teal', 'violet', 'dotOvertime'] as const) assert.equal(brand[key], fresh.teal, `brand.${key}: the deep teal is the one accent`);
// 2b. Direction B (owner 09/11/2026): white and the light mint on the deep teal card and on its darker glass (blended); the sun
// colour on the glass; teal words on the mint tints and on white; ink and muted text on the mint ground and the sunken mint;
// the tint pairs used for chips and icons. Never orange.
const blend = (rgba: string, under: string) => {
  const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number);
  const u = under.slice(1).match(/../g)!.map(v => parseInt(v, 16));
  return '#' + [r, g, b].map((v, i) => Math.round(v * a + u[i] * (1 - a)).toString(16).padStart(2, '0')).join('').toUpperCase();
};
const freshPairs = (f: typeof fresh): [string, string][] => {
  const glass = blend(f.glassDark, f.teal);
  return [[f.onTeal, f.teal], [f.onTealMuted, f.teal], [f.onTeal, glass], [f.onTealMuted, glass], [f.sun, glass],
    [f.teal, f.tealTint], [f.teal, f.tealSoft], [f.teal, calm.surface], [f.onTint, f.tealSoft],
    [f.ink, f.ground], [f.inkMuted, f.ground], [f.inkMuted, f.sunken], [f.inkMuted, calm.surface], [f.inkMuted, f.tealSoft],
    [f.onDock, f.dock], [f.onDockMuted, f.dock], [f.glow, f.dock], [f.ink, f.glow], [f.ink, f.card], [f.inkMuted, f.card], [f.teal, f.card], [f.teal, f.ground],
    [f.sky, f.skyTint], [f.violet, f.violetTint], [f.amber, f.amberTint], [f.rose, f.roseTint], [f.red, calm.surface],
    [calm.onNavy, f.badge], [calm.warningText, calm.warningTint], [calm.warningText, f.ground]];
};
pairs.push(...freshPairs(fresh));
assert.ok(!JSON.stringify(fresh).toUpperCase().match(/#(C2410C|EA580C|F97316|FB923C)/), 'no orange in the fresh palette');
pairs.push([brand.onCoral, brand.coral], [brand.onCoral, brand.coralHover], [brand.coralHover, brand.coralTint], [brand.sky, calm.surface], [brand.sky, calm.canvas], [calm.onNavy, calm.navy],
  [brand.blue, brand.blueTint], [brand.teal, brand.tealTint], [brand.violet, brand.violetTint], [calm.onNavy, brand.badge], [calm.ink, brand.tealTint], [calm.inkMuted, brand.blueTint],
  [brand.dotActive, calm.surface], [brand.dotBreak, calm.surface], [calm.navy, calm.navyTint], [calm.inkMuted, calm.surface]);
// Đề xuất B240: the cobalt action stub — the slide's label on its glass track (blended), the outlined button's white words;
// the lime live line is a shape, so 3:1.
pairs.push([fresh.onDock, blend('rgba(255, 253, 248, 0.12)', fresh.teal)], [hero.ink, fresh.teal]);
// ...and at its faintest breath (SlideToStart's idle opacity floor on cobalt and on ink) the label still meets 4.5:1.
const slideSource = fs.readFileSync(path.join(__dirname, '../src/components/home/SlideToStart.tsx'), 'utf8');
const [floorCobalt, floorInk] = slideSource.match(/outputRange: \[1, cobalt \? ([\d.]+) : ([\d.]+)\]/)!.slice(1).map(Number);
// B240d: kiểu C starts a shift with HoldPlate, and its one slide (Kết thúc ca) lies on the forest slab, so the ink card's slide
// is Giấy & Mực's and B's (ShiftStartPanel; web demo only).
const slideGrounds: [number, string][] = [[floorCobalt, FRESH['hien-tai'].teal], [floorInk, FRESH['hien-tai'].dock]];
// hướng H: kiểu D never draws the slide (HoldPlate on Hôm nay, Ca làm and Theo dõi), so H's violet carries no slide label
if (!H) slideGrounds.unshift([floorCobalt, fresh.teal]);
for (const [floor, ground] of slideGrounds) {
  const track = blend('rgba(255, 253, 248, 0.12)', ground);
  pairs.push([blend(`rgba(255, 253, 248, ${floor})`, track), track]);
}
assert.ok(ratio(fresh.glow, fresh.teal) >= 3, 'the lime live line reads on the cobalt stub');
// 2c. B240d: the owner chose kiểu C (26/12/2026 07:35), so every build shipped C; only the web demo swaps theme/uiKieu.ts.
// B270 (demo branch demo/app-redesign-0101, not approved yet): this branch ships kiểu D · Vòng Ngọc. Its dark scheme
// (theme/uiSac.ts) cannot be read here (Node reads Sáng): tests/ui-kieu.test.cjs checks both schemes.
assert.equal(UI_KIEU, 'd', 'this branch ships kiểu D, never Hiện tại, A, B or C');
// Kiểu A and B reuse every key name, so every pair above must also read on their values; status words on their grounds.
for (const k of ['a', 'b'] as const) {
  const f = FRESH[k];
  pairs.push(...freshPairs(f), [f.ink, f.sunken], [f.tealDeep, f.tealTint], [calm.successText, f.ground], [calm.dangerText, f.ground], [calm.successText, f.sunken], [calm.dangerText, f.sunken]);
}
// A: Hôm nay and Ca làm take the shift's colour block (Đăng nhập the cobalt one): its words, its accent words and the words on
// its translucent chips.
for (const b of Object.values(stateBlocks)) {
  const chip = blend(b.chip, b.bg);
  pairs.push([b.on, b.bg], [b.onMuted, b.bg], [b.accent, b.bg], [b.on, chip], [b.onMuted, chip]);
}
// A: every other screen's title row (ui/ScreenHeader) on the lilac block: the title, the subtitle and overline.
pairs.push([FRESH.a.ink, stateBlocks.pause.bg], [FRESH.a.inkMuted, stateBlocks.pause.bg]);
// B: glass only on what floats, each veil dense enough over the darkest thing that scrolls under it (navy card, cobalt
// button, ink): ink on the tab bar's `fill`; ink and muted words on the sheets' `sheet`. The sky behind the screens: ink and
// muted words on every stop with a blob at its densest. Đăng nhập keeps its pastel blobs over the sky.
const rgbaOf = (hex: string, a: number) => `rgba(${hex.slice(1).match(/../g)!.map(v => parseInt(v, 16)).join(', ')}, ${a})`;
for (const under of [FRESH.b.dock, FRESH.b.teal, FRESH.b.ink]) {
  pairs.push([FRESH.b.ink, blend(glassLayer.fill, under)], [FRESH.b.ink, blend(glassLayer.sheet, under)], [FRESH.b.inkMuted, blend(glassLayer.sheet, under)]);
}
for (const stop of [sky.top, blend(rgbaOf(sky.mid, 0.55), FRESH.b.ground), sky.bottom]) {
  for (const blob of ['#FFFFFF', ...sky.blobs]) pairs.push([FRESH.b.ink, blend(rgbaOf(blob, sky.blobAlpha), stop)], [FRESH.b.inkMuted, blend(rgbaOf(blob, sky.blobAlpha), stop)]);
}
for (const blob of [FRESH.b.blobMint, FRESH.b.blobSky, FRESH.b.blobLilac]) pairs.push([FRESH.b.ink, blob], [FRESH.b.inkMuted, blob]);
// Lương's bars in B are shapes on the sunken track: 3:1.
for (const bar of [FRESH.b.teal, calm.successText, calm.dangerText, FRESH.b.ink]) assert.ok(ratio(bar, FRESH.b.sunken) >= 3, `pay bar ${bar} on its track`);
for (const [text, background] of pairs) assert.ok(ratio(text, background) >= 4.5, `${text} on ${background} must meet normal text contrast (${ratio(text, background).toFixed(2)})`);
assert.ok(ratio(calm.borderControl, calm.surface) >= 3, 'control border is 3:1 on surface');
assert.ok(ratio(calm.focus, calm.canvas) >= 3 && ratio(calm.focus, calm.surface) >= 3, 'focus ring is 3:1');

// 3b. Figure tiles take the web's tints by meaning (owner 06/11/2026, option 3): the same pairs as the web's calm-accent.css,
// mixed by the web's tile recipe, never orange or peach in the app, every text on a tile still 4.5:1.
const accentCss = fs.readFileSync(path.join(__dirname, '../../web-admin/src/components/calm/calm-accent.css'), 'utf8');
// B240d: the shipped kiểu C has its own tints (DESIGN-B240c.md), so they no longer copy the web's colours; each keeps the web's
// name, so a tile still means what it means on the web.
for (const name of Object.keys(tintPairs)) assert.match(accentCss, new RegExp(`data-accent="${name}"\\]\\s*\\{\\s*--acc:\\s*#[0-9A-Fa-f]{6};\\s*--acc-bg:`), `the web defines the ${name} tint`);
assert.ok(/calm-acc-tile \{[^}]*--acc-bg\) 40%, var\(--calm-surface\)[^}]*--acc\) 22%, var\(--calm-line\)/.test(accentCss), 'web tile recipe is still bg 40 % / border 22 %');
const allTints = JSON.stringify(tints).toUpperCase();
assert.ok(!('orange' in tintPairs) && !allTints.includes('C2410C') && !allTints.includes('FFE7DA'), 'no orange or peach anywhere in the app');
const mix = (a: string, b: string, p: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, '0')).join('').toUpperCase();
for (const [name, tint] of Object.entries(tints)) {
  // hướng H: a glass square (rgba) is its own tile, it already mixes with the sky under it (designTokens mixHex)
  assert.equal(tint.tile, /^rgba\(/.test(tint.bg) ? tint.bg : mix(tint.bg, calm.surface, 0.4), `${name}: tile = acc-bg 40 % into white`);
  assert.equal(tint.border, mix(tint.fg, calm.line, 0.22), `${name}: border = acc 22 % into the line`);
  for (const text of [tint.fg, calm.ink, calm.inkMuted, calm.warningText, calm.dangerText]) assert.ok(ratio(text, tint.tile) >= 4.5, `${text} on the ${name} tile (${ratio(text, tint.tile).toFixed(2)})`);
  assert.ok(ratio(tint.fg, tint.bg) >= 4.5, `${name} icon on its square`);
}

// 3c. App v2 navy band (owner 06/11/2026: "làm lại hoàn toàn giao diện app … khá đi"): every word and status hue on the
// band reads 4.5:1, on the navy ground and on the band's inner chips; the band ground is the web's navy.
assert.equal(hero.ground, fresh.teal, 'the band is the forest of the action colour (kiểu C\'s slab, kiểu D\'s running shift; Giấy & Mực used the web navy)');
for (const bg of [hero.ground, hero.chip]) for (const fg of [hero.ink, hero.inkMuted, hero.live, hero.pause, hero.overtime]) {
  assert.ok(ratio(fg, bg) >= 4.5, `${fg} on the navy band ${bg} (${ratio(fg, bg).toFixed(2)})`);
}
assert.ok(ratio(hero.idle, hero.ground) >= 3, 'a still (idle) dot is 3:1 on the band');
assert.ok(ratio(calm.navy, calm.surface) >= 4.5, 'navy text on the white pill button');

// 3d. Type (direction B · Bạc hà tươi, owner 09/11/2026): Plus Jakarta Sans in five weights, nothing under 13 px, the attendance
// clock under 48 px (no landing-page figures).
// (typography.ts imports react-native, which this runner cannot load: read its roles from the source.)
const typeSource = fs.readFileSync(path.join(__dirname, '../src/theme/typography.ts'), 'utf8');
// B240c kiểu C (owner approved 26/12/2026 07:35, shipped since B240d): C's own table follows `const outdoorType`.
const outdoorAt = typeSource.indexOf('const outdoorType = {');
const roles = [...typeSource.matchAll(/^\s+(\w+): f\(FONT\.(\w+), (\d+), (\d+)/gm)].map(({ 1: key, 2: weight, 3: size, 4: line, index }) => ({ key, weight, size: +size, line: +line, outdoor: outdoorAt >= 0 && index! > outdoorAt }));
assert.ok(roles.length >= 18, 'every role but mono is set through f(FONT.…)');
// Đề xuất B240 (25/12/2026, điều phối 2412g đồng ý nới ngưỡng chỉ cho vai này): a screen's one big figure (lương, giờ ca, km)
// is set at 52–64 px. Those roles are named heroFigure*, only ui/HeroFigure draws them, and only for numbers; every other
// role keeps the 13..47 rule.
// Đề xuất B240b (25/12/2026, chưa duyệt; brief: "số cực lớn"): kiểu A's block figure heroFigureXl goes to 84 px, still through
// ui/HeroFigure only (size 'xl'), still one line that shrinks to fit.
// Đề xuất B240c kiểu C: Big Shoulders is narrow, so C's figures go to 96 (Hôm nay's clock to 144), still only through
// ui/HeroFigure; every other C role keeps the 13..47 rule and every line keeps 1.2 × the size.
// B270 kiểu D: its table (`pearlType`) follows C's in the source, so it is read as `outdoor` and held to the same limits;
// its own figures are smaller (60, 72 on the block).
const isHeroRole = (key: string) => /^heroFigure/.test(key);
const heroMax = (r: { key: string; outdoor: boolean }) => (r.outdoor ? (r.key === 'heroFigureXl' ? 144 : 96) : r.key === 'heroFigureXl' ? 84 : 64);
assert.ok(roles.some(r => r.outdoor) && roles.some(r => !r.outdoor), 'both type tables are read: Giấy & Mực\'s and kiểu C\'s (shipped)');
assert.ok(roles.every(r => r.weight in FONT && r.size >= 13 && (isHeroRole(r.key) ? r.size <= heroMax(r) : r.size < 48) && r.line >= r.size * 1.2), `type sizes 13..47 (big figures to 64, kiểu A's block figure to 84, kiểu C's to 96 and 144) with room for Vietnamese marks: ${roles.map(r => `${r.key} ${r.size}/${r.line}`).join(', ')}`);
const sourceFiles = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? sourceFiles(path.join(dir, entry.name)) : /\.tsx?$/.test(entry.name) ? [path.join(dir, entry.name)] : []);
const srcRoot = path.join(__dirname, '../src');
const using = (pattern: RegExp) => sourceFiles(srcRoot).filter(file => pattern.test(fs.readFileSync(file, 'utf8'))).map(file => path.relative(srcRoot, file).replace(/\\/g, '/')).sort();
assert.deepEqual(using(/heroFigure/), ['components/ui/HeroFigure.tsx', 'theme/typography.ts'], 'the big figure roles are drawn by ui/HeroFigure only, never by a title or a sentence');
const heroSource = fs.readFileSync(path.join(srcRoot, 'components/ui/HeroFigure.tsx'), 'utf8');
assert.match(heroSource, /numberOfLines=\{figure \? 1 : 2\} adjustsFontSizeToFit=\{figure\}/, 'a big figure stays on one line by shrinking; it is never cut');
assert.match(heroSource, /maxFontSizeMultiplier=\{figure \? 1\.2 : undefined\}/, 'only a big figure caps the system font scale');
// Reading text follows the system font scale all the way (200 %): nothing else caps or switches it off.
assert.deepEqual(using(/maxFontSizeMultiplier|allowFontScaling/), ['components/ui/HeroFigure.tsx'], 'no other text caps or disables font scaling');
for (const text of ['8.500.000 ₫', '•••••• ₫', '02h 18m', '07:42', '18,4 km', '26', '12/26']) assert.ok(isFigureText(text), `${text} is a figure`);
for (const text of ['Chưa có', 'Chưa tải được', '…', 'Đang tải…', 'Hôm nay', '4 CN', 'Chào Nam']) assert.ok(!isFigureText(text), `"${text}" is words: never set as a big figure`);
assert.deepEqual([appFontStyle({ fontWeight: '700' }, false), appFontStyle({}, false), appFontStyle({}, true), appFontStyle({ fontFamily: 'monospace', fontWeight: '600' }, false)],
  [{ fontFamily: FONT.bold, fontWeight: 'normal' }, { fontFamily: FONT.regular }, null, null], 'weight picks the family; nested text inherits; monospace is left alone');
for (const file of ['Manrope-Regular', 'Manrope-Medium', 'Manrope-SemiBold', 'BricolageGrotesque-Bold', 'BricolageGrotesque-ExtraBold']) assert.ok(fs.statSync(path.join(__dirname, `../assets/fonts/${file}.ttf`)).size > 80000, `${file} font file shipped`);
// B240d: the app shipped kiểu C's fonts; Manrope and Bricolage stay in the bundle for the web demo's other looks.
// B270: kiểu D reads in one family, five cuts of Google Sans Flex.
assert.deepEqual(Object.values(FONT), ['GoogleSansFlex-Regular', 'GoogleSansFlex-Medium', 'GoogleSansFlex-SemiBold', 'GoogleSansFlex-Bold', 'GoogleSansFlex-RoundedExtraBold'], 'the app fonts (kiểu D): Google Sans Flex for text, its rounded ExtraBold for titles and figures');
assert.match(fs.readFileSync(path.join(__dirname, '../assets/fonts/GoogleSansFlex-OFL.txt'), 'utf8'), /SIL Open Font License/, 'Google Sans Flex ships with its licence');
assert.match(fs.readFileSync(path.join(__dirname, '../assets/fonts/OFL.txt'), 'utf8'), /Bricolage Grotesque Project Authors[\s\S]*SIL Open Font License[\s\S]*Manrope Project Authors[\s\S]*SIL Open Font License/, 'the licences shipped are the two fonts\' licences');
assert.equal(appFontStyle({ fontWeight: '800' }, false)!.fontFamily, FONT.heavy, '800 is the ExtraBold file, never a faked bold');
// Direction B shapes: pill buttons and chips, cards 24, sheets 28 (radius.ts imports nothing, so it loads here).
const { radius } = require('../src/theme/radius');
if (H) assert.deepEqual([radius.pill, radius.card, radius.sheet, radius.control, radius.tile, radius.xl], [9999, 32, 40, 22, 28, 40], 'hướng H radii (theme/bloom bloomRadius), rounder still: pills, cards 32, sheets 40, inputs 22, tiles 28, the state block 40');
else assert.deepEqual([radius.pill, radius.card, radius.sheet, radius.control, radius.tile, radius.xl], [9999, 28, 32, 20, 24, 36], 'kiểu D radii (B270), concentric: pills, cards 28, sheets 32, inputs 20, tiles 24, the state block 36');

// 4. Foundation files use tokens only: no raw hex colours.
const foundation = ['src/navigation/AppNavigator.tsx', 'src/navigation/TabBar.tsx', 'src/components/FieldButton.tsx',
  ...fs.readdirSync(path.join(__dirname, '../src/components/ui')).map(file => `src/components/ui/${file}`)];
for (const file of foundation) {
  const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.doesNotMatch(text, /['"]#[0-9a-fA-F]{3,8}['"]|rgba?\(/, `${file} must use theme tokens, not raw colours`);
}
console.log(`PASS: Calm palette = DESIGN.md = tokens.json, legacy keys mapped, ${pairs.length} contrast pairs, token-only foundation files`);

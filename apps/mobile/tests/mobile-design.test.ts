import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { calm, palette, brand } from '../src/theme/designTokens';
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

// 4. Foundation files use tokens only: no raw hex colours.
const foundation = ['src/navigation/AppNavigator.tsx', 'src/components/FieldHeader.tsx', 'src/components/FieldButton.tsx', 'src/components/FieldCard.tsx',
  'src/components/FieldEmptyState.tsx', 'src/components/FieldStatusBadge.tsx',
  ...fs.readdirSync(path.join(__dirname, '../src/components/ui')).map(file => `src/components/ui/${file}`)];
for (const file of foundation) {
  const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.doesNotMatch(text, /['"]#[0-9a-fA-F]{3,8}['"]|rgba?\(/, `${file} must use theme tokens, not raw colours`);
}
console.log(`PASS: Calm palette = DESIGN.md = tokens.json, legacy keys mapped, ${pairs.length} contrast pairs, token-only foundation files`);

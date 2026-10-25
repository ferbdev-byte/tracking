import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { palette } from '../src/theme/designTokens';
const yaml = require('yaml');
const source = fs.readFileSync(path.join(__dirname, '../DESIGN.md'), 'utf8');
const design = yaml.parse(source.split('---')[1]);
assert.deepEqual(design.colors, palette, 'DESIGN.md and actual mobile palette must agree');
function luminance(hex: string) {
  const rgb = hex.slice(1).match(/../g)!.map(value => parseInt(value, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
for (const [text, background] of [[palette.textPrimary, palette.background], [palette.textSecondary, palette.surface],
  [palette.textMuted, palette.backgroundSubtle], [palette.textInverted, palette.primary], [palette.textInverted, palette.primaryDark],
  [palette.success, palette.successLight], [palette.danger, palette.dangerLight], [palette.workText, palette.workSurface], [palette.workSecondary, palette.workSurface]]) {
  const a = luminance(text), b = luminance(background);
  assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5, `${text} on ${background} must meet normal text contrast`);
}
console.log('PASS: canonical design palette and nine operational text contrast pairs');

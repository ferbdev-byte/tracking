// Hướng H (Liquid Glass ít màu, owner 02/01/2027): a fill can be frosted glass, an rgba(...) over the sky of theme/bloom.ts
// (bloomSky: a gradient of three stops with soft blobs at blobAlpha over it). Words on glass are measured over every ground
// the glass can sit on and the worst contrast is the one that counts; a hex fill is measured as it is. Not a test itself
// (scripts/test-all.cjs runs *.test.* only): the contrast checks of the tests that draw hướng H require it.
'use strict';
const assert = require('node:assert/strict');

const rgb = (hex) => hex.slice(1).match(/../g).map((v) => parseInt(v, 16));
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const over = (top, a, under) => hex(top.map((v, i) => v * a + rgb(under)[i] * (1 - a)));
const lum = (h) => rgb(h).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

/** every solid colour `fill` shows: itself, or the glass over each ground of the sky */
function grounds(fill, sky) {
  if (!/^rgba\(/.test(fill)) return [fill];
  const [r, g, b, a] = fill.match(/[\d.]+/g).map(Number);
  const stops = [sky.top, sky.mid, sky.bottom];
  const under = [...stops, ...sky.blobs.flatMap((blob) => stops.map((s) => over(rgb(blob), sky.blobAlpha, s)))];
  return under.map((u) => over([r, g, b], a, u));
}

/** the lowest contrast of the solid colour `fg` on `fill`, wherever the fill sits on the sky */
const worst = (fg, fill, sky) => Math.min(...grounds(fill, sky).map((g) => ratio(fg, g)));

// self-check: black on white is 21:1, opaque glass is the glass, clear glass is the sky itself
const SKY = { top: '#E4DCFF', mid: '#F4F2FB', bottom: '#DAE6FF', blobs: ['#C9BBFF'], blobAlpha: 0.5 };
assert.equal(ratio('#000000', '#FFFFFF').toFixed(1), '21.0');
assert.deepEqual(new Set(grounds('rgba(255, 255, 255, 1)', SKY)), new Set(['#FFFFFF']));
assert.deepEqual(grounds('rgba(0, 0, 0, 0)', SKY).slice(0, 3), ['#E4DCFF', '#F4F2FB', '#DAE6FF']);
assert.equal(grounds('#123456', SKY)[0], '#123456');

module.exports = { grounds, worst, ratio, lum };

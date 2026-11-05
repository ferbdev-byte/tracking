// Login weight budget (web restyle 06/11/2026, taste-skill): the sign-in screen loads no 3D, animation or effect code,
// has no pointer handlers that could re-render the form, and its only animation is the button spinner.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = (p) => path.join(__dirname, '../src', p);
const page = fs.readFileSync(src('app/login/page.tsx'), 'utf8');
for (const banned of ["from 'three'", '@react-three', "'gsap'", 'next/dynamic', 'components/fx/', 'components/login/', 'useGfxQuality']) {
  assert.ok(!page.includes(banned), `login page must not import ${banned}`);
}
assert.ok(!/onMouseMove|onPointerMove|mousePosRef/.test(page), 'no pointer tracking on the login page');
assert.ok(!/setTimeout\(/.test(page), 'no waiting for an animation before redirecting');

const css = fs.readFileSync(src('components/calm/sys/calm-login.css'), 'utf8');
const keyframes = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
assert.deepEqual(keyframes, ['calm-login-spin'], 'only the submit spinner animates');
assert.ok(!/text-transform:\s*uppercase/.test(css), 'no tracked capitals');
assert.ok(!/font-size:\s*(9|10|11|12)px/.test(css), 'no text under 13px');

for (const gone of ['components/login/SciFiInput.tsx', 'components/login/AnimatedLogo.tsx', 'components/login/BurstCheckbox.tsx', 'components/three/CommandCenterGlobeCanvas.tsx', 'components/three/scenes/CommandCenterGlobe.tsx', 'components/fx/ScrambleText.tsx']) {
  assert.ok(!fs.existsSync(src(gone)), `${gone} is removed with the 3D login`);
}
console.log('PASS: login loads no 3D/animation code, no pointer tracking, no redirect delay, one spinner keyframe');

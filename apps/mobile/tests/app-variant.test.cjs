// Đề xuất B240 (25/12/2026): APP_VARIANT=demo builds "BLS HUB Demo" (com.tracking.mobile.demo) that installs beside the real
// app; with APP_VARIANT unset the real app's config is exactly what it was. Run: node tests/app-variant.test.cjs
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const mobile = path.join(__dirname, '..');
const make = require('../app.config.js');
const KEYS = ['APP_VARIANT', 'GOOGLE_SERVICES_JSON', 'GOOGLE_SERVICES_JSON_DEMO'];
const build = (env) => {
  const saved = Object.fromEntries(KEYS.map(k => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, env);
  try { return make({ config: {} }); } finally { for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } }
};

// 1. The real app: same name, ids, icons and Firebase file as before
const real = build({});
assert.equal(real.name, 'BLS HUB');
assert.equal(real.android.package, 'com.tracking.mobile');
assert.equal(real.ios.bundleIdentifier, 'com.tracking.mobile');
assert.equal(real.icon, './assets/icon.png');
assert.equal(real.android.adaptiveIcon.foregroundImage, './assets/android-icon-foreground.png');
assert.equal(real.android.googleServicesFile, './google-services.json');
assert.equal(build({ GOOGLE_SERVICES_JSON: '/eas/prod.json' }).android.googleServicesFile, '/eas/prod.json', 'production reads its EAS file env');
assert.equal(build({ APP_VARIANT: 'production' }).android.package, 'com.tracking.mobile', 'only "demo" switches');
console.log('✓ 1. APP_VARIANT unset: the real app is unchanged');

// 2. The demo app: its own name, ids and DEMO icons; never the production Firebase file (it names another package)
const demo = build({ APP_VARIANT: 'demo', GOOGLE_SERVICES_JSON: '/eas/prod.json' });
assert.equal(demo.name, 'BLS HUB Demo');
assert.equal(demo.android.package, 'com.tracking.mobile.demo');
assert.equal(demo.ios.bundleIdentifier, 'com.tracking.mobile.demo');
assert.equal(demo.icon, './assets/demo/icon.png');
assert.equal(demo.android.adaptiveIcon.foregroundImage, './assets/demo/android-icon-foreground.png');
assert.equal(demo.android.googleServicesFile, undefined, 'no demo Firebase file yet: build without push');
assert.equal(build({ APP_VARIANT: 'demo', GOOGLE_SERVICES_JSON_DEMO: '/eas/demo.json' }).android.googleServicesFile, '/eas/demo.json');
for (const f of [demo.icon, demo.android.adaptiveIcon.foregroundImage]) {
  const b = fs.readFileSync(path.join(mobile, f));
  assert.equal(b.toString('latin1', 1, 4), 'PNG', f);
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1024, 1024], f);
}
// everything else is shared: version, runtime, permissions, plugins, update URL
const rest = (c) => JSON.stringify({ ...c, name: 0, icon: 0, ios: { ...c.ios, bundleIdentifier: 0 },
  android: { ...c.android, package: 0, googleServicesFile: 0, adaptiveIcon: { ...c.android.adaptiveIcon, foregroundImage: 0 } } });
assert.equal(rest(demo), rest(real), 'only the name, the ids, the icons and the Firebase file differ');
console.log('✓ 2. APP_VARIANT=demo: BLS HUB Demo, com.tracking.mobile.demo, DEMO icons, no production Firebase file');

// 3. eas.json: the demo profile is an APK on its own channel, pointed at the real API; no other profile sets APP_VARIANT
const eas = JSON.parse(fs.readFileSync(path.join(mobile, 'eas.json'), 'utf8'));
const d = eas.build.demo;
assert.equal(d.extends, 'production');
assert.equal(d.channel, 'demo');
assert.equal(d.developmentClient, false);
assert.equal(d.android.buildType, 'apk');
assert.equal(d.env.APP_VARIANT, 'demo');
assert.equal(d.env.EXPO_PUBLIC_API_URL, 'https://tracking-sg.onrender.com');
for (const [name, p] of Object.entries(eas.build)) if (name !== 'demo') assert.ok(!(p.env && 'APP_VARIANT' in p.env), `${name} stays the real app`);
assert.equal(eas.build.production.channel, 'production');
console.log('✓ 3. eas.json profile demo: APK, channel demo, no dev client, API tracking-sg');

console.log('PASS app-variant: the demo installs beside the real app, the real app is unchanged');

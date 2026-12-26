// B240e: the BLS HUB 1x1 widget (plugins/withBlsHubWidget.js). It starts on icon D, plays Claude chat's 5 s sample loop (09:12)
// at 12 frames a second with a still end, opens the app on a tap, adds no permission and no timer, stays under 600 KB, and a
// second prebuild leaves one receiver. Where this machine has the Android SDK, the written resources, manifest and provider
// also build with aapt2 and javac.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { compileModsAsync } = require('@expo/config-plugins');
const W = require('../plugins/withBlsHubWidget');

// 1. the loop: the sample's 150 frames at 30 fps, one widget frame per 2.5 of them: icon D first, each moving frame once in
// order (sample frames 2.5-107.5), then icon D again for the still end (110-150)
assert.equal(Math.round(1000 / W.FLIP_MS), 12, '12 frames a second');
assert.equal(W.SEQUENCE.length * 2.5, 150);
assert.deepEqual(W.SEQUENCE, [0, ...Array.from({ length: W.MOVES }, (_, i) => i + 1), ...Array(W.STILL).fill(0)], 'starts on icon D');
assert.equal((1 + W.MOVES) * 2.5, 110, 'the moves end at sample frame 110');
const loop = (W.SEQUENCE.length * W.FLIP_MS) / 1000, still = (W.STILL * W.FLIP_MS) / 1000;
assert.ok(Math.abs(loop - 5) < 0.05, `loop ${loop} s`);

// 2. the frames C:/Orca/_tam/b240/tools/b240e-widget-khung.cjs wrote (it checks frame 00 against the icon files, the shut
// eye, the breath and the pearl's flare): lossless-format webp (VP8L), under 600 KB together; a new set needs that tool run
// again and this hash changed on purpose
const files = fs.readdirSync(W.FRAMES_DIR).sort();
assert.deepEqual(files, Array.from({ length: W.MOVES + 1 }, (_, n) => `${W.frame(n)}.webp`));
const hash = crypto.createHash('sha256');
let bytes = 0;
for (const f of files) {
  const b = fs.readFileSync(path.join(W.FRAMES_DIR, f));
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 16), 'RIFFWEBPVP8L', f);
  hash.update(b);
  bytes += b.length;
}
assert.ok(bytes < 600 * 1024, `${bytes} bytes`);
assert.equal(hash.digest('hex'), '392e81e6ecd0c60945a428f4e6bb080ac686cfe66d10c8fb228afb928cbdd1f6');

// 3. layout, widget info and provider
const layout = W.layoutXml();
assert.equal(layout.match(/<ViewFlipper/g).length, 1);
assert.match(layout, new RegExp(`android:autoStart="true"\\s+android:flipInterval="${W.FLIP_MS}"`), 'the launcher runs the frames; ViewFlipper stops with the screen off or the home screen covered');
assert.deepEqual([...layout.matchAll(/@drawable\/bls_hub_widget_(\d\d)/g)].map((m) => Number(m[1])), W.SEQUENCE);
assert.match(layout, /android:text="@string\/app_name"/, "the app's own name under the tile, as a launcher writes it under an icon");
assert.match(layout, /android:importantForAccessibility="noHideDescendants"/, 'TalkBack reads the name, not every frame');
const info = W.widgetInfoXml();
assert.match(info, /android:updatePeriodMillis="0"/, 'no timer wakes the phone');
assert.match(info, /android:targetCellWidth="1"\s+android:targetCellHeight="1"/);
assert.match(info, /android:resizeMode="none"/);
assert.match(info, /android:previewImage="@drawable\/bls_hub_widget_00"/, 'the widget picker shows icon D');
const java = W.providerJava('com.tracking.mobile');
assert.match(java, /^package com\.tracking\.mobile;/);
assert.match(W.providerJava('com.tracking.mobile.demo'), /^package com\.tracking\.mobile\.demo;/, 'the demo app gets its own');
assert.match(java, /getLaunchIntentForPackage\(context\.getPackageName\(\)\)/, 'a tap opens this app, like its icon');
assert.match(java, /PendingIntent\.FLAG_UPDATE_CURRENT \| PendingIntent\.FLAG_IMMUTABLE/);
assert.doesNotMatch(java, /AlarmManager|Handler|Thread|Timer|WorkManager|startService|Location/, 'the provider does nothing but the tap');
assert.match(fs.readFileSync(path.join(__dirname, '../app.config.js'), 'utf8'), /^\s+"\.\/plugins\/withBlsHubWidget",\r?$/m);
console.log(`✓ 1-3. ${W.MOVES} moving frames + icon D (${(bytes / 1024).toFixed(0)} KB), ${loop.toFixed(2)} s loop at 12 a second, ${still.toFixed(2)} s still end, tap opens the app`);

// 4. prebuild twice on a small Android project: one receiver, not exported, no new permission, every file in place
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bls-hub-widget-'));
  try {
    const main = path.join(tmp, 'android/app/src/main');
    fs.mkdirSync(path.join(main, 'res/values'), { recursive: true });
    fs.writeFileSync(path.join(main, 'AndroidManifest.xml'), `<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.tracking.mobile">
  <uses-permission android:name="android.permission.INTERNET"/>
  <application android:name=".MainApplication" android:label="@string/app_name">
    <activity android:name=".MainActivity" android:exported="true">
      <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
    </activity>
  </application>
</manifest>
`);
    fs.writeFileSync(path.join(main, 'res/values/strings.xml'), '<resources><string name="app_name">BLS HUB</string></resources>\n');
    const prebuild = () => compileModsAsync(W({ name: 'BLS HUB', slug: 'mobile', android: { package: 'com.tracking.mobile' } }), { projectRoot: tmp, platforms: ['android'], assertMissingModProviders: false });
    await prebuild();
    await prebuild();
    const manifest = fs.readFileSync(path.join(main, 'AndroidManifest.xml'), 'utf8');
    const receivers = manifest.match(/<receiver[\s\S]*?<\/receiver>/g) || [];
    assert.equal(receivers.length, 1, 'one receiver after two prebuilds');
    assert.match(receivers[0], /android:name="com\.tracking\.mobile\.BlsHubWidgetProvider"/);
    assert.match(receivers[0], /android:exported="false"/, 'only the system sends it updates');
    assert.match(receivers[0], /<action android:name="android\.appwidget\.action\.APPWIDGET_UPDATE"\/>/);
    assert.match(receivers[0], /<meta-data android:name="android\.appwidget\.provider" android:resource="@xml\/bls_hub_widget_info"\/>/);
    assert.deepEqual(manifest.match(/<uses-permission[^>]*>/g), ['<uses-permission android:name="android.permission.INTERNET"/>'], 'no new permission');
    for (const f of [...files.map((x) => `res/drawable-nodpi/${x}`), 'res/layout/bls_hub_widget.xml', 'res/xml/bls_hub_widget_info.xml', 'java/com/tracking/mobile/BlsHubWidgetProvider.java']) {
      assert.ok(fs.existsSync(path.join(main, f)), f);
    }
    console.log(`✓ 4. two prebuilds: one receiver (not exported), no new permission, ${files.length} frames + layout + widget info + provider written`);

    // 5. this machine's Android SDK, if there is one: aapt2 compiles and links the resources and the manifest against the
    // newest android.jar (unknown attributes or broken references fail here), and javac compiles the provider with the R it makes
    const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
    const newest = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop() : undefined);
    const tools = sdk && newest(path.join(sdk, 'build-tools'));
    const platform = sdk && newest(path.join(sdk, 'platforms'));
    const exe = process.platform === 'win32' ? '.exe' : '';
    const aapt2 = tools && path.join(sdk, 'build-tools', tools, `aapt2${exe}`);
    const jar = platform && path.join(sdk, 'platforms', platform, 'android.jar');
    const javac = path.join(process.env.JAVA_HOME || '', 'bin', `javac${exe}`);
    if (!aapt2 || !fs.existsSync(aapt2) || !fs.existsSync(jar) || !fs.existsSync(javac)) {
      console.log('  5. skipped: no Android SDK build tools or JDK on this machine');
      return;
    }
    const run = (cmd, args) => {
      const r = spawnSync(cmd, args, { encoding: 'utf8' });
      assert.equal(r.status, 0, `${path.basename(cmd)} ${args[0]}: ${r.stderr || r.error}`);
    };
    run(aapt2, ['compile', '--dir', path.join(main, 'res'), '-o', path.join(tmp, 'res.zip')]);
    run(aapt2, ['link', '-o', path.join(tmp, 'res.apk'), '-I', jar, '--manifest', path.join(main, 'AndroidManifest.xml'), '--java', path.join(tmp, 'gen'), path.join(tmp, 'res.zip')]);
    run(javac, ['-source', '11', '-target', '11', '-Xlint:-options', '-cp', jar, '-d', path.join(tmp, 'classes'),
      path.join(tmp, 'gen/com/tracking/mobile/R.java'), path.join(main, 'java/com/tracking/mobile/BlsHubWidgetProvider.java')]);
    assert.ok(fs.existsSync(path.join(tmp, 'classes/com/tracking/mobile/BlsHubWidgetProvider.class')));
    console.log(`✓ 5. aapt2 ${tools} links the widget against ${platform}; javac compiles BlsHubWidgetProvider`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

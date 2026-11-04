// Check-in photos are shrunk before upload; a failing manipulator never blocks the check-in.
const Module = require('module');
const originalRequire = Module.prototype.require;
let calls: any[] = [];
let fail = false;
Module.prototype.require = function (id: string) {
  if (id === 'expo-image-manipulator') {
    return {
      SaveFormat: { JPEG: 'jpeg' },
      manipulateAsync: async (uri: string, actions: any[], opts: any) => {
        calls.push({ uri, actions, opts });
        if (fail) throw new Error('native module missing');
        return { uri: uri + '.small.jpg' };
      },
    };
  }
  return originalRequire.apply(this, arguments as any);
};
const assert = require('assert');
const { checkinResize, shrinkCheckinPhoto, CHECKIN_PHOTO_MAX_EDGE } = require('../src/utils/checkinPhoto');

(async () => {
  assert.deepStrictEqual(checkinResize(3072, 4096), { height: CHECKIN_PHOTO_MAX_EDGE }, 'portrait: longer edge is height');
  assert.deepStrictEqual(checkinResize(4096, 3072), { width: CHECKIN_PHOTO_MAX_EDGE }, 'landscape: longer edge is width');
  assert.strictEqual(checkinResize(960, 1280), null, 'already small: untouched');
  assert.deepStrictEqual(checkinResize(), { width: 960 }, 'unknown size: assume portrait 3:4');

  assert.strictEqual(await shrinkCheckinPhoto({ uri: 'file:///a.jpg', width: 3072, height: 4096 }), 'file:///a.jpg.small.jpg');
  assert.strictEqual(calls[0].opts.format, 'jpeg');
  assert.ok(calls[0].opts.compress <= 0.7);

  calls = [];
  assert.strictEqual(await shrinkCheckinPhoto({ uri: 'file:///b.jpg', width: 800, height: 600 }), 'file:///b.jpg');
  assert.strictEqual(calls.length, 0, 'small photo is not re-encoded');

  fail = true;
  assert.strictEqual(await shrinkCheckinPhoto({ uri: 'file:///c.jpg', width: 3072, height: 4096 }), 'file:///c.jpg', 'failure keeps the original');
  console.log('checkin-photo-shrink: 9 checks passed');
})().catch((e) => { console.error(e); process.exit(1); });

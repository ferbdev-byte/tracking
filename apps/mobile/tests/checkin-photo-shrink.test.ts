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
const { checkinResize, shrinkCheckinPhoto, CHECKIN_PHOTO_MAX_EDGE, CHECKIN_PHOTO_QUALITY, DOCUMENT_PHOTO } = require('../src/utils/checkinPhoto');

(async () => {
  // B244c (owner 25/12: check-in under 3 s): the longer edge goes to 960 px at JPEG quality 0.5.
  assert.strictEqual(CHECKIN_PHOTO_MAX_EDGE, 960);
  assert.strictEqual(CHECKIN_PHOTO_QUALITY, 0.5);
  assert.deepStrictEqual(checkinResize(3072, 4096), { height: 960 }, 'portrait: longer edge is height');
  assert.deepStrictEqual(checkinResize(4096, 3072), { width: 960 }, 'landscape: longer edge is width');
  assert.strictEqual(checkinResize(720, 960), null, 'already small: untouched');
  assert.deepStrictEqual(checkinResize(960, 1280), { height: 960 }, 'the old 1280 px size is shrunk further');
  assert.deepStrictEqual(checkinResize(), { width: 720 }, 'unknown size: assume portrait 3:4');

  assert.strictEqual(await shrinkCheckinPhoto({ uri: 'file:///a.jpg', width: 3072, height: 4096 }), 'file:///a.jpg.small.jpg');
  assert.deepStrictEqual(calls[0].actions, [{ resize: { height: 960 } }]);
  assert.strictEqual(calls[0].opts.format, 'jpeg');
  assert.strictEqual(calls[0].opts.compress, 0.5);

  // Receipts and task photos keep 1280 px at 0.6: small print on a receipt has to stay readable.
  calls = [];
  await shrinkCheckinPhoto({ uri: 'file:///r.jpg', width: 3072, height: 4096 }, DOCUMENT_PHOTO);
  assert.deepStrictEqual(calls[0].actions, [{ resize: { height: 1280 } }], 'receipt: 1280 px');
  assert.strictEqual(calls[0].opts.compress, 0.6, 'receipt: quality 0.6');
  calls = [];
  assert.strictEqual(await shrinkCheckinPhoto({ uri: 'file:///r2.jpg', width: 960, height: 1280 }, DOCUMENT_PHOTO), 'file:///r2.jpg');
  assert.strictEqual(calls.length, 0, 'a receipt already at 1280 px is not re-encoded');

  calls = [];
  assert.strictEqual(await shrinkCheckinPhoto({ uri: 'file:///b.jpg', width: 800, height: 600 }), 'file:///b.jpg');
  assert.strictEqual(calls.length, 0, 'small photo is not re-encoded');

  fail = true;
  assert.strictEqual(await shrinkCheckinPhoto({ uri: 'file:///c.jpg', width: 3072, height: 4096 }), 'file:///c.jpg', 'failure keeps the original');
  console.log('checkin-photo-shrink: 18 checks passed');
})().catch((e) => { console.error(e); process.exit(1); });

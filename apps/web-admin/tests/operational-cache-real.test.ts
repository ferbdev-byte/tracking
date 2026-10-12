import assert from 'assert';
import { operationalFetch, clearOperationalCache, peekOperationalCache } from '../src/lib/operationalCache';

console.log('=== RUNNING REAL OPERATIONAL FETCH DEDUPLICATION TEST ===\n');

async function runTest() {
  clearOperationalCache();

  let networkCallCount = 0;
  const mockPayload = {
    success: true,
    data: [
      { id: 'leave-1', status: 'PENDING', reason: 'Nghi om' },
      { id: 'leave-2', status: 'PENDING', reason: 'Viec gia dinh' },
    ],
  };

  // Mock global fetch de authFetch goi qua day, tra ve Response that cua Web API
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    networkCallCount++;
    // Mo phong do tre mang 50ms de dam bao cac request goi dong thoi deu cham in-flight promise
    await new Promise((resolve) => setTimeout(resolve, 50));
    return new Response(JSON.stringify(mockPayload), {
      status: 200,
      statusText: 'OK',
      headers: {
        'content-type': 'application/json',
      },
    });
  };

  try {
    const testUrl = 'https://api.tracking.internal/api/v1/leaves';

    console.log('1. Goi 4 request song song den cung mot URL...');
    const [res1, res2, res3, res4] = await Promise.all([
      operationalFetch(testUrl),
      operationalFetch(testUrl),
      operationalFetch(testUrl),
      operationalFetch(testUrl),
    ]);

    // Kiem tra moi waiter deu nhan response instance rieng (response.clone())
    console.log('2. Kiem tra tinh rieng biet cua response instances (res.clone())...');
    assert.notStrictEqual(res1, res2, 'res1 va res2 phai la 2 Response instance rieng biet');
    assert.notStrictEqual(res2, res3, 'res2 va res3 phai la 2 Response instance rieng biet');
    assert.notStrictEqual(res3, res4, 'res3 va res4 phai la 2 Response instance rieng biet');
    console.log('✅ PASS: Ca 4 response deu la cac instance doc lap qua response.clone()');

    // Kiem tra ca 4 response deu goi .json() thanh cong ma khong bi loi body stream already consumed
    console.log('3. Goi .json() song song tren ca 4 response...');
    const [json1, json2, json3, json4] = await Promise.all([
      res1.json(),
      res2.json(),
      res3.json(),
      res4.json(),
    ]);

    assert.deepStrictEqual(json1, mockPayload, 'json1 phai khop mockPayload');
    assert.deepStrictEqual(json2, mockPayload, 'json2 phai khop mockPayload');
    assert.deepStrictEqual(json3, mockPayload, 'json3 phai khop mockPayload');
    assert.deepStrictEqual(json4, mockPayload, 'json4 phai khop mockPayload');
    console.log('✅ PASS: Ca 4 loi goi .json() deu thanh cong va parse dung du lieu');

    // Kiem tra authFetch/network chi duoc goi dung 1 lan duy nhat
    console.log('4. Kiem tra so lan goi mang thuc te...');
    assert.strictEqual(networkCallCount, 1, `Mang phai duoc goi dung 1 lan, thuc te goi: ${networkCallCount}`);
    console.log('✅ PASS: authFetch chi duoc goi dung 1 lan duy nhat cho 4 request song song');

    // 5. Test maxAgeMs: request ke tiep trong vong 10s phai dung memory cache ma khong goi mang
    console.log('\n5. Kiem tra maxAgeMs = 10000 (poll dinh ky dung cache neu con duoi 10s)...');
    const resCached = await operationalFetch(testUrl, undefined, 10000);
    const jsonCached = await resCached.json();
    assert.deepStrictEqual(jsonCached, mockPayload);
    assert.strictEqual(networkCallCount, 1, 'maxAgeMs phai hit cache, khong duoc goi them network');
    console.log('✅ PASS: maxAgeMs tai su dung cache thanh cong, khong ban them request mang');

    // 6. Test clearOperationalCache: sau khi xoa cache (logout/doi tai khoan), request phai goi mang moi
    console.log('\n6. Kiem tra clearOperationalCache (logout / doi tai khoan)...');
    clearOperationalCache();
    const resAfterClear = await operationalFetch(testUrl);
    const jsonAfterClear = await resAfterClear.json();
    assert.deepStrictEqual(jsonAfterClear, mockPayload);
    assert.strictEqual(networkCallCount, 2, 'Sau khi clearCache phai goi network moi');
    console.log('✅ PASS: clearOperationalCache xoa sach du lieu, request moi phai fetch lai');

    // 7. Test Generation counter: bat dau fetch, clear cache giua chung, roi resolve fetch -> memoryCache phai con rong!
    console.log('\n7. Kiem tra Generation counter: bat dau fetch, clear cache giua chung, roi resolve fetch...');
    clearOperationalCache();
    let resolvePendingFetch: ((res: Response) => void) | null = null;
    const slowUrl = 'https://api.tracking.internal/api/v1/slow-request';

    globalThis.fetch = async () => {
      return new Promise<Response>((resolve) => {
        resolvePendingFetch = resolve;
      });
    };

    // Bắt đầu fetch ở generation cũ
    const pendingPromise = operationalFetch(slowUrl);

    // Ngay lúc này (khi fetch đang bay), gọi clearOperationalCache (mô phỏng logout / đổi tài khoản)
    clearOperationalCache();

    // Giờ mới cho network response resolve
    if (resolvePendingFetch) {
      (resolvePendingFetch as any)(
        new Response(JSON.stringify({ secret: 'old-account-data' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
    }

    // Chờ request cũ kết thúc
    const slowRes = await pendingPromise;
    const slowJson = await slowRes.json();
    assert.strictEqual(slowJson.secret, 'old-account-data');

    // QUAN TRỌNG: peekOperationalCache của slowUrl PHẢI là undefined (cache còn rỗng, không được ghi đè)!
    const leakedCache = peekOperationalCache(slowUrl);
    assert.strictEqual(leakedCache, undefined, 'Request bat dau o generation cu sau khi resolve KHONG duoc ghi vao memoryCache!');
    console.log('✅ PASS: Generation counter hoat dong chuan xac, cache con rong sau khi clear giua chung!');

    // 8. Test peekOperationalCache voi maxStaleMs
    console.log('\n8. Kiem tra peekOperationalCache voi maxStaleMs...');
    clearOperationalCache();
    globalThis.fetch = async () => {
      return new Response(JSON.stringify({ value: 123 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    await operationalFetch('https://api.tracking.internal/api/v1/test-stale');
    const freshPeek = peekOperationalCache('https://api.tracking.internal/api/v1/test-stale', 5000);
    assert.deepStrictEqual(freshPeek, { value: 123 });

    const expiredPeek = peekOperationalCache('https://api.tracking.internal/api/v1/test-stale', -1);
    assert.strictEqual(expiredPeek, undefined, 'maxStaleMs vuot qua han muc phai tra ve undefined');
    console.log('✅ PASS: peekOperationalCache ton trong maxStaleMs');

    console.log('\n🎉 ALL REAL OPERATIONAL FETCH TESTS PASSED SUCCESSFULLY!');
  } finally {
    globalThis.fetch = originalFetch;
    clearOperationalCache();
  }
}

runTest().catch((err) => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});

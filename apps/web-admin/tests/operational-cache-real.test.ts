import assert from 'assert';
import {
  operationalFetch,
  clearOperationalCache,
  peekOperationalCache,
  invalidateOperationalCache,
  registerOperationalCacheWindowListeners,
} from '../src/lib/operationalCache';

console.log('=== RUNNING REAL OPERATIONAL FETCH & SWR COMPREHENSIVE TEST SUITE ===\n');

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
  globalThis.fetch = async (_input: RequestInfo | URL, _init?: RequestInit) => {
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

    console.log('--- 1. In-flight Deduplication & Clone Independence ---');
    const [res1, res2, res3, res4] = await Promise.all([
      operationalFetch(testUrl),
      operationalFetch(testUrl),
      operationalFetch(testUrl),
      operationalFetch(testUrl),
    ]);

    assert.notStrictEqual(res1, res2, 'res1 va res2 phai la 2 Response instance rieng biet');
    assert.notStrictEqual(res2, res3, 'res2 va res3 phai la 2 Response instance rieng biet');
    assert.notStrictEqual(res3, res4, 'res3 va res4 phai la 2 Response instance rieng biet');
    console.log('✅ PASS: Ca 4 response deu la cac instance doc lap qua response.clone()');

    const [json1, json2, json3, json4] = await Promise.all([
      res1.json(),
      res2.json(),
      res3.json(),
      res4.json(),
    ]);

    assert.deepStrictEqual(json1, mockPayload);
    assert.deepStrictEqual(json2, mockPayload);
    assert.deepStrictEqual(json3, mockPayload);
    assert.deepStrictEqual(json4, mockPayload);
    console.log('✅ PASS: Ca 4 loi goi .json() deu thanh cong va parse dung du lieu');

    assert.strictEqual(networkCallCount, 1, `Mang phai duoc goi dung 1 lan, thuc te: ${networkCallCount}`);
    console.log('✅ PASS: authFetch chi duoc goi dung 1 lan duy nhat cho 4 request song song');

    console.log('\n--- 2. Cache maxAgeMs for Periodic Polling ---');
    const resCached = await operationalFetch(testUrl, undefined, 10000);
    const jsonCached = await resCached.json();
    assert.deepStrictEqual(jsonCached, mockPayload);
    assert.strictEqual(networkCallCount, 1, 'maxAgeMs phai hit cache, khong duoc goi them network');
    console.log('✅ PASS: maxAgeMs tai su dung cache thanh cong, khong ban them request mang');

    console.log('\n--- 3. Cache Clearing (Logout / Switch Account) ---');
    clearOperationalCache();
    const resAfterClear = await operationalFetch(testUrl);
    const jsonAfterClear = await resAfterClear.json();
    assert.deepStrictEqual(jsonAfterClear, mockPayload);
    assert.strictEqual(networkCallCount, 2, 'Sau khi clearCache phai goi network moi');
    console.log('✅ PASS: clearOperationalCache xoa sach du lieu, request moi phai fetch lai');

    console.log('\n--- 4. Generation Counter (Late Write Prevention on Clear) ---');
    clearOperationalCache();
    let resolveSlowFetch: ((res: Response) => void) | null = null;
    const slowUrl = 'https://api.tracking.internal/api/v1/slow-request';

    globalThis.fetch = async () => {
      return new Promise<Response>((resolve) => {
        resolveSlowFetch = resolve;
      });
    };

    const pendingPromise = operationalFetch(slowUrl);
    clearOperationalCache();

    if (resolveSlowFetch) {
      resolveSlowFetch(
        new Response(JSON.stringify({ secret: 'old-account-data' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
    }

    const slowRes = await pendingPromise;
    const slowJson = await slowRes.json();
    assert.strictEqual(slowJson.secret, 'old-account-data');

    const leakedCache = peekOperationalCache(slowUrl);
    assert.strictEqual(leakedCache, undefined, 'Request o generation cu khi resolve KHONG duoc ghi vao memoryCache!');
    console.log('✅ PASS: clearOperationalCache chan ghi muon thanh cong, cache van rong');

    console.log('\n--- 5. Invalidation Late Write Prevention (invalidateOperationalCache) ---');
    clearOperationalCache();
    let resolveLeavesFetch: ((res: Response) => void) | null = null;
    const leavesUrl = 'https://api.tracking.internal/api/v1/leaves-late';

    globalThis.fetch = async () => {
      return new Promise<Response>((resolve) => {
        resolveLeavesFetch = resolve;
      });
    };

    // Bắt đầu fetch /leaves trước khi invalidate
    const leavesPromise = operationalFetch(leavesUrl);

    // Invalidate /leaves trong lúc fetch đang bay
    invalidateOperationalCache('/leaves-late');

    // Sau đó network mới resolve
    if (resolveLeavesFetch) {
      resolveLeavesFetch(
        new Response(JSON.stringify({ data: [{ id: 'stale-leave' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
    }

    await leavesPromise;
    const leavesPeek = peekOperationalCache(leavesUrl);
    assert.strictEqual(leavesPeek, undefined, 'Request bat dau truoc khi invalidate khi resolve KHONG duoc ghi vao memoryCache!');
    console.log('✅ PASS: invalidateOperationalCache chan ghi muon thanh cong, peek phai rong!');

    console.log('\n--- 6. peekOperationalCache TTL & maxStaleMs Boundary ---');
    clearOperationalCache();
    const ttlTestUrl = 'https://api.tracking.internal/api/v1/test-ttl';
    const realDateNow = Date.now;
    let mockTime = 1_000_000;
    Date.now = () => mockTime;

    try {
      globalThis.fetch = async () => {
        return new Response(JSON.stringify({ message: 'cached-data' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      };

      await operationalFetch(ttlTestUrl);

      // Nhảy thời gian lên 40 giây sau (DEFAULT_TTL_MS la 30s -> da het TTL!)
      mockTime += 40_000;

      // Khi khong truyen maxStaleMs: SWR tra ve cached data cu ke ca da het TTL!
      const staleData = peekOperationalCache(ttlTestUrl);
      assert.deepStrictEqual(staleData, { message: 'cached-data' }, 'Khong co maxStaleMs phai tra du lieu cu het TTL');

      // Khi truyen maxStaleMs = 30_000 (tuoi tho 40s > 30s cho phep): phai tra undefined!
      const expiredData = peekOperationalCache(ttlTestUrl, 30_000);
      assert.strictEqual(expiredData, undefined, 'Vuot qua maxStaleMs phai tra undefined');

      // Khi truyen maxStaleMs = 60_000 (tuoi tho 40s <= 60s cho phep): van tra ve stale data!
      const allowedStaleData = peekOperationalCache(ttlTestUrl, 60_000);
      assert.deepStrictEqual(allowedStaleData, { message: 'cached-data' }, 'Chua vuot maxStaleMs phai tra ve stale data');
      console.log('✅ PASS: peekOperationalCache tra du lieu het TTL khi khong co maxStaleMs va tra undefined khi vuot');
    } finally {
      Date.now = realDateNow;
    }

    console.log('\n--- 7. Window Auth Events (auth-account-changed & auth-logout) ---');
    // Gán mock window EventTarget và mockStorage
    const mockWindow = new EventTarget();
    const mockStorage = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
    };

    type GlobalScopeWithWindow = typeof globalThis & {
      window?: EventTarget;
      localStorage?: typeof mockStorage;
      sessionStorage?: typeof mockStorage;
    };
    const globalScope = globalThis as GlobalScopeWithWindow;
    globalScope.window = mockWindow;
    globalScope.localStorage = mockStorage;
    globalScope.sessionStorage = mockStorage;
    registerOperationalCacheWindowListeners();

    // Nạp dữ liệu vào cache
    globalThis.fetch = async () => {
      return new Response(JSON.stringify({ user: 'active' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    await operationalFetch('https://api.tracking.internal/api/v1/user-session');
    assert.deepStrictEqual(peekOperationalCache('https://api.tracking.internal/api/v1/user-session'), { user: 'active' });

    // Kích hoạt event auth-account-changed
    mockWindow.dispatchEvent(new Event('auth-account-changed'));
    assert.strictEqual(
      peekOperationalCache('https://api.tracking.internal/api/v1/user-session'),
      undefined,
      'auth-account-changed phai xoa sach cache'
    );
    console.log('✅ PASS: Su kien auth-account-changed lam sach cache thanh cong');

    // Nạp lại dữ liệu vào cache
    await operationalFetch('https://api.tracking.internal/api/v1/user-session-2');
    assert.deepStrictEqual(peekOperationalCache('https://api.tracking.internal/api/v1/user-session-2'), { user: 'active' });

    // Kích hoạt event auth-logout
    mockWindow.dispatchEvent(new Event('auth-logout'));
    assert.strictEqual(
      peekOperationalCache('https://api.tracking.internal/api/v1/user-session-2'),
      undefined,
      'auth-logout phai xoa sach cache'
    );
    console.log('✅ PASS: Su kien auth-logout lam sach cache thanh cong');

    console.log('\n🎉 ALL REAL OPERATIONAL FETCH & SWR TESTS PASSED SUCCESSFULLY!');
  } finally {
    globalThis.fetch = originalFetch;
    clearOperationalCache();
    const globalScope = globalThis as {
      window?: unknown;
      localStorage?: unknown;
      sessionStorage?: unknown;
    };
    delete globalScope.window;
    delete globalScope.localStorage;
    delete globalScope.sessionStorage;
  }
}

runTest().catch((err) => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});

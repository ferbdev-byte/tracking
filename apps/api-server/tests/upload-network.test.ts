import { parseUploadNetwork, saveUploadNetwork, readLastUploadNetwork, lagByUser } from '../src/utils/uploadNetwork';

const mockExecute = jest.fn();
const mockQuery = jest.fn();
jest.mock('../src/db', () => ({ prisma: { $executeRaw: (...a: unknown[]) => mockExecute(...a), $queryRaw: (...a: unknown[]) => mockQuery(...a) } }));

const quiet = () => jest.spyOn(console, 'error').mockImplementation(() => undefined);

describe('B250 upload network', () => {
  beforeEach(() => { mockExecute.mockReset(); mockQuery.mockReset(); });

  test('a good network block is kept, bad or missing ones give null', () => {
    expect(parseUploadNetwork({ type: 'cellular', cellularGeneration: '4g', carrier: 'Demo Mobile', isInternetReachable: true, appState: 'background' }))
      .toEqual({ type: 'cellular', cellularGeneration: '4g', carrier: 'Demo Mobile', isInternetReachable: true, appState: 'background' });
    expect(parseUploadNetwork({ type: 'wifi', cellularGeneration: null, carrier: null })).not.toBeNull();
    expect(parseUploadNetwork(undefined)).toBeNull();
    expect(parseUploadNetwork('wifi')).toBeNull();
    expect(parseUploadNetwork({ type: '' })).toBeNull();
    expect(parseUploadNetwork({ type: 'wifi', appState: 'sleeping' })).toBeNull();
    expect(parseUploadNetwork({ type: 'cellular', carrier: 'x'.repeat(61) })).toBeNull();
  });

  test('save writes one row with the lag of the newest point in the batch, and no IP column', async () => {
    const now = new Date('2026-01-01T00:10:06.000Z');
    await saveUploadNetwork('org-1', 'user-1', { type: 'cellular', cellularGeneration: '5g', carrier: 'Demo Mobile', isInternetReachable: true, appState: 'foreground' },
      [new Date('2026-01-01T00:09:30.000Z'), new Date('2026-01-01T00:10:00.000Z')], now);
    expect(mockExecute).toHaveBeenCalledTimes(1);
    const [strings, ...values] = mockExecute.mock.calls[0];
    const sql = strings.join('?');
    expect(sql).toContain('ON CONFLICT ("userId")');
    expect(sql).not.toMatch(/"ip|ipAddress/i);
    expect(values[0]).toBe('user-1');
    expect(values[1]).toBe('org-1');
    expect(values[7]).toBe(6000);
    expect(values[8]).toBe(2);
  });

  test('save never throws and skips an empty batch', async () => {
    const spy = quiet();
    mockExecute.mockRejectedValue(new Error('relation "LocationNetwork" does not exist'));
    await expect(saveUploadNetwork('org-1', 'user-1', { type: 'wifi' }, [new Date()])).resolves.toBeUndefined();
    mockExecute.mockClear();
    await saveUploadNetwork('org-1', 'user-1', { type: 'wifi' }, []);
    expect(mockExecute).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  test('a phone clock ahead of the server gives lag 0, never negative', async () => {
    await saveUploadNetwork('org-1', 'user-1', { type: 'wifi' }, [new Date('2026-01-01T00:00:10.000Z')], new Date('2026-01-01T00:00:00.000Z'));
    expect(mockExecute.mock.calls[0][8]).toBe(0);
  });

  test('read maps the row, filters by user and organisation, and returns null when the table is missing', async () => {
    mockQuery.mockResolvedValueOnce([{ netType: 'cellular', cellularGeneration: '4g', carrier: 'Demo Mobile', isInternetReachable: true, appState: 'background',
      lagMs: 6000, batchSize: 3, deviceTime: new Date('2026-01-01T00:00:00.000Z'), receivedAt: new Date('2026-01-01T00:00:06.000Z') }]);
    const got = await readLastUploadNetwork('org-1', 'user-1');
    expect(got).toMatchObject({ type: 'cellular', cellularGeneration: '4g', carrier: 'Demo Mobile', lagMs: 6000, batchSize: 3 });
    const [strings, ...values] = mockQuery.mock.calls[0];
    expect(strings.join('?')).toContain('"organizationId"');
    expect(values).toEqual(['user-1', 'org-1']);

    mockQuery.mockResolvedValueOnce([]);
    expect(await readLastUploadNetwork('org-1', 'user-2')).toBeNull();
    mockQuery.mockRejectedValueOnce(new Error('missing table'));
    expect(await readLastUploadNetwork('org-1', 'user-1')).toBeNull();
  });

  test('lag per person: p50 and p95, slowest first, negatives left out', () => {
    const at = (s: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, s));
    const rows = [
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(s => ({ userId: 'a', deviceTime: at(0), serverTime: at(s) })),
      { userId: 'b', deviceTime: at(0), serverTime: at(100) },
      { userId: 'b', deviceTime: at(10), serverTime: at(5) },
    ];
    const out = lagByUser(rows);
    expect(out.map(o => o.userId)).toEqual(['b', 'a']);
    expect(out[0]).toMatchObject({ sampleCount: 1, p50Ms: 100000, p95Ms: 100000 });
    expect(out[1]).toMatchObject({ sampleCount: 10, p50Ms: 5000, p95Ms: 10000 });
    expect(lagByUser(rows, 1)).toHaveLength(1);
  });
});

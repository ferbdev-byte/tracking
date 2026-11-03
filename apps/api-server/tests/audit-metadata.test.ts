import { sanitizeAuditMetadata } from '../src/utils/auditLogger';
jest.mock('../src/db', () => ({ prisma: {} }));
test('removes credentials recursively, including common naming variants', () => {
  const result = JSON.parse(sanitizeAuditMetadata({ action: 'test', access_token: 'synthetic', refreshToken: 'synthetic', nested: [{ 'api-key': 'synthetic', passwordHash: 'synthetic', value: 7 }] })!);
  expect(result).toEqual({ action: 'test', nested: [{ value: 7 }] });
});
test('unstructured strings cannot bypass redaction; JSON strings are sanitized', () => {
  expect(sanitizeAuditMetadata('Authorization: Bearer SYNTHETIC')).not.toContain('SYNTHETIC');
  expect(JSON.parse(sanitizeAuditMetadata('{"refreshToken":"SYNTHETIC","count":2}')!)).toEqual({ count: 2 });
});
test('unicode metadata stays under the actual byte limit', () => {
  expect(Buffer.byteLength(sanitizeAuditMetadata({ note: '界'.repeat(3000) })!, 'utf8')).toBeLessThanOrEqual(2048);
});

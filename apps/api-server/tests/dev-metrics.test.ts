import { EventEmitter } from 'events';
import { metricsMiddleware, getRequestMetrics } from '../src/middleware/metrics';
test('counts batch 4xx/5xx and keeps route overflow bounded', () => {
  for (const statusCode of [200, 409, 500]) {
    const res = Object.assign(new EventEmitter(), { statusCode, statusMessage: 'Error' });
    metricsMiddleware({ baseUrl: '/api/v1', route: { path: '/location/batch' }, method: 'POST' } as any, res as any, () => {});
    res.emit('finish');
  }
  const batch = getRequestMetrics().routes.find(row => row.routePattern === '/api/v1/location/batch')!;
  expect(batch).toMatchObject({ totalRequests: 3, errors4xx: 1, errors5xx: 1 });
  for (let index = 0; index < 80; index++) {
    const res = Object.assign(new EventEmitter(), { statusCode: 200 });
    metricsMiddleware({ route: { path: `/route-${index}` } } as any, res as any, () => {}); res.emit('finish');
  }
  expect(getRequestMetrics().routes.length).toBeLessThanOrEqual(50);
});

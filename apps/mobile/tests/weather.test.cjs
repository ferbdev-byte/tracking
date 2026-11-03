const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const root = path.resolve(__dirname, '..'), store = new Map(), requests = [];
const moduleFixture = { exports: {} };
const now = Date.now();
const raw = { properties: { timeseries: [{ time: new Date(now).toISOString(), data: { instant: { details: { air_temperature: 28.5, wind_speed: 2 } }, next_1_hours: { details: { precipitation_amount: 1.2 }, summary: { symbol_code: 'rainshowers_day' } } } }] } };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'src/services/Weather.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, {
  module: moduleFixture, exports: moduleFixture.exports, Date, Number, Error, JSON,
  require: () => ({ getItem: async key => store.get(key) || null, setItem: async (key, value) => store.set(key, value) }),
  fetch: async (url, options) => { requests.push({ url, options }); return { ok: true, headers: { get: () => '' }, json: async () => raw }; },
});
const api = moduleFixture.exports;
(async () => {
  const area = api.coarseWeatherArea(9.967769, 105.124099);
  assert.equal(area.latitude, 9.95); assert.equal(area.longitude, 105.1);
  for (const coords of [[NaN, 105], [91, 105], [10, 181]]) assert.throws(() => api.coarseWeatherArea(...coords));
  const data = api.parseWeather(raw, area, now, NaN);
  assert.equal(data.hours[0].temperature, 28.5); assert.equal(data.hours[0].wind, 7.2);
  assert.equal(data.hours[0].rain, 1.2); assert.equal(api.weatherDescription('heavyrainandthunder'), 'Có thể có dông');
  assert.throws(() => api.parseWeather({}, area, now, 0));
  await api.saveWeather('fixture-a', data); assert.equal(await api.readWeather('fixture-b'), null);
  assert.equal((await api.readWeather('fixture-a')).area.latitude, 9.95);
  await api.fetchWeather(area, new AbortController().signal);
  assert.ok(requests[0].url.includes('lat=9.95&lon=105.10')); assert.ok(!requests[0].url.includes('9.967769'));
  assert.ok(requests[0].options.headers['User-Agent'].includes('FieldPulse'));
  const card = fs.readFileSync(path.join(root, 'src/components/home/WeatherCard.tsx'), 'utf8');
  assert.ok(card.includes('canCollectLocation(Date.now(), ownerId)'));
  assert.ok(card.includes("AppState.currentState === 'active'"));
  assert.ok(card.includes('getLastKnownPositionAsync')); assert.ok(!card.includes('watchPositionAsync'));
  assert.ok(!card.includes('LocationQueue')); assert.ok(card.includes('clearInterval(timer)'));
  console.log('PASS: coarse coordinates, invalid data, forecast conversion, owner-isolated cache, provider identity and weather GPS boundary wiring');
})().catch(error => { console.error(error); process.exitCode = 1; });

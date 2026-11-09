const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const mocks = {
  'expo-location': { getForegroundPermissionsAsync: async () => ({ status: 'granted' }), getBackgroundPermissionsAsync: async () => ({ status: 'denied' }), hasServicesEnabledAsync: async () => true },
  '@react-native-community/netinfo': { default: { fetch: async () => ({ type: 'wifi', isConnected: true, isInternetReachable: null, details: { ipAddress: 'PRIVATE_IP', ssid: 'PRIVATE_SSID' } }) } },
  '@react-native-async-storage/async-storage': { default: { getItem: async () => 'ON_BREAK' } },
  'react-native': { AppState: { currentState: 'active' } },
  './BackgroundTasks': { isBackgroundTrackingRunning: async () => true },
  './DiagnosticHelper': { getGpsDiagnostic: async () => ({ lastTaskRunAt: null, lastReceived: 5, lastValid: 4, lastInserted: 4, lastSyncAt: null, lastSyncResult: 'FAILED', lastSyncError: { status: 409, message: 'SECRET_TOKEN', latitude: 10 } }), getGpsDatabaseFullCounts: async () => ({ pending: 2, synced: 10, quarantined: 1 }), getOldestPendingTimestamp: async () => null },
  './SyncService': { getIsSyncing: () => false, getSyncStartedAt: () => 0, getLastSyncHeartbeatAt: () => 0, getNextAllowedSyncTime: () => 0, getLocationRetryCooldownUntil: () => 0 },
  './SocketClient': { getSocketConnected: () => false, getSocketDiagnostic: () => ({ reconnecting: true, lastDisconnectReason: 'ping timeout', lastDisconnectAt: '2026-10-27T02:00:00Z', lastConnectedAt: null }) },
  '../utils/trackingPolicy': { getTrackingPolicy: () => 'ALLOWED' },
};
const output = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/services/DeveloperDeviceProbe.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: output, exports: output.exports, Date, require: id => { if (!(id in mocks)) throw Error(id); return mocks[id]; } });
(async () => {
  const read = output.exports.readDeveloperDeviceProbe;
  const gps = await read('gps');
  assert.ok(gps.some(([label, value]) => label === 'Quyền vị trí nền' && value === 'denied'));
  assert.ok(gps.some(([label, value]) => label === 'Trạng thái ca cục bộ' && value === 'ON_BREAK'));
  const network = await read('network');
  assert.ok(network.some(([label, value]) => label === 'Internet truy cập được' && value === 'Chưa xác định'));
  assert.ok(network.some(([label,value])=>label==='Lý do ngắt socket gần nhất' && value==='ping timeout'));
  const sync = await read('sync');
  assert.ok(sync.some(([label, value]) => label === 'Điểm đang chờ' && value === '2'));
  assert.ok(sync.some(([label, value]) => label === 'Mã lỗi gần nhất' && value === '409'));
  assert.doesNotMatch(JSON.stringify({ gps, network, sync }), /PRIVATE_IP|PRIVATE_SSID|SECRET_TOKEN|latitude/);
  console.log('PASS: read-only permissions/network/queue probes, unknown state and sensitive-field exclusion');
})().catch(error => { console.error(error); process.exitCode = 1; });

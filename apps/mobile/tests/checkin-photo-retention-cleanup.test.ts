const Module = require('module');
const originalRequire = Module.prototype.require;
const Database = require('better-sqlite3');
const os = require('os');
const path = require('path');
const fs = require('fs');

console.log('====================================================');
console.log('🧪 BẮT ĐẦU KIỂM THỬ XỬ LÝ ẢNH CHECK-IN (B4)');
console.log('====================================================\n');

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
    failed++;
  }
}

// 1. Mock SQLite với Better-sqlite3
const dbPath = path.join(os.tmpdir(), `checkin_b4_test_${Date.now()}.db`);
const currentDb = new Database(dbPath);

currentDb.exec(`
  CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    eventId TEXT UNIQUE,
    userId TEXT,
    latitude REAL,
    longitude REAL,
    deviceTime TEXT,
    synced INTEGER DEFAULT 0,
    retryCount INTEGER DEFAULT 0,
    firstErrorAt TEXT,
    nextRetryAt TEXT,
    quarantineReason TEXT
  );

  CREATE TABLE IF NOT EXISTS attendances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    eventId TEXT UNIQUE,
    userId TEXT,
    type TEXT,
    latitude REAL,
    longitude REAL,
    deviceTime TEXT,
    synced INTEGER DEFAULT 0,
    retryCount INTEGER DEFAULT 0,
    firstErrorAt TEXT,
    nextRetryAt TEXT,
    quarantineReason TEXT
  );

  CREATE TABLE IF NOT EXISTS checkins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    eventId TEXT UNIQUE,
    userId TEXT,
    latitude REAL,
    longitude REAL,
    deviceTime TEXT,
    imageUri TEXT,
    synced INTEGER DEFAULT 0,
    retryCount INTEGER DEFAULT 0,
    firstErrorAt TEXT,
    nextRetryAt TEXT,
    quarantineReason TEXT,
    type TEXT DEFAULT 'REGULAR',
    locationUnavailable INTEGER DEFAULT 0
  );
`);

const deletedFiles: string[] = [];

Module.prototype.require = function(id: string) {
  if (id === 'expo-sqlite') {
    return {
      openDatabaseAsync: async () => ({
        execAsync: async (sql: string) => currentDb.exec(sql),
        getAllAsync: async (sql: string, ...params: any[]) => currentDb.prepare(sql).all(...params),
        runAsync: async (sql: string, ...params: any[]) => currentDb.prepare(sql).run(...params),
      })
    };
  }
  if (id === 'expo-file-system' || id === 'expo-file-system/legacy') {
    return {
      getInfoAsync: async (uri: string) => ({ exists: true }),
      deleteAsync: async (uri: string) => {
        deletedFiles.push(uri);
      },
    };
  }
  return originalRequire.apply(this, arguments);
};

async function runTests() {
  const { cleanOldData, purgeSyncedCheckinPhotos } = require('../src/services/Database');

  // Insert mock records
  // 1. Checkin synced > 24h có ảnh -> file phải bị xóa và imageUri phải thành NULL trong SQLite
  currentDb.prepare(`
    INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, imageUri)
    VALUES ('chk-old-synced', 'userA', 10.5, 106.5, datetime('now', '-2 days'), 1, 'file:///path/to/old_synced.jpg')
  `).run();

  // 2. Checkin mới (synced = 1 nhưng < 24h) -> ảnh KHÔNG bị xóa
  currentDb.prepare(`
    INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, imageUri)
    VALUES ('chk-fresh-synced', 'userA', 10.5, 106.5, datetime('now', '-2 hours'), 1, 'file:///path/to/fresh_synced.jpg')
  `).run();

  // 3. Checkin chưa sync (synced = 0) dù tạo từ 3 ngày trước -> ảnh KHÔNG bị xóa
  currentDb.prepare(`
    INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, imageUri)
    VALUES ('chk-unsynced-pending', 'userA', 10.5, 106.5, datetime('now', '-3 days'), 0, 'file:///path/to/unsynced.jpg')
  `).run();

  // 4. Checkin bị cách ly (synced = -1, OUT_OF_SHIFT) -> ảnh KHÔNG bị xóa
  currentDb.prepare(`
    INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, imageUri, quarantineReason)
    VALUES ('chk-quarantined', 'userA', 10.5, 106.5, datetime('now', '-3 days'), -1, 'file:///path/to/quarantined.jpg', 'OUT_OF_SHIFT')
  `).run();

  console.log('📋 NHÓM 1: Dọn dẹp ảnh cục bộ sau 24h và đặt imageUri = NULL trong DB');
  await cleanOldData();

  // Kiểm tra file vật lý bị xóa
  assert(deletedFiles.includes('file:///path/to/old_synced.jpg'), 'Ảnh đã sync > 24h được xóa khỏi bộ nhớ thiết bị');
  assert(!deletedFiles.includes('file:///path/to/fresh_synced.jpg'), 'Ảnh mới trong ngày (< 24h) KHÔNG bị xóa');
  assert(!deletedFiles.includes('file:///path/to/unsynced.jpg'), 'Ảnh chưa sync (synced = 0) KHÔNG bị xóa');
  assert(!deletedFiles.includes('file:///path/to/quarantined.jpg'), 'Ảnh cách ly (synced = -1) KHÔNG bị xóa');

  // Kiểm tra trạng thái DB SQLite sau khi dọn
  const oldSyncedRow = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-old-synced'").get();
  assert(oldSyncedRow !== undefined, 'Bản ghi checkin cũ vẫn được giữ nguyên trong SQLite');
  assert(oldSyncedRow.imageUri === null, 'Cột imageUri của ảnh đã xóa được cập nhật thành NULL');

  const freshSyncedRow = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-fresh-synced'").get();
  assert(freshSyncedRow.imageUri === 'file:///path/to/fresh_synced.jpg', 'imageUri của ảnh mới vẫn nguyên vẹn');

  const unsyncedRow = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-unsynced-pending'").get();
  assert(unsyncedRow.imageUri === 'file:///path/to/unsynced.jpg', 'imageUri của ảnh chưa sync vẫn nguyên vẹn');

  console.log('\n📋 NHÓM 2: Giao diện CheckinHistoryScreen khi không có ảnh');
  const screenContent = fs.readFileSync(path.resolve(__dirname, '../src/screens/CheckinHistoryScreen.tsx'), 'utf8');
  assert(!screenContent.includes('Ảnh đã được lưu trên máy chủ'), 'CheckinHistoryScreen không chứa huy hiệu "Ảnh đã được lưu trên máy chủ"');
  assert(!screenContent.includes('cloudStoredBadge'), 'CheckinHistoryScreen không còn style cloudStoredBadge');
  assert(screenContent.includes('{item.imageUri && !failedImages[item.id] ? ('), 'Chỉ render ảnh khi imageUri có giá trị và load thành công');

  console.log('\n📋 NHÓM 3: Kiểm tra điểm vị trí 409 có firstErrorAt không bị cleanOldData xóa hoặc cách ly');
  // Điểm 409 đang backoff có firstErrorAt cũ (3 ngày trước) nhưng synced = 0
  currentDb.prepare(`
    INSERT INTO locations (eventId, userId, latitude, longitude, deviceTime, synced, firstErrorAt, nextRetryAt)
    VALUES ('loc-409-backoff', 'userA', 10.5, 106.5, datetime('now', '-3 days'), 0, datetime('now', '-3 days'), datetime('now', '+5 minutes'))
  `).run();

  // Điểm đã sync > 7 ngày (phải bị xóa theo chính sách retention)
  currentDb.prepare(`
    INSERT INTO locations (eventId, userId, latitude, longitude, deviceTime, synced)
    VALUES ('loc-synced-old', 'userA', 10.5, 106.5, datetime('now', '-8 days'), 1)
  `).run();

  await cleanOldData();

  const loc409 = currentDb.prepare("SELECT * FROM locations WHERE eventId = 'loc-409-backoff'").get();
  assert(loc409 !== undefined, 'Điểm vị trí 409 backoff có firstErrorAt KHÔNG bị cleanOldData xóa');
  assert(loc409.synced === 0, 'Điểm vị trí 409 backoff vẫn giữ synced = 0 (không bị cách ly thành -1)');

  const locOldSynced = currentDb.prepare("SELECT * FROM locations WHERE eventId = 'loc-synced-old'").get();
  assert(locOldSynced === undefined, 'Điểm vị trí đã sync > 7 ngày bị xóa theo đúng chính sách retention');

  console.log('\n====================================================');
  console.log(`🏁 KẾT QUẢ KIỂM THỬ B4: ${passed} PASS, ${failed} FAIL`);
  console.log('====================================================');

  try {
    currentDb.close();
    fs.unlinkSync(dbPath);
  } catch {}

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});

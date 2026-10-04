const fs = require('fs');

// Fix CheckinQueue.ts
let cq = fs.readFileSync('apps/mobile/src/services/CheckinQueue.ts', 'utf8');
cq = cq.replace(/await db!\.runAsync\(, \[\]\);/g, "await db!.runAsync('INSERT INTO checkins (eventId, userId, latitude, longitude, accuracy, deviceTime, imageUri, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [eventId, userId, latitude, longitude, accuracy, deviceTime, imageUri, synced]);");
cq = cq.replace(/await db!\.runAsync\(, \);/g, "await db!.runAsync(\UPDATE checkins SET synced = \ WHERE id IN (\)\, ids);"); // wait this is too complex. Let's just use string replacement.

const fs = require('fs');
const files = [
  'apps/mobile/src/services/LocationQueue.ts',
  'apps/mobile/src/services/AttendanceQueue.ts',
  'apps/mobile/src/services/CheckinQueue.ts'
];

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  
  // Replace insert prepareAsync
  content = content.replace(/const statement = await db!\.prepareAsync\(\s*([\s\S]*?)\s*\);\s*try \{\s*await statement\.executeAsync\(\[(.*?)\]\);\s*\} finally \{\s*await statement\.finalizeAsync\(\);\s*\}/g, 'await db!.runAsync(, []);');
  
  // Replace update/delete prepareAsync
  content = content.replace(/const statement = await db\.prepareAsync\(\s*([\s\S]*?)\s*\);\s*try \{\s*await statement\.executeAsync\((.*?)\);\s*\} finally \{\s*await statement\.finalizeAsync\(\);\s*\}/g, 'await db!.runAsync(, );');

  fs.writeFileSync(file, content, 'utf8');
}
console.log('Fixed DB queues');

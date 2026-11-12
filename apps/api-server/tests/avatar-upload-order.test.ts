import assert from 'assert';
import fs from 'fs';
import path from 'path';

// multer writes the file to disk as soon as it runs, so the permission check must come first.
const source = fs.readFileSync(path.join(__dirname, '../src/routes/admin.ts'), 'utf8');
const line = source.split('\n').find((l) => l.includes("'/accounts/:id/avatar'"));
assert.ok(line, 'avatar route exists');
assert.ok(
  line.indexOf('requirePermission(') > -1 && line.indexOf('requirePermission(') < line.indexOf('upload.single('),
  `permission check must run before the upload: ${line.trim()}`,
);
console.log('avatar upload order: OK');

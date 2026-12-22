// B213 L1: employee profile showed the id ("e2e-user...") because GET /admin/accounts sends fullName, not name.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { accountDisplayName } from '../src/lib/accountName';

// Shape returned by GET /admin/accounts (accounts.controller getAccounts select).
assert.equal(accountDisplayName({ fullName: 'Nguyễn Văn An', username: 'an.nv' }), 'Nguyễn Văn An');
// Shape returned by GET /admin/employees (tracking-history getEmployees maps name).
assert.equal(accountDisplayName({ name: 'Trần Thị Bình', username: 'binh' }), 'Trần Thị Bình');
assert.equal(accountDisplayName({ fullName: '  ', username: 'chi' }), 'chi');
assert.equal(accountDisplayName({ fullName: null, name: null, username: null }), '');
assert.equal(accountDisplayName(null), '');
assert.equal(accountDisplayName(undefined), '');

const page = fs.readFileSync(path.resolve(__dirname, '../src/app/employees/[id]/page.tsx'), 'utf-8');
assert.ok(page.includes('accountDisplayName(employeeInfo)'), 'employee profile must read the name through accountDisplayName');
assert.ok(!/employeeInfo\?\.name\b/.test(page), 'employee profile must not read employeeInfo.name directly (accounts API has no name)');

console.log('account-name.test.ts: ok');

import assert from 'node:assert/strict';
import { canViewPayroll, canPreparePayroll, canManagePayroll } from '../src/lib/auth';
for (const role of ['ACCOUNTANT','IT','SUPER_ADMIN']) {
 assert.equal(canViewPayroll(role),true);
 assert.equal(canPreparePayroll(role),true);
 assert.equal(canManagePayroll(role),role==='SUPER_ADMIN');
}
for (const role of ['ADMIN','MANAGER','USER','EMPLOYEE','',undefined]) {
 assert.equal(canViewPayroll(role),false);assert.equal(canPreparePayroll(role),false);assert.equal(canManagePayroll(role),false);
}
console.log('PASS: finance roles prepare payroll; destructive period controls remain SUPER_ADMIN-only');

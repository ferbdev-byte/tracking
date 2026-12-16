import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describePlan, DAY_LABELS } from '../src/components/calm/org/ShiftPlansPanel';

// B116 GĐ2: the "Ca làm" section of Lịch ca & Giờ rảnh (accounts page).
const root = path.resolve(__dirname, '..');
const panel = fs.readFileSync(path.join(root, 'src/components/calm/org/ShiftPlansPanel.tsx'), 'utf8');
const view = fs.readFileSync(path.join(root, 'src/components/calm/org/AccountsPageView.tsx'), 'utf8');

assert.equal(
  describePlan({ start: '07:00', end: '16:00', breakStart: '11:00', breakEnd: '12:00', lateGraceMinutes: 10, days: [1, 2, 3, 4, 5] }),
  '07:00 đến 16:00, nghỉ 11:00 đến 12:00. Trễ sau 10 phút. Làm T2, T3, T4, T5, T6.',
);
assert.equal(describePlan({ start: '06:00', end: '14:00', breakStart: null, breakEnd: null, lateGraceMinutes: 0, days: [6, 7] }), '06:00 đến 14:00. Trễ sau 0 phút. Làm T7, CN.');
assert.deepEqual(DAY_LABELS.map(([d]) => d), [1, 2, 3, 4, 5, 6, 7], 'days use the server numbering, 1 = Monday ... 7 = Sunday');
console.log('PASS: plan summary in plain words');

const schedule = view.slice(view.indexOf("activeTab === 'SCHEDULE'"), view.indexOf("activeTab === 'RETENTION'"));
assert.ok(schedule.includes('<ShiftPlansPanel accounts={accounts} teams={teams} departments={departments} />'), 'panel sits in the schedule tab');
for (const call of ["authFetch(BASE)", "send(BASE, 'POST'", "`${BASE}/${form.id}`, 'PUT'", "`${BASE}/assign`, 'PUT'"]) assert.ok(panel.includes(call), call);
assert.ok(panel.includes('/api/v1/admin/shift-plans'));
console.log('PASS: panel is on the schedule tab and calls list, create, edit and assign');

const words = panel.replace(/\/\*[\s\S]*?\*\//g, '');
assert.ok(!/sếp/i.test(words), 'no "sếp" on screen');
assert.ok(!/[–—]/.test(words), 'no long dashes on screen');
assert.ok(words.includes('08:00 đến 17:30'), 'the default day is spelled out for people with no plan');
console.log('PASS: plain Vietnamese text');

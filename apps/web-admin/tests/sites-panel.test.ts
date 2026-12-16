import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { siteBody } from '../src/components/calm/org/SitesPanel';

// B116 GĐ2: the "Công trình" section (sites, who works where, shifts started outside a site).
const root = path.resolve(__dirname, '..');
const panel = fs.readFileSync(path.join(root, 'src/components/calm/org/SitesPanel.tsx'), 'utf8');
const view = fs.readFileSync(path.join(root, 'src/components/calm/org/AccountsPageView.tsx'), 'utf8');

const ok = siteBody({ name: ' Bãi A ', lat: '10,0123', lng: '105.0789', radius: '150' });
assert.deepEqual(ok, { ok: true, body: { name: 'Bãi A', centerLat: 10.0123, centerLng: 105.0789, radius: 150 } }, 'comma decimals from a phone keyboard are accepted');
assert.equal(siteBody({ name: '', lat: '10', lng: '105', radius: '150' }).ok, false);
assert.equal(siteBody({ name: 'Bãi A', lat: '', lng: '105', radius: '150' }).ok, false, 'an empty latitude is not 0');
assert.equal(siteBody({ name: 'Bãi A', lat: '100', lng: '105', radius: '150' }).ok, false);
assert.equal(siteBody({ name: 'Bãi A', lat: '10', lng: '105', radius: '5' }).ok, false, 'radius too small');
assert.equal(siteBody({ name: 'Bãi A', lat: '10', lng: '105', radius: '99999' }).ok, false, 'radius too large');
console.log('PASS: site form checks');

const schedule = view.slice(view.indexOf("activeTab === 'SCHEDULE'"), view.indexOf("activeTab === 'RETENTION'"));
assert.ok(schedule.includes('<SitesPanel accounts={accounts} />'), 'panel sits in the schedule tab');
for (const call of ['`${ADMIN}/geofences`', '`${ADMIN}/site-assignments`', '`${ADMIN}/site-checks`', '`${ADMIN}/site-checks/${c.attendanceId}/review`, \'PUT\'', '`${ADMIN}/geofences/${form.id}`, \'PUT\'']) assert.ok(panel.includes(call), call);
console.log('PASS: panel lists, assigns, edits sites and marks outside starts as seen');

const words = panel.replace(/\/\*[\s\S]*?\*\//g, '');
assert.ok(!/sếp/i.test(words) && !/[–—]/.test(words), 'plain text, no long dashes');
assert.ok(words.includes('vẫn vào ca được'), 'the screen says outside is not blocked');
console.log('PASS: plain Vietnamese text');

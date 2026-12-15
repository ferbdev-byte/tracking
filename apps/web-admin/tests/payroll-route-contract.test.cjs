// B116: every admin payroll URL the web calls must exist on the API router, and the web must read the
// field names the API really returns (four calls were silently broken: prepare-salary, assign file,
// file preview, publish toast). Source-level check, no network.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const web = (p) => fs.readFileSync(path.join(__dirname, '../src', p), 'utf8');
const apiRoutes = fs.readFileSync(path.join(__dirname, '../../api-server/src/routes/payroll.ts'), 'utf8');

// `${query}` glued to a segment is a query string, `/${id}` is a path parameter.
const norm = (p) => p.replace(/([^/])\$\{[^}]+\}/g, '$1').replace(/\$\{[^}]+\}/g, ':p').replace(/:[A-Za-z]+/g, ':p').split('?')[0];
const served = new Set([...apiRoutes.matchAll(/adminPayrollRouter\.(?:get|post|put|patch|delete)\('([^']+)'/g)].map((m) => norm(m[1])));
const called = [web('lib/payrollApi.ts'), web('lib/payrollRunApi.ts')].flatMap((src) => [...src.matchAll(/\/api\/v1\/admin\/payroll(\/[^`'"]*)/g)].map((m) => m[1]));
assert.ok(called.length >= 10, 'found the web payroll calls');
for (const url of called) assert.ok(served.has(norm(url)), `web calls /admin/payroll${url} but the API has no such route`);

// Upload result: server names (matchedResults/filename/objectKey, unmatchedFiles.fileKey/originalName) mapped for the modal.
const mod = { exports: {} };
vm.runInNewContext(ts.transpileModule(web('lib/payrollApi.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { module: mod, exports: mod.exports, process: { env: {} }, URLSearchParams, console, require: (id) => { if (id === './auth') return { authFetch: async () => ({}) }; throw Error(id); } });
const mapped = JSON.parse(JSON.stringify(mod.exports.mapUploadSalaryFilesResult('period-1', {
  totalFiles: 2, matchedCount: 1, unmatchedCount: 1,
  matchedResults: [{ slipId: 's1', userId: 'u1', employeeCode: 'SYN01', fullName: 'Synthetic employee', filename: 'SYN01.pdf', objectKey: 'org/period-1/SYN01_1.pdf', mimeType: 'application/pdf' }],
  unmatchedFiles: [{ fileKey: 'org/period-1/unassigned/1_x.png', originalName: 'x.png', size: 10, mimeType: 'image/png' }],
}))); // JSON round-trip: objects built inside vm have another realm's prototype
assert.deepEqual(mapped.matched[0], { slipId: 's1', userId: 'u1', employeeCode: 'SYN01', fullName: 'Synthetic employee', fileName: 'SYN01.pdf', fileType: 'application/pdf', storagePath: 'org/period-1/SYN01_1.pdf' });
assert.deepEqual(mapped.unmatchedFiles[0], { fileName: 'x.png', fileType: 'image/png', tempPath: 'org/period-1/unassigned/1_x.png' });
assert.equal(mod.exports.mapUploadSalaryFilesResult('p', { totalFiles: 0, matchedCount: 0, unmatchedCount: 0 }).matched.length, 0, 'missing arrays do not crash the modal');

// Manual assign sends what PayrollService.assignSalaryFile reads.
const api = web('lib/payrollApi.ts');
assert.ok(api.includes('fileKey: data.tempPath') && api.includes('mimeType: data.fileType'), 'assign body uses fileKey + mimeType');
// Preview and publish read the real response fields.
const page = web('app/payroll/[id]/page.tsx');
assert.ok(page.includes('data?.url') && !page.includes('signedUrl'), 'preview opens data.url');
assert.ok(page.includes('res.newlyPublishedCount') && page.includes('res.missingFileSlipCount') && page.includes('res.alreadyPublished'), 'publish toast reads publishSalaryPeriod fields');
const prep = web('components/payroll/PayrollPreparation.tsx');
assert.ok(!prep.includes("'readySlips'") && !prep.includes("'missingSlips'"), 'preparation dialog reads publishSalaryPeriod fields');
console.log('PASS: payroll web calls match API routes; upload/assign/preview/publish field names match the server');

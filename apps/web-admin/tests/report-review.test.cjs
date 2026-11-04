const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/lib/reportReview.ts'),'utf8');const m={exports:{}};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,Date});const {filterReportRows,needsReportReview,reportPresetDates,matchesReportPeriod}=m.exports;
const base={key:'a',label:'Đặng Ngọc Cường',code:'NV001',department:'Vận hành',totalWorkDays:2,totalWorkHours:16,totalOvertimeHours:0,lateCount:0,onTimeRate:100,approvedLeaveDays:0,unauthorizedLeaveDays:0,forgotEndShiftDays:0};
const rows=[{...base,lateCount:1,forgotEndShiftDays:1},{...base,key:'b',label:'Bình',code:'NV002',totalWorkHours:8,unauthorizedLeaveDays:1},{...base,key:'c',label:'Chi',code:'NV003'}];const before=JSON.stringify(rows);
assert.equal(filterReportRows(rows,'dang ngoc cuong','all','hours').length,1,'unaccented Vietnamese search');assert.equal(filterReportRows(rows,'NV002','all','hours')[0].key,'b');assert.equal(filterReportRows(rows,'van hanh','all','hours').length,3);
assert.equal(filterReportRows(rows,'','review','hours').length,2,'overlapping review reasons cannot duplicate a person');assert.equal(filterReportRows(rows,'','end','hours')[0].key,'a');assert.equal(filterReportRows(rows,'','absence','hours')[0].key,'b');assert.equal(filterReportRows(rows,'khong co','all','name').length,0);
assert.equal(needsReportReview(rows[2]),false);assert.equal(JSON.stringify(rows),before,'filters and sorting cannot mutate exported data');
assert.equal(matchesReportPeriod({from:'2026-10-01',to:'2026-10-27',groupBy:'user'},'2026-10-01','2026-10-27','user'),true);assert.equal(matchesReportPeriod({from:'2026-10-01',to:'2026-10-27',groupBy:'user'},'2026-10-26','2026-10-27','user'),false);assert.equal(matchesReportPeriod(undefined,'a','b','user'),false);
for(const [preset,today,from,to] of [['this_week','2026-10-27','2026-10-26','2026-10-27'],['last_week','2026-10-27','2026-10-19','2026-10-25'],['this_week','2026-10-25','2026-10-19','2026-10-25'],['last_month','2026-01-02','2025-12-01','2025-12-31'],['last_month','2024-03-01','2024-02-01','2024-02-29']])assert.equal(JSON.stringify(reportPresetDates(preset,today)),JSON.stringify({from,to}));
console.log('PASS: review filters, accent-free search, export immutability, exact period match and Vietnam-date presets');

const payload={meta:{from:'2026-10-26',to:'2026-10-29',groupBy:'user'},overview:{totalWorkHours:8},breakdown:[],dailyTrends:[]};
const {readReportSummary}=m.exports;
assert.equal(JSON.stringify(readReportSummary(payload)),JSON.stringify(payload),'API flat response must load');
assert.equal(JSON.stringify(readReportSummary({data:payload})),JSON.stringify(payload),'wrapped response remains compatible');
// Real API rows carry id/name/employeeCode; the table, sort, search and Excel read key/label/code.
const apiRow={id:'u1',name:'Lê Tuấn Anh',employeeCode:'NV010',department:'Vận Hành',totalWorkDays:1,totalWorkHours:8,totalOvertimeHours:0,lateCount:0,onTimeRate:100,approvedLeaveDays:0,unauthorizedLeaveDays:0,forgotEndShiftDays:0};
const teamRow={id:'t1',name:'Đội A',memberCount:3,totalWorkDays:1,totalWorkHours:4,totalOvertimeHours:0,lateCount:0,onTimeRate:100,approvedLeaveDays:0,unauthorizedLeaveDays:0,forgotEndShiftDays:0};
const read=readReportSummary({...payload,breakdown:[apiRow,teamRow]}).breakdown;
assert.equal(read[0].key,'u1');assert.equal(read[0].label,'Lê Tuấn Anh');assert.equal(read[0].code,'NV010');assert.equal(read[1].label,'Đội A');assert.equal(read[1].code,undefined);
assert.equal(filterReportRows(read,'','all','name')[0].label,'Đội A','sort by name no longer crashes on API rows');
assert.equal(filterReportRows(read,'tuan anh','all','hours').length,1,'search finds API rows by name');
assert.equal(filterReportRows(read,'NV010','all','hours').length,1,'search finds API rows by employee code');
assert.equal(readReportSummary({...payload,breakdown:[{...base}]}).breakdown[0].label,'Đặng Ngọc Cường','rows already in key/label shape stay as they are');
assert.strictEqual(readReportSummary(undefined),null);
assert.strictEqual(readReportSummary({data:undefined}),null);
assert.equal(matchesReportPeriod(readReportSummary(payload)?.meta,'2026-10-26','2026-10-29','user'),true);
assert.equal(matchesReportPeriod(readReportSummary({data:payload})?.meta,'2026-10-26','2026-10-29','team'),false,'wrong grouping still rejected');
console.log('PASS: flat and wrapped API report responses, empty cache, and exact request metadata');

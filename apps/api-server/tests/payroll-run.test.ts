import { prepareRunItems, standardWorkDays } from '../src/utils/payrollRun';
const profile = {baseSalary:3000000n,positionBonus:1000000n,responsibilityBonus:1000000n};
test('standard workdays = days in month − 4 for 28/29/30/31-day months',()=>{
 expect(standardWorkDays(2026,2)).toBe(24);expect(standardWorkDays(2024,2)).toBe(25);expect(standardWorkDays(2100,2)).toBe(24);
 expect(standardWorkDays(2026,4)).toBe(26);expect(standardWorkDays(2026,10)).toBe(27);expect(standardWorkDays(2026,12)).toBe(27);
 for (const [y,m] of [[2026,0],[2026,13],[2026,1.5],[NaN,1]]) expect(()=>standardWorkDays(y,m)).toThrow();
});
test('days above the period standard are capped; overtime/attendance bonus are separate approved amounts',()=>{
 const row=prepareRunItems(profile,30,26,[],{slipId:'a',overtime:150000,attendanceBonus:200000,support:500000,deduction:100000});
 expect(row.totalIncome).toBe(5000000);expect(row.totalOther).toBe(850000);expect(row.netSalary).toBe(5750000);
});
test('partial days prorate against the period standard with exact VND rounding',()=>{
 expect(prepareRunItems(profile,13,26,[]).netSalary).toBe(2500000);
 expect(prepareRunItems(profile,14,26,[]).netSalary).toBe(2692308);
 expect(prepareRunItems(profile,25.5,27,[]).netSalary).toBe(4722222);
 expect(prepareRunItems(profile,24,24,[]).netSalary).toBe(5000000);
 expect(prepareRunItems(profile,24,25,[]).netSalary).toBe(4800000);
});
test('39 weighted workdays do not automatically create overtime or an attendance bonus',()=>{
 const row=prepareRunItems(profile,39,27,[]);expect(row.totalIncome).toBe(5000000);expect(row.totalOther).toBe(0);
});
test('preserves custom additions, deductions and manual income overrides',()=>{
 const row=prepareRunItems(profile,28,27,[{id:'manual',name:'Lương cơ bản',group:'INCOME',amount:3100000,order:0,isManualOverride:true},{id:'support',name:'Hỗ trợ T07',group:'OTHER',amount:500000,order:7,isManualOverride:false}]);
 expect(row.totalIncome).toBe(5100000);expect(row.totalOther).toBe(500000);expect(row.items.find(x=>x.id==='manual')?.amount).toBe(3100000);expect(row.warnings.length).toBe(1);
});
test('rerunning the same inputs does not duplicate managed amounts',()=>{
 const a=prepareRunItems(profile,28,27,[],{slipId:'a',overtime:150000,attendanceBonus:200000,support:500000,deduction:100000});
 const b=prepareRunItems(profile,28,27,a.items,a.adjustments);expect(b.netSalary).toBe(a.netSalary);expect(b.items.length).toBe(a.items.length);
});
test('invalid currency, invalid standard, duplicate managed rows and negative net fail before saving',()=>{
 expect(()=>prepareRunItems(profile,NaN,27,[])).toThrow();expect(()=>prepareRunItems(profile,28,27,[],{slipId:'a',overtime:0.5,attendanceBonus:0,support:0,deduction:0})).toThrow();
 expect(()=>prepareRunItems(profile,0,27,[],{slipId:'a',overtime:0,attendanceBonus:0,support:0,deduction:1})).toThrow();
 for (const std of [0,26.5,32,NaN]) expect(()=>prepareRunItems(profile,20,std,[])).toThrow('Công chuẩn');
});

test('small currency allocations keep an exact nonnegative rounded group total',()=>{const row=prepareRunItems({baseSalary:1,positionBonus:1,responsibilityBonus:0},13,26,[]);expect(row.totalIncome).toBe(1);expect(row.items.every(item=>item.amount>=0)).toBe(true);});

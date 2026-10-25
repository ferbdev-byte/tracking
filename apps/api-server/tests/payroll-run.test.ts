import { prepareRunItems } from '../src/utils/payrollRun';
const profile = {baseSalary:3000000n,positionBonus:1000000n,responsibilityBonus:1000000n};
test('28-day standard is fixed and overtime/attendance bonus are separate approved amounts',()=>{
 const row=prepareRunItems(profile,30,[],{slipId:'a',overtime:150000,attendanceBonus:200000,support:500000,deduction:100000});
 expect(row.totalIncome).toBe(5000000);expect(row.totalOther).toBe(850000);expect(row.netSalary).toBe(5750000);
});
test('partial days prorate with exact VND rounding',()=>{
 expect(prepareRunItems(profile,14,[]).netSalary).toBe(2500000);
 expect(prepareRunItems(profile,27.5,[]).netSalary).toBe(4910714);
});
test('39 weighted workdays do not automatically create overtime or an attendance bonus',()=>{
 const row=prepareRunItems(profile,39,[]);expect(row.totalIncome).toBe(5000000);expect(row.totalOther).toBe(0);
});
test('preserves custom additions, deductions and manual income overrides',()=>{
 const row=prepareRunItems(profile,28,[{id:'manual',name:'Lương cơ bản',group:'INCOME',amount:3100000,order:0,isManualOverride:true},{id:'support',name:'Hỗ trợ T07',group:'OTHER',amount:500000,order:7,isManualOverride:false}]);
 expect(row.totalIncome).toBe(5100000);expect(row.totalOther).toBe(500000);expect(row.items.find(x=>x.id==='manual')?.amount).toBe(3100000);expect(row.warnings.length).toBe(1);
});
test('rerunning the same inputs does not duplicate managed amounts',()=>{
 const a=prepareRunItems(profile,28,[],{slipId:'a',overtime:150000,attendanceBonus:200000,support:500000,deduction:100000});
 const b=prepareRunItems(profile,28,a.items,a.adjustments);expect(b.netSalary).toBe(a.netSalary);expect(b.items.length).toBe(a.items.length);
});
test('invalid currency, duplicate managed rows and negative net fail before saving',()=>{
 expect(()=>prepareRunItems(profile,NaN,[])).toThrow();expect(()=>prepareRunItems(profile,28,[],{slipId:'a',overtime:0.5,attendanceBonus:0,support:0,deduction:0})).toThrow();
 expect(()=>prepareRunItems(profile,0,[],{slipId:'a',overtime:0,attendanceBonus:0,support:0,deduction:1})).toThrow();
});

test('small currency allocations keep an exact nonnegative rounded group total',()=>{const row=prepareRunItems({baseSalary:1,positionBonus:1,responsibilityBonus:0},14,[]);expect(row.totalIncome).toBe(1);expect(row.items.every(item=>item.amount>=0)).toBe(true);});

import { payrollRun } from '../src/controllers/payrollRun';
import { prisma } from '../src/db';
jest.mock('../src/db',()=>({prisma:{$transaction:jest.fn()}}));
const id='10000000-0000-4000-8000-000000000001';
const slipId='20000000-0000-4000-8000-000000000001';
const db=prisma as any;
let period:any, profiles:any[], tx:any;
const res=()=>({setHeader:jest.fn(),status:jest.fn().mockReturnThis(),json:jest.fn()} as any);
const req=(body:any={mode:'preview',adjustments:[]},role='ACCOUNTANT')=>({params:{id},body,authUser:{id:'accountant',organizationId:'org-a',role}} as any);
beforeEach(()=>{
 jest.resetAllMocks();
 period={id,organizationId:'org-a',name:'Tháng 10',month:10,year:2026,status:'DRAFT',salaryStatus:'DRAFT',updatedAt:'2026-10-26',slips:[{id:slipId,userId:'user-a',salaryStatus:'DRAFT',actualWorkDays:28,standardWorkDays:28,overtimeHours:15,updatedAt:'2026-10-26',user:{fullName:'Synthetic employee',employeeCode:'TEST01',position:'IT',isActive:true,organizationId:'org-a'},items:[]}]};
 profiles=[{id:'profile-a',userId:'user-a',organizationId:'org-a',baseSalary:3000000n,positionBonus:1000000n,responsibilityBonus:1000000n,updatedAt:'2026-10-26'}];
 tx={$queryRaw:jest.fn().mockResolvedValue([{id}]),payrollPeriod:{findFirst:jest.fn(async()=>period)},employeeSalaryProfile:{findMany:jest.fn(async()=>profiles)},payrollItem:{update:jest.fn(),create:jest.fn()},payrollSlip:{update:jest.fn()},auditLog:{create:jest.fn()}};
 db.$transaction.mockImplementation((fn:any)=>fn(tx));
});
async function preview(){const r=res();await payrollRun(req(),r);return r.json.mock.calls[0][0].data;}
test('requires auth and payroll authority',async()=>{
 let r=res();await payrollRun({body:{}} as any,r);expect(r.status).toHaveBeenCalledWith(401);
 r=res();await payrollRun(req(undefined,'USER'),r);expect(r.status).toHaveBeenCalledWith(403);expect(db.$transaction).not.toHaveBeenCalled();
});
test('preview is scoped and does not write financial data',async()=>{
 const p=await preview();expect(p.ready).toBe(true);expect(p.standardWorkDays).toBe(28);expect(p.rows[0].netSalary).toBe(5000000);
 expect(tx.payrollPeriod.findFirst.mock.calls[0][0].where).toEqual({id,organizationId:'org-a'});expect(tx.payrollSlip.update).not.toHaveBeenCalled();expect(tx.payrollItem.create).not.toHaveBeenCalled();
});
test('saves only the exact reviewed revision with explicit confirmation',async()=>{
 const p=await preview();const r=res();await payrollRun(req({mode:'save',adjustments:[],revision:p.revision,confirm:true}),r);
 expect(r.json).toHaveBeenCalledWith({data:{savedCount:1}});expect(tx.payrollSlip.update).toHaveBeenCalledWith(expect.objectContaining({where:{id:slipId},data:expect.objectContaining({standardWorkDays:28,netSalary:5000000n})}));
 expect(tx.$queryRaw.mock.calls[0].slice(1)).toEqual([id,'org-a']);expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
});
test('changed salary profile after preview prevents all writes',async()=>{
 const p=await preview();profiles[0].baseSalary=4000000n;const r=res();await payrollRun(req({mode:'save',adjustments:[],revision:p.revision,confirm:true}),r);expect(r.status).toHaveBeenCalledWith(409);expect(tx.payrollSlip.update).not.toHaveBeenCalled();
});
test('published data stays visible on one table but cannot be saved again',async()=>{
 period.status='PUBLISHED';const p=await preview();expect(p.canPrepare).toBe(false);
 let r=res();await payrollRun(req({mode:'save',adjustments:[],revision:p.revision,confirm:true}),r);expect(r.status).toHaveBeenCalledWith(409);
 period.salaryStatus='PUBLISHED';Object.assign(period.slips[0],{salaryStatus:'PUBLISHED',totalIncome:5000000n,totalOther:0n,totalDeduction:0n,netSalary:5000000n});
 const sent=await preview();expect(sent.rows).toHaveLength(0);expect(sent.publishedRows[0].netSalary).toBe(5000000);expect(tx.payrollItem.create).not.toHaveBeenCalled();
});
test('missing profile is a visible row error and blocks saving the whole batch',async()=>{
 profiles=[];const p=await preview();expect(p.ready).toBe(false);expect(p.rows[0].error).toContain('hồ sơ lương');const r=res();await payrollRun(req({mode:'save',adjustments:[],revision:p.revision,confirm:true}),r);expect(r.status).toHaveBeenCalledWith(400);expect(tx.payrollSlip.update).not.toHaveBeenCalled();
});
test('foreign/duplicate slips and invalid adjustments are rejected',async()=>{
 for(const adjustments of [[{slipId:'30000000-0000-4000-8000-000000000001',overtime:0,attendanceBonus:0,support:0,deduction:0}],[{slipId,overtime:-1,attendanceBonus:0,support:0,deduction:0}]]){
 const r=res();await payrollRun(req({mode:'preview',adjustments}),r);expect(r.status).toHaveBeenCalledWith(400);}
 expect(tx.payrollSlip.update).not.toHaveBeenCalled();
});
test('missing confirmation never opens a transaction',async()=>{
 const r=res();await payrollRun(req({mode:'save',adjustments:[]}),r);expect(r.status).toHaveBeenCalledWith(400);expect(db.$transaction).not.toHaveBeenCalled();
});

test('old standard is never silently converted during salary preparation', async()=>{period.slips[0].standardWorkDays=29;const p=await preview();expect(p.ready).toBe(false);expect(p.rows[0].error).toContain('nhập lại Excel');expect(tx.payrollSlip.update).not.toHaveBeenCalled();});

test('default values returned to the form keep the same reviewed revision',async()=>{const p=await preview();const r=res();await payrollRun(req({mode:'save',adjustments:p.rows.map((row:any)=>row.adjustments),revision:p.revision,confirm:true}),r);expect(r.json).toHaveBeenCalledWith({data:{savedCount:1}});});
test('changing an approved amount requires another server preview',async()=>{const p=await preview();const r=res();await payrollRun(req({mode:'save',adjustments:[{...p.rows[0].adjustments,overtime:150000}],revision:p.revision,confirm:true}),r);expect(r.status).toHaveBeenCalledWith(409);expect(tx.payrollSlip.update).not.toHaveBeenCalled();});

test('only selected salaries are saved even when another employee lacks a profile',async()=>{
 const other='20000000-0000-4000-8000-000000000002';period.slips.push({...period.slips[0],id:other,userId:'user-b',user:{...period.slips[0].user,employeeCode:'TEST02'}});
 const p=await preview();expect(p.supportsSelection).toBe(true);expect(p.ready).toBe(false);
 const r=res();await payrollRun(req({mode:'save',selectedSlipIds:[slipId],adjustments:[],revision:p.revision,confirm:true}),r);
 expect(r.json).toHaveBeenCalledWith({data:{savedCount:1}});expect(tx.payrollSlip.update).toHaveBeenCalledTimes(1);expect(tx.payrollSlip.update.mock.calls[0][0].where.id).toBe(slipId);
});
test('selected foreign or duplicate ids never save',async()=>{
 const p=await preview();for(const selectedSlipIds of [[slipId,slipId],['20000000-0000-4000-8000-000000000099']]) { const r=res();await payrollRun(req({mode:'save',selectedSlipIds,adjustments:[],revision:p.revision,confirm:true}),r);expect(r.status).toHaveBeenCalledWith(400); }expect(tx.payrollSlip.update).not.toHaveBeenCalled();
});

test('zero monthly rates with recorded work are not treated as a valid zero-value payslip',async()=>{
 profiles[0].baseSalary=0n;profiles[0].positionBonus=0n;profiles[0].responsibilityBonus=0n;const p=await preview();expect(p.ready).toBe(false);expect(p.rows[0].error).toContain('mức lương');const r=res();await payrollRun(req({mode:'save',selectedSlipIds:[slipId],adjustments:[],revision:p.revision,confirm:true}),r);expect(r.status).toHaveBeenCalledWith(400);expect(tx.payrollSlip.update).not.toHaveBeenCalled();
});

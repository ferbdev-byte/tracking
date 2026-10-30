const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const routes=[],queries=[],audit=[],router={use(){},get(path,...handlers){routes.push({method:'GET',path,handlers});},post(path,...handlers){routes.push({method:'POST',path,handlers});}};
let updateCount=1,advance='1000',settled='0';
const db={$queryRaw:async(strings,...args)=>{const sql=strings.join('?');queries.push({sql,args});if(sql.includes('FOR UPDATE'))return[{amount:BigInt(advance)}];if(sql.includes(' AS total'))return[{total:settled}];return[];},$executeRaw:async(strings,...args)=>{queries.push({sql:strings.join('?'),args});return updateCount;},$transaction:async fn=>fn(db)};
const file=path.resolve(__dirname,'../src/routes/accounting.ts'),mod={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,{module:mod,exports:mod.exports,Buffer,BigInt,Date,Number,Error,require:id=>id==='express'?{Router:()=>router}:id==='multer'?Object.assign(()=>({single:()=>()=>{}}),{memoryStorage:()=>({})}):id==='crypto'?require(id):id==='../db'?{prisma:db}:id.includes('auditLogger')?{logAuditEvent:value=>audit.push(value)}:require(id)});
const api=mod.exports;
function response(){return{code:200,body:null,headers:{},status(code){this.code=code;return this;},json(body){this.body=body;return this;},setHeader(k,v){this.headers[k]=v;},send(body){this.body=body;return this;}};}
const id='11111111-1111-4111-8111-111111111111';
async function call(method,path,body={},extra={}){const route=routes.find(row=>row.method===method&&row.path===path);const req={authUser:{role:'ACCOUNTANT',id:'creator',organizationId:'tenant-a'},params:{id},query:{month:'2026-10'},body,...extra},res=response();let permitted=false;api.requireAccounting(req,res,()=>permitted=true);if(permitted){route.handlers.at(-1)(req,res);for(let i=0;i<5;i++)await new Promise(setImmediate);}return res;}
(async()=>{
 for(const role of ['ACCOUNTANT','SUPER_ADMIN','IT']){let next=false;api.requireAccounting({authUser:{role}},response(),()=>next=true);assert.ok(next);}
 for(const role of ['ADMIN','MANAGER','USER','EMPLOYEE','SUPERADMIN',undefined]){const res=response();api.requireAccounting({authUser:{role}},res,()=>assert.fail('wrong role accepted'));assert.equal(res.code,403);}
 for(const value of ['0','-1','1.5','01','1000000000000',123,null])assert.throws(()=>api.accountingAmount(value));
 assert.equal(api.accountingAmount('999999999999'),999999999999n);
 let res=await call('GET','/entries',{}, {query:{month:'invalid'}});assert.equal(res.code,400);
 const payload={id,kind:'EXPENSE',title:"x'); DROP TABLE test;--",party:'Fixture only',category:'Xăng xe',workplace:'Kho',amount:'500000',method:'CASH',date:'2026-10-30',note:'',organizationId:'tenant-b'};
 res=await call('POST','/entries',payload);assert.equal(res.code,201);let query=queries.at(-1);assert.ok(query.args.includes('tenant-a'));assert.ok(!query.args.includes('tenant-b'));assert.ok(query.args.includes(payload.title));assert.ok(!query.sql.includes(payload.title));
 res=await call('POST','/entries',{...payload,status:'RECORDED'});assert.equal(res.code,201);assert.ok(queries.at(-1).args.includes('RECORDED'));assert.ok(queries.at(-1).sql.includes('ON CONFLICT'));
 res=await call('POST','/entries',{...payload,status:'CANCELLED'});assert.equal(res.code,400);
 res=await call('POST','/entries/:id/status',{status:'RECORDED'});assert.equal(res.code,200);query=queries.at(-1);assert.ok(query.sql.includes('"status"=\'DRAFT\''));assert.ok(query.sql.includes('"organizationId"='));
 updateCount=0;res=await call('POST','/entries/:id/status',{status:'RECORDED'});assert.equal(res.code,409);updateCount=1;
 res=await call('POST','/entries/:id/settlements',{id,amount:'1001',note:'Test over-return'});assert.equal(res.code,409);
 settled='600';res=await call('POST','/entries/:id/settlements',{id,amount:'500',note:'Test over-return'});assert.equal(res.code,409);
 res=await call('POST','/entries/:id/settlements',{id,amount:'400',note:'Test valid return'});assert.equal(res.code,200);assert.ok(queries.some(q=>q.sql.includes('FOR UPDATE')));
 res=await call('GET','/documents/:id');assert.equal(res.code,404);query=queries.at(-1);assert.ok(query.sql.includes('"organizationId"='));assert.ok(query.args.includes('tenant-a'));
 const schema=fs.readFileSync(path.resolve(__dirname,'../prisma/migrations/20261030090000_internal_accounting/migration.sql'),'utf8');assert.ok(!/DROP|DELETE|TRUNCATE/.test(schema));assert.ok(schema.includes('octet_length'));assert.ok(audit.length>=3);
 console.log('PASS: exact roles, VND bounds, bound SQL, tenant scope, duplicate/state conflicts, advance limits, row locks, document isolation and additive migration');
})().catch(error=>{console.error(error);process.exitCode=1});

const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),routeSets=[];const moduleFixture={exports:{}};
function router(){const data={routes:[],use(...handlers){this.middleware=handlers;}};for(const method of ['get','post','put','patch','delete'])data[method]=function(path,...handlers){this.routes.push({method,path,handlers});};routeSets.push(data);return data;}
const rules={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'src/services/accounting/rules.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module:rules,exports:rules.exports,Error,BigInt,Date});
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'src/routes/payroll.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,{module:moduleFixture,exports:moduleFixture.exports,require:id=>id==='express'?{Router:router}:id.startsWith('../controllers/')?new Proxy({},{get:()=>()=>{}}):id.includes('/accounting/rules')?rules.exports:require(id)});
const guards=moduleFixture.exports;
function response(){return{code:200,status(code){this.code=code;return this},json(){return this}};}
for(const role of ['ACCOUNTANT','SUPER_ADMIN']){let next=false;guards.requirePayrollOrAccountant({authUser:{role}},response(),()=>next=true);assert.ok(next);}
for(const role of ['IT','ADMIN','MANAGER','USER','EMPLOYEE','',undefined]){const res=response();guards.requirePayrollOrAccountant({authUser:{role}},res,()=>assert.fail());assert.equal(res.code,403);}
for(const role of ['ACCOUNTANT','IT','ADMIN','MANAGER','USER']){const res=response();guards.requirePayrollAdmin({authUser:{role}},res,()=>assert.fail());assert.equal(res.code,403,'Destructive period operations stay SUPER_ADMIN-only');}
const admin=routeSets[0];assert.equal(admin.middleware[0],guards.requirePayrollOrAccountant);
for(const path of ['/import-timesheet','/periods/:id/salary-slips','/periods/:id/salary-slips/batch'])assert.ok(!admin.routes.find(r=>r.path===path).handlers.includes(guards.requirePayrollAdmin));
for(const [method,path] of [['delete','/periods/:id'],['post','/periods/:id/revoke'],['post','/periods/:id/reopen']])assert.ok(admin.routes.find(r=>r.method===method&&r.path===path).handlers.includes(guards.requirePayrollAdmin));
console.log('PASS: accountants can prepare/import payroll; IT (technical support) and all other roles denied; SUPER_ADMIN-only destructive period guards preserved');

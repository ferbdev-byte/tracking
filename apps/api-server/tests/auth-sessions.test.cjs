const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
const root=path.resolve(__dirname,'..'), rows=new Map();let sequence=0,queries=0,lastWhere;
const prisma={authSession:{
 findUnique:async({where})=>{queries++;return [...rows.values()].find(r=>r.tokenHash===where.tokenHash)||null},
 upsert:async({create})=>{const r={id:`00000000-0000-0000-0000-${String(++sequence).padStart(12,'0')}`,createdAt:new Date(),lastSeenAt:new Date(),revokedAt:null,...create};rows.set(r.id,r);return r},
 updateMany:async({where,data})=>{lastWhere=where;let count=0;for(const r of rows.values()){if(r.id===where.id&&r.revokedAt===null&&(!where.userId||r.userId===where.userId)&&(!where.organizationId||r.organizationId===where.organizationId)){Object.assign(r,data);count++}}return{count}},
 findMany:async({where})=>{lastWhere=where;return [...rows.values()].filter(r=>r.userId===where.userId&&r.organizationId===where.organizationId&&!r.revokedAt).map(({id,deviceLabel,createdAt,lastSeenAt,expiresAt})=>({id,deviceLabel,createdAt,lastSeenAt,expiresAt}))}
}};
const env={AUTH_SESSIONS_ENABLED:'true'};
function load(file,mocks){const mod={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,process:{env},Date,require:id=>id in mocks?mocks[id]:require(id)});return mod.exports}
const service=load('services/AuthSessions.ts',{'../db':{prisma}});
const controllers=load('controllers/mySessions.ts',{'../db':{prisma},'../services/AuthSessions':service,'../services/SocketService':{getIO:()=>{throw Error('no socket in fixture')}},'../utils/auditLogger':{logAuditEvent:()=>{}}});
const res=()=>({code:200,body:null,setHeader(){},status(n){this.code=n;return this},json(body){this.body=body;return this}});
(async()=>{
 const a={id:'user-A',organizationId:'org-A'},b={id:'user-B',organizationId:'org-B'},exp=Math.floor(Date.now()/1000)+3600;
 const first=await service.resolveAuthSession('dummy-token-A',a,exp,'Phone A');assert.notEqual(first.tokenHash,'dummy-token-A');assert.equal(first.tokenHash.length,64);
 const second=await service.resolveAuthSession('dummy-token-B',a,exp,'Phone B');const other=await service.resolveAuthSession('dummy-token-C',b,exp);
 await assert.rejects(()=>service.resolveAuthSession('dummy-token-A',b,exp));
 let response=res();await controllers.getMySessions({authUser:a,authSessionId:first.id},response);assert.equal(response.body.data.length,2);assert.equal(response.body.data[0].isCurrent,true);assert.ok(!JSON.stringify(response.body).includes(first.tokenHash));
 response=res();await controllers.revokeMySession({authUser:a,authSessionId:first.id,params:{id:other.id}},response);assert.equal(response.code,404);assert.equal(other.revokedAt,null);
 response=res();await controllers.revokeMySession({authUser:a,authSessionId:first.id,params:{id:first.id}},response);assert.equal(response.code,200);await assert.rejects(()=>service.resolveAuthSession('dummy-token-A',a,exp));assert.equal((await service.resolveAuthSession('dummy-token-B',a,exp)).id,second.id,'other device remains valid');
 await assert.rejects(()=>service.resolveAuthSession('dummy-expired',a,Math.floor(Date.now()/1000)-1));
 env.AUTH_SESSIONS_ENABLED='false';const before=queries;assert.equal(await service.resolveAuthSession('legacy',a),null);assert.equal(queries,before);response=res();await controllers.getMySessions({authUser:a},response);assert.equal(response.code,503);
 const routes=fs.readFileSync(path.join(root,'src/routes/index.ts'),'utf8');assert.ok(routes.includes('router.use(requireAuthSession)'));assert.ok(fs.readFileSync(path.join(root,'src/routes/dev.ts'),'utf8').includes('requireDeveloper, requireAuthSession'));
 const socket=fs.readFileSync(path.join(root,'src/services/SocketService.ts'),'utf8');assert.ok(socket.includes('socket.use(async'));assert.ok(socket.includes('clearInterval(sessionTimer)'));
 assert.ok(fs.readFileSync(path.join(root,'src/controllers/auth.ts'),'utf8').includes('jwtid: randomUUID()'));
 console.log('PASS: hashed sessions, legacy registration, per-device revocation, owner/tenant scope, expired tokens, disabled compatibility and Socket/Dev enforcement');
})().catch(e=>{console.error(e);process.exitCode=1});

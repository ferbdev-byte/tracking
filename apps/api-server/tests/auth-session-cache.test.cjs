// B255: the session check reads AuthSession once per token per 30 s (one read shared by requests sent together), writes lastSeenAt
// at most once per 5 minutes per session, and a revoke (POST /auth/logout, DELETE /auth/me/sessions/:id) holds on the very next request.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
const root=path.resolve(__dirname,'..'),rows=new Map();let seq=0,failNext=false;const calls={findUnique:0,upsert:0,updateMany:0};
const prisma={authSession:{
 findUnique:async({where})=>{calls.findUnique++;await new Promise(r=>setTimeout(r,5));if(failNext){failNext=false;throw Error('db down')}const r=[...rows.values()].find(x=>x.tokenHash===where.tokenHash);return r?{...r}:null},
 upsert:async({where,create})=>{calls.upsert++;const had=[...rows.values()].find(x=>x.tokenHash===where.tokenHash);if(had)return{...had};const r={id:`00000000-0000-0000-0000-${String(++seq).padStart(12,'0')}`,createdAt:new Date(),lastSeenAt:new Date(),revokedAt:null,...create};rows.set(r.id,r);return{...r}},
 updateMany:async({where,data})=>{calls.updateMany++;let count=0;for(const r of rows.values())if(r.id===where.id&&r.revokedAt===null&&(!where.userId||r.userId===where.userId)&&(!where.organizationId||r.organizationId===where.organizationId)){Object.assign(r,data);count++}return{count}},
}};
let offset=0;class ClockDate extends Date{static now(){return Date.now()+offset}}
const env={AUTH_SESSIONS_ENABLED:'true'};
function load(file,mocks){const mod={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,process:{env},Date:ClockDate,require:id=>id in mocks?mocks[id]:require(id)});return mod.exports}
const service=load('services/AuthSessions.ts',{'../db':{prisma}});
const controllers=load('controllers/mySessions.ts',{'../db':{prisma},'../services/AuthSessions':service,'../services/SocketService':{getIO:()=>{throw Error('no socket in fixture')}},'../utils/auditLogger':{logAuditEvent:()=>{}}});
const res=()=>({code:200,body:null,setHeader(){},status(n){this.code=n;return this},json(body){this.body=body;return this}});
(async()=>{
 const a={id:'user-A',organizationId:'org-A'},exp=Math.floor(Date.now()/1000)+3600;
 // a page sends its nine calls at once with a token the server has not seen: one read, one registration
 const nine=await Promise.all(Array.from({length:9},()=>service.resolveAuthSession('tok-1',a,exp,'Phone A')));
 assert.equal(new Set(nine.map(s=>s.id)).size,1);
 assert.equal(calls.findUnique,1,'requests sent together share one read');
 assert.equal(calls.upsert,1);
 // the next requests within 30 s: no read
 for(let i=0;i<5;i++)await service.resolveAuthSession('tok-1',a,exp);
 assert.equal(calls.findUnique,1,'one read per token per 30 s');
 // after 30 s the row is read again
 offset=31000;await service.resolveAuthSession('tok-1',a,exp);
 assert.equal(calls.findUnique,2,'read again after 30 s');
 // lastSeenAt older than 5 minutes: written once, not by every request
 rows.get(nine[0].id).lastSeenAt=new Date(Date.now()-10*60000);offset=62000;
 const updates=calls.updateMany;
 await Promise.all(Array.from({length:6},()=>service.resolveAuthSession('tok-1',a,exp)));
 for(let i=0;i<3;i++)await service.resolveAuthSession('tok-1',a,exp);
 assert.equal(calls.updateMany-updates,1,'lastSeenAt at most once per 5 minutes per session');
 // the cached row still belongs to its own account only
 await assert.rejects(()=>service.resolveAuthSession('tok-1',{id:'user-B',organizationId:'org-A'},exp),/SESSION_REVOKED/);
 // logout (the current session): refused on the very next request, no 30 s wait
 let r=res();await controllers.revokeMySession({authUser:a,authSessionId:nine[0].id,params:{}},r);assert.equal(r.code,200);
 await assert.rejects(()=>service.resolveAuthSession('tok-1',a,exp),/SESSION_REVOKED/);
 // revoking another device from the list: that device is refused on its next request; this one stays signed in
 const laptop=await service.resolveAuthSession('tok-2',a,exp,'Laptop'),phone=await service.resolveAuthSession('tok-3',a,exp,'Phone B');
 await service.resolveAuthSession('tok-2',a,exp);
 r=res();await controllers.revokeMySession({authUser:a,authSessionId:phone.id,params:{id:laptop.id}},r);assert.equal(r.code,200);
 await assert.rejects(()=>service.resolveAuthSession('tok-2',a,exp),/SESSION_REVOKED/);
 assert.equal((await service.resolveAuthSession('tok-3',a,exp)).id,phone.id,'the other device stays signed in');
 // a failed read is not kept: the next request reads again
 failNext=true;await assert.rejects(()=>service.resolveAuthSession('tok-4',a,exp));
 const reads=calls.findUnique;assert.ok(await service.resolveAuthSession('tok-4',a,exp));assert.equal(calls.findUnique,reads+1);
 // an expired token never reaches the cache
 await assert.rejects(()=>service.resolveAuthSession('tok-5',a,Math.floor(Date.now()/1000)-1),/SESSION_INVALID/);
 console.log('PASS: one session read per token per 30 s (shared by parallel requests), lastSeenAt once per 5 min, logout and device revoke hold on the next request, failed reads not cached');
})().catch(e=>{console.error(e);process.exitCode=1});

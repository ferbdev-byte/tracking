const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'..');let token='dummy-A',response={data:{data:[{id:'session-A',isCurrent:true}]}},status=0,afterGet=null;const requests=[];
const axios={get:async(...args)=>{requests.push(args);if(afterGet)afterGet();return response},delete:async(...args)=>requests.push(args),post:async(...args)=>{requests.push(args);if(status)throw{response:{status}}},isAxiosError:e=>!!e.response};
const mod={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,'src/services/AccountSessions.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module:mod,exports:mod.exports,process:{env:{}},require:id=>({'axios':{default:axios},'./TokenStorage':{getAuthToken:async()=>token},'react-native':{Platform:{OS:'android'}},'expo-constants':{default:{expoConfig:{version:'1.0.5'}}}}[id])});
(async()=>{
 const api=mod.exports;assert.equal((await api.readAccountSessions()).length,1);assert.equal(requests[0][1].headers.Authorization,'Bearer dummy-A');assert.ok(requests[0][1].headers['X-Device-Label'].includes('android'));
 afterGet=()=>token='dummy-B';await assert.rejects(()=>api.readAccountSessions());afterGet=null;
 await api.revokeAccountSession('../other');assert.ok(requests.at(-1)[0].endsWith('..%2Fother'));
 status=0;assert.equal(await api.revokeCurrentServerSession('old-token'),true);status=401;assert.equal(await api.revokeCurrentServerSession('old-token'),true);status=503;assert.equal(await api.revokeCurrentServerSession('old-token'),false);
 token=null;await assert.rejects(()=>api.readAccountSessions());
 const sync=fs.readFileSync(path.join(root,'src/services/SyncService.ts'),'utf8');assert.ok(sync.includes('revokeCurrentServerSession(previousToken)'));assert.ok(sync.includes('Chưa xác nhận thu hồi phiên trên máy chủ'));
 console.log('PASS: private session reads, device label, account-switch discard, encoded IDs, remote logout and offline/legacy-server feedback');
})().catch(e=>{console.error(e);process.exitCode=1});

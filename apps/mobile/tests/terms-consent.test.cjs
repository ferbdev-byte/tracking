const assert = require('node:assert/strict');
const fs = require('node:fs'); const vm = require('node:vm'); const path = require('node:path'); const ts = require('typescript');
function load(file, mocks) { const module = {exports:{}}; vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,process:{env:{}},Date,console,require(id){ if(id in mocks)return mocks[id]; if(id==='react/jsx-runtime')return require(id); throw Error(id); }}); return module.exports; }
const cache = new Map(); let mode = 'ok'; let serverUser = 'a'; let acceptedAt = null; let writes = 0;
const api = { isAxiosError: e=>e?.isAxiosError===true, get: async()=>{if(mode==='offline')throw {isAxiosError:true};if(mode==='forbidden')throw {isAxiosError:true,response:{status:403}};return {data:{userId:serverUser,version:'2026-10-25.1',acceptedAt,sections:[{title:'Terms',body:'GPS and photos'}]}};},post:async()=>{writes++;return {data:{userId:serverUser,version:'2026-10-25.1',acceptedAt:'2026-10-25T09:00:00Z'}};} };
const store = {getItem:async k=>cache.get(k)||null,setItem:async(k,v)=>cache.set(k,v),removeItem:async k=>cache.delete(k)};
const service = load('../src/services/TermsService.ts',{'axios':{default:api},'@react-native-async-storage/async-storage':{default:store}});
async function serviceTests() {
 assert.equal(service.hasTermsReceipt({userId:'a',version:service.TERMS_VERSION,acceptedAt:'invalid'},'a'),false);
 assert.equal(service.hasTermsReceipt({userId:'a',version:service.TERMS_VERSION,acceptedAt:'2026-10-25'},'b'),false);
 assert.equal((await service.loadTerms('token-a','a')).acceptedAt,null); assert.equal(writes,0);
 await service.acceptTerms('token-a','a',service.TERMS_VERSION); mode='offline';
 assert.ok(service.hasTermsReceipt(await service.loadTerms('token-a','a'),'a'));
 await assert.rejects(()=>service.loadTerms('token-b','b'));
 mode='forbidden';await assert.rejects(()=>service.loadTerms('token-a','a'));
 mode='ok';serverUser='b';await assert.rejects(()=>service.acceptTerms('token-a','a',service.TERMS_VERSION));
 console.log('PASS: server receipt, per-account offline cache, malformed/wrong owner rejection, forbidden fail closed');
}
async function gateScenario(changeAccount) {
 const state=[],refs=[],deps=[];let si=0,ri=0,ei=0,effects=[],token='token-a',posts=0,resolvePost;
 const react={useState(initial){const i=si++;if(!(i in state))state[i]=initial;return [state[i],v=>state[i]=typeof v==='function'?v(state[i]):v];},useRef(initial){const i=ri++;return refs[i]||(refs[i]={current:initial});},useEffect(fn,d){const i=ei++;if(!deps[i]||d.some((x,n)=>x!==deps[i][n])){deps[i]=d;effects.push(fn);}}};
 const gate=load('../src/components/TermsGate.tsx',{'react':{default:react,...react},'react-native':new Proxy({StyleSheet:{create:x=>x}},{get:(o,k)=>o[k]||k}),'react-native-safe-area-context':{SafeAreaView:'SafeAreaView'},'expo-status-bar':{StatusBar:'StatusBar'},'@react-native-async-storage/async-storage':{default:{getItem:async()=>JSON.stringify({id:'a'})}},'lucide-react-native':{ShieldCheck:'ShieldCheck'},'../theme':{theme:{colors:new Proxy({},{get:()=>'#000000'})}},'../services/TokenStorage':{getAuthToken:async()=>token},'../services/SyncService':{logout:async()=>{},stopSyncInterval:()=>{}},'../services/BackgroundTasks':{stopBackgroundTracking:async()=>{}},'../services/HeartbeatService':{stopHeartbeatService:()=>{}},'../services/SocketClient':{disconnectSocket:()=>{}},'../services/TermsService':{hasTermsReceipt:service.hasTermsReceipt,loadTerms:async()=>({userId:'a',version:service.TERMS_VERSION,acceptedAt:null,sections:[{title:'Terms',body:'GPS'}]}),acceptTerms:()=>{posts++;return new Promise(resolve=>resolvePost=resolve);}}}).default;
 const render=()=>{si=ri=ei=0;effects=[];const tree=gate({children:'PRIVATE_APP'});for(const fn of effects)fn();return tree;};
 const nodes=t=>!t?[]:Array.isArray(t)?t.flatMap(nodes):typeof t!=='object'?[]:[t,...nodes(t.props?.children)];
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 let tree=render();assert.notEqual(tree.props.children,'PRIVATE_APP');await flush();tree=render();
 const checkbox=nodes(tree).find(n=>n.props.accessibilityRole==='checkbox');assert.equal(checkbox.props.accessibilityState.checked,false);assert.equal(posts,0);
 checkbox.props.onPress();tree=render();const button=nodes(tree).find(n=>n.props.children?.props?.children==='Đồng ý và tiếp tục');assert.ok(button);button.props.onPress();await flush();assert.equal(posts,1);tree=render();assert.notEqual(tree.props.children,'PRIVATE_APP');
 if(changeAccount)token='token-b';resolvePost({userId:'a',version:service.TERMS_VERSION,acceptedAt:'2026-10-25T09:00:00Z'});await flush();tree=render();assert.equal(tree.props.children==='PRIVATE_APP',!changeAccount);
 console.log('PASS: gate stays closed until explicit durable receipt'+(changeAccount?', stale account response ignored':''));
}
async function gateFailure(failure, expected) {
 const state=[],refs=[],deps=[];let si=0,ri=0,ei=0,effects=[],paused=0,loads=0;
 const react={useState(initial){const i=si++;if(!(i in state))state[i]=initial;return [state[i],v=>state[i]=typeof v==='function'?v(state[i]):v];},useRef(initial){const i=ri++;return refs[i]||(refs[i]={current:initial});},useEffect(fn,d){const i=ei++;if(!deps[i]||d.some((x,n)=>x!==deps[i][n])){deps[i]=d;effects.push(fn);}}};
 const gate=load('../src/components/TermsGate.tsx',{'react':{default:react,...react},'react-native':new Proxy({StyleSheet:{create:x=>x}},{get:(o,k)=>o[k]||k}),'react-native-safe-area-context':{SafeAreaView:'SafeAreaView'},'expo-status-bar':{StatusBar:'StatusBar'},'@react-native-async-storage/async-storage':{default:{getItem:async()=>JSON.stringify({id:'a'})}},'lucide-react-native':{ShieldCheck:'ShieldCheck'},'../theme':{theme:{colors:new Proxy({},{get:()=>'#000000'})}},'../services/TokenStorage':{getAuthToken:async()=>'token-a'},'../services/SyncService':{logout:async()=>{},stopSyncInterval:()=>{paused++;}},'../services/BackgroundTasks':{stopBackgroundTracking:async()=>{}},'../services/HeartbeatService':{stopHeartbeatService:()=>{}},'../services/SocketClient':{disconnectSocket:()=>{}},'../services/TermsService':{hasTermsReceipt:service.hasTermsReceipt,loadTerms:async()=>{loads++;throw failure;},acceptTerms:async()=>{throw Error('unexpected');}}}).default;
 const render=()=>{si=ri=ei=0;effects=[];const tree=gate({children:'PRIVATE_APP'});for(const fn of effects)fn();return tree;};
 const nodes=t=>!t?[]:Array.isArray(t)?t.flatMap(nodes):typeof t!=='object'?[]:[t,...nodes(t.props?.children)];
 const texts=t=>nodes(t).flatMap(n=>typeof n.props?.children==='string'?[n.props.children]:[]);
 render();let tree=render();assert.ok(texts(tree).includes('Đang tải điều khoản…'),'loading state while the document loads');
 await new Promise(r=>setImmediate(r));tree=render();assert.notEqual(tree.props.children,'PRIVATE_APP');assert.ok(paused>0,'services paused until consent');
 assert.ok(texts(tree).includes(expected),expected);const retry=nodes(tree).find(n=>n.props?.children?.props?.children==='Thử tải lại điều khoản');assert.ok(retry);
 retry.props.onPress();tree=render();await new Promise(r=>setImmediate(r));assert.equal(loads,2,'retry reloads the document');
 console.log('PASS: gate failure keeps app locked with "'+expected+'" and retry');
}
(async()=>{await serviceTests();await gateScenario(false);await gateScenario(true);
 await gateFailure({isAxiosError:true},'Chưa tải được điều khoản. Hãy kết nối mạng và thử lại.');
 await gateFailure({isAxiosError:true,response:{status:403}},'Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.');
 await gateFailure(Error('NO_ACCOUNT'),'Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.');})().catch(e=>{console.error(e);process.exitCode=1;});

// B251 (order line 13): the network recorded with a GPS batch is the one the phone is using. A phone on Wi-Fi with two SIMs
// reports Wi-Fi, with no cellular generation or carrier; the IP address and Wi-Fi name that netinfo also gives are never kept.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
let state,fetches=0,throwFetch=false,timeoutNow=false;
const appState={currentState:'active'};
const netinfo={default:{fetch:()=>{fetches++;if(throwFetch)return Promise.reject(new Error('netinfo down'));return state===undefined?new Promise(()=>{}):Promise.resolve(state);}}};
const output={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/services/UploadNetwork.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
 {module:output,exports:output.exports,Promise,setTimeout:(fn,ms)=>setTimeout(fn,timeoutNow?0:ms),require:id=>{if(id==='@react-native-community/netinfo')return netinfo;if(id==='react-native')return {AppState:appState};throw Error(id);}});
const {readUploadNetwork,__resetUploadNetworkForTest:reset}=output.exports;
const plain=v=>v&&JSON.parse(JSON.stringify(v)); // the module runs in its own vm realm: compare plain copies
(async()=>{
 // Wi-Fi connected, SIM 1 on 3G and SIM 2 on 5G: Android's default network is Wi-Fi, so netinfo answers wifi with Wi-Fi details only.
 state={type:'wifi',isConnected:true,isInternetReachable:true,details:{isConnectionExpensive:false,ssid:'Demo-WiFi',bssid:'02:00:00:00:00:00',strength:80,ipAddress:'192.0.2.10',subnet:'255.255.255.0',frequency:5180,linkSpeed:433}};
 const wifi=await readUploadNetwork(1000);
 assert.deepEqual(plain(wifi),{type:'wifi',cellularGeneration:null,carrier:null,isInternetReachable:true,appState:'foreground'},'Wi-Fi + 2 SIM: the network in use is Wi-Fi');
 assert.ok(!JSON.stringify(wifi).includes('192.0.2.10')&&!JSON.stringify(wifi).includes('Demo-WiFi'),'no IP address or Wi-Fi name leaves the phone');
 // Cached for 5 s while the app state stays the same; a change of app state reads again.
 assert.equal(await readUploadNetwork(5999),wifi);assert.equal(fetches,1);
 appState.currentState='background';
 assert.equal((await readUploadNetwork(6000)).appState,'background');assert.equal(fetches,2);
 // Wi-Fi gone: the phone falls back to the SIM that carries data. Generation and carrier only when Android gives them.
 reset();state={type:'cellular',isConnected:true,isInternetReachable:true,details:{isConnectionExpensive:true,cellularGeneration:'5g',carrier:'Demo Mobile'}};
 assert.deepEqual(plain(await readUploadNetwork(20000)),{type:'cellular',cellularGeneration:'5g',carrier:'Demo Mobile',isInternetReachable:true,appState:'background'});
 reset();state={type:'cellular',isConnected:true,isInternetReachable:null,details:{isConnectionExpensive:true,cellularGeneration:null,carrier:''}};
 assert.deepEqual(plain(await readUploadNetwork(30000)),{type:'cellular',cellularGeneration:null,carrier:null,isInternetReachable:null,appState:'background'},'no READ_PHONE_STATE: null, not a guess');
 // Wi-Fi joined but no internet: recorded as Wi-Fi that cannot reach the internet.
 reset();state={type:'wifi',isConnected:true,isInternetReachable:false,details:{}};
 assert.equal((await readUploadNetwork(40000)).isInternetReachable,false);
 // A read that hangs or fails never holds the batch back: no network info, the batch goes without it.
 reset();state=undefined;timeoutNow=true;assert.equal(await readUploadNetwork(50000),undefined);timeoutNow=false;
 reset();throwFetch=true;assert.equal(await readUploadNetwork(60000),undefined);
 console.log('PASS: Wi-Fi + 2 SIM recorded as Wi-Fi without IP or Wi-Fi name, SIM data with generation and carrier only when given, 5 s cache per app state, hung or failed read gives nothing');
})().catch(e=>{console.error(e);process.exitCode=1;});

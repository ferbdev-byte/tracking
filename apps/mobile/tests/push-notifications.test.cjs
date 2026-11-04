const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const cache = new Map([['user', JSON.stringify({id:'a'})]]);
let token='token-a', permission='granted', promptCount=0, requests=[], afterPost=null;
const notifications={
  setNotificationHandler(){}, AndroidImportance:{HIGH:4}, AndroidNotificationVisibility:{PRIVATE:0},
  setNotificationChannelAsync:async()=>{}, getPermissionsAsync:async()=>({status:permission,canAskAgain:true}),
  requestPermissionsAsync:async()=>{promptCount++;return {status:'granted'};},
  getExpoPushTokenAsync:async()=>({data:'ExponentPushToken[test]'}),
  dismissAllNotificationsAsync:async()=>{},clearLastNotificationResponseAsync:async()=>{},
  getAllScheduledNotificationsAsync:async()=>[],cancelScheduledNotificationAsync:async()=>{}
};
const mocks={
  '@react-native-async-storage/async-storage':{default:{getItem:async k=>cache.get(k)||null,setItem:async(k,v)=>cache.set(k,v),removeItem:async k=>cache.delete(k)}},
  'expo-constants':{default:{easConfig:{projectId:'synthetic-project'}}},
  'expo-notifications':notifications,'react-native':{Platform:{OS:'android'}},'./TokenStorage':{getAuthToken:async()=>token}
};
const moduleState={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname,'../src/services/PushNotifications.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{
  module:moduleState,exports:moduleState.exports,process:{env:{}},AbortController,setTimeout,clearTimeout,
  require:id=>{if(id in mocks)return mocks[id];throw Error(id);},
  fetch:async(url,options)=>{requests.push(options);if(options.method==='POST'&&afterPost)afterPost();return {ok:true};}
});
const service=moduleState.exports;
(async()=>{
  permission='denied';assert.equal(await service.registerPushNotifications(true),false);assert.equal(promptCount,0);assert.equal(requests.length,0);
  permission='undetermined';assert.equal(await service.registerPushNotifications(false),false);assert.equal(promptCount,0);
  assert.equal(await service.registerPushNotifications(true),true);assert.equal(promptCount,1);assert.ok(cache.has('fieldpulse_push_registration'));
  await service.unregisterPushNotifications();assert.equal(requests.at(-1).method,'DELETE');assert.equal(cache.has('fieldpulse_push_registration'),false);
  cache.set('fieldpulse_push_registration',JSON.stringify({userId:'a',pushToken:'ExponentPushToken[test]'}));
  token=null;await service.unregisterPushNotifications({token:'token-a',userId:'a'});
  assert.equal(requests.at(-1).headers.Authorization,'Bearer token-a','logout can unregister old device after session is blocked');token='token-a';
  permission='granted';requests=[];afterPost=()=>{token='token-b';cache.set('user',JSON.stringify({id:'b'}));};
  assert.equal(await service.registerPushNotifications(true),false);assert.deepEqual(requests.map(r=>r.method),['POST','DELETE']);assert.equal(requests[1].headers.Authorization,'Bearer token-a');assert.equal(cache.has('fieldpulse_push_registration'),false);
  permission='granted';assert.equal(await service.readPushPermission(),'on');
  permission='denied';assert.equal(await service.readPushPermission(),'off');
  permission='undetermined';assert.equal(await service.readPushPermission(),'off','not yet asked is not "on"');
  const realGet=notifications.getPermissionsAsync;notifications.getPermissionsAsync=async()=>{throw Error('os');};
  assert.equal(await service.readPushPermission(),'unknown');notifications.getPermissionsAsync=realGet;
  const id='12345678-1234-1234-1234-123456789abc';
  assert.equal(service.notificationDestination({type:'PAYROLL',userId:'a',slipId:id},'b'),null);
  assert.equal(service.notificationDestination({type:'unknown',userId:'a'},'a'),null);
  assert.equal(service.notificationDestination({type:'SALARY_SLIP',userId:'a',slipId:id},'a').screen,'SalaryDetail');
  assert.equal(service.notificationDestination({type:'PAYROLL',userId:'a',slipId:'bad'},'a').screen,'PayrollList');
  console.log('PASS: permissions, registration, logout, account-switch cleanup and safe notification routes');
})().catch(e=>{console.error(e);process.exitCode=1;});

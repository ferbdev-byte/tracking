const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
let task, running=true, status='ACTIVE', starts=0, resets=0, syncs=0, policyStatus;
const inserted=[];
const appState={currentState:'active'};
const store={getItem:async key=>key==='attendance_shift_status'?status:key==='user'?JSON.stringify({id:'synthetic-user'}):null,setItem:async()=>{}};
const location={Accuracy:{High:4},hasStartedLocationUpdatesAsync:async()=>running,startLocationUpdatesAsync:async()=>{starts++;running=true;},stopLocationUpdatesAsync:async()=>{running=false;}};
const mocks={
 './ShiftPrivacy':{canCollectLocation:async()=>status!=='ON_BREAK',enforceLocalPrivacy:async()=>false},
 'expo-task-manager':{defineTask:(_,callback)=>{task=callback;}},'expo-location':location,
 'react-native-uuid':{default:{v4:()=> 'synthetic-event'}},
 '../utils/trackingPolicy':{getTrackingPolicy:(_,shift)=>{policyStatus=shift;return 'ALLOWED';}},
 'react-native':{Platform:{OS:'android'},Alert:{alert(){}},AppState:appState},
 'expo-constants':{default:{executionEnvironment:'standalone'},ExecutionEnvironment:{StoreClient:'expo-go'}},
 '@react-native-async-storage/async-storage':{default:store},
 './LocationQueue':{initDatabase:async()=>{},insertLocation:async(...args)=>inserted.push(args)},
 './SyncService':{syncAll:async()=>{},syncLocationsOnly:async id=>{assert.equal(id,'synthetic-user');syncs++;}},
 './LocationKalmanFilter':{LocationKalmanFilter:class{reset(){resets++;}shouldReset(){return false;}process(latitude,longitude){return {latitude,longitude};}}},
 './StorageMigration':{ensureMigrated:async()=>{}},
 './DiagnosticHelper':{appendDiagnosticLog:async()=>{},recordDiagnosticTaskRun:async()=>{}}
};
const output={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname,'../src/services/BackgroundTasks.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:output,exports:output.exports,console:{log(){},warn(){},error(){}},Date,require:id=>{if(id in mocks)return mocks[id];throw Error(id);}});
(async()=>{
 const start=output.exports.startBackgroundTracking;
 assert.equal(await start(),true);assert.equal(starts,1,'refresh existing native registration while app is visible');assert.equal(resets,0,'keep smoothing session');
 appState.currentState='background';await start();assert.equal(starts,1,'never restart Android foreground service from background');
 running=false;assert.equal(await start(),false);assert.equal(starts,1);
 appState.currentState='active';status='ON_BREAK';assert.equal(await start(),false);
 status='OVERTIME';assert.equal(await start(),true);assert.equal(policyStatus,'OVERTIME');assert.equal(starts,2);assert.equal(resets,1);
 const timestamp=Date.parse('2026-10-26T03:00:00Z');
 await task({data:{locations:[{timestamp,coords:{latitude:10,longitude:106,accuracy:10,speed:1,heading:0}}]}});
 assert.equal(inserted.length,1);assert.equal(inserted[0][1],'synthetic-user');assert.equal(inserted[0][7],new Date(timestamp).toISOString());assert.equal(syncs,1,'native callback uploads without relying on JS interval/socket');
 status='ON_BREAK';await task({data:{locations:[{timestamp,coords:{latitude:10,longitude:106,accuracy:10}}]}});assert.equal(inserted.length,1);assert.equal(syncs,1);
 console.log('PASS: native registration refresh, Android lifecycle, break privacy, overtime and background HTTP sync');
})().catch(e=>{console.error(e);process.exitCode=1;});

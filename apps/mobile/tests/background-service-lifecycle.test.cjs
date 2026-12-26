const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
let task, running=true, status='ACTIVE', starts=0, syncs=0, policyStatus, policy='ALLOWED', overtime=null, lastOptions, stops=0;
const inserted=[];
const now=Date.parse('2026-10-26T19:00:00+07:00');class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
const appState={currentState:'active'};
const store={getItem:async key=>key==='attendance_shift_status'?status:key==='user'?JSON.stringify({id:'synthetic-user'}):null,setItem:async()=>{}};
const location={Accuracy:{High:4},hasStartedLocationUpdatesAsync:async()=>running,startLocationUpdatesAsync:async(_,options)=>{starts++;running=true;lastOptions=options;},stopLocationUpdatesAsync:async()=>{stops++;running=false;}};
const mocks={
 './LiveViewer':{keepLiveFix:()=>true,liveViewerActive:()=>false,LIVE_UPLOAD_GAP_MS:2500},
 './ShiftPrivacy':{canCollectLocation:async()=>status!=='ON_BREAK',enforceLocalPrivacy:async()=>false,readOvertimeStart:async()=>overtime,
  // Khung tăng ca: chỉ khi ca đã đăng ký tăng ca và trước 22:00 (giá trị thật được kiểm ở shift-privacy.test.cjs).
  trackingWindowOpen:(at,start)=>start!=null&&at<Date.parse('2026-10-26T22:00:00+07:00'),trackingWindowEnd:(at,start)=>Date.parse(start!=null?'2026-10-26T22:00:00+07:00':'2026-10-26T17:30:00+07:00'),privacyDay:at=>Date.parse('2026-10-26T00:00:00+07:00'),SHIFT_TIMES:{overtimeEnd:79200000},SHIFT_HOURS:{gps:'07:30 - 11:30, 13:00 - 17:30',overtimeEnd:'22:00'}},
 'expo-task-manager':{defineTask:(_,callback)=>{task=callback;}},'expo-location':location,
 'react-native-uuid':{default:{v4:()=> 'synthetic-event'}},
 '../utils/trackingPolicy':{getTrackingPolicy:(_,shift)=>{policyStatus=shift;return policy;}},
 'react-native':{Platform:{OS:'android'},Alert:{alert(){}},AppState:appState},
 'expo-constants':{default:{executionEnvironment:'standalone'},ExecutionEnvironment:{StoreClient:'expo-go'}},
 '@react-native-async-storage/async-storage':{default:store},
 './LocationQueue':{initDatabase:async()=>{},insertLocation:async(...args)=>inserted.push(args)},
 './SyncService':{syncAll:async()=>{},syncLocationsOnly:async id=>{assert.equal(id,'synthetic-user');syncs++;}},
 './StorageMigration':{ensureMigrated:async()=>{}},
 './DiagnosticHelper':{appendDiagnosticLog:async()=>{},recordDiagnosticTaskRun:async()=>{}}
};
const output={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname,'../src/services/BackgroundTasks.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:output,exports:output.exports,console:{log(){},warn(){},error(){}},Date:Clock,require:id=>{if(id in mocks)return mocks[id];throw Error(id);}});
(async()=>{
 const start=output.exports.startBackgroundTracking;
 assert.equal(await start(),true);assert.equal(starts,1,'refresh existing native registration while app is visible');
 appState.currentState='background';await start();assert.equal(starts,1,'never restart Android foreground service from background');
 running=false;assert.equal(await start(),false);assert.equal(starts,1);
 appState.currentState='active';status='ON_BREAK';assert.equal(await start(),false);
 status='OVERTIME';assert.equal(await start(),true);assert.equal(policyStatus,'OVERTIME');assert.equal(starts,2);
 const timestamp=Date.parse('2026-10-26T03:00:00Z');
 await task({data:{locations:[{timestamp,coords:{latitude:10,longitude:106,accuracy:10,speed:1,heading:0}}]}});
 assert.equal(inserted.length,1);assert.equal(inserted[0][1],'synthetic-user');assert.equal(inserted[0][7],new Date(timestamp).toISOString());assert.equal(syncs,1,'native callback uploads without relying on JS interval/socket');
 status='ON_BREAK';await task({data:{locations:[{timestamp,coords:{latitude:10,longitude:106,accuracy:10}}]}});assert.equal(inserted.length,1);assert.equal(syncs,1);
 assert.equal(lastOptions.fieldPulseOvertimeDeadline,undefined,'regular shift never extends the native deadline');
 assert.equal(lastOptions.fieldPulseShiftDeadline,Date.parse('2026-10-26T17:30:00+07:00'),'B251: every start sends the assigned shift window end to native');
 // Tăng ca đã đăng ký (§5.3): sau 17:30 vẫn khởi động, gửi hạn chót native 22:00 và nhận điểm tới 22:00.
 status='OVERTIME';policy='AFTER_WORK';overtime=Date.parse('2026-10-26T17:05:00+07:00');
 assert.equal(await start(),true);assert.equal(lastOptions.fieldPulseOvertimeDeadline,Date.parse('2026-10-26T22:00:00+07:00'));assert.equal(lastOptions.fieldPulseShiftDeadline,Date.parse('2026-10-26T22:00:00+07:00'));
 const evening=Date.parse('2026-10-26T19:40:00+07:00');const stopsBefore=stops;
 await task({data:{locations:[{timestamp:evening,coords:{latitude:10,longitude:106,accuracy:10}}]}});assert.equal(inserted.length,2,'overtime point kept');assert.equal(stops,stopsBefore,'overtime GPS is not stopped at 17:30');
 await task({data:{locations:[{timestamp:Date.parse('2026-10-26T22:00:00+07:00'),coords:{latitude:10,longitude:106,accuracy:10}}]}});assert.equal(inserted.length,2,'22:00 point dropped');assert.equal(stops,stopsBefore+1,'GPS stops at the overtime cutoff');
 overtime=null;running=true;assert.equal(await start(),false,'after 17:30 without overtime registration GPS cannot start');
 console.log('PASS: native registration refresh, Android lifecycle, break privacy, overtime to 22:00 (native deadline + points) and background HTTP sync');
})().catch(e=>{console.error(e);process.exitCode=1;});

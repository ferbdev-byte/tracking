const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('assert/strict');
const source=fs.readFileSync(require('path').join(process.argv[2] || require('path').join(__dirname,'..'),'src/screens/TrackingScreen.tsx'),'utf8');
async function check(name,block,initial,extra={}){
 const values=new Map(Object.entries(initial)), publications=[];
 const storage={setItem:async(k,v)=>{await new Promise(r=>setImmediate(r));values.set(k,v);},removeItem:async()=>{}};
 const globals={Date,Promise,AsyncStorage:storage,ATTENDANCE_STATUS_KEY:'status',ATTENDANCE_START_TIME_KEY:'start',ATTENDANCE_BREAKS_KEY:'breaks',ATTENDANCE_OVERTIME_START_KEY:'ot',setShiftStatus:v=>{if(v==='ACTIVE')publications.push({status:values.get('status'),start:values.get('start'),breaks:values.get('breaks')});},LayoutAnimation:{configureNext(){},Presets:{easeInEaseOut:{}}},insertLocation:async()=>{},insertAttendanceEvent:async()=>{},uuid:{v4:()=> 'test'},user:{id:'test'},loc:null,eventId:'test',deviceTime:new Date().toISOString(),isSynced:1,setBreaks(){},setOvertimeStart(){},hapticFeedback:{success(){}},confirmAfternoonResume:async()=>{},...extra};
 await vm.runInNewContext(ts.transpileModule('(async()=>{'+block+'})()', {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,globals);
 assert.ok(publications.length,name+' should publish active state');
 for(const p of publications){assert.equal(p.status,'ACTIVE',name+': GPS must see durable active status');assert.ok(Number(p.start)>0,name+': GPS must see durable shift start');}
 console.log('PASS',name);
}
(async()=>{
 const begin=source.indexOf('const savedLat =');const end=source.indexOf('setElapsedTime("00:00:00")',begin);
 await check('new shift admission',source.slice(begin,end),{});
 const a=source.indexOf('const serverStatus =');const b=source.indexOf('} else if (serverShift === null)',a);
 await check('restore after cleared app data',source.slice(a,b).replace(/\s*}\s*$/,''),{}, {serverShift:{status:'ACTIVE',startTime:new Date().toISOString(),breaks:[]}});
 const c=source.indexOf('const nextStatus =',source.indexOf('const handleEndBreak'));const d=source.indexOf('hapticFeedback.success()',c);
 await check('resume admission',source.slice(c,d),{status:'ON_BREAK',start:String(Date.now()-3600000)},{res:{data:{data:{status:'ACTIVE',shift:{breaks:[]}}}}});
})().catch(e=>{console.error(e.message);process.exitCode=1;});

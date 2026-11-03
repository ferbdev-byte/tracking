const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), ts = require('typescript');
const lib = path.join(__dirname,'../src/lib');
function compile(file, mocks={}, globals={}) {
 const output={exports:{}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:output,exports:output.exports,Date,console,...globals,require:id=>{assert.ok(id in mocks,id);return mocks[id];}});return output.exports;
}
const policy=compile(path.join(lib,'shiftPrivacy.ts'));
const status=compile(path.join(lib,'trackingStatusUtils.ts'));
const {normalizeTrackingSignals:normalize}=compile(path.join(lib,'trackingPresence.ts'),{'./shiftPrivacy':policy,'./trackingStatusUtils':status});
const at=t=>Date.parse(`2026-10-27T${t}+07:00`), iso=t=>new Date(at(t)).toISOString();
for(const role of ['USER','MANAGER','ADMIN','SUPER_ADMIN','IT']) {
 const employee={id:'dummy',role,status:'WORKING',trackingStatus:'LIVE',allowTrackingWithoutShift:true,shift:{status:'ACTIVE',startTime:iso('08:00:00'),endTime:null},lastKnownLocation:{latitude:1,longitude:2,timestamp:iso('11:29:59')},checkinLocation:{latitude:1,longitude:2},checkoutLocation:{latitude:1,longitude:2},lastLocation:{latitude:1,longitude:2},lastSeen:iso('11:29:59')};
 const markers={dummy:{userId:'dummy',latitude:1,longitude:2,deviceTime:iso('11:29:59')}};
 const input=JSON.stringify({employee,markers});
 assert.ok(normalize([employee],markers,at('11:29:59')).markers.dummy);
 for(const t of ['07:29:59','11:30:00','12:59:59','17:30:00','23:59:59']) {
  const result=normalize([employee],markers,at(t));assert.equal(Object.keys(result.markers).length,0,`${role} ${t}`);
  for(const key of ['lastKnownLocation','lastLocation','checkinLocation','checkoutLocation','lastSeen'])assert.equal(result.employees[0][key],null,`${role}/${key}`);
 }
 assert.equal(Object.keys(normalize([employee],markers,at('13:00:00')).markers).length,0,'morning point never returns at13');
 const fresh={...employee,lastKnownLocation:{...employee.lastKnownLocation,timestamp:iso('13:01:00')}};
 const freshMarkers={dummy:{...markers.dummy,deviceTime:iso('13:01:00')}};
 assert.ok(normalize([fresh],freshMarkers,at('13:01:00')).markers.dummy);
 assert.equal(Object.keys(normalize([{...fresh,trackingStatus:'AFTERNOON_PENDING'}],freshMarkers,at('13:01:00')).markers).length,0);
 const yesterday={...employee,shift:{...employee.shift,startTime:'2026-10-26T01:00:00Z'},lastKnownLocation:{...employee.lastKnownLocation,timestamp:'2026-10-26T10:00:00Z'}};
 assert.equal(Object.keys(normalize([yesterday],{dummy:{...markers.dummy,deviceTime:'2026-10-26T10:00:00Z'}},at('07:35:00')).markers).length,0,'no yesterday marker at next morning');
 assert.equal(JSON.stringify({employee,markers}),input);
}
assert.equal(Object.keys(normalize([],{ghost:{deviceTime:iso('10:00:00')}},at('10:00:00')).markers).length,0);
let clock=at('11:29:59.999'), value, effect, timers=new Map(), id=0;
const listeners=new Map(), winListeners=new Map(), doc={hidden:false,addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
class Clock extends Date { static now(){return clock;} }
const hooks=compile(path.join(__dirname,'../src/hooks/useTrackingPrivacyClock.ts'),{'../lib/shiftPrivacy':policy,react:{useState:fn=>[fn(),v=>{value=v;}],useEffect:fn=>{effect=fn;}}},{Date:Clock,document:doc,window:{addEventListener:(n,f)=>winListeners.set(n,f),removeEventListener:n=>winListeners.delete(n)},setTimeout:(fn,delay)=>{timers.set(++id,{fn,delay});return id;},clearTimeout:key=>timers.delete(key)});
hooks.useTrackingPrivacyClock();const cleanup=effect();
let task=[...timers.values()][0];assert.equal(task.delay,1,'cutoff runs at boundary, not next15-second poll');
clock=at('11:30:00');task.fn();assert.equal(policy.isGpsDisplayWindow(value),false);
doc.hidden=true;listeners.get('visibilitychange')();assert.equal(timers.size,0);
clock=at('17:30:00');doc.hidden=false;listeners.get('visibilitychange')();assert.equal(value,clock);assert.equal(policy.isGpsDisplayWindow(value),false);
cleanup();assert.equal(timers.size,0);assert.equal(listeners.size,0);assert.equal(winListeners.size,0);
assert.equal(policy.isGpsDisplayWindow(NaN),false);
console.log('PASS: all-role hard cutoff, cached/pending/yesterday/ghost markers, exact boundary and visibility resume');

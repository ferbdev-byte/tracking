const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('assert/strict'),path=require('path');
const root=process.argv[2]||path.join(__dirname,'..');
function load(file,mocks,extra={}){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:id=>{if(!(id in mocks))throw Error(id);return mocks[id]},Date,console,...extra});return m.exports;}
const model=load('src/lib/routeTimeline.ts',{}),base=Date.parse('2026-10-27T08:00:00+07:00');
const p=t=>[10,106,base+t,null,null];
const route=model.normalizeRoute([p(60000),p(0),p(10000),p(10000),[NaN,106,base+1,null,null],[0,0,base+2,null,null]]);
assert.deepEqual(Array.from(route,x=>x[2]),[base,base+10000,base+60000]);
assert.equal(model.routeIndexAt(route,base+30000),1);assert.equal(model.advanceRouteTime(route,base,30000),base+30000,'playback time is independent of sample density');
const withGap=[p(0),p(10000),p(400000),p(410000)];assert.equal(model.splitRoute(withGap).length,2);assert.equal(model.advanceRouteTime(withGap,base+10000,1000),base+400000,'skip unknown interval without interpolation');
assert.equal(model.splitRoute([p(0),p(300000)]).length,2,'exact 5 minute boundary splits');
let slots=[],at=0,pending=[],clock=0,frames=new Map(),next=1,args=[route,'employee:day',undefined];
const changed=(a,b)=>!a||!b||a.length!==b.length||a.some((x,i)=>!Object.is(x,b[i]));
const react={useState:init=>{const i=at++;if(!slots[i])slots[i]={value:typeof init==='function'?init():init};return[slots[i].value,v=>{slots[i].value=typeof v==='function'?v(slots[i].value):v}]},useRef:value=>{const i=at++;if(!slots[i])slots[i]={current:value};return slots[i]},useMemo:(fn,deps)=>{const i=at++;if(!slots[i]||changed(slots[i].deps,deps))slots[i]={deps,value:fn()};return slots[i].value},useEffect:(fn,deps)=>{const i=at++;if(!slots[i]||changed(slots[i].deps,deps)){const old=slots[i];slots[i]={deps};pending.push(()=>{old?.cleanup?.();slots[i].cleanup=fn()});}}};
const hook=load('src/hooks/useRouteReplay.ts',{react,'../lib/routeTimeline':model},{performance:{now:()=>clock},document:{visibilityState:'visible'},requestAnimationFrame:fn=>{const id=next++;frames.set(id,fn);return id},cancelAnimationFrame:id=>frames.delete(id)});
function render(){at=0;const result=hook.useRouteReplay(...args);const jobs=pending;pending=[];jobs.forEach(fn=>fn());return result;}
let result=render();result=render();result.toggle();result=render();clock=200;const jobs=[...frames.values()];frames.clear();jobs.forEach(fn=>fn(clock));result=render();assert.equal(result.time,base+12000);assert.equal(result.currentIndex,1);
args=[[...route,p(90000)],'employee:day',undefined];result=render();assert.equal(result.time,base+12000,'append cannot reset position');assert.equal(result.isPlaying,true,'append cannot stop playback');
args=[args[0],'employee:day',{time:base+45000}];render();result=render();assert.equal(result.time,base+45000);assert.equal(result.isPlaying,false,'timeline seek pauses replay');
result.seek(base+60000);render();args=[args[0],'employee:day',{time:base+45000}];render();result=render();assert.equal(result.time,base+45000,'clicking the same journal event again still seeks');
args=[[p(500000),p(510000)],'other:day',undefined];render();result=render();assert.equal(result.time,base+500000);assert.equal(result.isPlaying,false,'changing employee/day resets replay');
args=[args[0],'older-day',undefined];render();render();args=[[],'older-day',undefined];render();args=[[p(-86400000),p(-86340000)],'older-day',undefined];result=render();assert.equal(result.time,base-86400000,'changing to an older day starts at its first point even if old data briefly remains');
args=[withGap,'gap-day',{time:base+200000}];render();result=render();assert.equal(result.isGap,true,'manual seek into a gap must not claim a current GPS position');args=[withGap,'gap-day',{time:base+400000}];render();result=render();assert.equal(result.isGap,false);
console.log('PASS: time-based replay, append preservation, seek, identity reset, valid points and gap segmentation');

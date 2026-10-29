const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'src/hooks/useIllustrationMotion.ts'),'utf8');
const mod={exports:{}}; let run,mediaCleanup,hookCleanup,intersection;const calls=[],listeners=new Map(),docListeners=new Map();let disconnected=false,killed=0;
const art={},node={querySelector:()=>art,addEventListener:(k,v)=>listeners.set(k,v),removeEventListener:k=>listeners.delete(k)};
const document={hidden:false,addEventListener:(k,v)=>docListeners.set(k,v),removeEventListener:k=>docListeners.delete(k)};
let reduced=false;const gsap={matchMedia:()=>({add:(_,fn)=>{if(!reduced)mediaCleanup=fn()},revert:()=>mediaCleanup?.()}),set:()=>{},fromTo:(...args)=>{calls.push(args);return{kill:()=>killed++}},to:(...args)=>{calls.push(args);return{kill:()=>killed++}}};
class Observer{constructor(fn){intersection=fn}observe(){}disconnect(){disconnected=true}}
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module:mod,exports:mod.exports,require:id=>id==='@/lib/motion'?{gsap,useGSAP:fn=>run=fn}:require(id),document,window:{matchMedia:()=>({matches:true})},IntersectionObserver:Observer});
for(const image of ['SpaceCrate','DeskChair','Hologram','ControlPanel']){
 calls.length=0;disconnected=false;mod.exports.useIllustrationMotion({current:node},image);hookCleanup=run(null,fn=>fn);assert.equal(calls.length,0,'offscreen content is static');intersection([{isIntersecting:true}]);assert.equal(calls.length,1);assert.equal(calls[0][2].duration,0.65);
 intersection([{isIntersecting:true}]);assert.equal(calls.length,1,'no replay on observer updates');listeners.get('pointerenter')();assert.equal(calls.length,2);listeners.get('pointerleave')();assert.equal(calls.length,3);
 document.hidden=true;docListeners.get('visibilitychange')();const count=calls.length;listeners.get('pointerenter')();assert.equal(calls.length,count);document.hidden=false;docListeners.get('visibilitychange')();assert.equal(calls.length,count,'returning to tab does not replay');
 hookCleanup();assert.ok(disconnected);assert.equal(listeners.size,0);assert.equal(docListeners.size,0);
}
assert.ok(killed>0);reduced=true;calls.length=0;mod.exports.useIllustrationMotion({current:node},'SpaceCrate');run(null,fn=>fn);assert.equal(calls.length,0);assert.equal(listeners.size,0);
assert.ok(!source.includes('repeat:'));assert.ok(!source.includes('requestAnimationFrame'));assert.ok(!source.includes('setInterval'));
const component=fs.readFileSync(path.join(root,'src/components/ui/EmptyState3D.tsx'),'utf8');assert.ok(component.includes('data-illustration-art'));assert.ok(component.includes('useIllustrationMotion(illustrationScope'));
console.log('PASS: four profiles, visibility gating, no replay, hover, hidden-tab stop, cleanup, reduced motion and no perpetual loop');

const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
let reduced=false,hidden=false;const tweens=[],cleanups=[],configs=[];
const windowMock={innerHeight:900,matchMedia:()=>({matches:reduced})};
const gsap={registerPlugin(){},set(){},utils:{toArray:v=>Array.isArray(v)?v:[]},fromTo(targets,from,to){tweens.push({targets,from,to});return{}},to(){return{}},matchMedia(){let cleanup;return{add(_q,fn){if(!reduced)cleanup=fn()},revert(){cleanup?.()}}}};
function load(file,mocks,extra={}){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:id=>mocks[id]||require(id),window:windowMock,...extra});return m.exports;}
const motion=load('lib/motion.ts',{gsap:{default:gsap},'@gsap/react':{useGSAP(){}}});
const many=Array.from({length:200},(_,i)=>({id:i}));
motion.animateStagger(many);motion.animateTableRows(many);
for(const tween of tweens){assert.equal(tween.targets.length,12,'large tables cannot schedule hundreds of tweens');assert.ok(tween.from.opacity>=0.5,'entrances remain visible and interactive');assert.ok(!('height'in tween.to)&&!('width'in tween.to));}
motion.animateModalEnter({});assert.ok(!('rotateX'in tweens.at(-1).from));assert.ok(tweens.at(-1).to.duration<=0.28);
const count=tweens.length;reduced=true;assert.equal(motion.animateStagger(many),null);assert.equal(tweens.length,count,'reduced motion creates no animation');reduced=false;
class Element {constructor(tag='DIV',scope=null){this.tagName=tag;this.scope=scope;this.dataset={};this.children=[];this.visible=true;this.blocked=false;}closest(selector){return selector==='[data-fp-motion-scope]'?this.scope:this.blocked?this:null}querySelector(){return this.hasMap?this:null}querySelectorAll(){return this.candidates||[]}contains(other){return this===other||this.children.includes(other)}getBoundingClientRect(){return{width:100,height:30,top:this.visible?50:1500,bottom:this.visible?80:1530}}}
const root=new Element();root.scope=root;
const title=new Element('H1',root),table=new Element('TBODY',root);table.children=many.map(()=>new Element('TR',root));
const map=new Element('DIV',root);map.hasMap=true;
const hiddenCard=new Element('DIV',root);hiddenCard.visible=false;
const nested=new Element('H1',new Element());
const skeleton=new Element('DIV',root);skeleton.blocked=true;
root.candidates=[map,hiddenCard,nested,skeleton,title,table];
const refs=[];let ri=0;
const hooks={useRef:v=>refs[ri++]||=( {current:v})};
const useGSAP=(fn,config)=>{configs.push(config);cleanups.push(fn({},f=>f));};
const surface=load('hooks/useSurfaceMotion.ts',{react:hooks,'@/lib/motion':{gsap,useGSAP}},{HTMLElement:Element,document:{get hidden(){return hidden}}});
const selected=surface.collectSurfaceTargets(root);assert.equal(selected.length,9);assert.equal(selected[0],title);assert.ok(!selected.includes(map)&&!selected.includes(hiddenCard)&&!selected.includes(nested)&&!selected.includes(skeleton));
const scope={current:root};ri=0;surface.useSurfaceMotion(scope,true,'reports');const entered=tweens.length;
ri=0;surface.useSurfaceMotion(scope,true,'reports');assert.equal(tweens.length,entered,'polling/re-renders must not replay existing rows');
assert.ok(configs.every(c=>c.revertOnUpdate===true&&c.scope===scope),'route/update cleanup remains enabled');
reduced=true;ri=0;surface.useSurfaceMotion(scope,true,'other');assert.equal(tweens.length,entered);
reduced=false;hidden=true;ri=0;surface.useSurfaceMotion(scope,true,'hidden');assert.equal(tweens.length,entered);hidden=false;
for(const cleanup of cleanups)cleanup?.();
const source=fs.readFileSync(path.join(__dirname,'../src/hooks/useSurfaceMotion.ts'),'utf8');assert.ok(!source.includes('MutationObserver')&&!source.includes('setInterval')&&!source.includes('requestAnimationFrame'),'no permanent DOM watcher or animation loop');
const appShell=fs.readFileSync(path.join(__dirname,'../src/components/AppShell.tsx'),'utf8');assert.ok(!appShell.includes('md:pb-0 animate-fp-warp'),'CSS and GSAP route effects cannot overlap');
console.log('PASS: GSAP budget, visible content, map/nested/skeleton exclusion, no replay, reduced motion, hidden-tab skip and cleanup');

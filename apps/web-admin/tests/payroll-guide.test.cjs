const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const root = path.resolve(__dirname, '..');
const content = JSON.parse(fs.readFileSync(path.join(root, 'src/components/payroll/payrollGuideContent.json'), 'utf8'));
const states = [], refs = [], effects = [];
let si=0,ri=0,ei=0,pending=[],shows=0;
const dialog={open:false,showModal(){this.open=true;shows++},close(){this.open=false}};
const listeners={};
class Element { constructor(href){this.href=href;this.target='';} closest(){return this;} hasAttribute(){return false;} }
const react={useState(value){const i=si++;if(!(i in states))states[i]=value;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v}]},useRef(){const i=ri++;refs[i]||={current:i===0?dialog:{scrollTo(){},focus(){}}};return refs[i]},useEffect(fn,deps){const i=ei++;if(!effects[i]||deps.some((v,j)=>v!==effects[i].deps[j]))pending.push(()=>{effects[i]?.cleanup?.();effects[i]={deps,cleanup:fn()}})}};
const source=fs.readFileSync(path.join(root,'src/components/payroll/PayrollGuide.tsx'),'utf8');
const m={exports:{}};
const mocks={react,'@/lib/motion':{useGSAP:()=>{},animateModalEnter:()=>null},'@/lib/auth':{getUserInfo:()=>({role:'SUPER_ADMIN'})},'./payrollGuideContent.json':{default:content},'./PayrollGuide.module.css':{default:{}},'@/icons':new Proxy({},{get:(_t,name)=>String(name)}),};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module:m,exports:m.exports,require:id=>id in mocks?mocks[id]:require(id),Element,URL,location:{origin:'https://example.test'},document:{addEventListener:(n,f)=>listeners[n]=f,removeEventListener:n=>delete listeners[n]}});
const {GuideViewer,getPayrollGuides}=m.exports;
assert.deepEqual(Array.from(getPayrollGuides('ADMIN'),g=>g.id),['month','review']);
assert.equal(getPayrollGuides('ACCOUNTANT').find(g=>g.id==='payroll').steps.some(s=>s.title.includes('Tạo kỳ')),false);
assert.equal(getPayrollGuides('SUPER_ADMIN').length,4);
const props={initialGuide:getPayrollGuides('SUPER_ADMIN')[0],guides:getPayrollGuides('SUPER_ADMIN')};
function render(){si=ri=ei=0;pending=[];const tree=GuideViewer(props);pending.forEach(f=>f());return tree;}
function find(node,p){if(!node||typeof node!=='object')return null;if(p(node))return node;for(const c of [node.props?.children].flat(Infinity)){const match=find(c,p);if(match)return match;}return null;}
let tree=render();assert.equal(shows,0,'entry must not auto-open');assert.equal(dialog.open,false);
assert.equal(listeners.click,undefined,'navigation cannot open the guide');
find(tree,n=>n.props?.['aria-haspopup']==='dialog').props.onClick();tree=render();assert.equal(dialog.open,true,'explicit guide button opens');
find(tree,n=>n.type==='button'&&n.props?.children==='Đóng, không tự hiện lại').props.onClick();tree=render();assert.equal(dialog.open,false);
render();assert.equal(dialog.open,false,'ordinary rerenders cannot reopen');
find(tree,n=>n.props?.['aria-haspopup']==='dialog').props.onClick();tree=render();assert.equal(dialog.open,true,'manual reopen remains available');
find(tree,n=>n.type==='select').props.onChange({target:{value:'review'}});tree=render();assert.ok(find(tree,n=>n.type==='h2').props.children.includes('Cần kiểm tra'));
find(tree,n=>n.type==='button'&&n.props?.className===undefined&&Array.isArray(n.props?.children)&&n.props.children[0]==='Tiếp')?.props.onClick();
for(const guide of content)for(const step of guide.steps){assert.ok(step.actions.length>=3);const bytes=fs.readFileSync(path.join(root,'public',step.image));assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.equal(bytes.readUInt32BE(16),step.width);assert.equal(bytes.readUInt32BE(20),step.height);}
assert.equal(content.length,4);assert.equal(content.reduce((n,g)=>n+g.steps.length,0),14);
const download=fs.readFileSync(path.join(root,'public/payroll-guide/huong-dan-bang-cong.html'),'utf8');assert.equal((download.match(/data:image\/png;base64/g)||[]).length,14);
for(const file of ['src/components/Header.tsx','src/components/AppShell.tsx','src/app/help/page.tsx'])assert.ok(!fs.readFileSync(path.join(root,file),'utf8').includes('GuideEntry'),'global guides removed');
console.log('PASS: manual-only guide, footer close/reopen, no navigation listener, role-filtered instructions, 14 illustrated steps, offline HTML and no global guide integration');

const payroll = content.find(g=>g.id==='payroll'), detail = content.find(g=>g.id==='payroll-detail');
assert.equal(payroll.steps.length,3);assert.equal(detail.steps.length,7);
assert.ok(content.every(g=>g.steps.every(s=>s.image.startsWith('/guides/payroll/'))),'every step uses the Calm screenshots');
assert.ok(payroll.steps.some(s=>s.actions.some(a=>a.includes('Áp dụng vào bảng công'))));
assert.ok(detail.steps.some(s=>s.actions.some(a=>a.includes('Xem & Sửa khoản'))));
assert.ok(detail.steps.some(s=>s.title==='Phát hành phiếu lương'&&s.check.includes('không chuyển tiền')));
assert.ok(source.indexOf('<figure') < source.indexOf('<ol className={styles.instructions}>'),'image comes before instructions');
for (const removed of ['Lương từ Excel','Chấm công từ app','Tiếp: Xem trước & gửi','Xác nhận gửi đúng người đã chọn']) assert.ok(!JSON.stringify(content).includes(removed),`removed workflow label cannot return: ${removed}`);
console.log('PASS: Calm work-pay flow (check timesheets, import Excel, salary items, two separate publications) and image-first instructions');

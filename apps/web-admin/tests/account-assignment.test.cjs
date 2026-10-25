const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'src/components/AccountAssignmentEditor.tsx'),'utf8');
function mount(team='t1'){
 const values=['d1',team,false,''];let index=0;const calls=[],errors=[],state={exports:{}};let saved=0;
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module:state,exports:state.exports,process:{env:{NEXT_PUBLIC_API_URL:'http://127.0.0.1:4999'}},AbortSignal,require:id=>id==='react'?{useRef:()=>({current:{close(){},showModal(){}}}),useState:()=>{const i=index++;return[values[i],v=>{if(i===3)errors.push(v)}]}}:id==='@/lib/auth'?{getToken:()=> 'dummy-token',authFetch:async(url,options)=>{calls.push({url,...options});return{ok:true}}}:require(id)});
 const element=state.exports.default({account:{id:'demo-user',username:'demo'},departments:[{id:'d1',name:'Demo'}],teams:[{id:'t1',departmentId:'d1',name:'Demo team'},{id:'t2',departmentId:'d2',name:'Wrong department'}],onSaved:()=>saved++});
 const buttons=[];function visit(node){if(!node||typeof node!=='object')return;if(node.type==='button')buttons.push(node);const children=node.props?.children;for(const child of Array.isArray(children)?children:[children])visit(child)}visit(element);
 return {save:()=>buttons.find(b=>b.props.children==='Lưu phòng/đội').props.onClick(),calls,errors,get saved(){return saved}};
}
(async()=>{let view=mount('t2');view.save();await new Promise(setImmediate);assert.equal(view.calls.length,0);assert.ok(view.errors.some(e=>e.includes('Đội phải thuộc phòng')));
 view=mount();view.save();await new Promise(setImmediate);assert.equal(view.calls.length,1);assert.ok(view.calls[0].url.endsWith('/admin/accounts/demo-user/profile'));const body=JSON.parse(view.calls[0].body);assert.equal(body.departmentId,'d1');assert.equal(body.teamId,'t1');assert.equal(body.department,null);assert.ok(!('role' in body));assert.equal(view.saved,1);
 const page=fs.readFileSync(path.join(root,'src/app/accounts/page.tsx'),'utf8');assert.ok(page.includes("userInfo?.role === 'SUPER_ADMIN' && <AccountAssignmentEditor"));
 console.log('PASS: assignment modal validates hierarchy, uses scoped profile API, clears stale department label and never changes roles');
})().catch(e=>{console.error(e);process.exitCode=1});

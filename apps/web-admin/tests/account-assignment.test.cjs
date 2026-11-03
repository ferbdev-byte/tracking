const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
// Logic "Đổi phòng/đội" tách ra src/components/calm/org/accountAssignmentLogic.ts (editor Calm ở src/components/AccountAssignmentEditor.tsx gọi lại).
const source=fs.readFileSync(path.join(root,'src/components/calm/org/accountAssignmentLogic.ts'),'utf8');
function load(){
 const calls=[],state={exports:{}};
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module:state,exports:state.exports,process:{env:{NEXT_PUBLIC_API_URL:'http://127.0.0.1:4999'}},AbortSignal,require:id=>id==='@/lib/auth'?{getToken:()=> 'dummy-token',authFetch:async(url,options)=>{calls.push({url,...options});return{ok:true}}}:require(id)});
 return {api:state.exports,calls};
}
(async()=>{const teams=[{id:'t1',departmentId:'d1',name:'Demo team'},{id:'t2',departmentId:'d2',name:'Wrong department'}];
 const {api,calls}=load();
 assert.ok(api.validateAssignmentTeam('t2','d1',teams).includes('Đội phải thuộc phòng'));assert.equal(calls.length,0);
 assert.equal(api.validateAssignmentTeam('t1','d1',teams),null);
 assert.equal(await api.saveAccountAssignment('demo-user','d1','t1'),'saved');assert.equal(calls.length,1);assert.ok(calls[0].url.endsWith('/admin/accounts/demo-user/profile'));assert.equal(calls[0].method,'PUT');const body=JSON.parse(calls[0].body);assert.equal(body.departmentId,'d1');assert.equal(body.teamId,'t1');assert.equal(body.department,null);assert.ok(!('role' in body));
 const editor=fs.readFileSync(path.join(root,'src/components/AccountAssignmentEditor.tsx'),'utf8');
 assert.ok(editor.indexOf('validateAssignmentTeam(teamId, departmentId, teams)')<editor.indexOf('saveAccountAssignment(account.id, departmentId, teamId)'),'validate hierarchy before any request');
 assert.ok(editor.includes("if (result === 'stale') return;")&&editor.includes('setOpen(false); onSaved();'),'onSaved only after a saved result');
 const table=fs.readFileSync(path.join(root,'src/components/calm/org/AccountsPageView.tsx'),'utf8');assert.ok(table.includes("viewerRole === 'SUPER_ADMIN' && <AccountAssignmentEditor"));
 console.log('PASS: assignment drawer validates hierarchy, uses scoped profile API, clears stale department label and never changes roles');
})().catch(e=>{console.error(e);process.exitCode=1});

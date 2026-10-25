const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const states=[],refs=[],deps=[];let si=0,ri=0,ei=0,effects=[],saved=0,closed=0,requests=[];
const row={slipId:'a',name:'Synthetic employee',employeeCode:'SYN01',actualWorkDays:28,overtimeHours:15,sourceStandardWorkDays:28,error:null,adjustments:{slipId:'a',overtime:0,attendanceBonus:0,support:0,deduction:0},totalIncome:5000000,totalOther:0,totalDeduction:0,netSalary:5000000,items:[],warnings:[]};
const data={revision:'a'.repeat(64),standardWorkDays:28,periodName:'Synthetic period',month:10,year:2026,rows:[row],ready:true};
const react={useState(initial){const i=si++;if(!(i in states))states[i]=initial;return [states[i],v=>states[i]=typeof v==='function'?v(states[i]):v];},useEffect(fn,d){const i=ei++;if(!deps[i]||d.some((v,n)=>v!==deps[i][n])){deps[i]=d;effects.push(fn);}}};
const api=async(id,body)=>{requests.push(body);if(body.mode==='save')return {savedCount:1};return structuredClone({...data,revision:body.adjustments.length?'b'.repeat(64):data.revision,rows:[{...row,adjustments:body.adjustments[0]||row.adjustments}]});};
const moduleValue={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/components/payroll/PayrollPreparation.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module:moduleValue,exports:moduleValue.exports,AbortController,console,require(id){if(id==='react')return react;if(id==='react/jsx-runtime')return require(id);if(id==='@/lib/payrollRunApi')return {requestSalaryRun:api};if(id==='@/lib/payrollApi')return {formatVND:String};if(id==='./PayrollReceipt')return {default:()=>null};throw Error(id);}});
const render=()=>{si=ri=ei=0;effects=[];const tree=moduleValue.exports.default({periodId:'period',onClose:()=>closed++,onSaved:()=>saved++});for(const fn of effects)fn();return tree;};
const nodes=t=>!t?[]:Array.isArray(t)?t.flatMap(nodes):typeof t!=='object'?[]:[t,...nodes(t.props?.children)];const text=t=>t==null?'':Array.isArray(t)?t.map(text).join(''):typeof t==='object'?text(t.props.children):String(t);
const button=(tree,label)=>nodes(tree).find(n=>n.type==='button'&&text(n).includes(label));const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 render();await flush();let tree=render();assert.equal(requests[0].mode,'preview');assert.equal(button(tree,'Lưu 1').props.disabled,true);
 const input=nodes(tree).find(n=>n.props?.['aria-label']==='Tiền tăng ca Synthetic employee');input.props.onChange({target:{value:'150.000'}});tree=render();assert.equal(button(tree,'Lưu 1').props.disabled,true);
 const refresh=button(tree,'Cập nhật xem trước');await refresh.props.onClick();await flush();tree=render();assert.equal(requests.at(-1).adjustments[0].overtime,150000);assert.equal(button(tree,'Lưu 1').props.disabled,true);
 const confirm=nodes(tree).find(n=>n.type==='input'&&n.props.type==='checkbox');confirm.props.onChange({target:{checked:true}});tree=render();assert.equal(button(tree,'Lưu 1').props.disabled,false);
 button(tree,'Lưu 1').props.onClick();await flush();assert.equal(requests.at(-1).mode,'save');assert.equal(requests.at(-1).confirm,true);assert.equal(requests.at(-1).revision,'b'.repeat(64));assert.equal(saved,1);assert.equal(closed,1);
 console.log('PASS: preview-only on open, dirty amounts require server recalculation, unchecked approval blocks save, exact reviewed revision sent on explicit save');
})().catch(e=>{console.error(e);process.exitCode=1;});

const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const root = path.resolve(__dirname, '..');
const guides = JSON.parse(fs.readFileSync(path.join(root, 'src/components/reports/reportGuideContent.json'), 'utf8'));
const wrapper = fs.readFileSync(path.join(root, 'src/components/reports/ReportGuide.tsx'), 'utf8');
const moduleValue = { exports: {} };
const mocks = {'../payroll/PayrollGuide':{GuideViewer:()=>null},'./reportGuideContent.json':{default:guides}};
vm.runInNewContext(ts.transpileModule(wrapper,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module:moduleValue,exports:moduleValue.exports,require:id=>id in mocks?mocks[id]:require(id)});
for (const section of ['summary','daily']) {
 const element = moduleValue.exports.default({section});
 assert.equal(element.props.initialGuide.id,section);
 assert.equal(element.props.catalogLabel,'Các phần Báo cáo');
 assert.equal(element.props.downloadHref,'/reports-guide/huong-dan-bao-cao.html');
 assert.equal(element.props.closeLabel,'Đóng hướng dẫn báo cáo');
 assert.equal(element.key,section,'switching tabs resets and closes the manual viewer');
}
assert.equal(guides.length,2);
assert.equal(guides.flatMap(g=>g.steps).length,10);
for(const step of guides.flatMap(g=>g.steps)) {
 assert.ok(step.actions.length>=3);
 const bytes=fs.readFileSync(path.join(root,'public',step.image));
 assert.equal(bytes.subarray(1,4).toString(),'PNG');
 assert.equal(bytes.readUInt32BE(16),step.width);assert.equal(bytes.readUInt32BE(20),step.height);
}
const text=JSON.stringify(guides);
assert.ok(text.includes('không chỉ dòng đang thấy'),'export scope must be clear');
assert.ok(text.includes('chưa phải kết luận'),'warnings are not conclusions');
assert.ok(text.includes('không tự chốt công'),'reports cannot be described as payroll approval');
const offline=fs.readFileSync(path.join(root,'public/reports-guide/huong-dan-bao-cao.html'),'utf8');
assert.equal((offline.match(/data:image\/png;base64/g)||[]).length,10);
const page=fs.readFileSync(path.join(root,'src/app/reports/page.tsx'),'utf8');
assert.ok(page.includes('<ReportGuide section={activeTab} />'));
assert.ok(page.includes('const data = readReportSummary(json)'),'fetch must use the fixed response reader');
console.log('PASS: two contextual report guides, ten valid screenshots, standalone images, export scope and payroll distinction');

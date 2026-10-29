const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const root = path.resolve(__dirname, '..');
const guides = JSON.parse(fs.readFileSync(path.join(root, 'src/components/organization/organizationGuideContent.json'), 'utf8'));
const wrapper = fs.readFileSync(path.join(root, 'src/components/organization/OrganizationGuide.tsx'), 'utf8');
const moduleValue = { exports: {} };
const mocks = {'../payroll/PayrollGuide':{GuideViewer:()=>null},'./organizationGuideContent.json':{default:guides}};
vm.runInNewContext(ts.transpileModule(wrapper,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module:moduleValue,exports:moduleValue.exports,require:id=>id in mocks?mocks[id]:require(id)});
for (const section of ['structure','managers']) {
 const element = moduleValue.exports.default({section});
 assert.equal(element.props.initialGuide.id,section);
 assert.equal(element.props.catalogLabel,'Các phần Tổ chức');
 assert.equal(element.props.downloadHref,'/organization-guide/huong-dan-to-chuc.html');
 assert.equal(element.props.closeLabel,'Đóng hướng dẫn tổ chức');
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
assert.ok(text.includes('SUPER_ADMIN'));
assert.ok(text.includes('không tự đổi role'));
assert.ok(text.includes('chưa có nút chuyển phòng/đội'));
const offline=fs.readFileSync(path.join(root,'public/organization-guide/huong-dan-to-chuc.html'),'utf8');
assert.equal((offline.match(/data:image\/png;base64/g)||[]).length,10);
const page=fs.readFileSync(path.join(root,'src/app/organization/page.tsx'),'utf8');
assert.ok(page.includes('<OrganizationGuide section={activeTab} />'));
console.log('PASS: two contextual organization guides, ten valid screenshots, standalone images, management scope and role distinction');

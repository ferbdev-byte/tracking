// B244: React's rule of hooks for every component in src. A hook called after an early `return` runs on some renders
// only; React then throws "Rendered fewer hooks than expected" and the whole app goes blank (25/12/2026: TrackingScreen
// crashed on "Check-in ảnh" because the openCheckin useEffect sat below `if (isCheckingIn) return <camera>`).
// Usage: node tests/hooks-order.test.cjs [app root, default ..]
const fs = require('fs'), path = require('path'), ts = require('typescript'), assert = require('assert/strict');
const root = process.argv[2] || path.join(__dirname, '..');
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.tsx?$/.test(e.name)) files.push(p);
  }
})(path.join(root, 'src'));

const isFn = n => ts.isFunctionLike(n) || ts.isClassLike(n);
// Hook calls and returns that run in this function body itself (not inside a nested callback).
function find(node, test, out = []) {
  if (test(node)) out.push(node);
  ts.forEachChild(node, child => { if (!isFn(child)) find(child, test, out); });
  return out;
}
const isHookCall = n => ts.isCallExpression(n) && /^use[A-Z0-9]/.test(ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : n.expression.getText());

function check(file, body, name, problems) {
  let returnedAt = null;
  for (const statement of body.statements) {
    if (returnedAt) for (const call of find(statement, isHookCall)) {
      const line = statement.getSourceFile().getLineAndCharacterOfPosition(call.getStart()).line + 1;
      problems.push(`${path.relative(root, file)}:${line} ${name}: ${call.expression.getText()}() after the return on line ${returnedAt}`);
    }
    const ret = find(statement, ts.isReturnStatement)[0];
    if (ret && !returnedAt) returnedAt = statement.getSourceFile().getLineAndCharacterOfPosition(ret.getStart()).line + 1;
  }
}

const problems = [];
let components = 0;
for (const file of files) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  (function visit(node) {
    let name = null, fn = null;
    if (ts.isFunctionDeclaration(node) && node.body) { name = node.name ? node.name.text : 'default'; fn = node; }
    else if (ts.isVariableDeclaration(node) && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)) && ts.isBlock(node.initializer.body)) { name = node.name.getText(); fn = node.initializer; }
    if (fn && /^(use[A-Z0-9]|[A-Z])/.test(name)) { components++; check(file, fn.body, name, problems); }
    ts.forEachChild(node, visit);
  })(source);
}

assert.ok(components > 50, `expected to scan the app's components, found ${components}`);
// Self-check of the rule itself: the 25/12 shape must be caught, a hook inside a callback after a return must not.
const probe = ts.createSourceFile('probe.tsx', 'function A(){ const [a]=useState(0); if (a) { return null; } useEffect(()=>{}); return null; }\nfunction B(){ useEffect(()=>{}); if (x) return null; const f=()=>{ useThing(); }; return null; }', ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const probeProblems = [];
for (const s of probe.statements) check('probe.tsx', s.body, s.name.text, probeProblems);
assert.equal(probeProblems.length, 1, 'probe: exactly the hook after the early return in A');
assert.match(probeProblems[0], / A: useEffect\(\) after the return/);

assert.deepEqual(problems, [], 'hooks called after an early return:\n' + problems.join('\n'));
console.log(`PASS hooks-order: ${components} components/hooks in ${files.length} files, no hook after an early return`);

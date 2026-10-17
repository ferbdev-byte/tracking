const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ts = require('typescript');

const files = [
  'apps/mobile/src/components/AnimatedButton.tsx',
  'apps/mobile/src/components/FieldButton.tsx',
  'apps/mobile/src/components/FieldCard.tsx',
  'apps/mobile/src/components/FieldEmptyState.tsx',
  'apps/mobile/src/components/FieldHeader.tsx',
  'apps/mobile/src/components/FieldStatusBadge.tsx',
  'apps/mobile/src/navigation/AppNavigator.tsx',
  'apps/mobile/src/screens/CheckinHistoryScreen.tsx',
  'apps/mobile/src/screens/EditProfileModal.tsx',
  'apps/mobile/src/screens/HomeScreen.tsx',
  'apps/mobile/src/screens/LeaveScreen.tsx',
  'apps/mobile/src/screens/LoginScreen.tsx',
  'apps/mobile/src/screens/ManagerDashboardScreen.tsx',
  'apps/mobile/src/screens/ProfileScreen.tsx',
  'apps/mobile/src/screens/ReportScreen.tsx',
  'apps/mobile/src/screens/StaffScreen.tsx',
  'apps/mobile/src/screens/SupportModal.tsx',
  'apps/mobile/src/screens/TaskDetailScreen.tsx',
  'apps/mobile/src/screens/TasksScreen.tsx',
  'apps/mobile/src/screens/TrackingScreen.tsx',
  'apps/mobile/src/theme.ts'
];

function extractFeatures(sourceText, filename) {
  const sourceFile = ts.createSourceFile(
    filename,
    sourceText,
    ts.ScriptTarget.Latest,
    true
  );

  const features = {
    imports: new Map(), // module -> Set of symbols
    functions: new Set(),
    hooks: [],
    apiUrls: new Set(),
    asyncStorageKeys: new Set(),
    navigationCalls: new Set(),
    handlers: [] // { event, handlerText }
  };

  function getCleanText(node) {
    return node.getText(sourceFile).replace(/\s+/g, ' ').trim();
  }

  function visit(node) {
    // 1. Imports
    if (ts.isImportDeclaration(node)) {
      const moduleName = node.moduleSpecifier.text;
      if (!features.imports.has(moduleName)) {
        features.imports.set(moduleName, new Set());
      }
      if (node.importClause) {
        if (node.importClause.name) {
          features.imports.get(moduleName).add(`default:${node.importClause.name.text}`);
        }
        if (node.importClause.namedBindings) {
          if (ts.isNamedImports(node.importClause.namedBindings)) {
            for (const elem of node.importClause.namedBindings.elements) {
              features.imports.get(moduleName).add(elem.name.text);
            }
          } else if (ts.isNamespaceImport(node.importClause.namedBindings)) {
            features.imports.get(moduleName).add(`*:${node.importClause.namedBindings.name.text}`);
          }
        }
      }
    }

    // 2. Functions & hooks
    if (ts.isFunctionDeclaration(node) && node.name) {
      features.functions.add(node.name.text);
    } else if (ts.isVariableDeclaration(node) && node.name && ts.isIdentifier(node.name)) {
      if (node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
        features.functions.add(node.name.text);
      }
    }

    // 3. useEffect / useCallback dependencies
    if (ts.isCallExpression(node)) {
      const callText = node.expression.getText(sourceFile);
      if (callText === 'useEffect' || callText === 'useCallback' || callText === 'useMemo') {
        const deps = node.arguments[1] ? getCleanText(node.arguments[1]) : '[]';
        features.hooks.push(`${callText}(${deps})`);
      }

      // 4. API URLs in axios or fetch
      const expr = node.expression.getText(sourceFile);
      if (expr.includes('axios') || expr === 'fetch') {
        if (node.arguments[0]) {
          const argText = getCleanText(node.arguments[0]);
          features.apiUrls.add(argText);
        }
      }

      // 5. AsyncStorage / SecureStore keys
      if (expr.includes('AsyncStorage') || expr.includes('SecureStore')) {
        if (node.arguments[0]) {
          const argText = getCleanText(node.arguments[0]);
          features.asyncStorageKeys.add(`${expr.split('.').pop()}(${argText})`);
        }
      }

      // 6. Navigation
      if (expr.includes('navigation.') || expr === 'navigate' || expr === 'replace' || expr === 'reset') {
        const fullCall = getCleanText(node);
        features.navigationCalls.add(fullCall);
      }
    }

    // 7. JSX Event Handlers
    if (ts.isJsxAttribute(node)) {
      const attrName = node.name.text;
      if (['onPress', 'onBack', 'onChangeText', 'onRefresh', 'onLongPress', 'onSubmit'].includes(attrName)) {
        const valText = node.initializer ? getCleanText(node.initializer) : 'true';
        features.handlers.push(`${attrName}=${valText}`);
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return features;
}

function compareSets(setA, setB) {
  const onlyA = [...setA].filter(x => !setB.has(x));
  const onlyB = [...setB].filter(x => !setA.has(x));
  return { onlyA, onlyB };
}

function runComparison() {
  console.log('='.repeat(80));
  console.log('BÁO CÁO SO SÁNH LOGIC TỰ ĐỘNG (AST DIFF: origin/main vs HEAD)');
  console.log('='.repeat(80));

  let totalDiffCount = 0;

  for (const relPath of files) {
    console.log(`\n📄 [FILE]: ${relPath}`);
    let mainContent = '';
    let isNewFile = false;

    try {
      mainContent = execSync(`git show origin/main:${relPath}`, { stdio: ['pipe', 'pipe', 'ignore'], encoding: 'utf8' });
    } catch (e) {
      isNewFile = true;
    }

    if (isNewFile) {
      console.log('  -> File MỚI (Component giao diện tái sử dụng). Không có trong origin/main.');
      continue;
    }

    const absPath = path.resolve(relPath);
    const headContent = fs.readFileSync(absPath, 'utf8');

    const mainFeat = extractFeatures(mainContent, relPath);
    const headFeat = extractFeatures(headContent, relPath);

    let fileHasDiff = false;

    // A. Functions & custom hooks
    const funcDiff = compareSets(mainFeat.functions, headFeat.functions);
    if (funcDiff.onlyA.length > 0 || funcDiff.onlyB.length > 0) {
      fileHasDiff = true;
      console.log('  ⚠️ Functions Diff:');
      if (funcDiff.onlyA.length) console.log('    - Mất hàm:', funcDiff.onlyA);
      if (funcDiff.onlyB.length) console.log('    + Thêm hàm:', funcDiff.onlyB);
    } else {
      console.log(`  ✓ Functions: Bảo toàn 100% (${mainFeat.functions.size} hàm)`);
    }

    // B. Hooks & Dependencies
    const hookA = JSON.stringify(mainFeat.hooks);
    const hookB = JSON.stringify(headFeat.hooks);
    if (hookA !== hookB) {
      fileHasDiff = true;
      console.log('  ⚠️ Hook Dependencies Diff:');
      console.log('    main:', mainFeat.hooks);
      console.log('    HEAD:', headFeat.hooks);
    } else {
      console.log(`  ✓ Hook dependencies: Bảo toàn 100% (${mainFeat.hooks.length} hooks)`);
    }

    // C. API URLs
    const apiDiff = compareSets(mainFeat.apiUrls, headFeat.apiUrls);
    if (apiDiff.onlyA.length > 0 || apiDiff.onlyB.length > 0) {
      fileHasDiff = true;
      console.log('  ⚠️ API URLs Diff:');
      if (apiDiff.onlyA.length) console.log('    - Mất URL:', apiDiff.onlyA);
      if (apiDiff.onlyB.length) console.log('    + Đổi URL:', apiDiff.onlyB);
    } else {
      console.log(`  ✓ API URLs: Bảo toàn 100% (${mainFeat.apiUrls.size} endpoints)`);
    }

    // D. AsyncStorage keys
    const storageDiff = compareSets(mainFeat.asyncStorageKeys, headFeat.asyncStorageKeys);
    if (storageDiff.onlyA.length > 0 || storageDiff.onlyB.length > 0) {
      fileHasDiff = true;
      console.log('  ⚠️ AsyncStorage Keys Diff:');
      if (storageDiff.onlyA.length) console.log('    - Mất key:', storageDiff.onlyA);
      if (storageDiff.onlyB.length) console.log('    + Thêm/đổi key:', storageDiff.onlyB);
    } else {
      console.log(`  ✓ AsyncStorage keys: Bảo toàn 100% (${mainFeat.asyncStorageKeys.size} calls)`);
    }

    // E. Navigation calls
    const navDiff = compareSets(mainFeat.navigationCalls, headFeat.navigationCalls);
    if (navDiff.onlyA.length > 0 || navDiff.onlyB.length > 0) {
      fileHasDiff = true;
      console.log('  ⚠️ Navigation Calls Diff:');
      if (navDiff.onlyA.length) console.log('    - main:', navDiff.onlyA);
      if (navDiff.onlyB.length) console.log('    + HEAD:', navDiff.onlyB);
    } else {
      console.log(`  ✓ Navigation calls: Bảo toàn 100% (${mainFeat.navigationCalls.size} calls)`);
    }

    // F. Handlers attached to JSX
    const handlersA = new Set(mainFeat.handlers);
    const handlersB = new Set(headFeat.handlers);
    const handlerDiff = compareSets(handlersA, handlersB);
    if (handlerDiff.onlyA.length > 0 || handlerDiff.onlyB.length > 0) {
      console.log('  ℹ️ JSX Handlers Diff (kiểm tra component giao diện mới):');
      if (handlerDiff.onlyA.length) console.log('    - main:', handlerDiff.onlyA);
      if (handlerDiff.onlyB.length) console.log('    + HEAD:', handlerDiff.onlyB);
    } else {
      console.log(`  ✓ JSX Handlers: Giữ nguyên 100% (${handlersA.size} bindings)`);
    }

    // G. Imports diff
    const allModules = new Set([...mainFeat.imports.keys(), ...headFeat.imports.keys()]);
    const importDiffs = [];
    for (const mod of allModules) {
      const setA = mainFeat.imports.get(mod) || new Set();
      const setB = headFeat.imports.get(mod) || new Set();
      const diff = compareSets(setA, setB);
      if (diff.onlyA.length || diff.onlyB.length) {
        importDiffs.push({ mod, onlyA: diff.onlyA, onlyB: diff.onlyB });
      }
    }
    if (importDiffs.length > 0) {
      console.log('  ℹ️ Imports thay đổi:');
      for (const d of importDiffs) {
        console.log(`    [${d.mod}] - bỏ: [${d.onlyA.join(', ')}] + thêm: [${d.onlyB.join(', ')}]`);
      }
    } else {
      console.log('  ✓ Imports: Không thay đổi');
    }

    if (fileHasDiff) totalDiffCount++;
  }

  console.log('\n' + '='.repeat(80));
  console.log(`KẾT QUẢ: ${totalDiffCount} file có sai lệch logic cốt lõi (Mục tiêu: 0)`);
  console.log('='.repeat(80));
}

runComparison();

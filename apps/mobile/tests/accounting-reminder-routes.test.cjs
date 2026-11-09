// Kế toán, đợt 5 — nhắc việc kế toán on the phone: a push or a bell item of type ACCOUNTING_REMINDER opens the missing receipts
// (kind MISSING_DOCUMENT) or the accountant's Kế toán hub (debts, statement lines); a push meant for another account opens nothing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const load = (file, mocks) => {
  const state = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module: state, exports: state.exports, process: { env: {} }, setTimeout, clearTimeout, AbortController, require: (id) => { if (id in mocks) return mocks[id]; throw Error(id); } });
  return state.exports;
};
const push = load('services/PushNotifications.ts', {
  '@react-native-async-storage/async-storage': { default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } },
  'expo-constants': { default: { easConfig: { projectId: 'synthetic-project' } } },
  'expo-notifications': new Proxy({ AndroidImportance: {}, AndroidNotificationVisibility: {} }, { get: (t, k) => (k in t ? t[k] : () => undefined) }),
  'react-native': { Platform: { OS: 'android' } },
  './TokenStorage': { getAuthToken: async () => 'tok' },
});
const inbox = load('utils/inbox.ts', {});
const hub = { screen: 'MainTabs', params: { screen: 'FinanceTab' } };
// the modules run in their own context: compare plain copies
const plain = (v) => (v === null ? null : JSON.parse(JSON.stringify(v)));

assert.deepEqual(plain(push.notificationDestination({ type: 'ACCOUNTING_REMINDER', userId: 'a', kind: 'MISSING_DOCUMENT' }, 'a')), { screen: 'Documents' });
assert.deepEqual(plain(push.notificationDestination({ type: 'ACCOUNTING_REMINDER', userId: 'a', kind: 'DEBT_DUE' }, 'a')), hub);
assert.deepEqual(plain(push.notificationDestination({ type: 'ACCOUNTING_REMINDER', userId: 'a', kind: 'BANK_WAITING' }, 'a')), hub);
assert.deepEqual(plain(push.notificationDestination({ type: 'ACCOUNTING_REMINDER', userId: 'a', kind: 'BANK_FEED' }, 'a')), { screen: 'BankFeed' }, 'the keeper\'s reminder opens Biến động ACB itself');
assert.equal(push.notificationDestination({ type: 'ACCOUNTING_REMINDER', userId: 'a', kind: 'DEBT_DUE' }, 'b'), null, 'another account on this phone');
assert.equal(push.notificationDestination({ type: 'ACCOUNTING_REMINDER', userId: 'a', kind: 'BANK_FEED' }, 'b'), null, 'another account on this phone');
console.log('PASS: a reminder push opens the missing receipts, Biến động ACB or the Kế toán hub, only for its own account');

assert.deepEqual(plain(inbox.inboxDestination('ACCOUNTING_REMINDER', 'MISSING_DOCUMENT')), { screen: 'Documents' });
assert.deepEqual(plain(inbox.inboxDestination('ACCOUNTING_REMINDER', 'DEBT_DUE')), hub);
assert.deepEqual(plain(inbox.inboxDestination('ACCOUNTING_REMINDER', 'BANK_WAITING')), hub);
assert.deepEqual(plain(inbox.inboxDestination('ACCOUNTING_REMINDER', 'BANK_FEED')), { screen: 'BankFeed' });
assert.equal(inbox.inboxKind('ACCOUNTING_REMINDER'), 'sys');
console.log('PASS: the same reminder in the bell opens the same place');

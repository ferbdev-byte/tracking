// B121: the words offered for "lần sau tự nhận như vậy" must stand next to each other in the line, or the rule never fits and
// the confirm is refused. Before: "THANH TOAN TIEN DIEN THANG 12 VP" on the account "ACB kế toán" gave "thanh tien dien".
// Pure function, no database. Synthetic data only.
import assert from 'node:assert/strict';
import { suggestPattern } from '../src/services/accounting/bankFeed';
import { ruleFits as fits } from '../src/services/accounting/bankRules';

const line = 'THANH TOAN TIEN DIEN THANG 12 VP';
const own = ['ACB kế toán', 'ACB', '1234', null as any, 'Lê Kế Toán'];

assert.equal(suggestPattern(line, own), 'tien dien thang');
assert.ok(fits(suggestPattern(line, own)!, line), 'the suggestion fits the line it came from');
assert.equal(suggestPattern('PHI SMS BANKING THANG 10/2026', ['ACB']), 'phi sms banking');
assert.equal(suggestPattern('FT26300123 IBFT TRA TIEN HANG', []), 'ibft tra tien');
assert.equal(suggestPattern('CK 0900 ABCD 12', ['ACB']), 'abcd', 'a lone word of 4 letters when no two words stand together');
assert.equal(suggestPattern('CK 0900 12', ['ACB']), null);

// the party's name is offered only when it is in the content (a rule party need not be)
assert.equal(suggestPattern('CTY DIEN LUC AN GIANG THU TIEN DIEN', own, 'Điện lực An Giang'), 'dien luc an giang');
assert.equal(suggestPattern(line, own, 'Điện lực An Giang'), 'tien dien thang');
assert.equal(suggestPattern('LE KE TOAN NOP TIEN', own, 'Lê Kế Toán'), 'nop tien', "never the account holder's own name");

console.log('bank-suggest-pattern: ok');

import assert from 'assert';
import { resetDeveloperAccess, applyDeveloperUser, getDeveloperAccess, getDeveloperGeneration, subscribeDeveloperAccess, registerDeveloperRequest } from '../src/services/DeveloperAccessState';
resetDeveloperAccess();
const old = getDeveloperGeneration();
applyDeveloperUser({ id: 'dev', username: 'vongoccuong', role: 'IT', isDeveloper: true }, old);
assert.equal(getDeveloperAccess(), true);
let observed = true;
const unsubscribe = subscribeDeveloperAccess(() => { observed = getDeveloperAccess(); });
const request = new AbortController(); registerDeveloperRequest(request);
resetDeveloperAccess();
assert.equal(request.signal.aborted, true, 'logout cancels diagnostic requests');
assert.equal(observed, false, 'logout hides dev UI synchronously');
applyDeveloperUser({ id: 'dev', username: 'vongoccuong', role: 'IT', isDeveloper: true }, old);
assert.equal(getDeveloperAccess(), false, 'late response cannot restore previous session');
applyDeveloperUser({ id: 'normal' }, getDeveloperGeneration());
assert.equal(getDeveloperAccess(), false, 'old server response defaults false');
applyDeveloperUser({ id: 'normal', isDeveloper: 'true' }, getDeveloperGeneration());
assert.equal(getDeveloperAccess(), false, 'only a boolean true is accepted');
unsubscribe();
console.log('Developer session/access tests passed');

for (const user of [
  { id: 'other', username: 'another-it', role: 'IT', isDeveloper: true },
  { id: 'dev', username: 'vongoccuong', role: 'ADMIN', isDeveloper: true },
  { id: 'dev', username: 'vongoccuong', role: 'IT' },
]) {
  applyDeveloperUser(user, getDeveloperGeneration());
  assert.equal(getDeveloperAccess(), false, 'only the named IT account with server permission is eligible');
}

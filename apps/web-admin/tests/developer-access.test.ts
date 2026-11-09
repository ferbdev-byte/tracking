import assert from 'node:assert/strict';
import { applyDeveloperAccess, getDeveloperAccess, getDeveloperChecked, getDeveloperGeneration, resetDeveloperAccess } from '../src/lib/developerAccessState';
resetDeveloperAccess(); const generation = getDeveloperGeneration();
assert.equal(getDeveloperChecked(), false, 'not answered yet');
applyDeveloperAccess(true, generation); assert.equal(getDeveloperAccess(), true); assert.equal(getDeveloperChecked(), true);
resetDeveloperAccess(); applyDeveloperAccess(true, generation); assert.equal(getDeveloperAccess(), false);
applyDeveloperAccess(undefined, getDeveloperGeneration()); assert.equal(getDeveloperAccess(), false);
applyDeveloperAccess('true', getDeveloperGeneration()); assert.equal(getDeveloperAccess(), false);
console.log('Web developer access defaults and account switch tests passed');

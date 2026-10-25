import assert from 'node:assert/strict';
import { applyDeveloperAccess, getDeveloperAccess, getDeveloperGeneration, resetDeveloperAccess } from '../src/lib/developerAccessState';
resetDeveloperAccess(); const generation = getDeveloperGeneration();
applyDeveloperAccess(true, generation); assert.equal(getDeveloperAccess(), true);
resetDeveloperAccess(); applyDeveloperAccess(true, generation); assert.equal(getDeveloperAccess(), false);
applyDeveloperAccess(undefined, getDeveloperGeneration()); assert.equal(getDeveloperAccess(), false);
applyDeveloperAccess('true', getDeveloperGeneration()); assert.equal(getDeveloperAccess(), false);
console.log('Web developer access defaults and account switch tests passed');

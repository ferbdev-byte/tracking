import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const Module = require('module');
const originalRequire = Module.prototype.require;
let pathname = '/dev';
let allowed = false;
Module.prototype.require = function(id: string) {
  if (id === 'next/navigation') return { usePathname: () => pathname };
  if (id === './providers/DeveloperAccessProvider') return { useDeveloperAccess: () => allowed };
  return originalRequire.apply(this, arguments);
};
const Boundary = require('../src/components/DeveloperRouteBoundary').default;
Module.prototype.require = originalRequire;
const render = () => renderToStaticMarkup(React.createElement(Boundary, null, React.createElement('div', null, 'PRIVATE_METRICS')));
for (const route of ['/dev', '/dev/devices', '/system-health', '/sessions']) {
  pathname = route; allowed = false; assert.equal(render().includes('PRIVATE_METRICS'), false, route);
  allowed = true; assert.equal(render().includes('PRIVATE_METRICS'), true, route);
}
pathname = '/reports'; allowed = false; assert.equal(render().includes('PRIVATE_METRICS'), true, 'product routes still work');
console.log('Rendered web developer route guards passed');

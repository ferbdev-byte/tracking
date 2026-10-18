const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

// Explicitly anchor the project root to apps/mobile.
// Without this, Expo's Metro config walks up to the npm workspace root
// (tracking/) and sets serverRoot/projectRoot incorrectly, causing
// AppEntry.js to resolve "../../App" pointing outside the project.
const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(projectRoot);

// Explicitly set projectRoot so Metro never walks above apps/mobile
config.projectRoot = projectRoot;

// Allow Metro to resolve packages hoisted to the monorepo root node_modules
config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

config.resolver.assetExts.push('wasm');

module.exports = config;

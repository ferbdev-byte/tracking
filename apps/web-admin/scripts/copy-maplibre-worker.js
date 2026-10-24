const fs = require('fs');
const path = require('path');

try {
  // Resolve maplibre-gl package.json location regardless of monorepo hoisting
  const pkgJsonPath = require.resolve('maplibre-gl/package.json');
  const pkgDir = path.dirname(pkgJsonPath);
  const srcWorker = path.join(pkgDir, 'dist', 'maplibre-gl-worker.mjs');

  if (!fs.existsSync(srcWorker)) {
    console.error(`[ERROR] MapLibre worker source file not found at: ${srcWorker}`);
    process.exit(1);
  }

  const destDir = path.resolve(__dirname, '../public');
  const destWorker = path.join(destDir, 'maplibre-gl-worker.mjs');

  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }

  // Check if target exists and has identical content to prevent unnecessary writes
  if (fs.existsSync(destWorker)) {
    const srcStat = fs.statSync(srcWorker);
    const destStat = fs.statSync(destWorker);
    if (srcStat.size === destStat.size) {
      console.log(`[copy-maplibre-worker] Worker already up to date (${destStat.size} bytes).`);
      process.exit(0);
    }
  }

  fs.copyFileSync(srcWorker, destWorker);
  const stat = fs.statSync(destWorker);
  console.log(`[copy-maplibre-worker] Successfully copied MapLibre worker -> ${destWorker} (${stat.size} bytes)`);
} catch (err) {
  console.error('[ERROR] Failed to locate or copy MapLibre worker:', err.message);
  process.exit(1);
}

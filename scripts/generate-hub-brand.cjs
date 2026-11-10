// Regenerates the Bảo Long Scrap Hub web icons from one mark (a hub with three points on a ring), white on the Hub teal #0F766E:
//   apps/web-admin/src/app/icon.svg (browser tab), apps/web-admin/src/app/apple-icon.png (180),
//   apps/web-admin/public/icons/app-192.png and app-512.png (home-screen icons, full bleed so a phone may round or mask them).
// Rasterised with headless Chrome/Edge, so it needs no image module. Run from the repo root: node scripts/generate-hub-brand.cjs
// (CHROME_PATH=... to point at another Chromium). The same shape lives in apps/web-admin/src/components/brand/HubMark.tsx.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const NAVY = '#0F766E';
const web = path.resolve('apps/web-admin');
const glyph = (color) => `<g fill="${color}" stroke="${color}" stroke-linecap="round"><circle cx="32" cy="32" r="21" fill="none" stroke-width="1.6" opacity="0.45"/><path d="M32 32 32 11M32 32 50.19 42.5M32 32 13.81 42.5" fill="none" stroke-width="3.2"/><circle cx="32" cy="32" r="7.5" stroke="none"/><circle cx="32" cy="11" r="4.6" stroke="none"/><circle cx="50.19" cy="42.5" r="4.6" stroke="none"/><circle cx="13.81" cy="42.5" r="4.6" stroke="none"/></g>`;
// rounded tile for the browser tab; full-bleed square for the PNG icons, with the mark in the middle 70% (safe for masks)
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${NAVY}"/><g transform="translate(6.4 6.4) scale(0.8)">${glyph('#FFFFFF')}</g></svg>`;
const square = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><rect width="64" height="64" fill="${NAVY}"/><g transform="translate(9.6 9.6) scale(0.7)">${glyph('#FFFFFF')}</g></svg>`;

const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && fs.existsSync(p));
if (!chrome) throw new Error('No Chrome/Edge found: set CHROME_PATH');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-brand-'));
function png(file, source, size) {
  const page = path.join(work, path.basename(file) + '.html');
  fs.writeFileSync(page, `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${source}</body></html>`);
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000',
    `--user-data-dir=${path.join(work, 'profile')}`, `--window-size=${size},${size}`, `--screenshot=${file}`, `file:///${page.replace(/\\/g, '/')}`], { stdio: 'ignore' });
}

fs.writeFileSync(path.join(web, 'src/app/icon.svg'), tile);
png(path.join(web, 'src/app/apple-icon.png'), square(180), 180);
png(path.join(web, 'public/icons/app-192.png'), square(192), 192);
png(path.join(web, 'public/icons/app-512.png'), square(512), 512);
fs.rmSync(work, { recursive: true, force: true });
console.log('Generated icon.svg, apple-icon.png, app-192.png, app-512.png');

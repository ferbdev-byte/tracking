// Regenerates the app icon set from one SVG mark (direction "C · Giấy & Mực", owner 10/11/2026): the working day as three
// rising ticks, the tallest lime, and a cobalt dot, on ink #17140F. No gradient, no orange. The same drawing, animated, is
// apps/mobile/src/components/FieldPulseLogo.tsx. Rasterised with headless Chrome/Edge, so it
// needs no native image module. Run from the repo root: node scripts/generate-mobile-brand.cjs
// (CHROME_PATH=... to point at another Chromium). New launcher icons reach phones only with a new APK build.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const NAVY = '#17140F'; // the ink ground (the name stays: it is used below)
const LIME = '#D4F03C', COBALT = '#4A63FF';
const WHITE = '#FFFFFF';
const dir = path.resolve('apps/mobile/assets');
// one colour (monochrome icon, splash) when `fill` is not white; otherwise paper ticks, a lime tick and a cobalt dot
const mark = (fill) => {
  const flat = fill !== WHITE;
  return `<rect x="14" y="34" width="8" height="16" rx="3" fill="${fill}"/><rect x="28" y="22" width="8" height="28" rx="3" fill="${fill}"/><rect x="42" y="10" width="8" height="40" rx="3" fill="${flat ? fill : LIME}"/><circle cx="18" cy="20" r="5" fill="${flat ? fill : COBALT}"/>`;
};
// background: full navy square (iOS and legacy launchers need no transparency); otherwise transparent.
const svg = ({ background = false, fill = WHITE } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${background ? `<rect width="1024" height="1024" fill="${NAVY}"/>` : ''}<g transform="translate(176 176) scale(10.5)">${mark(fill)}</g></svg>`;

const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
if (!chrome) throw new Error('No Chrome/Edge found: set CHROME_PATH');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-brand-'));
function png(name, source, size) {
  const page = path.join(work, `${name}.html`);
  fs.writeFileSync(page, `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${source}</body></html>`);
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000',
    `--user-data-dir=${path.join(work, 'profile')}`, `--window-size=${size},${size}`, `--screenshot=${path.join(dir, name)}`, `file:///${page.replace(/\\/g, '/')}`], { stdio: 'ignore' });
}

fs.writeFileSync(path.join(dir, 'fieldpulse-logo.svg'), svg({ background: true }));
fs.writeFileSync(path.join(dir, 'fieldpulse-foreground.svg'), svg());
png('icon.png', svg({ background: true }), 1024);
png('android-icon-foreground.png', svg(), 1024);
png('android-icon-monochrome.png', svg(), 1024);
png('android-icon-background.png', `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${NAVY}"/></svg>`, 1024);
png('splash-icon.png', svg({ fill: NAVY }), 1024);
png('favicon.png', svg({ background: true }), 64);
fs.rmSync(work, { recursive: true, force: true });
console.log('Generated icon, adaptive foreground/background/monochrome, splash and favicon (ticks and dot on ink).');

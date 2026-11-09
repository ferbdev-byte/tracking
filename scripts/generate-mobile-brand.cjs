// Regenerates the FieldPulse app icon set from one SVG mark (an F inside a location pin) in the web's Calm palette:
// a white mark on navy #1B2F5B, no gradient, no orange (owner 06/11/2026). Rasterised with headless Chrome/Edge, so it
// needs no native image module. Run from the repo root: node scripts/generate-mobile-brand.cjs
// (CHROME_PATH=... to point at another Chromium). New launcher icons reach phones only with a new APK build.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const NAVY = '#1B2F5B';
const WHITE = '#FFFFFF';
const dir = path.resolve('apps/mobile/assets');
const mark = 'M32 5C19.3 5 10 14.6 10 27c0 14.2 22 32 22 32s22-17.8 22-32C54 14.6 44.7 5 32 5Zm-7 13h16v5H30v5h9v5h-9v9h-5V18Z';
// background: full navy square (iOS and legacy launchers need no transparency); otherwise transparent.
const svg = ({ background = false, fill = WHITE } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${background ? `<rect width="1024" height="1024" fill="${NAVY}"/>` : ''}<g transform="translate(176 176) scale(10.5)"><path fill="${fill}" fill-rule="evenodd" d="${mark}"/></g></svg>`;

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
console.log('Generated icon, adaptive foreground/background/monochrome, splash and favicon (white mark on navy).');

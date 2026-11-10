// Regenerates the app icon set from the app's mark (owner 11/11/2026 chose "B · Rồng ngậm ngọc"): the gold dragon of the
// company's own logo holding a lime pearl, on the ink #17140F of direction "C · Giấy & Mực". No orange.
// The drawing is apps/mobile/src/components/brand/logoMark.json (64 x 64 box); the app draws the same file
// (FieldPulseLogo, brand/LogoMotion), so the launcher icon and the mark inside the app cannot drift apart.
// Rasterised with headless Chrome/Edge, so it needs no native image module. Run from the repo root:
//   node scripts/generate-mobile-brand.cjs        (CHROME_PATH=... to point at another Chromium)
// The launcher icon, the system splash image and the notification icon reach phones only with a new APK build.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const mark = require(path.resolve('apps/mobile/src/components/brand/logoMark.json'));
const INK = '#17140F';
const GOLD = ['#F3D267', '#DCAF27'];     // LOGO_GOLD in brand/logoShape.ts
const LIME = '#D4F03C';                  // fresh.glow
const WHITE = '#FFFFFF';
// Share of the launch disc the mark's box takes: LAUNCH_MARK_SIZE / LAUNCH_DISC_SIZE in brand/LaunchIntro.tsx.
const LAUNCH_MARK = 76, LAUNCH_DISC = 112;
const dir = path.resolve('apps/mobile/assets');

const defs = `<defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${GOLD[0]}"/><stop offset="1" stop-color="${GOLD[1]}"/></linearGradient></defs>`;
/** The mark in box units; one flat colour for the themed icon and the notification icon. */
const drawing = (flat) => `<path d="${mark.dragon}" fill="${flat || 'url(#gold)'}"/><circle cx="${mark.pearl.x}" cy="${mark.pearl.y}" r="${mark.pearl.r}" fill="${flat || LIME}"/>`;
/** The box centred on a 1024 canvas at `scale` px per unit. */
const placed = (scale, flat) => `<g transform="translate(${(512 - (mark.box / 2) * scale).toFixed(2)} ${(512 - (mark.box / 2) * scale).toFixed(2)}) scale(${scale})">${drawing(flat)}</g>`;
const open = '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">';

// Launcher icon, full bleed (iOS and old Android round it themselves).
const icon = `${open}${defs}<rect width="1024" height="1024" fill="${INK}"/>${placed(10.5)}</svg>`;
// Adaptive icon: the farthest point of the mark is 33.4 units from the centre, the safe zone a 313 px radius: 9.2 px per unit.
const foreground = `${open}${defs}${placed(9.2)}</svg>`;
const monochrome = `${open}${placed(9.2, WHITE)}</svg>`;
const background = `${open}<rect width="1024" height="1024" fill="${INK}"/></svg>`;
// System splash image: the launch picture's ink disc with the mark, so the system splash hands over to it unchanged.
const splash = `${open}${defs}<circle cx="512" cy="512" r="512" fill="${INK}"/>${placed((1024 * LAUNCH_MARK) / LAUNCH_DISC / mark.box)}</svg>`;
// Notification icon (white on clear, drawn at 24 dp): the mark as large as the image allows.
const notification = `${open}${placed(15.4, WHITE)}</svg>`;

const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
if (!chrome) throw new Error('No Chrome/Edge found: set CHROME_PATH');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-brand-'));
let shots = 0;
function png(name, source, size) {
  const page = path.join(work, `${name}.html`);
  fs.writeFileSync(page, `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${source}</body></html>`);
  // a profile folder per shot: a second Chrome started on a profile that is still closing waits forever
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000',
    `--user-data-dir=${path.join(work, `profile-${shots++}`)}`, `--window-size=${size},${size}`, `--screenshot=${path.join(dir, name)}`, `file:///${page.replace(/\\/g, '/')}`], { stdio: 'ignore', timeout: 60000 });
}

fs.writeFileSync(path.join(dir, 'fieldpulse-logo.svg'), icon);
fs.writeFileSync(path.join(dir, 'fieldpulse-foreground.svg'), foreground);
png('icon.png', icon, 1024);
png('android-icon-foreground.png', foreground, 1024);
png('android-icon-monochrome.png', monochrome, 1024);
png('android-icon-background.png', background, 1024);
png('splash-icon.png', splash, 1024);
png('notification-icon.png', notification, 96);
png('favicon.png', icon, 64);
try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* a temp folder left behind is harmless */ }
console.log('Generated icon, adaptive foreground/background/monochrome, splash, notification icon and favicon (gold dragon with a lime pearl on ink).');

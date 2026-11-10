// Regenerates the Bảo Long Scrap Hub icon set (apps/web-admin/src/icons/generated.tsx) from the Phosphor Icons SVG assets (MIT licence).
// The hub keeps its own icon names (the ones the code already used); this table says which Phosphor glyph each name draws.
// Two weights are kept per icon: "duotone" (outline plus a soft tinted area, used from 17px up) and "bold" (used for small icons).
//
// Usage (the assets are NOT a dependency of the app; fetch them once into any folder):
//   npm pack @phosphor-icons/core@2.1.1 && tar -xzf phosphor-icons-core-2.1.1.tgz
//   node scripts/generate-hub-icons.cjs <path-to>/package/assets
// Add an icon: add a line to ICONS, run the script, commit the generated file. The script stops if a glyph is missing or malformed.
const fs = require('node:fs');
const path = require('node:path');

const ICONS = {
  Activity: 'pulse', AlertCircle: 'warning-circle', AlertTriangle: 'warning', ArrowDownLeft: 'arrow-down-left', ArrowLeft: 'arrow-left',
  ArrowLeftRight: 'arrows-left-right', ArrowRight: 'arrow-right', ArrowUp: 'arrow-up', ArrowUpRight: 'arrow-up-right', BadgeCheck: 'seal-check',
  Banknote: 'money', BarChart2: 'chart-bar', Bell: 'bell', BookMarked: 'book-bookmark', BookOpen: 'book-open', Box: 'package', Briefcase: 'briefcase',
  Building: 'building', Building2: 'buildings', Calendar: 'calendar-blank', CalendarCheck: 'calendar-check', CalendarClock: 'calendar-dot',
  CalendarDays: 'calendar-dots', CalendarOff: 'calendar-slash', CalendarX2: 'calendar-x', Camera: 'camera', Check: 'check', CheckCircle: 'check-circle',
  CheckCircle2: 'check-circle', CheckIcon: 'check', ChevronDown: 'caret-down', ChevronLeft: 'caret-left', ChevronRight: 'caret-right',
  ChevronRightIcon: 'caret-right', ChevronUp: 'caret-up', Clapperboard: 'film-slate', ClipboardCheck: 'list-checks', ClipboardList: 'clipboard-text',
  Clock: 'clock', Clock3: 'clock', Cloud: 'cloud', Copy: 'copy', Database: 'database', Disc: 'disc', Download: 'download-simple', Edit: 'note-pencil',
  Edit2: 'pencil-simple', ExternalLink: 'arrow-square-out', Eye: 'eye', EyeOff: 'eye-slash', FileCheck2: 'file-text', FileImage: 'file-image',
  FilePen: 'pencil-simple-line', FileSpreadsheet: 'file-xls', FileText: 'file-text', FileUp: 'file-arrow-up', FileWarning: 'file-x', Filter: 'funnel',
  FolderOpen: 'folder-open', FolderTree: 'tree-structure', Gauge: 'gauge', Globe: 'globe', HandCoins: 'hand-coins', HardDrive: 'hard-drive',
  HelpCircle: 'question', History: 'clock-counter-clockwise', Home: 'house', Image: 'images', Info: 'info', KeyRound: 'key', Landmark: 'bank',
  Layers: 'stack', LayoutDashboard: 'squares-four', ListTodo: 'list-checks', Loader2: 'circle-notch', Locate: 'crosshair', Lock: 'lock', LogOut: 'sign-out',
  Mail: 'envelope-simple', Map: 'map-trifold', MapPin: 'map-pin', MapPinOff: 'gps-slash', Maximize: 'corners-out', Maximize2: 'arrows-out-simple',
  Menu: 'list', Minus: 'minus', MonitorSmartphone: 'devices', Moon: 'moon', MoreHorizontal: 'dots-three', Navigation: 'navigation-arrow',
  NotebookPen: 'notebook', Paperclip: 'paperclip', Pause: 'pause', Phone: 'phone', PiggyBank: 'piggy-bank', Play: 'play', PlayCircle: 'play-circle',
  Plus: 'plus', Power: 'power', Printer: 'printer', Radar: 'target', Radio: 'broadcast', Receipt: 'receipt', RefreshCw: 'arrows-clockwise',
  RotateCcw: 'arrow-counter-clockwise', RotateCw: 'arrow-clockwise', Satellite: 'globe-hemisphere-west', Save: 'floppy-disk', Scale: 'scales', Search: 'magnifying-glass',
  Send: 'paper-plane-tilt', Server: 'hard-drives', Settings: 'gear-six', Shield: 'shield', ShieldAlert: 'shield-warning', ShieldCheck: 'shield-check',
  ShoppingCart: 'shopping-cart', Sliders: 'sliders', SlidersHorizontal: 'sliders-horizontal', Smartphone: 'device-mobile', Sparkles: 'sparkle',
  SunMoon: 'circle-half', Table: 'table', Timer: 'timer', Trash2: 'trash', TrendingUp: 'trend-up', Undo2: 'arrow-u-up-left', Upload: 'upload-simple',
  User: 'user', UserCheck: 'user-check', UserPlus: 'user-plus', UserRound: 'user', Users: 'users', Wallet: 'wallet', WifiOff: 'wifi-slash', X: 'x',
  XCircle: 'x-circle', Zap: 'lightning', ZoomIn: 'magnifying-glass-plus', ZoomOut: 'magnifying-glass-minus',
};

const assets = process.argv[2];
if (!assets || !fs.existsSync(path.join(assets, 'duotone'))) {
  console.error('Usage: node scripts/generate-hub-icons.cjs <path-to>/package/assets   (see the header of this file)');
  process.exit(1);
}

/** The paths of one SVG file as [d, opacity?] pairs. Anything other than plain <path d opacity> elements stops the script. */
function paths(file) {
  const svg = fs.readFileSync(file, 'utf8');
  const inner = svg.replace(/^<svg [^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const out = [];
  const rest = inner.replace(/<path d="([-0-9A-Za-z.,\s]+)"(?: opacity="(0?\.\d+)")?\s*\/>/g, (_m, d, opacity) => { out.push(opacity ? [d, Number(opacity)] : [d]); return ''; });
  if (rest.trim() !== '' || out.length === 0) throw new Error(`Unexpected SVG content in ${file}: ${rest.slice(0, 80)}`);
  return out;
}

const missing = [];
const lines = [];
for (const [name, glyph] of Object.entries(ICONS)) {
  const duotone = path.join(assets, 'duotone', `${glyph}-duotone.svg`);
  const bold = path.join(assets, 'bold', `${glyph}-bold.svg`);
  if (!fs.existsSync(duotone) || !fs.existsSync(bold)) { missing.push(`${name} -> ${glyph}`); continue; }
  lines.push(`export const ${name} = /*#__PURE__*/ createHubIcon(${JSON.stringify(name)}, ${JSON.stringify(glyph)}, ${JSON.stringify(paths(duotone))}, ${JSON.stringify(paths(bold))});`);
}
if (missing.length) { console.error('No such Phosphor glyph:\n  ' + missing.join('\n  ')); process.exit(1); }

const header = `// GENERATED by scripts/generate-hub-icons.cjs. Do not edit by hand: change the table in that script and run it again.
// Glyphs: Phosphor Icons 2.1.1 (https://phosphoricons.com), MIT License, Copyright (c) 2023 Phosphor Icons. Weights kept: duotone and bold.
import { createHubIcon } from './createHubIcon';

`;
const target = path.join(__dirname, '..', 'apps', 'web-admin', 'src', 'icons', 'generated.tsx');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, header + lines.join('\n') + '\n');
console.log(`Generated ${lines.length} icons, ${(fs.statSync(target).size / 1024).toFixed(0)} KB: ${path.relative(process.cwd(), target)}`);

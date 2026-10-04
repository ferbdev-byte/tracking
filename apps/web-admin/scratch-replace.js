const fs = require('fs');
const path = require('path');

const files = [
  'c:/Users/CUONG/Desktop/tracking/apps/web-admin/src/app/organization/page.tsx',
  'c:/Users/CUONG/Desktop/tracking/apps/web-admin/src/app/accounts/page.tsx',
];

const replacements = [
  // Remaining Light Mode Hardcodes
  { regex: /bg-gradient-to-r from-slate-50\/80 to-white/g, replacement: 'bg-gradient-to-r from-[var(--fp-bg-elevated)] to-[var(--fp-bg-panel)]' },
  { regex: /bg-gradient-to-r from-slate-50\/80 to-\[var\(--fp-bg-panel\)\]/g, replacement: 'bg-gradient-to-r from-[var(--fp-bg-elevated)] to-[var(--fp-bg-panel)]' },
  
  // Status Colors (Success/Error/Warning)
  { regex: /bg-emerald-50/g, replacement: 'bg-[var(--fp-live-bg,rgba(34,197,94,0.1))]' },
  { regex: /border-emerald-200/g, replacement: 'border-[var(--fp-live-bg,rgba(34,197,94,0.2))]' },
  { regex: /text-emerald-900/g, replacement: 'text-[var(--fp-live,#22c55e)]' },
  { regex: /text-emerald-700/g, replacement: 'text-[var(--fp-live,#22c55e)]' },
  { regex: /text-emerald-600/g, replacement: 'text-[var(--fp-live,#22c55e)]' },
  { regex: /bg-emerald-500/g, replacement: 'bg-[var(--fp-live,#22c55e)]' },
  { regex: /hover:text-emerald-600/g, replacement: 'hover:text-[var(--fp-live,#22c55e)]' },
  { regex: /hover:bg-emerald-50/g, replacement: 'hover:bg-[var(--fp-live-bg,rgba(34,197,94,0.1))]' },
  
  { regex: /bg-red-50/g, replacement: 'bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))]' },
  { regex: /border-red-200/g, replacement: 'border-[var(--fp-offline-bg,rgba(239,68,68,0.2))]' },
  { regex: /border-red-100/g, replacement: 'border-[var(--fp-offline-bg,rgba(239,68,68,0.1))]' },
  { regex: /text-red-900/g, replacement: 'text-[var(--fp-offline,#ef4444)]' },
  { regex: /text-red-700/g, replacement: 'text-[var(--fp-offline,#ef4444)]' },
  { regex: /text-red-600/g, replacement: 'text-[var(--fp-offline,#ef4444)]' },
  { regex: /text-red-500/g, replacement: 'text-[var(--fp-offline,#ef4444)]' },
  { regex: /hover:bg-red-100/g, replacement: 'hover:bg-[var(--fp-offline-bg,rgba(239,68,68,0.2))]' },
  { regex: /hover:bg-red-50/g, replacement: 'hover:bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))]' },
  { regex: /hover:text-red-600/g, replacement: 'hover:text-[var(--fp-offline,#ef4444)]' },
  
  { regex: /border-amber-200\/80/g, replacement: 'border-[var(--fp-stale-bg,rgba(245,158,11,0.2))]' },
  { regex: /bg-amber-50/g, replacement: 'bg-[var(--fp-stale-bg,rgba(245,158,11,0.1))]' },
  { regex: /text-amber-600/g, replacement: 'text-[var(--fp-stale,#f59e0b)]' },
  
  { regex: /bg-orange-50/g, replacement: 'bg-[var(--fp-stale-bg,rgba(245,158,11,0.1))]' },
  { regex: /text-orange-500/g, replacement: 'text-[var(--fp-stale,#f59e0b)]' },

  { regex: /bg-purple-50/g, replacement: 'bg-[rgba(168,85,247,0.1)]' },
  { regex: /border-purple-200/g, replacement: 'border-[rgba(168,85,247,0.2)]' },
  { regex: /text-purple-700/g, replacement: 'text-[rgb(192,132,252)]' },
  
  // Specific Slate missed cases
  { regex: /hover:bg-slate-900/g, replacement: 'hover:bg-[rgba(255,255,255,0.1)]' },
  { regex: /bg-slate-200\/70/g, replacement: 'bg-[var(--fp-bg-elevated)]' },
  { regex: /border-slate-300/g, replacement: 'border-[var(--fp-border-strong)]' },
  
  // Make sure to remove any remaining 'text-slate-800' if it wasn't caught
  { regex: /text-slate-[89]00/g, replacement: 'text-[var(--fp-text-primary)]' },
  { regex: /text-slate-[456]00/g, replacement: 'text-[var(--fp-text-muted)]' },
];

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  for (const { regex, replacement } of replacements) {
    content = content.replace(regex, replacement);
  }
  fs.writeFileSync(file, content, 'utf8');
  console.log(`Updated ${file}`);
}

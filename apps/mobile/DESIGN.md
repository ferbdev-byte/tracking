---
name: FieldPulse Mobile
version: alpha
description: "Calm Enterprise (light): neutral canvas, white surfaces, one navy for
  action and selection, tinted status chips, hairlines instead of shadows."
colors:
  canvas: "#F6F7F9"
  surface: "#FFFFFF"
  surfaceSunken: "#EEF0F4"
  line: "#E1E5EB"
  borderControl: "#8A94A3"
  ink: "#121A2B"
  inkMuted: "#4A5568"
  inkSubtle: "#5B6779"
  navy: "#1B2F5B"
  navyHover: "#13234A"
  onNavy: "#FFFFFF"
  navyTint: "#E8EDF7"
  focus: "#2F5BD3"
  successText: "#0F6B45"
  successTint: "#E3F4EC"
  warningText: "#8A4B00"
  warningTint: "#FFF1DC"
  dangerText: "#A8261F"
  dangerTint: "#FDE9E7"
typography:
  pageTitle:
    fontFamily: system-ui
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
  routeTitle:
    fontFamily: system-ui
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
  sectionTitle:
    fontFamily: system-ui
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
  body:
    fontFamily: system-ui
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  bodyStrong:
    fontFamily: system-ui
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
  caption:
    fontFamily: system-ui
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
  overline:
    fontFamily: system-ui
    fontSize: 11px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.04em
  figureLg:
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
  amount:
    fontSize: 13px
    fontWeight: 500
    lineHeight: 20px
spacing:
  s1: 4px
  s2: 8px
  s3: 12px
  s4: 16px
  s6: 24px
  s8: 32px
rounded:
  control: 6px
  chip: 6px
  card: 10px
  sheet: 16px
components:
  button-primary:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.onNavy}"
    rounded: "{rounded.control}"
    height: 48px
    padding: 16px
    typography: "{typography.bodyStrong}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: 48px
  button-danger:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.dangerText}"
    rounded: "{rounded.control}"
    height: 48px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: 16px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: 44px
    padding: 12px
  chip-ok:
    backgroundColor: "{colors.successTint}"
    textColor: "{colors.successText}"
    rounded: "{rounded.chip}"
  chip-warn:
    backgroundColor: "{colors.warningTint}"
    textColor: "{colors.warningText}"
    rounded: "{rounded.chip}"
  chip-danger:
    backgroundColor: "{colors.dangerTint}"
    textColor: "{colors.dangerText}"
    rounded: "{rounded.chip}"
  chip-info:
    backgroundColor: "{colors.navyTint}"
    textColor: "{colors.navy}"
    rounded: "{rounded.chip}"
  chip-mute:
    backgroundColor: "{colors.surfaceSunken}"
    textColor: "{colors.inkMuted}"
    rounded: "{rounded.chip}"
  sheet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: 16px
  tab-bar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.inkMuted}"
    height: 60px
---

## Overview

FieldPulse is an employee field-work product. On 2026-11-03 the product owner approved the mobile prototypes (`designs/fieldpulse-accounting-screens/project/Mobile*.dc.html`) and moved the app onto the shared Calm Enterprise design system (`designs/fieldpulse-accounting/project/tokens.json` + `README.md`), replacing the earlier dark "Friendly Motion" direction. Preserve all routes, shift controls, privacy explanations, payroll data, offline sync and server-derived developer access. Information architecture and decisions: `docs/ui-redesign/mobile/MOBILE-TARGET-IA.md`.

Canonical values live in `src/theme/designTokens.ts`: `calm` mirrors tokens.json one-to-one (the colours above); `palette` maps the legacy semantic keys used by existing screens (`primary`, `textPrimary`, `surfaceElevated`, `work*`, …) onto Calm values so a screen that has not been redrawn stays readable. New code uses the Calm names (`theme.colors.navy`, `inkMuted`, `successTint`, …). Only the light theme is designed; on a dark-mode device the app keeps the Calm light values (`darkColors` aliases them). Do not write raw hex values in screens.

## Colors

Neutral `canvas` behind every screen; cards, sheets and inputs sit on white `surface`; `surfaceSunken` is the segmented-control track, table header and skeleton. Navy is the one brand colour: primary button, current tab, selected card. Status colours (`success*`, `warning*`, `danger*`) appear only as small tinted chips or banners with words, never as large fills and never as the only signal; at most three per screen. `focus` is the 2 px focus ring. `line` hairlines separate rows and outline panels; it is decorative, so controls also carry `borderControl` (3:1).

Text: `ink` primary, `inkMuted` secondary, `inkSubtle` captions and timestamps — all at least 4.5:1 on canvas, surface and surfaceSunken. White (`onNavy`) only on navy. Legacy mapping: `primary`→navy, `primaryDark`→navyHover, `primaryGlow`/`accentSubtle`/`infoLight`→navyTint, `textPrimary/Secondary/Tertiary/Muted`→ink/inkMuted/inkSubtle/inkSubtle, `textInverted`→onNavy, `success/warning/danger`→*Text, `*Light`→*Tint, `border`/`divider`→line, `borderStrong`→borderControl, `background`→canvas, `backgroundSubtle`/`surfaceElevated`→surfaceSunken, `work*`→surface/line/ink.

## Typography

Geist is the design font but is not bundled: the app uses the platform system font (no font download, Vietnamese diacritics render natively); figures use tabular numerals. Scale: page title 24/32 600, route title 18/24 600, section 16/24 600, body 14/20, body-strong 14/20 600, caption 12/16 500, overline 11/16 600 uppercase, large figure 28/36 600, amount 13/20 500. Legacy keys map onto it (`h1`=page title, `h2`=route title, `h3`=section, `caption`, `mono`=amount). Do not disable font scaling or truncate essential status explanations.

## Layout

Mobile gutter 16; spacing 4-8-12-16-24-32 (`spacing.s1…s8`; legacy `md`/`lg` = 16, `xl` = 24). Sections 24 apart. A screen has one job and at most one primary list, three figures and one banner; details move to a bottom sheet. Touch targets are at least 44 px: buttons 44/48/56, icon buttons 44, tabs 60.

Bottom tab bar by role (IA §1, §5.1): staff — Hôm nay · Ca làm · Công việc · Lương · Tôi; MANAGER, ADMIN, SUPER_ADMIN, IT — Đội · Hôm nay · Ca làm · Công việc · Tôi (Lương from Tôi). The bar is `surface` with a `line` hairline above, labels 11/14 in `inkMuted`, the current tab `navy` with a `navyTint` pill behind its icon; a red dot marks a new payslip on the tab leading to Lương and is spoken in its label.

## Elevation & Depth

Structure over decoration: panels have a hairline and no shadow. Only the bottom sheet (and the floating toast) carries `shadow-drawer` (0 8 32 rgba(18,26,43,.16)); the sheet scrim is ink at 45 %. No gradients, glows, blur or coloured left borders.

## Shapes

Buttons, inputs and chips 6; cards and panels 10; bottom sheets 16 on the top corners. Circular avatars and status dots stay circular.

## Components

Shared primitives live in `src/components/ui`: Button (primary navy / secondary / ghost / danger outlined), Card, Chip (ok/warn/danger/info/mute), Sheet, Skeleton, Toast, StateView and ScreenHeader. `docs/ui-redesign/mobile/implementation/01-FOUNDATION.md` documents their API.

States: every data region uses StateView with the same words — loading (skeleton bars, busy), empty (one sentence + first action), error (alert, server message, Thử lại; HTTP 429 says "Máy chủ đang bận, vui lòng thử lại sau ít phút."), no permission, offline / waiting to sync (with the number of queued items) and out of hours (naming the window). An error is never shown as empty. Disabled controls stay recognizable at 50 % opacity and noninteractive. Developer badge/modal remain invisible without server permission.

Motion contract (unchanged by the Calm redesign): press scales to 0.96; entrance reveal moves 10 px in 380 ms with optional 40–100 ms section staggering; the selected tab's icon pill settles 2 px in 260 ms; the bottom sheet slides in 250 ms. Use native-driver opacity/transforms only. Stop decorative motion when a screen loses focus or the app backgrounds. Respect OS Reduce Motion, including changes while the app is open (`useReduceMotion`, `isReduceMotionEnabled`). No animation may delay attendance actions, location collection or queued sync.

## Do's and Don'ts

- Do use theme tokens only; no raw colours in screens.
- Do preserve accessible labels, roles, selected/disabled/busy states, safe areas and offline controls.
- Do validate type checks, contrast pairs, reduced-motion behaviour and GPS/dev regressions.
- Do not alter endpoints, queues, tracking policy, Kalman logic, task registration or permission decisions for a visual change.
- Do not fabricate metrics or expose developer tools to ordinary users; prototype markers (ĐANG HỎNG, ĐỀ XUẤT, ?, THEO QUYỀN, DỮ LIỆU MẪU) never ship.
- Do not run builds, OTA publication, deployments, database migrations or prohibited Git commands as part of this redesign.

Assumptions: phone layouts from 360 px through tablet widths, native system fonts, existing navigation and route inventory, no new font/icon/animation dependency.

The FieldPulse mark is a flat F monogram cut out of a location pin (assets/fieldpulse-logo.svg and components/FieldPulseLogo.tsx); the Calm prototypes draw it in navy. Launcher PNG assets are unchanged by this redesign.

The private technical room is exposed only with a server grant plus the exact username vongoccuong and role IT. Its manual read-only probes and existing diagnostic views do not control GPS policy.

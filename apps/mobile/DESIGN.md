---
name: FieldPulse Mobile
version: alpha
description: "Friendly Motion: dark navy surfaces, warm FieldPulse orange, soft
  cards and restrained native animation."
colors:
  workSurface: "#242C40"
  workSurfaceDeep: "#1A2030"
  workBorder: "#343E56"
  workText: "#F5F6FB"
  workMuted: "#ABB4CB"
  workSecondary: "#ABB4CB"
  background: "#0E1119"
  backgroundSubtle: "#141925"
  surface: "#1A2030"
  surfaceElevated: "#242C40"
  surfaceCard: "#1A2030"
  surfaceHover: "#2D3650"
  primary: "#FF986A"
  primaryLight: "#FFB78A"
  primaryDark: "#FF8754"
  primaryGlow: rgba(255, 130, 72, 0.16)
  accent: "#FF8754"
  accentHover: "#E65116"
  accentGlow: rgba(250, 93, 25, 0.18)
  accentSubtle: "#2C2529"
  secondary: "#ABB4CB"
  secondaryLight: "#D5DEEB"
  success: "#7AE2B0"
  successLight: "#1B312F"
  successDark: "#17996A"
  live: "#7AE2B0"
  liveGlow: rgba(82, 214, 160, 0.18)
  warning: "#F5CF88"
  warningLight: rgba(244, 196, 106, 0.12)
  warningDark: "#A96E0B"
  danger: "#FF7C8A"
  dangerLight: "#30272F"
  dangerDark: "#C9324A"
  info: "#67D5E9"
  infoLight: rgba(103, 213, 233, 0.12)
  textPrimary: "#F5F6FB"
  textSecondary: "#ABB4CB"
  textTertiary: "#ABB4CB"
  textMuted: "#A3AEC5"
  textInverted: "#0E1119"
  border: "#343E56"
  borderStrong: "#46516C"
  borderActive: "#FF986A"
  divider: "#243044"
  transparent: transparent
  overlay: rgba(3, 7, 14, 0.78)
  overlayLight: rgba(20, 27, 38, 0.96)
  skeletonBase: "#242C40"
  skeletonHighlight: "#29384D"
typography:
  title:
    fontFamily: system-ui
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.214
  heading:
    fontFamily: system-ui
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.273
  body:
    fontFamily: system-ui
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.467
  label:
    fontFamily: system-ui
    fontSize: 13px
    fontWeight: 600
    lineHeight: 1.385
  display:
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.286
    letterSpacing: -0.8px
  readout:
    fontSize: 40px
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -1.7px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 20px
  xl: 24px
  xxl: 32px
rounded:
  control: 17px
  card: 26px
  instrument: 26px
  tile: 22px
  sheet: 30px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.textInverted}"
    rounded: "{rounded.control}"
    height: 52px
    padding: 16px
    typography: "{typography.body}"
  button-primary-disabled:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.textInverted}"
    rounded: "{rounded.control}"
    height: 52px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.textPrimary}"
    rounded: "{rounded.card}"
    padding: 20px
  input:
    backgroundColor: "{colors.backgroundSubtle}"
    textColor: "{colors.textPrimary}"
    rounded: "{rounded.control}"
    height: 56px
    padding: 16px
  input-focus:
    backgroundColor: "{colors.accentSubtle}"
    textColor: "{colors.textPrimary}"
    rounded: "{rounded.control}"
    height: 56px
  status-live:
    backgroundColor: "{colors.successLight}"
    textColor: "{colors.success}"
    rounded: "{rounded.control}"
  status-error:
    backgroundColor: "{colors.dangerLight}"
    textColor: "{colors.danger}"
    rounded: "{rounded.control}"
  work-session:
    backgroundColor: "{colors.workSurface}"
    textColor: "{colors.workText}"
    rounded: "{rounded.instrument}"
    padding: 18px
    typography: "{typography.readout}"
  tracking-instrument:
    backgroundColor: "{colors.workSurfaceDeep}"
    textColor: "{colors.workText}"
    rounded: "{rounded.instrument}"
    padding: 20px
  action-tile:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.textPrimary}"
    rounded: "{rounded.tile}"
    padding: 15px
---

## Overview

FieldPulse is an employee field-work product. The user approved a dark, orange, technology-focused redesign with animation on 2026-10-25. Preserve all routes, shift controls, privacy explanations, payroll data, offline sync and server-derived developer access.

The user approved the separate Friendly Motion interactive demo on 2026-10-25. Applied direction: dark navy surfaces, warm orange actions, softly rounded cards, a compact greeting, horizontally scrolling shortcuts, a restrained outline location icon and a sliding selected-tab highlight. The native application retains its real routes and actions; demo task toggles, fictional metrics and simulated offline switches are not copied into the product.

Canonical reusable values live in src/theme/designTokens.ts; existing theme/colors.ts exports that palette. The app uses the dark palette; the legacy light palette is retained for compatibility and is not redesigned here. Semantic token values govern implementation; camera/photo overlays may retain white labels on dark image scrims.

## Colors

Orange identifies the primary action and selected navigation. Cyan is information, green is live/success, amber is caution, and rose is destructive/error. Always pair status colors with text or icons. Use dark text on orange, green and amber filled actions. White on the orange primary fails normal-text contrast and must not be used.

Text uses primary, secondary and muted tiers. Opaque card surfaces replace routine glass blur so text stays readable over the background. The grid is decoration and never communicates GPS availability.

## Typography

Use the device system font so Vietnamese diacritics render without a font download. Body copy uses 13–15 logical px with comfortable line height; primary controls use 15–16 px. Secondary labels use 11–13 px; nonessential edition/index labels use 8–10 px and never carry the only indication of a status. Dashboard headings use 28 px and elapsed readouts 38–40 px. Large elapsed-time values use tabular numerals. Do not disable font scaling or truncate essential status explanations.

## Layout

Keep the existing navigation and safe-area handling. Standard screen gutters are 20 logical px; Home uses 21 and Login 26. Compact interiors use 16, section gaps 24, and related-item gaps 8. Lists and forms keep one dominant action. Home prioritizes current shift and the work action; tracking prioritizes shift state and privacy; account and payroll screens group rows into quieter bordered sections.

Touch targets are at least 48 px; normal filled controls are 52 px and form inputs 56 px. Preserve scrolling and keyboard avoidance. No coordinates, employee names or production data belong in design fixtures.

## Elevation & Depth

Use one-pixel graphite borders and shallow shadows. Use gentle surface hierarchy rather than sharp accent rules. Do not add broad blur, full-screen translucent layers or multiple animated canvases. Image/camera overlays remain functionally distinct for legibility.

## Shapes

Shared controls use 17 px corners, cards 22–26 and sheets 30. The work session and tracking card use 26 px. Keep circular avatars and small status dots circular.

## Components

Apply the contract to login, home, tracking, profile, tasks/detail, manager/staff, leave, reports, check-in history, payroll/salary lists and details, date pickers, support/edit forms and developer diagnostics. Shared buttons, cards, headers, status badges, sheets, empty/loading states and bottom navigation are the implementation surface.

States: loading retains labels and visible progress; disabled controls stay recognizable and noninteractive; errors retain retry/cancel; empty states explain the next action; offline status remains distinct from GPS/shift state. Developer badge/modal remain invisible without server permission.

Motion contract: press scales to 0.96; focus reveal moves 10 px in 380 ms with optional 40–100 ms section staggering; selected tab content settles in 260 ms and the highlight uses a gentle native spring. Use native-driver opacity/transforms. Stop decorative motion when a screen loses focus or the app backgrounds. Respect OS Reduce Motion, including changes while the app is open. No animation may delay attendance actions, location collection or queued sync.

The shared background has static warm/cool accents with no rendering loop. The location illustration uses an outline pin over thin coordinate guides with a 3 px vertical float. It has no filled orange block or success badge. The login header uses typography and a small brand mark, without a location illustration. It pauses offscreen, in the background, when muted or under Reduce Motion. It is hidden from accessibility and never indicates actual GPS policy. Login success retains its existing navigation callback. Motion details remain prose for alpha-format compatibility.

## Do's and Don'ts

- Do reuse the palette and existing style system; exact dimensions are logical px in React Native.
- Do preserve accessible labels, selected/disabled/busy states, safe areas and offline controls.
- Do validate type checks, contrast pairs, reduced-motion behavior and GPS/dev regressions.
- Do not alter endpoints, queues, tracking policy, Kalman logic, task registration or permission decisions for a visual change.
- Do not fabricate metrics or expose developer tools to ordinary users.
- Do not run builds, OTA publication, deployments, database migrations or prohibited Git commands as part of this redesign.

Assumptions: phone layouts from 360 px through tablet widths, native system fonts, existing navigation and route inventory. No new font/icon/animation dependency. The preview renders the same HomeDashboard, LoginHeader/LoginCard and TrackingInstrument used in the app, through React Native Web with synthetic data and CSS illustration of the native 3 px float. It supplements source checks; it does not establish real-device smoothness, camera correctness or production readiness.

The main dashboard no longer displays illustrative percentages or distance placeholders. It uses only existing shift, pending-queue and notification data. The Tracking instrument labels a last-known position and accuracy; display policy uses the existing shift-aware helper and does not control recording. Disabled buttons retain their variant and lower opacity; they do not switch to a different semantic action.


The FieldPulse mark is a flat F monogram cut out of an orange location pin (assets/fieldpulse-logo.svg and components/FieldPulseLogo.tsx). The old heartbeat mark is replaced. Launcher PNG assets are prepared, but the user canceled the APK build; an OTA can change the in-app mark, not the installed launcher icon. App version/runtime remains 1.0.2.

The idle shift uses ShiftStartPanel: 28 px heading with 36 px line height, an 80 px decorative marker, a minimum 56 px start action and 24 px separation before the privacy card. Card rows wrap and the start action grows with text rather than enforcing a fixed height. Both ordinary and allowTrackingWithoutShift privacy explanations are preserved.

The private technical room is exposed only with a server grant plus the exact username vongoccuong and role IT. Its manual read-only probes and existing diagnostic views do not control GPS policy. Native performance still requires a phone measurement.

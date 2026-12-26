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

## B240c · kiểu C, Bảng hiệu ngoài trời (26/12/2026) — approved by the owner 07:35, the app's only look since B240d

A new system, not built on Giấy & Mực or on A/B (`UI_KIEU` `'c'`, the value every build ships since B240d; the other looks stay in the code for the web demo only): a mist ground, a full-width forest slab at the bottom that joins the main action and the tab bar, the dragon's gold as the main action and only on forest, states drawn as sign shapes with words, Big Shoulders for titles and figures, Work Sans for reading. Same screens, data, words, actions and API. Tokens, type, shapes and motion: `DESIGN-B240c.md`. The web demo now opens in C.

## Đề xuất B240b · two new looks beside today's: A Expressive đậm, B Kính nổi tiết chế (25/12/2026) — a demo on branch `de-xuat/b240b`, not approved yet

The owner opened the B240 demo and asked "rồi ui mới đâu": B240 kept the Giấy & Mực tokens, so it looked like the shipped app. B240b draws two looks that read as new at first sight. `theme/uiKieu.ts` picks one (`UI_KIEU`: `'hien-tai'`, `'a'`, `'b'`); the shipped value stays `'hien-tai'` (asserted in `tests/mobile-design.test.ts`), and every StyleSheet reads its look once at load. The web demo swaps that file for one that reads `?kieu=` (the DEMO bar's "Kiểu" reloads the app) and opens in A. Same screens, data, words, actions and API.

- **Tokens.** `FRESH.paper / expressive / glassy` in `theme/designTokens.ts` share their key names; `radius.ts`, `shadows.ts`, `DOCK_HEIGHT` and `palette.screenGround` follow the look. Body text stays 16. `tests/ui-kieu.test.cjs` renders each look in its own process.
- **A · Expressive đậm.** Large fields of the brand's cobalt and lime. The top block of Hôm nay and Ca làm takes the shift's state (`stateBlocks`, `blockKey`): cobalt before the shift, lime in shift, lilac on a break, ink once it ended, with the state in big words. Cards 28, blocks 32, pills round, an 84 px figure (`heroFigureXl`). Starting the shift is a held shape (`home/MorphStart`): a lime nine-lobed cookie turns into a circle while a ring fills in 0.9 s; letting go early springs back; a screen reader gets one "Bắt đầu ca" button with an activate action. The tab bar is a round ink pill whose lime indicator stretches open on a spring. Đăng nhập sits on the cobalt block with a turning lime cookie and a white card; the "Tạo đơn" button is 64 px tall.
- **B · Kính nổi tiết chế.** A soft sky behind every screen (`ui/AppBackground`: three light stops and three blobs; screens are transparent). Glass only on what floats: the tab bar (blur, a 62 % white veil, a bright rim, the current tab on a solid white lens), Ca làm's sheet and Hôm nay's action stub (84 % veil). What you read sits on solid white cards. Ca làm lays today's route full screen on a quiet street drawing (SVG, no map tiles) under the glass sheet. Lương's newest slip is a white card with four full-width bars (income, other pay, deductions, net) that grow when the amount is shown; while it is hidden the bars stay empty and only say so. Hôm nay's greeting drifts slower than the scroll.
- **Both.** The main action stays in the thumb zone; motion is springs and rests under Reduce Motion; words hold 4.5:1 on every state block and on glass (tested over the darkest card passing under it); the B241b dragon is unchanged.
- **Not done.** A variable font (the files are static; emphasis by size and the two bold weights). The light status bar on A's colour blocks is set only on Đăng nhập. On Android a BlurView with no blur target shows the veil only. Checked in the web demo (Chrome), not on a phone.

## Đề xuất B240 · Expressive drawn in Giấy & Mực (25/12/2026) — a demo on branch `de-xuat/b240-de-xuat`, not approved yet

The owner asked for the best-rated 2026 app UI. Material 3 Expressive's principles, drawn with Direction C's paper and ink: emphasis by size and weight, spring motion, grouped rows. Google's colours and round shapes are not used. Also left out: a ground that changes with the hour, and glass; the dock stays solid ink. Same screens, data, actions and API; only the look and motion changed.

- **One big number per screen.** `ui/HeroFigure` (64 px, 52 px small): the net pay, the shift time, today's km, the month's work days. Figures only, one line, shrinks to fit, `maxFontSizeMultiplier` 1.2.
- **The main action in the thumb zone.** `home/ActionStub` is a cobalt ticket stub pinned above the dock (`dockTop(insets.bottom) + 8`). While waiting it is a ticket with bites; when live it becomes a block with a lime line (shape morph on `motion.spring.spatial`, still under Reduce Motion). On Ca làm, `tracking/ShiftAction` holds the status, the shift time and "Trượt để kết thúc ca"; the slide is the confirmation, and a screen-reader tap still gets the dialog. On a break the stub offers "Tiếp tục làm việc".
- **Ca làm.** `tracking/RouteSheet`: today's route in ink on a dotted paper sheet, from the GPS points already on the phone; my pin glides to each new point. No live map on this always-mounted tab (WebView memory, background GPS).
- **Công & Lương.** `timesheet/DayBars`: one bar per day across the full width; tap or drag to pick a day (adjustable for screen readers); the bars rise left to right.
- **Lists and states.** The rows of one group are stubs cut from one sheet (a 3 px strip of the paper ground). A state is colour, icon and word together (`ui/Chip` draws an icon per tone). An unread notice sits on the cobalt tint with a bold title and a dot.
- **Floating actions.** "Tạo đơn" (Nghỉ phép) and "Giao việc" (Công việc): cobalt, 18 px corners, press to .96, kept above the dock and the Android navigation bar.
- **Paper does not float.** The person card (Tôi), the sign-in card and the shift card are drawn with a 1.5 px ink edge instead of a shadow.
- **Contrast checked.** Input edge 3.6:1 on the card (the old cobalt tint was 1.2:1); text on the unread tint 14.8:1 and 6.2:1; the cobalt dot 6.6:1.
- **Not in this demo.** A variable font: the fonts are static files and RN 0.86 has no `fontVariationSettings`, so emphasis uses size and the two bold weights. Dark theme and the home-screen widget are phase 2 (the widget needs native code and a new APK).
- **A second app for review.** `APP_VARIANT=demo` (eas.json profile `demo`) builds "BLS HUB Demo", `com.tracking.mobile.demo`, with a DEMO label on the icon, beside the real app. Unset, the real app is unchanged (`tests/app-variant.test.cjs`).

## Direction C · Giấy & Mực (owner 10/11/2026) — this section wins over everything below

"Tạo lại toàn bộ giao diện app: thật đẹp mắt, không lặp lại bất kỳ thiết kế nào, toàn quyền sáng tạo." The fourth look of the app, and unlike the three before it (navy Calm, the navy band, the mint of direction B): a printed page. Same screens, data, actions and words; only the look changed.

- **Colour.** A warm paper ground (`fresh.ground` #F4EFE4), cream cards #FFFDF8, near-black ink #17140F and muted #5A5346. One action colour, cobalt #2337D6 (buttons, links, the open-shift and newest-slip cards); the token keys keep their old names (`teal*`, `navy*`) and hold the cobalt. A lime marker #D4F03C shows what is live or current, only on ink or cobalt. Status colours and the tints by meaning are unchanged. Never orange.
- **Type.** Two families (SIL OFL, `assets/fonts/`): Bricolage Grotesque 700/800 for titles, figures, buttons and every bold word; Manrope 400/500/600 for reading text. Page titles 32, sections 19, the clock 46, body 15, labels 13.
- **Shapes and depth.** No pills: buttons, chips and filters have 12 px corners (status tags 8), cards 16, the attendance card 20, sheets 22. Cards lie flat with a sand hairline (`shadows.card` is that hairline); only the main button, the attendance card, the dock, sheets and toasts cast a short ink shadow. The secondary button is cream with an ink outline.
- **Hôm nay and Ca làm.** Starting a shift is an ink ticket on both screens: paper-white clock, lime status line, and the working day as a ruler of 40 ticks from 07:30 to 17:30 (`components/home/DayRing.tsx`: worked ticks lime and tall, lunch short and faint). "Trượt để vào ca" is a glass track with a lime knob. Shortcuts are cream tags with an ink outline and a square tinted icon.
- **Tab bar.** An ink dock floating above the bottom edge; the current tab's icon stands on a lime tile that pops in, its label paper-white; the others are a quiet sand.
- Checked on the emulator (411 dp) on 10/11/2026: sign-in, Hôm nay, Ca làm before and during a shift, Công việc, Lương, Tôi, Đội, a sheet. Pictures: `docs/mobile-redesign/giai-doan-3/`.

## Direction B · Bạc hà tươi (owner 09/11/2026) — replaced by the section above where they differ

"Làm lại hoàn toàn toàn bộ giao diện app mobile, thêm animation, style trẻ trung hiện đại không cần dựa theo bảng web." Drawn first on the Claude Design canvas `designs/fieldpulse-app-tre-trung/` (three directions; the owner chose B) and then built from its B screens (B-TrongCa, B-CaLam, B-CongViec, B-Luong, B-Toi, B-DangNhap). The colours in the YAML above stay the web's reference; the app draws from `fresh` in `theme/designTokens.ts`, and the legacy keys (`palette`, `theme.colors`) map onto it.

- **Colour.** A light mint ground (`fresh.ground` #F1FBF7), white cards, ink #0F2A26 and muted #3F5F59. One action colour, deep teal #0F766E (buttons, current tab, the open-shift card); its tints #DDF5EC / #E6F7F1 for chips and the slider track; bright #14B8A6 only for decorative arcs and dots next to words. Sky, violet, amber and rose tints mark meaning on icon squares only. Never orange. Every text pair, including white and light mint on the teal card and its darker glass, reads 4.5:1 (tested in `tests/mobile-design.test.ts`).
- **Type.** Plus Jakarta Sans (SIL OFL, `assets/fonts/PlusJakartaSans-*.ttf`; covers Vietnamese) in 400/500/600/700/800; 800 and 900 use the ExtraBold file. Headings are heavy: greeting 30, sections 18, the ring clock 46, figures 22–26; body 15, dense 14, captions 13. Nothing under 13 px; tabular figures for time, money and counts.
- **Shapes and depth.** Pill buttons, chips and shortcut pills; inputs and icon squares 14–16; cards 24, the attendance card 28, sheets 28. Cards rest on a soft teal-tinted shadow instead of a border.
- **Hôm nay.** A two-line greeting that follows the shift status, then one white attendance card: the day ring (`components/home/DayRing.tsx`, 07:30 → 17:30 with the lunch break shown) around the clock — the time now before the shift, the time worked during it — the shift window, GPS / points / sync chips, and the main action. Starting a shift is a slide (`components/home/SlideToStart.tsx`, completes at 85 %; screen readers get a plain button with an "activate" action and its disabled state); the other actions stay buttons. Shortcuts scroll sideways as pills.
- **Ca làm.** The open shift is the teal card with a radar spreading from the corner while the shift runs (still on a break), the elapsed time with smaller seconds, the day bar 07:30 → 17:30 (22:00 in overtime) that grows to now when the card opens with lunch as a lighter gap, GPS signal and accuracy cells, the last fix and the network. The start card is white with the clock and the same slide.
- **Lương.** A white pill segmented control (chosen part teal, the others ink) and the part's purpose as one quiet line. The newest slip is the teal card: amount hidden as "•••••• ₫" until the eye button is pressed (per screen visit), work days, status, a white "Xem chi tiết phiếu" button and a soft mint circle drifting in the corner. Older months are short white rows with a month badge under "Các tháng trước", no amount in the list.
- **Tôi, Đăng nhập.** The avatar sits in a slowly turning dashed halo (`components/AvatarHalo.tsx`), centred on its card; the rows below stay left-aligned, every row icon in the same 40 px tinted circle. Sign-in is dark text on the mint ground with three drifting soft blobs (`components/login/LoginBlobs.tsx`), none behind the greeting; the navy band is gone.
- **Tab bar and motion.** The tab bar floats on a shadow; the current icon hops 2 px and a 5 px dot pops in under it (240 ms, back-out). The ring grows in, the slider knob nudges and its label breathes while idle, shortcut pills pop in. Native driver only, everything rests under Reduce Motion, and no animation delays an attendance action.

## Attendance app in the web's look (owner 09/11/2026) — replaced by the section above where they differ

"App khá là xấu, nó chưa đúng với web, tức là ngôn ngữ thiết kế của app đang không phải là 1 app chấm công." The app now speaks the web's Calm Enterprise language and reads as a timekeeping app first.

- **Type.** Geist, the web's own font (`assets/fonts/Geist-*.ttf`, SIL OFL from github.com/vercel/geist-font; it covers every Vietnamese letter), 400/500/600/700, loaded and applied as before (`theme/fonts.ts`). The web's scale: label 13, dense 14, body 15, card title 16, block title 18, dialog 24, page title 28, figure 26; plus the 40 px attendance clock.
- **Shapes.** The web's steps: chips 6, buttons, inputs, segments and icon squares 8, cards, blocks and tiles 12, sheets 16. Only avatars, dots and count badges are round. Flat white surfaces with a 1 px `line`; no shadow at rest.
- **Hôm nay.** A white app bar (avatar, "Chào …", the date, notifications) and then the attendance card first and largest, as in any timekeeping app: the shift and its status chip, the big clock (the time now before the shift, the time worked during it), the day rail 07:30 → 17:30 on a light track, GPS / points / sync, and the one main action as a full-width navy button (Bắt đầu ca, Check-in ảnh, Mở Ca làm…). Below: shortcuts as white tiles with the meaning's tint only on the icon square, today's work, the month in the web's tinted figure tiles, the timeline and the route. No navy band; the status bar is dark on white.
- **Ca làm and Tôi.** The open-shift instrument, the start card and the person card are the same white cards. Only Đăng nhập keeps the navy ground (the web's sign-in is navy too); `theme.hero` stays for it.
- **Tab bar.** The web's phone tab bar (`calm-tabbar.css`): flat, white, on the bottom edge with a 1 px line above; icon + 12 px label; the current tab navy with a 3 px navy mark above it.

## App v2 (owner 06/11/2026) — replaced by the section above where they differ

"Làm lại hoàn toàn giao diện app … khá đi nhưng thân thiện, có animation, dễ dùng." Built with tasteskill's app-screen route (style: pastel-consumer — soft radii, pale tints by meaning). The colours above and the web's meaning tints are unchanged; what changed is the type, the shapes, the navy band and the motion. Where this section and an older paragraph below disagree, this section wins.

- **Type.** Be Vietnam Pro (SIL OFL, `assets/fonts/`) in 400/500/600/700, loaded at boot (`services/AppFonts.ts`, at most 3 s) and applied to every `Text`/`TextInput` by weight (`theme/fonts.ts`; each weight is its own family on Android, so never stack `fontWeight` on a family). Scale: display 40/48 (the shift clock), page title 28/36, section and route 18/26, figure 22/30, large figure 28/36, body 16/24, dense 14/21, caption 13/19. Nothing under 13 px; tabular figures for money and counts; no monospace for money.
- **Navy band.** Hôm nay opens on a flat navy band (`theme.hero`): greeting, the shift clock, the day rail 07:30 → 17:30 (`components/home/ShiftRail.tsx`), GPS / points / sync and one white pill button. Ca làm, Tôi and Đăng nhập use the same navy as a card or band. Every colour on navy reads 4.5:1 (tested). White status-bar text only while such a screen is in front (`ui/LightStatusBar`).
- **Shapes.** Cards 20, figure tiles 18, inputs and inner boxes 14, buttons, chips, filters and segmented controls are pills, bottom sheet 28. Surfaces at rest are flat with a 1 px `line`; only floating things cast a shadow (tab bar, sheet, toast, the white button on navy).
- **Tab bar.** A white bar floating 10 px above the bottom edge (`navigation/TabBar.tsx`); a navy pill springs to the current tab, whose icon and label turn white. Screens pad their bottom by `TAB_BAR_HEIGHT`.
- **Motion.** Press: sink to .96, spring back with a small overshoot (Button, Card .98, AnimatedButton). Screen open: blocks rise 14 px in 320 ms with a 50 ms stagger (`ScreenReveal`). The day rail fills in 900 ms; the tab pill slides; the sheet springs up. Native driver only; everything rests under Reduce Motion and never delays an attendance action.

## Typography

(Before App v2.) Geist is the design font but is not bundled: the app uses the platform system font (no font download, Vietnamese diacritics render natively); figures use tabular numerals. Scale: page title 24/32 600, route title 18/24 600, section 16/24 600, body 14/20, body-strong 14/20 600, caption 12/16 500, overline 11/16 600 uppercase, large figure 28/36 600, amount 13/20 500. Legacy keys map onto it (`h1`=page title, `h2`=route title, `h3`=section, `caption`, `mono`=amount). Do not disable font scaling or truncate essential status explanations.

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

Assumptions: phone layouts from 360 px through tablet widths, existing navigation and route inventory, no new native dependency (App v2 adds font files only; expo-font ships with Expo and is in the 1.0.6 APK).

The app mark is the BLS HUB dragon (owner approved idea 2 on 25/12/2026): a gold dragon whose body closes into a ring, holding a lime pearl, on ink. components/brand/dragon.ts draws it and runs its motion; components/brand/LogoMotion.tsx shows it on the launch picture, Đăng nhập, Kéo để tải lại and Đã check-in. The launcher and splash PNGs are the approved set, copied as they are.

The private technical room is exposed only with a server grant plus the exact username vongoccuong and role IT. Its manual read-only probes and existing diagnostic views do not control GPS policy.

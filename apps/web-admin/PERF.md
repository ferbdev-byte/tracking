# Web graphics performance — 2026-10-25

Symptom: user reports delayed interaction and poor smoothness across the web app.

## Confirmed defect
The shared graphics engine assigned a lower currentTier after a slow FPS window, then recomputeState → getGfxState replaced it with the hardware estimate. On an 8-core/8GB fixture the effective setting remained high/DPR 2 at 30 FPS. Each useGfxQuality consumer also started a separate frame monitor. This engine is used by AppShell, login effects and dashboard 3D.

## Controlled before/after
Command from repository root: `node apps/web-admin/tests/gfx-performance.test.cjs --measure`.
Same fixture: five consumers, 61 frames at 30 FPS, approximately 2.03 seconds; fresh process, three repetitions each.

| Metric | Before (all 3 runs) | After (all 3 runs) |
|---|---:|---:|
| Monitor callbacks in the window | 305 | 61 |
| Concurrent monitor callbacks scheduled | 5 | 1 |
| Effective tier after low FPS | high (incorrect) | medium |
| Canvas DPR on a DPR-2 display | 2 | 1.5 |

The new engine retains a session-only adaptive ceiling, falls back further if two-second windows remain under 40 FPS, pauses monitoring in hidden tabs and respects explicit high/low/off choices. Existing static graphics fallback is used if auto reaches off; business UI remains usable. One monitor continues observing visible auto mode so a scene loaded later can trigger a downgrade; the old monitors stopped after their first window. The 80% callback reduction applies to the measured startup window, not total CPU or whole-session work.

| Attempt | Verdict | Reason |
|---|---|---|
| Retain adaptive tier + one shared monitor | reverted after rollout | Controlled fixture improves, but user reports global lag unchanged; not proven to be the bottleneck |
| Change GPS processing, permissions or add DB cache/indexes | not attempted | No evidence links these to the reported global interaction lag |

## Regression protection
`node apps/web-admin/tests/gfx-performance.test.cjs` guards one monitor, effective downgrade, sustained-load fallback, explicit user choice, hidden-tab suspension, final-consumer cleanup and stable 60 FPS behavior. GitHub workflow web-gfx-performance runs this fixture on relevant changes.

WebPerformance uses Next.js useReportWebVitals with a stable callback. Browser console `[PERF] web-vital` records only metric name, numeric value and rating (including LCP, INP, CLS); no URLs, DOM targets, coordinates, identity or network telemetry. `[PERF] graphics downgrade` records actual observed frame rate only when quality drops. These are local field diagnostics, not a central RUM collector or p75 alert service.

## Limits
No Chrome DevTools trace tool is connected, and the accessible production browser is not signed into the dashboard. These controlled results do not prove an INP, FPS or Core Web Vitals improvement on the user's hardware. Validate after rollout with the app graphics setting Auto and actual navigation/typing/map interactions. Global mouse-follow repaint and login mouse-move rerenders remain hypotheses; no unmeasured changes were kept for them. GPS, queues, shift rules, auth and database are untouched by this performance fix.

User field feedback after 4908ec7: still lagging as before. Revert the graphics-controller experiment; retain measurements and add working production diagnostics. The initial console.info diagnostics were stripped by next.config compiler.removeConsole; console.warn is preserved. Do not call the synthetic callback improvement a user-facing performance gain.

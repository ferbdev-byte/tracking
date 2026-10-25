# Web navigation performance — 2026-10-25

## Current symptom and evidence
User reports all pages feel delayed/jerky, especially menu navigation. The graphics-controller experiment did not improve the user's experience; turning 3D completely off also did not solve menu stutter.

In the authenticated production browser, after navigation completed, `.animate-fp-warp` retained `filter: blur(0px)`, identity scale transform and animation-fill-mode forwards over an 861×820 px content area. The transition also animated blur(3px) over that entire content area. These effects apply even when 3D is off.

## Navigation experiment
Remove full-page filter and scale. Keep a 160ms opacity/3px translation transition with no forwards fill, so the final filter and transform can return to none. The intended structural before/after budget is persistent full-content filter surfaces 1 → 0; browser verification is required after rollout. Duration is 220 → 160ms. These are rendering-property budgets, not a claimed FPS or INP speedup.

## Attempt ledger
| Attempt | Result | Verdict |
|---|---|---|
| Shared FPS monitor + persistent adaptive tier | Fixed-window synthetic fixture (five consumers, 61 frames at 30 FPS, 3 fresh processes per version): 305 → 61 callback invocations, 5 → 1 scheduled monitors, high/DPR2 → medium/DPR1.5. User says global lag unchanged; 3D off still lags on navigation. | reverted, not the demonstrated bottleneck |
| Remove blur/scale on full route content and release animation state | Authenticated baseline above; runtime follow-up pending. | candidate under verification |

The discarded graphics source and test are archived in the task's web-performance/reverted-gfx-experiment artifact. Do not call the 80% startup callback reduction an 80% improvement to the web app. Graphics engine behavior is restored to the pre-experiment version.

## Measurement and guards
WebPerformance uses Next useReportWebVitals and samples only a two-second frame/long-task window after route changes. Logs are `[PERF] web-vital` and `[PERF] route-window` with JSON containing only names/ratings or numeric timings. No account info, URLs, DOM targets, coordinates or network telemetry. console.warn survives the production compiler; the first console.info reporter was removed by next.config and was corrected.

`node apps/web-admin/tests/web-performance.test.cjs` validates bounded monitoring, click-to-frame measurement, long-task capture, hidden-tab pause, cleanup and numeric-only navigation output.
`node apps/web-admin/tests/route-transition-budget.test.cjs` enforces a full-page animation property budget (opacity/transform only), no retained forwards state and 160ms duration. A GitHub Actions workflow runs these guards. They do not replace real INP/FPS measurements or a centralized p75 RUM alert service.

## Scope and limits
Keep GPS, queues, permissions, API, DB and mobile unchanged. Do not infer that user-perceived lag is solved until runtime evidence and/or the user's same-device feedback confirms it. Accessible browser sessions and hardware differ from the user's original browser; no universal Core Web Vitals improvement is claimed.

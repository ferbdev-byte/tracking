# Mobile performance ledger

## 2026-10-25 — shared Reduce Motion preference

Scope: UI motion preference only. No GPS, queue, attendance, API or native configuration changes.

| Experiment | Baseline → result | Verdict | Evidence |
|---|---|---|---|
| Share native motion preference across consumers | 50 mounted hook consumers: 51 OS queries / 51 OS listeners → 1 query / 1 listener | Kept | Three fresh-process repetitions before and after produced identical counts |

Measurement command: `node apps/mobile/tests/motion-preference.test.cjs --measure` from the repository root. The test transpiles the actual motion module into an isolated context and counts calls at a mocked AccessibilityInfo boundary. All samples use the same 50-consumer workload and fresh module state. These counts demonstrate removal of duplicate work; they do not measure native latency, FPS, battery use or overall app speed.

The previous hook queried the OS and attached a native listener for each consumer, in addition to the module-level query/listener. The shared store keeps one native query/listener, notifies mounted consumers when the boolean changes, and releases consumer subscriptions on unmount. Imperative callers stay current even without mounted consumers. A late initial response cannot override a newer preference event; query failure retains reduced motion.

Regression guard: `node apps/mobile/tests/motion-preference.test.cjs`. It enforces the single-query/listener budget, remount behavior, updates, no notification for unchanged values, cleanup, the initial-query race and failure behavior. Existing motion lifecycle and presentation tests also remain required.

Implementation follows [React useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore) and [React Native 0.86 AccessibilityInfo](https://reactnative.dev/docs/0.86/accessibilityinfo). No dependency was added.

Remaining measurements: native startup/render traces, FPS and battery on a representative phone. No adb executable/device profiler is configured in this workspace. Browser component previews are visual evidence only. No unmeasured memoization, cache, GPS scheduling or database changes were introduced.

# Login animation optimization — 2026-10-25

Preserves globe, all dot counts, node colors, connection arcs, orbital rings, password focus speed, logo tilt/pulse and success dive. Keeps the already validated 160ms menu transition unchanged.

Deterministic before/after: invoking actual transpiled login onMouseMove 1,000 times caused 1,000 form state updates before, zero after. Pointer targets are now refs read by existing animation loops; logo updates are coalesced to the GSAP ticker, skipped when unchanged/hidden, and listener removed on unmount. Memoized globe boundary prevents form typing from reconciling its scene. Arc position arrays retain the exact original points; declarative geometry is owned/disposed by R3F instead of manual allocations during each render.

Tests: login-motion-budget and route-transition-budget pass; web tsc passes; targeted login/logo/canvas lint passes. Existing globe lint purity/immutability/any diagnostics predate this change. No FPS percentage or 60fps guarantee: IAB read-only evaluate does not expose performance.now, so a comparable live GPU frame trace was unavailable. User confirmed earlier navigation fix is smooth; retain that baseline.

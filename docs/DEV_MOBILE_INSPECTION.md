# Mobile developer inspection

Entry: Cá nhân > Phòng kỹ thuật, or the developer-only diagnostic action in Ca làm.

Authority remains server-owned: `DEV_TOOLS_ENABLED=true`, role `IT`, and the user's unique ID in `DEV_USER_IDS`. The client additionally restricts presentation to username `vongoccuong`. Other accounts use the same APK but cannot open these controls. Missing `isDeveloper` means false. Logout clears presentation and aborts pending requests.

New GPS/network/sync buttons first GET the existing guarded `/api/v1/dev/overview`. A denied/disabled endpoint prevents local inspection and closes developer access. No new server endpoint, permission grant, schema, migration or native dependency is introduced.

## Read-only checks

- GPS: foreground/background permission status, device location enabled, native task registration, local shift/policy and last recorded task callback/counts. Does not request permissions, read coordinates, take a new fix or start/stop tracking.
- Network: transport type, connection/reachability, current Socket connection and AppState. Does not expose IP, SSID, credentials or network identity. A disconnected Socket does not prove background HTTP GPS has stopped.
- Sync: pending/synced/quarantined counts, age of oldest pending point, active sync/watchdog timing, cooldown/backoff and last result/error status. Does not flush, delete, retry, unquarantine or change queue records.
- Existing server/database aggregate probes and one-sample JS timer measurement remain. A timer sample is not an FPS benchmark.
- Version display distinguishes configured app/build values from installed binary evidence; runtime/channel/update ID are also displayed.

Inspection is on demand; no new polling loop or telemetry upload is added. Measurements require an online authorization check. GPS task registration is not proof that Android is delivering locations when the screen is locked.

## Verification

- Mobile developer tools/access tests: rejection before device reads, server denial, cancellation, no ordinary-user request, aggregate-only rendering.
- Device probe test: permissions and unknown network states, queue counts, exclusion of raw error messages, coordinates, IP/SSID.
- API developer access/routes: 15 tests, including IT outside allowlist, wrong role inside allowlist, empty allowlist and disabled feature.
- Isolated build-7 source TypeScript and scoped ESLint passed.

This change does not implement office geofence/Wi-Fi attendance admission or approved business trips. Those are a separate business-policy change pending confirmation.

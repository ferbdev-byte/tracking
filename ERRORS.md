# LỊCH SỬ LỖI (ERRORS LOG)

## [2026-10-05 13:45] - Module not found: Can't resolve @/lib/api

- **Type**: Agent Error (Execution Error)
- **Severity**: High
- **File**: `apps/web-admin/src/components/SettingsModal.tsx:6`
- **Agent**: Jarvis
- **Root Cause**: The component imported an 'api' module that does not exist in this project. The project uses authFetch instead.
- **Error Message**: 
  ```
  Module not found: Can't resolve '@/lib/api'
  ```
- **Fix Applied**: Replaced the import with `authFetch` from `lib/auth` and updated the `axios` logic to `fetch` API logic. Created missing `SocketProvider.tsx`.
- **Prevention**: Double check existing patterns for data fetching (`authFetch` vs `axios`) before scaffolding components. Search codebase for examples first.
- **Status**: Fixed

---

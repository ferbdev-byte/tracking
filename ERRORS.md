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

## [2026-10-06 19:15] - TrackingScreen Syntax Error During UI Injection

- **Type**: Agent
- **Severity**: High
- **File**: \pps/mobile/src/screens/TrackingScreen.tsx\
- **Agent**: Jarvis
- **Root Cause**: Thay thế nhầm block mã nguồn. Thay vì chỉ ghi đè block JSX của \TrackingScreen\, lệnh đã vô tình xóa đi toàn bộ logic hooks (từ dòng 77 trở đi) vì tìm kiếm sai keyword \if (isCheckingIn)\.
- **Error Message**: 
  \\\
  Unexpected token, expected \
\ (392:0)
  \\\
- **Fix Applied**: Khôi phục lại từ bản backup, tìm đúng \lastIndexOf('if (isCheckingIn)')\ và ghi đè phần render.
- **Prevention**: Khi thay thế code tự động bằng script, không dùng \indexOf\ cho các từ khóa phổ biến mà phải tìm chính xác index bằng regex chuyên sâu hoặc AST parser.
- **Status**: Fixed

---

## [2026-10-18 17:47] - Graphify MCP Missing Dependency ModuleNotFoundError

- **Type**: Integration
- **Severity**: Medium
- **File**: site-packages/graphify/serve.py
- **Agent**: Jarvis
- **Root Cause**: graphify-mcp yeu cau module mcp (mcp.server.stdio) nhung moi truong Python 3.13 chi moi cai graphifyy ban core ma chua co extra dependencies [mcp].
- **Error Message**: 
  `
  ModuleNotFoundError: No module named 'mcp'
  ImportError: mcp not installed. Run: pip install "graphifyy[mcp]"
  `
- **Fix Applied**: Da thuc thi cai dat pip install "graphifyy[mcp]" thanh cong; kiem tra import mcp va lenh graphify-mcp.exe hoat dong chuan xac.
- **Prevention**: Luon cai dat goi voi optional dependency graphifyy[mcp] khi su dung tinh nang Model Context Protocol (MCP).
- **Status**: Fixed

---

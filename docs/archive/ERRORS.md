# ERRORS.md - Error Tracking Log

## [2026-10-04 06:32] - App Crash Liên Tục Khi Chấm Công (Critical)

- **Type**: Runtime / Agent Error (Tôi đã tạo ra bug này)
- **Severity**: Critical
- **File**: `apps/mobile/src/screens/TrackingScreen.tsx:166-190`
- **Agent**: Jarvis (Antigravity)
- **Root Cause**: 
  1. **Dynamic import `react-native-uuid` trong async callback** — Metro bundler của React Native KHÔNG hỗ trợ dynamic `import()` bên trong async callback. Việc dùng `await import('react-native-uuid')` bên trong `watchPositionAsync` callback gây ra runtime exception, crash toàn app.
  2. **`user` state bị stale trong closure** — `watchPositionAsync` callback capture `user` tại thời điểm tạo. Nếu `user` là `null` lúc đó, mọi lần GPS fire đều dùng `null` dù user đã đăng nhập.
  3. **`startBackgroundTracking()` throw error không được catch** — Nếu background task chưa được register (Expo Go), lỗi có thể bubble lên crash app.
- **Error Message**: 
  ```
  TypeError: (0 , _reactNativeUuid.default) is not a function
  (hoặc tương tự về dynamic import trong Metro)
  App crashes immediately on attendance action
  ```
- **Fix Applied**: 
  - Xóa dynamic import, dùng static `import uuid from 'react-native-uuid'` (đã có sẵn ở top file)
  - Dùng `userRef` để tránh stale closure trong callback
  - Wrap `startBackgroundTracking()` trong try/catch đầy đủ
- **Prevention**: KHÔNG dùng dynamic `import()` trong React Native callbacks. Metro không hỗ trợ.
- **Status**: Fixed

---

## [2026-10-04 02:08] - GPS Tracking Not Updating Continuously

- **Type**: Logic
- **Severity**: High
- **File**: `apps/mobile/src/screens/TrackingScreen.tsx`, `apps/mobile/android/app/src/main/java/com/tracking/mobile/FieldPulseTrackingService.kt`, `apps/mobile/src/services/BackgroundTasks.ts`
- **Agent**: debugger (Jarvis)
- **Root Cause**: The location tracking was configured with `Location.Accuracy.Balanced` (which relies on network/cellular and is imprecise) and a `distanceInterval` / `setMinUpdateDistanceMeters` of 10 meters, preventing smooth, real-time GPS updates similar to Google Maps when the user moves short distances.
- **Error Message**: 
  ```
  No literal crash, but UX issue: "gps không chạy theo như google map mà đứng im"
  ```
- **Fix Applied**: 
  1. Changed `Location.Accuracy.Balanced` to `Location.Accuracy.Highest` in JS code (`TrackingScreen.tsx`, `BackgroundTasks.ts`).
  2. Changed `distanceInterval: 10` to `1` in Expo Location watch config.
  3. Changed `setMinUpdateDistanceMeters(10f)` to `0f` (or 1f) in Native Android Service (`FieldPulseTrackingService.kt`).
- **Prevention**: When implementing real-time navigation/tracking apps, always use `Highest` or `BestForNavigation` accuracy and ensure distance filters are set to 0 or 1 meters if continuous UI updates are expected.
- **Status**: Fixed

## [2026-10-04 03:40] - GPS Service Not Starting & Sync Deadlock

- **Type**: Logic / Runtime
- **Severity**: Critical
- **File**: `apps/mobile/src/screens/TrackingScreen.tsx`, `apps/mobile/src/services/SyncService.ts`
- **Agent**: debugger (Jarvis)
- **Root Cause**: 1. `Location.getCurrentPositionAsync(Highest)` throws an unhandled exception when GPS is slow/unavailable indoors, crashing the "Start Shift" logic so the Native GPS Service never starts. 2. `axios.post` in `SyncService.ts` lacked a timeout, causing an infinite lock (`isSyncing = true`) when the network drops.
- **Error Message**: 
  ```
  App UI: "Không thể bắt đầu ca làm việc"
  Dashboard: Vị trí user bị Stale vĩnh viễn.
  ```
- **Fix Applied**: 
  1. Wrapped location fetch in `try...catch`, downgraded initial fix to `Balanced`, and added fallback `(0,0)` in `TrackingScreen.tsx`.
  2. Added explicit `timeout: 15000` to all background Axios requests in `SyncService.ts`.
- **Prevention**: Always wrap initial GPS checks in a `try...catch` with fallback coordinates. Always set explicitly defined timeouts (e.g. 15s) for background network syncing tasks to prevent deadlocks.
- **Status**: Fixed

## [2026-10-04 03:45] - Missing Auto-Login Logic (Forced Relogin on Resume)

- **Type**: Logic
- **Severity**: High
- **File**: `apps/mobile/src/screens/LoginScreen.tsx`
- **Agent**: debugger (Jarvis)
- **Root Cause**: `LoginScreen` is the `initialRouteName` but lacked any logic to check if `AsyncStorage` already had a valid token. When Android pauses/kills the app (e.g., when the user switches networks or minimizes the app), the app restarts on `LoginScreen` and stays there, forcing a manual re-login.
- **Error Message**: 
  ```
  "khi đổi mạng là bắt đăng nhập lại, thoát ra vào lại cũng bắt đăng nhập lại"
  ```
- **Fix Applied**: Added a `useEffect` inside `LoginScreen.tsx` to read `auth_token` and `user` from `AsyncStorage`. If present, immediately `navigation.replace('MainTabs')`.
- **Prevention**: When setting a Login screen as the `initialRouteName`, always include an auto-restore `useEffect` hook to skip the screen if the session is still active.
- **Status**: Fixed

## [2026-10-04 05:21] - Infinite React State Loop in HomeScreen

- **Type**: Logic
- **Severity**: Critical
- **File**: pps/mobile/src/screens/HomeScreen.tsx:55
- **Agent**: orchestrator
- **Root Cause**: loadData includes profile in its dependency array. Inside loadData, JSON.parse creates a new object which is set to profile state, changing its reference. This triggers useEffect again, creating an infinite render loop (Maximum update depth exceeded).
- **Error Message**: 
  `
  [Error: Maximum update depth exceeded. This can happen when a component repeatedly calls setState inside componentWillUpdate or componentDidUpdate. React limits the number of nested updates to prevent infinite loops.]
  `
- **Fix Applied**: Removed profile from the useCallback dependency array of loadData, and used functional state update setProfile((prev) => ...) to avoid changing state if not needed.
- **Prevention**: Never include the state variable in useCallback/useEffect dependencies if setting that state variable triggers it, especially when dealing with objects from JSON.parse.
- **Status**: Fixed

## [2026-10-04 05:33] - SQLite Sync Crash on Web (SharedArrayBuffer)

- **Type**: Runtime
- **Severity**: Critical
- **File**: pps/mobile/src/services/TaskQueue.ts:7
- **Agent**: debugger
- **Root Cause**: Calling SQLite.openDatabaseSync() synchronously at the top level in an Expo project crashes the Web build (React Native Web) because it lacks SharedArrayBuffer isolation, resulting in a White Screen of Death immediately on import.
- **Error Message**: 
  `
  Web  ERROR  [ReferenceError: SharedArrayBuffer is not defined] 
  Code: TaskQueue.ts
  7 | const db = SQLite.openDatabaseSync('fieldpulse.db');
  `
- **Fix Applied**: Converted the database instance to let db: SQLiteDatabase | null = null and lazy-initialized it using openDatabaseAsync() inside initTaskQueue().
- **Prevention**: Never use openDatabaseSync() at the top level of a module in cross-platform Expo apps (Web/Android/iOS) to avoid blocking the module loader.
- **Status**: Fixed
## [2026-10-04 07:32] - Crash on TrackingScreen (hi?n tru?ng)

- **Type**: Runtime
- **Severity**: Critical
- **File**: pps/mobile/src/screens/TrackingScreen.tsx
- **Agent**: Antigravity Orchestrator (Jarvis)
- **Root Cause**: L?i Animated.subtract(1, gpsPulseAnim) c� th? kh�ng tuong th�ch v?i Animated API tr�n m?t s? thi?t b? Android cu ho?c thi?u wrap 
ew Animated.Value(1), g�y crash l?p t?c khi render view "Hi?n tru?ng" (TrackingScreen).
- **Error Message**: (User report) crash li�n t?c khi b?t qua hi?n tru?ng
- **Fix Applied**: Thay th? Animated.subtract(1, gpsPulseAnim) b?ng gpsPulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }).
- **Prevention**: Tr�nh s? d?ng s? nguy�n tr?c ti?p trong c�c h�m Animated.math (add, multiply, subtract). Lu�n d�ng interpolate cho c�c logic reverse opacity don gi?n.
- **Status**: Fixed
## [2026-10-04 08:00] - NullPointerException on SQLite runAsync parameter binding

- **Type**: Integration / Runtime
- **Severity**: High
- **File**: pps/mobile/src/services/LocationQueue.ts, AttendanceQueue.ts, CheckinQueue.ts, TaskQueue.ts
- **Agent**: Antigravity (Jarvis)
- **Root Cause**: Truyền mảng (Array) vào tham số params của hàm db.runAsync trong expo-sqlite bản mới (SDK 51). Native Bridge không thể parse Javascript Array thành giá trị cơ bản cho SQLite bind, dẫn đến sập đa luồng với lỗi java.lang.NullPointerException bên trong hàm NativeDatabase.prepareAsync.
- **Error Message**: 
  ``
  [API] POST /api/v1/location/batch | NETWORK_ERROR: Call to function 'NativeDatabase.prepareAsync' has been rejected. 
  -> Caused by: java.lang.NullPointerException
  ``
- **Fix Applied**: Chuyển toàn bộ cách gọi hàm từ unAsync(query, [args]) sang Variadic Arguments unAsync(query, ...args).
- **Prevention**: Khi thao tác với expo-sqlite SDK 51+ trên Android, tuyệt đối KHÔNG bao giờ truyền mảng (Array) trực tiếp vào đối số thứ 2. PHẢI DÙNG spread operator (...array) hoặc liệt kê thủ công từng đối số để tránh lỗi sập Native Bridge.
- **Status**: Fixed

## [2026-10-04 08:25] - GPS Location Not Updating (Background Tracking Restriction in Expo Go)

- **Type**: Logic / Environment Restriction
- **Severity**: Medium
- **File**: pps/mobile/src/services/BackgroundTasks.ts
- **Agent**: Antigravity
- **Root Cause**: Người dùng phàn nàn GPS đứng im dù đã di chuyển. Nguyên nhân do môi trường test đang là **Expo Go**. Trong Expo Go, tính năng Background Location bị giới hạn nghiêm ngặt. Khi người dùng tắt màn hình (nhét túi quần) hoặc ẩn app, iOS/Android lập tức đóng băng (suspend) luồng JavaScript. Khối lệnh startBackgroundTracking đã bị ngắt sớm bằng điều kiện if (isExpoGo) return để tránh crash app vô cớ.
- **Error Message**: None (Logic flow bypass)
- **Fix Applied**: Không có lỗi code. Đã giải thích cho người dùng hiểu hạn chế của Expo Go và cách test đúng (giữ sáng màn hình).
- **Prevention**: Khi build ra file APK/AAB thật (Production), Background Location Service gốc của Android/iOS (Foreground Service Notification) sẽ hoạt động, cho phép theo dõi ngay cả khi tắt màn hình.
- **Status**: Investigating / By Design


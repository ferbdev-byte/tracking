# Coverage bổ sung sau đối chiếu độc lập (mobile, 2026-11-03)

Script đối chiếu `mobile/parity/0N` ↔ `mobile/prototype/coverage-*` tìm 43 ID của mảng 01 (khung) chưa được file coverage nào nhắc tên: 41 dòng hạ tầng và 2 dòng giao diện liên-màn. Bổ sung tại đây; không đổi artboard.

| ID | Artboard | Vị trí / điều khiển | Ghi chú |
|---|---|---|---|
| MS-001, MS-002, MS-004, MS-006, MS-008, MS-010, MS-011, MS-012, MS-013, MS-014, MS-015, MS-016, MS-020, MS-030, MS-031, MS-035, MS-043, MS-045, MS-046, MS-055, MS-056, MS-146, MS-147, MS-149, MS-150, MS-151, MS-152, MS-154, MS-155, MS-156, MS-157, MS-158, MS-159, MS-160, MS-161, MS-164, MS-165, MS-169, MS-170, MS-172, MS-173 | — (hạ tầng) | `M-INFRA`: khởi động app, provider, cấu hình Expo/plugin, lưu token, migration lưu trữ, theme, hook, component dùng chung | hạ tầng — không vẽ; hệ quả hiện qua trạng thái (đăng nhập lại, offline, cập nhật) ở `MobileLogin`, `MobileSystem` |
| MS-153 | `MobileHome`, `MobileShift` | minh hoạ vị trí (`PulseOrbit`) — vẽ tĩnh; chuyển động giữ nguyên, dừng khi app ở nền | chuyển động không thể hiện trên canvas |
| MS-163 | `MobileLeave` | sheet tạo đơn › lịch "Chọn ngày" | lịch chọn ngày đã vẽ và bấm được trong artboard |

# 02 — Bảng điều khiển `/` + Nhân viên `/employees/[id]` (tiền tố `DB`) — Calm Enterprise

Ngày: 2026-11-03. Ma trận: `docs/ui-redesign/parity/02-dashboard-tracking-employees.md` (242 ID). Coverage: `docs/ui-redesign/prototype/coverage-02-dashboard.md`. Artboard: `Dashboard`, `Employee`, `DashboardMobile`. Quy tắc: `_RULES.md` (kể cả §0b Ponytail).

## 1. File đã thêm / sửa (tất cả trong `apps/web-admin`)

| Loại | File | Nội dung |
|---|---|---|
| **Thêm** | `src/components/calm/dashboard/calm-dashboard.css` | Toàn bộ khung Calm của mảng: nguyên tử (`calm-card/-input/-seg/-tabs/-icon-btn/-kv/-details`), hero một hàng, 4 tile KPI, bố cục 2 cột ≥1024 px (`display:contents` + `order` để mobile xếp hero → bản đồ → KPI → panel → cảnh báo), panel 3 tab, dòng nhân viên/nhóm/feed, hộp bản đồ (chỉ khung), card cảnh báo, dialog dùng chung, nội dung drawer, trang EMP, dock phát lại, bảng tọa độ; chạm ≥44 px (`pointer: coarse`), `prefers-reduced-motion`. |
| **Thêm** | `src/components/calm/dashboard/dashboardLogic.ts` | Logic thuần test được: `isForbiddenTrackingError` (đọc chuỗi lỗi sẵn có của hook, chỉ 403), `toggleActivityTab`, `STATUS_FILTER_OPTIONS` (5 nhãn nguyên văn), `trackingTone`, `trackingDotColor`, hằng khóa `fp.dashboard.activityPanel.v2`. |
| **Thêm** | `src/components/calm/dashboard/CalmPortal.tsx` | Đưa lớp phủ/drawer ra `document.body` trong `<div class="fp-calm">` (nằm trên rail z 3000 và tab bar mobile); render tại chỗ khi SSR/test. |
| **Thêm** | `src/components/calm/dashboard/CalmDialog.tsx` | Modal dùng chung 3 chỗ (Bảng cảnh báo, Ảnh Check-in, Hồ Sơ Nhân Sự): `role="dialog" aria-modal aria-labelledby`, X có aria-label, Esc / bấm nền tùy chọn, focus vào/trả về. |
| Sửa | `src/app/page.tsx` | Gỡ `fp-legacy`; **mọi state/handler/memo/effect giữ nguyên** (4 `useMemo` có `now` trong deps đúng dạng test tĩnh); bố cục Calm; panel trái 3 tab (`role=tablist`); drawer nhân viên giữ nguyên chuỗi lớp đóng `pointer-events-none invisible delay-300 lg:visible lg:delay-0` + thêm Esc + portal; engine switcher về góc bản đồ; StateBlock "Không có quyền" khi 403. |
| Sửa | `src/components/dashboard/KpiStrip.tsx` | Markup 4 tile Calm giảm nhấn; cùng aria-pressed/title/nhãn số/hover→hero/stagger; `TiltCard maxTilt 3`. |
| Sửa | `src/components/dashboard/DashboardUI.tsx` | `getLastSeenText`/`getTrackingBadge` giữ nguyên (thêm `tone`); `EmployeeRow`/`EmployeeAvatar`/`StatusDot` theo Calm; `EmptyState` → `StateBlock`; `ConnectionPill` giữ export (không render, DB-H03). |
| Sửa | `src/components/dashboard/EmployeeList.tsx` | Rỗng → `StateBlock`; rỗng có lọc = chip gợi ý + "Xóa toàn bộ bộ lọc" (không còn `LucianEmptySearchState`); skeleton/pull-to-refresh giữ. |
| Sửa | `src/components/dashboard/ActivityFeed.tsx` | Thành tab; bỏ nút X (gộp vào chuyển tab); mọi nhãn/sự kiện/chip ảnh giữ. |
| Sửa | `src/components/dashboard/LocationGroupList.tsx` | Logic nhóm/lọc nguyên văn; markup Calm, `aria-expanded` nhóm. |
| Sửa | `src/components/dashboard/AlertAssistant.tsx` (+`.module.css` màu vệt) | 7 quy tắc, fetch, poll, sort, tóm tắt **nguyên văn** (dòng 88–387); markup card + modal qua `CalmDialog`; bỏ emoji ✨. |
| Sửa | `src/components/dashboard/NetworkTerrainHero.tsx` | Chỉ phần hàng tiêu đề (dòng 805–865): card Calm một hàng; nhãn nút "Hiện không gian 3D"/"Thu gọn" theo artboard; logic `fp_hero_collapsed`, `innerHeight<900`, `resize`, canvas guard nguyên. |
| Sửa | `src/components/EmployeeDetailModal.tsx` | Mọi fetch/alert/confirm/timeline nguyên; markup drawer Calm; một nút chân "Xem lộ trình / Chi tiết". |
| Sửa | `src/components/CheckinPhotoModal.tsx` | Fetch/thông điệp nguyên; dùng `CalmDialog` (Esc/nền đóng, X aria-label). |
| Sửa | `src/components/LocationDataTable.tsx` | Fetch/phân trang **nguyên (kể cả DB-360)**; `formatDelay` tách thuần; chip Calm; `overflow:auto`. |
| Sửa | `src/components/RouteReplayControl.tsx` | Cùng nhãn/aria; màu Calm; nút "Xem toàn bộ" là duy nhất (DB-317 gộp). |
| Sửa | `src/app/employees/[id]/page.tsx` + `RouteWorkspace.module.css` | Gỡ `fp-legacy`; mọi fetch/socket/`adminToken`/`?date=&map=` nguyên; markup Calm; modal Hồ Sơ Nhân Sự qua `CalmDialog` (nền/Esc không đóng); 403 `/history` → StateBlock "Không có quyền"; bỏ nút nổi "Xem toàn bộ" (gộp vào dock). |
| **Thêm** test | `tests/calm-dashboard.test.ts`, `tests/calm-employee.test.ts` | Render thật (`react-dom/server` + mock module) + grep hợp đồng tĩnh; đã thêm vào `package.json` `test`. |
| Không đổi | `src/hooks/*`, `src/lib/*`, `Map.tsx`, `GeofenceLayer.tsx`, `HistoryMap.tsx`, `AnimatedEmployeeMarker.tsx`, `map/*`, `WebPerformance.tsx`, `ui/map.tsx` | Bản đồ, marker, popup, geofence, Leaflet-Draw, tween, privacy, socket — giữ 100 %. |

Viết tắt bên dưới: **P** `src/app/page.tsx` · **E** `src/app/employees/[id]/page.tsx` · **KPI** `dashboard/KpiStrip.tsx` · **DUI** `dashboard/DashboardUI.tsx` · **EL** `dashboard/EmployeeList.tsx` · **AF** `dashboard/ActivityFeed.tsx` · **LGL** `dashboard/LocationGroupList.tsx` · **AA** `dashboard/AlertAssistant.tsx` · **HERO** `dashboard/NetworkTerrainHero.tsx` · **DRW** `EmployeeDetailModal.tsx` · **PH** `CheckinPhotoModal.tsx` · **TBL** `LocationDataTable.tsx` · **DOCK** `RouteReplayControl.tsx` · **DLG** `calm/dashboard/CalmDialog.tsx` · **LOGIC** `calm/dashboard/dashboardLogic.ts` · **CSS** `calm/dashboard/calm-dashboard.css` · **HOOK** `hooks/useRealtimeTracking.ts` (không sửa) · **T1** `tests/calm-dashboard.test.ts` · **T2** `tests/calm-employee.test.ts` · **GN** = giữ nguyên hành vi.

## 2. Ánh xạ ma trận → code (242 ID)

### §4.A Khung, tải dữ liệu, làm mới
| ID | Trạng thái | Chỗ trong code mới | Test bảo vệ | Ghi chú |
|---|---|---|---|---|
| DB-001 | GN | HOOK `fetchInitialState` (không sửa); P:133 | `tracking-reconciliation` | |
| DB-002 | GN | HOOK/`operationalCache` (không sửa) | `operational-cache-real` | |
| DB-003 | ĐANG HỎNG — giữ | P:587 `isForbidden` chỉ bắt **403** (LOGIC:16); 500/khác vẫn trông như rỗng | T1 (1) | Theo yêu cầu điều phối: 403 → StateBlock, còn lại giữ hiện trạng |
| DB-004 | GN | HOOK `useVisibilityInterval(…,15_000)` | `tracking-reconciliation` | |
| DB-005 | GN | HOOK socket `reconnect` | — | |
| DB-006 | ĐỔI CHỖ | P:28 `LastUpdateBar` → đầu panel trái (P:632); Chip "Cập nhật lúc" + nút `aria-label="Làm mới dữ liệu"` disabled khi loading | T1 (10) | |
| DB-007 | CLARIFY — giữ | HOOK:357 `Notification.requestPermission()` | — | Không thêm mục menu |
| DB-008 | GN | P:143 `useTrackingPrivacyClock(60_000)` | `tracking-privacy-cutoff` | |
| DB-009 | GN | P:822 `role="status"` "Định vị đang tạm dừng…" (CSS `.calm-db-privacy`) | T1 (10) | |
| DB-010 | CLARIFY — giữ | P:150–186 (nguyên văn) | T1 (10) `'fp_map_engine'` | |
| DB-011 | GN | P:828–855 seg `aria-label="Chọn engine bản đồ"` góc dưới phải bản đồ, cùng điều kiện `showEngineSwitcher` (P:188), cùng `title` | T1 (10) | Vị trí theo artboard |
| DB-012 | GỘP | P:205 `selectTab` + tab "Hoạt động" (P:664); vẫn ghi `fp.dashboard.activityPanel.v2` và phát `resize` ×2 | T1 (1,10) | Khóa chỉ ghi, không đọc để chọn tab (Danh sách luôn mặc định — DB-090) |
| DB-013 | ĐANG HỎNG — giữ | P:250 listener `toggle-activity-feed` → `toggleActivityTab` (LOGIC:22) | T1 (1,10) | |
| DB-014 | GN | P:257 `select-dashboard-employee` + kiểm cửa sổ GPS | T1 (10) | |
| DB-015 | GN | P:558 `innerWidth < 1024` → `#dashboard-scroll` scrollTo | T1 (10) | |
| DB-016 | ĐỔI CHỖ | CSS:157–177 (2 cột ≥1024: panel 340 / cột phải; mobile xếp chồng); drawer P:871–888 (420 px lg / 45 vh) | `bottom-tab-bar` (3) | Hoạt động thành tab |
| DB-017 | GN | P:576 `useSurfaceMotion`, P:582 `animateStagger('.dashboard-panel')` | — | |
| DB-018 | GN | P:62 `MapLoading` "Loading Map…"/"Loading MapLibre…"; hero/drawer/ảnh `dynamic` | — | |

### §4.B Hero 3D
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-030 | GN | HERO:811–822 hàng 32 px, ScrambleText 1200 ms, chấm xanh | T1 (10) | |
| DB-031 | GN | HERO:777–790 toggle + `fp_hero_collapsed` + `innerHeight<900` + `resize`; nút HERO:826 `aria-expanded` | T1 (10) | Nhãn theo artboard: "Hiện không gian 3D"/"Thu gọn" (hôm nay "Mở 3D") |
| DB-032 | GN | HERO:847–859 `SceneCanvas` + `hoveredKpi` | — | |
| DB-033 | GN | HERO:843 `StaticHorizonSvg` khi `tier==='off'`/reduced | — | |
| DB-034 | GN | HERO:766 `setBannerCanvasActive`; dashboard không còn mount `EmptyState3D` → tối đa 1 canvas vẫn đúng | — | |
| DB-035 | GN | `SH-GFX` (rail) — ngoài mảng | — | |
| DB-036 | GN | `WelcomeOverlay` (AppShell) — ngoài mảng | — | |
| DB-037 | GN | `SceneCanvas` (không sửa) | — | |

### §4.C KPI
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-040 | CLARIFY — giữ | P:399 đếm mọi nhân viên; KPI:22 tile "Vào ca" `title="Lọc nhân viên vào ca"` | `tracking-status-time` (6), T1 (2) | |
| DB-041 | GN | KPI:23 | T1 (2) | |
| DB-042 | GN | KPI:24 + `is-warn` khi >0 | T1 (2) | |
| DB-043 | CLARIFY — giữ | KPI:25 + `is-danger` khi >0; đếm `else` P:408 | T1 (2) | |
| DB-044 | GN | KPI:113 `LucianRollingNumber` (aria-live, reduced-motion) | T1 (2) | |
| DB-045 | GN (giảm nhấn) | KPI:88 `TiltCard maxTilt={3}` không glow | — | |
| DB-046 | GN | KPI:59 `animateStagger('.kpi-card-wrapper')` | — | |
| DB-047 | GN | P:336 `baseMarkerList` + P:108 `createFallbackMarker`; bản đồ nhận `liveMarkers` không lọc (P:803/812) | `tracking-status-time` (6) | |

### §4.D Trợ lý cảnh báo
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-060 | GN | AA:494–528 card `aria-labelledby`, h2 "Trợ lý AI", Chip `aria-label="{n} cảnh báo"`, "Đang quét..." + 2 skeleton `aria-busy` | T1 (7) | Bỏ ✨ (quy ước không emoji) |
| DB-061 | ĐANG HỎNG — giữ | AA:88 `fetchAuxData` `/leaves`, `/reports?date=` nguyên | — | |
| DB-062 | GN | AA:114 `useVisibilityInterval(…,60_000)` cache 10 s | — | |
| DB-063 | GN | AA:347–351; render AA:537 (`is-attention`/`is-ok`) | T1 (7) | |
| DB-064 | GN | AA:545–549 | T1 (7) | |
| DB-065 | GN | AA:342 sort, AA:553 `slice(0,2)` | T1 (7) | |
| DB-066 | GN | AA:518–526 "Xem hết" `title="Mở rộng danh sách cảnh báo"`, ẩn khi rỗng | T1 (7) | |
| DB-067 | GN | AA:381 `handleAlertClick` (drawer/`/leaves`); AA:463 dòng | — | |
| DB-068 | GN | AA:423 `renderActions` "Lộ trình"/"Chi tiết" (cùng title) | T1 (7) | |
| DB-069 | GN | AA:426–434 "Mở đơn" `title="Mở trang đơn xin phép"` | — | |
| DB-070 | CLARIFY — giữ | AA:203 | — | |
| DB-071 | CLARIFY — giữ | AA:218 | — | |
| DB-072 | ĐANG HỎNG — giữ | AA:291 | — | |
| DB-073 | ĐANG HỎNG — giữ | AA:243 | — | |
| DB-074 | GN | AA:265 | — | |
| DB-075 | GN | AA:324 | — | |
| DB-076 | CLARIFY — giữ | AA:308 | — | |
| DB-077 | CLARIFY — giữ | AA:169 `isAdminRole` | T1 (7) | |
| DB-078 | GN | AA:390 chip Cao/Vừa/Tin; AA:400 icon theo loại, mặc định AlertCircle | T1 (7) | |
| DB-079 | GN (+Esc/focus) | AA:561 `CalmDialog` "Bảng cảnh báo thông minh", chip đếm, tóm tắt, dòng đầy đủ (tên, `#mã`, phòng, lý do, mức, nút), bấm → hành động + đóng; nền đóng; rỗng AA:581 | DLG:51/71 | Esc + focus theo chuẩn SH-SUP (bổ sung cho phép) |
| DB-080 | GN | DLG X `aria-label="Đóng bảng cảnh báo"` (AA:565) + chân "Đóng" (AA:572) | — | |
| DB-081 | CLARIFY — giữ | AA:570 "Tự làm mới mỗi 30 giây" | — | |
| DB-082 | GN | AA:501 `signalTrack`, AA:507 `statusDot` (màu Calm) | — | |

### §4.E Panel trái
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-090 | GN | P:639–649 tab "Danh sách (N)" mặc định, state không lưu | T1 (10) | |
| DB-091 | GN | P:650–659 | — | |
| DB-092 | GN | P:684–698 input `type=search` + label sr-only; lọc P:343/LGL:94 | T1 (10) | |
| DB-093 | GN | P:699–708 `aria-label="Xóa tìm kiếm"` chỉ khi có chữ | T1 (10) | |
| DB-094 | GN | P:712–726 select + label "Lọc theo điểm", mọi geofence + "Khác (ngoài điểm)" | T1 (10) | Bỏ emoji 📍 |
| DB-095 | ĐANG HỎNG — giữ | LOGIC:27 5 nhãn; lọc P:368 (`ENDED` vẫn không khớp) | T1 (1) | |
| DB-096 | CLARIFY — giữ | state P:235–236 không có control | — | |
| DB-097 | GN | P:343 `filteredMarkers` (nguyên văn) | `tracking-status-time` (6) | |
| DB-098 | GN | P:416 `computeCountWithout` + P:477 gợi ý; EL:34 `FilteredEmptyState` (aria-label "Bỏ lọc …, hiển thị thêm N kết quả", title) | T1 (4) | |
| DB-099 | GN | EL:66–72 khi ≥2 gợi ý; P:549 reset (không reset nhóm) | T1 (4) | |
| DB-100 | GN | EL:44–45 / EL:109 | T1 (4) | |

### §4.F Danh sách
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-110 | GN | EL:134–151 "Cần chú ý" + Chip warn; P:389 | T1 (4) | |
| DB-111 | GN | EL:156–175 | T1 (4) | |
| DB-112 | GN | DUI:90 `EmployeeRow` `aria-pressed`, chevron, chỉ chọn khi có `emp`; cửa sổ GPS P:279 | T1 (3) | Dòng gộp "phòng · nhóm · lần cuối" (artboard) |
| DB-113 | CLARIFY — giữ | DUI:26 `getTrackingBadge` (7 nhãn nguyên) | T1 (3) | |
| DB-114 | ĐANG HỎNG — giữ | DUI:102 `staleMinutes` (NaN khi `deviceTime=''`) | T1 (3) | |
| DB-115 | GN | DUI:13 | T1 (3) | |
| DB-116 | GN | DUI:59 `EmployeeAvatar` (chấm, `is-on`, `onError`, lazy) | — | |
| DB-117 | CLARIFY — giữ | P:336/389 | `tracking-status-time` (6) | |
| DB-118 | GN | EL:97 `LucianEmployeeListSkeleton count={6}` | T1 (4) | |
| DB-119 | GN | EL:109–116 | T1 (4) | |
| DB-120 | GN | EL:122/181 `LucianPullToRefresh` | — | |

### §4.G Theo điểm
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-130 | GN | LGL:126–147 (khóa theo tên) + LGL:196–212 `aria-expanded` | T1 (6) | |
| DB-131 | GN | LGL:236–268 | T1 (6) | |
| DB-132 | ĐANG HỎNG — giữ | LGL:72–81 | T1 (6) | |
| DB-133 | GN | LGL:55–70 | — | |
| DB-134 | ĐANG HỎNG — giữ | LGL:94–120 | T1 (6) | |
| DB-135 | GN | LGL:174–186 StateBlock + LGL:159 skeleton + LGL:224 | T1 (6) | |

### §4.H Hoạt động
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-150 | GỘP | AF:36–43 tiêu đề `aria-label="Hoạt động gần đây"` + Chip; "Đang tải..."; chỉ render khi tab FEED (P:783) | T1 (5) | Nút X bỏ (= chuyển tab) |
| DB-151 | ĐỔI CHỖ | AF:58 `slice(0,25)`, `StatusDot`, giờ HH:mm; skeleton 5 | T1 (5) | |
| DB-152 | ĐỔI CHỖ | AF:60–67 tên + "(MÃ)", nút → `onSelectEmployee` (cửa sổ GPS P:279) | T1 (5) | |
| DB-153 | ĐỔI CHỖ | AF:72–135 | T1 (5) | |
| DB-154 | ĐỔI CHỖ | AF:111–122 `aria-label="Xem ảnh check-in"` | T1 (5) | |
| DB-155 | ĐỔI CHỖ | AF:155–160 StateBlock | T1 (5) | |
| DB-156 | GN | P:295 `deduplicatedActivities` | — | |

### §4.I/J/K Bản đồ, MapLibre, geofence
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-170…179, DB-181, DB-182 | GN | `Map.tsx`, `AnimatedEmployeeMarker.tsx`, `GeofenceLayer.tsx` **không sửa**; mount P:811 trong `.calm-db-map-engine` (absolute inset 0) | — | Chỉ đổi khung quanh bản đồ |
| DB-180 | ĐANG HỎNG — giữ | `Map.tsx` marker check-in; nguồn P:271 `privacyMapCheckins` | — | |
| DB-183 | GN | P:269 `liveMarkers` | `tracking-privacy-cutoff` | |
| DB-190…199 | GN/GỘP | `map/MapLibreDashboard.tsx`, `ui/map.tsx` không sửa; mount P:802 | — | |
| DB-210…213 | CLARIFY — giữ | `GeofenceLayer.tsx`/`Map.tsx` không sửa (Leaflet-Draw vẫn hiện cho mọi người) | — | |
| DB-214 | GN | `lib/geoUtils` | `geo-utils` | |
| DB-215 | GN | server | — | |

### §4.L Gộp dữ liệu hook
| ID | Trạng thái | Chỗ | Test |
|---|---|---|---|
| DB-200, DB-201 | GN | HOOK không sửa | `tracking-marker-race`, `tracking-reconciliation` |
| DB-202 | CLARIFY — giữ | HOOK:317 | — |
| DB-203 | CHƯA CÓ UI | không thêm (`dashboardStats` không destructure ở P) | — |
| DB-204 | ĐANG HỎNG — giữ | HOOK:316 | — |

### §4.M Drawer nhân viên
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-220 | GN (+Esc) | P:871–888 frame (420 lg / 45 vh, cùng chuỗi lớp đóng), `open={drawerOpen}` chỉ trong cửa sổ GPS, P:288 tự đóng; P:565 Esc; DRW:216 `role="dialog" aria-modal aria-label` | `bottom-tab-bar` (3), T1 (8,10) | Portal ra body → sheet mobile không còn dưới tab bar |
| DB-221 | GN | DRW:224–248 avatar, tên, `MÃ • vai trò`, X `aria-label="Đóng"` | T1 (8) | |
| DB-222 | CLARIFY — giữ | DRW:21 `getTrackingBadge` + DRW:256 banner, "Cập nhật: Ns trước", chip STALE | T1 (8) | |
| DB-223 | GN | DRW:274–281 | T1 (8) | |
| DB-224 | CLARIFY — giữ | DRW:60 fetch; DRW:284–320 (chip n/2, "Tháng:", "Chuẩn: N công", "Đang tải dữ liệu ngày nghỉ...", lỗi) | T1 (8,10) | |
| DB-225 | GN | DRW:323–353 | — | |
| DB-226 | CLARIFY — giữ | DRW:110 `confirm()` gốc + `alert()`; nút DRW:339–349 `title="Xóa ngày nghỉ"` + aria-label có ngày | T1 (10) | |
| DB-227 | GN | DRW:357–366 | — | |
| DB-228 | CLARIFY — giữ | DRW:85 `alert()`; form DRW:371–407 (min/max/required, "Ghi chú (tùy chọn)", "Thêm", ẩn khi đủ 2) | — | |
| DB-229 | GN | DRW:417–430 | T1 (8) | |
| DB-230 | ĐANG HỎNG — giữ | DRW:207–211 (`WORKING`/`ENDED`/khác) + DRW:433–444 | T1 (8) | |
| DB-231 | GN | DRW:449–465 | T1 (8) | |
| DB-232 | GN | DRW:468–489 | T1 (8) | |
| DB-233 | GN | DRW:131–159 fetch `/history?date=` + Abort; DRW:493–527 skeleton/lỗi/rỗng/mới nhất trước (DRW:184) | T1 (8,10) | |
| DB-234 | GỘP | DRW:512–521 "Xem ảnh" → DRW:543 `CheckinPhotoModal` (cùng component) | — | |
| DB-235 | GỘP | DRW:532–541 một Link "Xem lộ trình / Chi tiết" → `/employees/<id>?date=<hôm nay>` | T1 (8) | |
| DB-236 | GN | DRW:186–200 GSAP stagger, bỏ khi reduced | — | |

### §4.N Modal ảnh
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-240 | GN | PH:27–59 (`/files/checkins/:id/url`, URL tương đối + API_URL) | — | |
| DB-241 | GN (+Esc/nền) | PH:88 `CalmDialog` "Ảnh Check-in", X `aria-label="Đóng ảnh check-in"`, "Đang tải ảnh...", "Lỗi tải ảnh" + 4 thông điệp + "Thử tải lại", ảnh 60 vh, lỗi ảnh 2 câu | T1 (9) | |

### §4.O Realtime · §4.P Quyền riêng tư
| ID | Trạng thái | Chỗ | Test |
|---|---|---|---|
| DB-260…267 | GN | HOOK không sửa | `tracking-marker-race`, `background-presence`, `socket-presence` |
| DB-268 | CLARIFY — giữ | E:290–325 socket thứ hai `io(API_URL,{auth})`, `user_locations_batch`, `new_checkin`, `close()` | T2 (4) |
| DB-250…253, DB-257, DB-258 | GN | `lib/shiftPrivacy`, `lib/trackingPresence`, HOOK không sửa; P:269/271/288/343 | `tracking-privacy-cutoff`, `shift-lifecycle-web`, `background-presence` |
| DB-254…256 | GN | server | — |

### §4.Q Trang nhân viên
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-300 | CLARIFY — giữ | E:208–285 `fetchHistory` (history + route song song, bỏ phản hồi cũ, 3 thông điệp) | T2 (4) | Thêm nhánh 403 → sentinel (DB-C11) |
| DB-301 | GN | E:255–275 accounts/departments/teams/roles dung thứ lỗi | — | |
| DB-302 | GN | E:568 `StateBlock kind="error"` + "Thử lại" | T2 (4) | |
| DB-303 | GN | E:549–558 skeleton 4 thẻ + khối (`aria-busy`) | — | |
| DB-304 | GN | E:442–468 link `aria-label="Về bảng điều khiển"`, avatar, "Lộ trình trong ngày", h1, `#MÃ • username` | T2 (4) | |
| DB-305 | CLARIFY — giữ | E:459–467 nút `aria-label="Chỉnh sửa hồ sơ"` không kiểm quyền | T2 (4) | |
| DB-306 | ẨN THEO QUYỀN | E:472–483 chỉ khi `employeeOptions.length > 1` | T2 (4) | |
| DB-307 | GN | E:487–491 seg `aria-pressed` | T2 (4) | |
| DB-308 | GN | E:494–513 luôn hiện, cùng title, ghi `fp_map_engine` | T2 (4) | |
| DB-309 | GN | E:517–541 "Ngày trước"/`type=date` (`max`, aria)/"Ngày sau" disabled; E:369 `selectDate` → `router.replace(?date=&map=)` | T2 (4) | |
| DB-310 | GN | E:546 | T2 (4) | |
| DB-311 | GN | E:572–580 `<details>` đóng mặc định, "—" khi rỗng | T2 (4) | |
| DB-312 | GN | E:583–600; E:344 Haversine | T2 (4) | |
| DB-313 | GN | E:603–663 cũ nhất trước (E:367), `role=button`/Enter/Space, `aria-pressed` mốc đang chọn, "Độ chính xác: N.Nm", "Xem ảnh", rỗng "Chưa có hoạt động nào" | T2 (4) | |
| DB-314 | GN | E:667–703 `<details onToggle>` mount sau lần mở đầu (`showGpsDetails &&`) | T2 (4) | |
| DB-315 | CLARIFY — giữ | E:675–697 8 số lẻ, "± N.N m", Device Time, "COPY TỌA ĐỘ" + `alert('Đã copy tọa độ!')` | T2 (4) | |
| DB-316 | GN | E:700 | T2 (4) | |
| DB-317 | GỘP | nút nổi bỏ; dock DOCK:23 "Xem toàn bộ" (HistoryMap/MapLibreRoute đã truyền `onFitRoute`) | T2 (2,4) | |
| DB-318 | GN | E:426–433 | T2 (4) | |
| DB-319 | GỘP | E:648–660 → `CheckinPhotoModal` (E:878) | — | |
| DB-320 | GN | `RouteWorkspace.module.css` (380 px + bản đồ; <768 bản đồ 52 % trên panel cuộn; reduced-motion) | — | |
| DB-321 | GỘP | toàn bộ `--calm-*` (CSS, module CSS); bỏ override `.dark` | — | |

### §4.R Dock · §4.S Bản đồ tuyến · §4.T Bảng tọa độ · §4.U Hồ sơ
| ID | Trạng thái | Chỗ | Test | Ghi chú |
|---|---|---|---|---|
| DB-330 | GN | DOCK:12–14 (`role=status`/`alert`/rỗng 2 câu) | T2 (1) | |
| DB-331 | GN | DOCK:21 (aria, disabled <2 điểm); `useRouteReplay` không sửa | T2 (2), `route-timeline` | |
| DB-332 | GN | DOCK:20 | T2 (2) | |
| DB-333 | GỘP | DOCK:22–23 | T2 (2) | |
| DB-334 | GN | DOCK:25 | T2 (2) | |
| DB-335 | GN | DOCK:28 (`step=1000`, `aria-valuetext`, disabled); DOCK:29 chú thích | T2 (2) | |
| DB-336 | GN | DOCK:27 `role=status` | T2 (2) | |
| DB-337 | GN | DOCK:31 `<details>` "Chi tiết GPS" | T2 (2) | |
| DB-338 | GN | `lib/routeTimeline`, `hooks/useRouteReplay` không sửa | `route-timeline` | |
| DB-350…356 | GN/GỘP | `HistoryMap.tsx`, `map/MapLibreRoute.tsx` **không sửa** (chỉ dock bên trong đổi màu) | — | |
| DB-360 | ĐANG HỎNG — giữ | TBL:60–78 (`limit=50`, đọc `data.total`/`data.nextCursor` cấp gốc như hôm nay → "Đang đồng bộ..." kẹt, "Tải thêm dữ liệu" không hiện) | T2 (4) | |
| DB-361 | GN | TBL:34 `formatDelay` (60 s / 600 s) + Chip | T2 (3) | |
| DB-340 | GN | E:153–202 PUT `/profile` payload nguyên, lỗi inline E:873, "Lưu Thay Đổi"/"Đang lưu..." (E:729, `form=` submit) | T2 (4) | |
| DB-341 | ĐANG HỎNG — giữ | E:181–194 `localStorage.getItem('adminToken')` → `Bearer null`; E:747–757 "Chọn ảnh đại diện" `accept="image/*"` + preview `createObjectURL` | T2 (4) | |
| DB-342 | ẨN THEO QUYỀN | E:762–868 đủ trường + label `for`; Team disabled/placeholder; đổi phòng xóa nhóm (E:815); "Phân quyền" chỉ `canAssignRole` + đích không IT/SUPER_ADMIN (E:854) | T2 (4) | |
| DB-343 | GN | E:711 `CalmDialog closeOnBackdrop={false} closeOnEscape={false}`, X `aria-label="Đóng hồ sơ nhân sự"`, không hỏi khi chưa lưu; thêm nút "Hủy" (cùng hành vi X, theo artboard) | T2 (4) | |

### §10 Ẩn / có điều kiện / cũ
| ID | Trạng thái | Chỗ | Ghi chú |
|---|---|---|---|
| DB-H01 | ĐANG HỎNG — giữ | `DashboardAnalyticsSection.tsx` không sửa; P không còn `dynamic()` khai báo chết | Import chết gỡ theo DB-H05 (không ảnh hưởng hành vi) |
| DB-H02 | ĐANG HỎNG — giữ | `BentoChart.tsx` không sửa, không import | |
| DB-H03 | CHƯA CÓ UI | DUI:145 `ConnectionPill` giữ export, không render | |
| DB-H04 | ĐANG HỎNG — giữ | `hooks/useEmployeeStatuses.ts` không sửa, không import | |
| DB-H05 | GỘP | P chỉ import thứ đang dùng; `selectedTeam` giữ state (P:236), `setSelectedTeam`/`departments`/`dashboardStats`/`connectionStatus` không còn | |
| DB-H06 | ĐANG HỎNG — giữ | = DB-013 | |
| DB-H07 | GN | = DB-011 | |
| DB-H08 | GỘP | `MapLibreRoute` không sửa; biến `lastGps` chết ở E đã bỏ (không dùng) | |
| DB-H09 | CHƯA CÓ UI | E không truyền `geofences` (như hôm nay) | |
| DB-H10, DB-H11 | ĐANG HỎNG / CHƯA CÓ UI | `Map.tsx` không sửa; không thêm UI | |
| DB-H12 | GỘP | `SH-RAIL` (02-SHELL) | |
| DB-H13 | GN | `/login` ngoài mảng | |
| DB-H14 | GN | log `[PERF]`/`[Dashboard Socket]` trong HOOK không sửa | |
| DB-H15 | GN | `next.config.ts` không sửa | |
| DB-H16 | GN | E:366 chú thích đã sửa đúng ("cũ nhất trước"), mã sort giữ; AA:570 "30 giây" giữ | |

### §11 Quy tắc nghiệp vụ · §12 Câu làm rõ
| ID | Trạng thái | Chỗ | Test |
|---|---|---|---|
| DB-L01…L15 | GN | `lib/shiftPrivacy`, `lib/trackingStatusUtils`, `lib/geoUtils`, `lib/distance`, `lib/routeTimeline`, HOOK, AA:36–39 hằng số, P:399 KPI, P:295 feed, LGL:55 gán điểm, DRW exempt, TBL:34 độ trễ — **không sửa logic** | `tracking-status-time`, `tracking-privacy-cutoff`, `background-presence`, `shift-lifecycle-web`, `route-timeline`, `geo-utils`, T2 (3) |
| DB-C01 | ĐANG HỎNG — giữ | P chỉ đọc `?map=` (P:152), không đọc `?employee=` | — |
| DB-C11 | CLARIFY — theo điều phối | P:587 + P:602–611 StateBlock `kind="forbidden"` "Không có quyền xem bảng điều khiển" nêu vai trò, link "Đi tới Công & Lương" **chỉ khi 403** (200 rỗng → rỗng như hôm nay); E:46/E:562 "Không có quyền xem lịch sử di chuyển" khi `/history` 403 | T1 (1,10), T2 (4) |
| DB-C25 | CLARIFY — giữ | giờ VN ép buộc (pill P:38, dock) + local (feed, drawer, bảng) như hôm nay | — |

## 3. Thay đổi hành vi

**Rỗng** về API / RBAC / nghiệp vụ / URL / localStorage / sự kiện / socket. Khác biệt bề mặt (không phải nghiệp vụ, trong phạm vi cho phép của ma trận/_RULES):
1. DB-C11: 403 từ `/admin/employees|dashboard` → StateBlock "Không có quyền" (theo yêu cầu điều phối); 403 từ `/history` → StateBlock "Không có quyền xem lịch sử di chuyển" thay thẻ lỗi chung (ma trận DB-C11 cột E). Mọi mã lỗi khác giữ y nguyên.
2. Bổ sung a11y được ma trận cho phép: Esc đóng drawer nhân viên, modal cảnh báo, modal ảnh; bấm nền đóng modal ảnh; X có aria-label; focus vào/trả về dialog. Modal Hồ Sơ Nhân Sự **không** thêm Esc/nền (DB-343 giữ).
3. Nhãn theo artboard: nút hero "Hiện không gian 3D" (hôm nay "Mở 3D"); bỏ emoji ✨/📍/🟢…; chân drawer một nút "Xem lộ trình / Chi tiết" (cùng đích).
4. Drawer nhân viên và các modal render qua portal ra `document.body` (class `fp-calm`) → trên mobile sheet không còn bị tab bar che; desktop drawer phủ cả header như artboard. Chuỗi lớp đóng của slide-over giữ nguyên (test `bottom-tab-bar` không đổi).
5. `fp.dashboard.activityPanel.v2` vẫn được ghi khi vào/ra tab Hoạt động nhưng không còn đọc để mở panel lúc tải (tab Danh sách luôn mặc định theo DB-090).

## 4. Checklist kiểm tra bằng mắt (người điều phối, dev server + seed)

**Vai trò SUPER_ADMIN / ADMIN / IT (desktop 1360):** hero một hàng + "Hiện không gian 3D" mở dải 104 px (lưu `fp_hero_collapsed`, bản đồ đo lại) · 4 tile KPI: bấm bật/tắt lọc (`aria-pressed`), trỏ chuột làm mờ beacon hero, viền hổ phách/đỏ khi >0, skeleton lúc tải · panel trái: "Cập nhật lúc" nhảy theo socket, nút làm mới quay + disabled khi tải; 3 tab; tìm kiếm + X; 2 select (không emoji); tab Danh sách: nhóm Cần chú ý / Nhân viên, chọn dòng → drawer phải 420 px + bản đồ bay tới; rỗng có lọc → chip gợi ý "(+N kết quả)" + "Xóa toàn bộ bộ lọc" khi ≥2 · tab Theo điểm: nhóm geofence + Khác thu gọn được, chip Đang làm/Đã check-out/Offline · tab Hoạt động: nút tên mở drawer, chip "Ảnh" mở modal ảnh (Esc/nền đóng) · bản đồ: Leaflet nguyên (lớp Vệ tinh/Hybrid/Phố, Về Công ty, Fit tất cả, zoom, chú giải, Leaflet-Draw), seg Leaflet/MapLibre góc dưới phải (chỉ dev/`?map=`), `?map=maplibre` → MapLibre + "Chuyển về Leaflet" · Trợ lý AI: tóm tắt, 2 cảnh báo, "Xem hết" → modal (Esc/nền/X/Đóng), Lộ trình → `/employees/:id?date=`, Chi tiết → drawer, Mở đơn → `/leaves` · drawer: banner, EXEMPT + ngày nghỉ (tháng, thêm, xóa có confirm gốc), phòng/nhóm, ca hôm nay, vị trí, nhật ký + Xem ảnh, nút chân → trang nhân viên; X và Esc đóng · ngoài 07:30–11:30/13:00–17:30: lớp phủ "Định vị đang tạm dừng…", Danh sách (0), drawer tự đóng, bấm cảnh báo không mở.
**ACCOUNTANT:** `/` → hero + StateBlock "Không có quyền xem bảng điều khiển" nêu ACCOUNTANT + "Đi tới Công & Lương" (chỉ khi API 403); `/employees/[id]` → "Không có quyền xem lịch sử di chuyển".
**Mobile 375/360:** hero → bản đồ 320 px → KPI 2×2 → panel 440 px (tab cuộn ngang, chạm ≥44 px) → Trợ lý AI; chọn nhân viên cuộn lên bản đồ + sheet đáy 45 vh **trên** tab bar; modal thành sheet đáy; kéo để làm mới trong tab Danh sách.
**`/employees/[id]`:** Về bảng điều khiển, avatar/tên/#MÃ, nút Chỉnh sửa → modal (nền/Esc không đóng; Hủy/X đóng; Phân quyền chỉ SUPER_ADMIN; Lưu → PUT; avatar vẫn lỗi "Không thể tải ảnh lên" như hôm nay), select Nhân viên (>1 tài khoản), Hôm nay/Hôm qua, Leaflet/MapLibre, ‹ ngày › (ngày sau disabled hôm nay; URL `?date=&map=`), Hồ sơ (thu gọn), 4 thẻ, nhật ký (bấm mốc → bay + seek), Chi tiết GPS (mount lần đầu, COPY TỌA ĐỘ alert, bảng 50 dòng + "Đang đồng bộ..." kẹt như hôm nay), dock phát lại (Xem lại/Tạm dừng, Về đầu, Xem toàn bộ, tốc độ, thanh trượt, hố GPS, Chi tiết GPS), lớp phủ "Không có dữ liệu GPS" khi ngày trống, `prefers-reduced-motion`.

## 5. Kết quả xác minh (tại `apps/web-admin`)

| Kiểm tra | Kết quả |
|---|---|
| `npx tsc --noEmit -p .` | exit 0, **0 lỗi** |
| `npm test` (có thêm `calm-dashboard`, `calm-employee`) | exit 0, pass |
| `npm run test:all` | **59 file · PASS 59 · FAIL 0** (không thêm fail mới; `tracking-status-time` §6 và `bottom-tab-bar` §3 pass trên `page.tsx` mới) |
| Xem thật | **Chưa** (không khởi động server theo _RULES §0) — chỉ render `react-dom/server` + grep |

## 6. Bỏ qua / chưa kiểm · rủi ro
- Chưa xem bằng mắt trên dev server (quy tắc không khởi động server): rủi ro bố cục nhỏ ở `display:contents`+`order` mobile, chiều cao map/panel ở 1024–1200 px, và màu các control Leaflet (vẫn tối, nằm trong bản đồ nên hợp lý). `LucianEmptySearchState` không còn được dùng (không xóa file).
- Portal drawer/modal ra `body`: nếu người điều phối muốn giữ hành vi "drawer dưới header" như hôm nay, bỏ `<CalmPortal>` ở P:871 (một dòng) — không ảnh hưởng logic.

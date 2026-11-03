# FieldPulse Accounting

Calm Enterprise: a quiet financial workspace for the accountant who clears work every day and the co-founder who checks the money once a week. Built from the existing web-admin (Next.js, Geist, `--fp-*` tokens) but reorganised around work, not around ledgers.

This is a **small first system**: one light theme, the colours, type, spacing and radii that the accounting screens and the shared web-admin frame need, eleven shipping components and one prototype-only marker. It has no logo of its own (plain type). Dark theme is deferred; the app's dark mode keeps today's styles until it is designed.

## Content fundamentals

- Vietnamese first, plain words an accountant says aloud: "Cần xử lý", "Chưa quyết toán", "Đối soát". No English jargon in labels.
- A screen has one job, named in its title: "Tổng quan", "Dòng tiền", "Đối soát". The first thing under the title is what to do next, not a number.
- Amounts are written in full with thousand dots and the currency suffix: `7.150.000 ₫`. Money in is never green and money out is never red; direction is shown by the sign and the column.
- Never show a balance the bank did not give. Say "Ngân hàng chưa cung cấp số dư" and show nothing else in its place.
- "Còn lại" (remaining) and "Chưa quyết toán" (unsettled) are different numbers and never share a card.
- Errors say what happened and what to do: "Không đồng bộ được từ SePay lúc 09:42. Thử lại" , never "Something went wrong".
- Sample data in prototypes is always stamped **DỮ LIỆU MẪU** (a warning chip, `warning-tint` / `warning-text`, first thing in the page body).

## Visual foundations

- **Colour**: neutral light canvas (`canvas`), white surfaces, one navy for action and selection. Status colours (`success`, `warning`, `danger`) appear only as small tinted chips with text, never as large fills. Three status colours per screen at most.
- **Density**: a screen shows at most one primary list or table, three figures, and one banner. Everything else moves to a drawer (desktop) or a bottom sheet (mobile).
- **Structure over decoration**: hairlines (`line`) separate rows; panels have a hairline and no shadow. Only the drawer, the bottom sheet and the account menu carry `shadow-drawer`.
- **Radii**: `radius-sm` 6 on chips, inputs and nav items, `radius-md` 10 on panels, tables and menus, `radius-lg` 16 on mobile sheets. A mobile chip is a pill: radius = half its height.
- **Spacing**: 4-8-12-16-24-32. Page gutter 24 on desktop, 16 on mobile; the frame's header and sub-tabs use the 32 gutter.
- **Type**: Geist for text, Geist Mono with tabular figures for every amount, right-aligned. Title 24 (`page-title`), route title 18 in the header (`route-title`), section 16, body 14, caption 12, `overline` 11 uppercase for rail group headings.
- **Focus and targets**: every control has a 2px `focus` ring; touch targets are at least 44px tall on mobile.
- **No tropes**: no gradients, no emoji, no coloured left borders on cards, no decorative badges, no KPI row of more than three.

## Iconography

Outline icons, 20px, 1.5px stroke, `ink-muted` by default and `navy` when active; 16px inside a sub-tab. Icons never carry meaning alone: an icon-only button has an `aria-label`. Source: the Lucide set the app already uses; none is bundled here.

## Information architecture

The global frame has six groups, the order of the rail: **Hiện trường**, **Tài chính**, **Nhân sự**, **Tổ chức**, **Hệ thống**, **Nhà phát triển**. Their items and role arrays are today's `NAV_ITEMS`; only order and grouping changed.

Accounting groups, inside Tài chính › Kế toán: **Tổng quan**, **Cần xử lý**, **Dòng tiền**, **Hồ sơ** (Thu/Chi, Tạm ứng, Công nợ), **Đối soát**, **Báo cáo**, **Thiết lập**. Payroll keeps its own approval and stays reachable from Hồ sơ without sharing its logic.

Two modes share these screens: **Kế toán** sees the whole work list; **Co-founder** (SUPER_ADMIN) sees funded / spent / unsettled and approvals only.

## Khung ứng dụng

Every desktop route is the same frame, in this order; screens draw none of it themselves.

- **AppRail**, left: 232 px, 76 px collapsed, `surface` with a `line` hairline on the right, the six groups above, a footer with 3D quality, Thu gọn and the account block with Đăng xuất. Active item `navy-tint` + `navy`, hover `surface-sunken`, items 36 px, `radius-sm`.
- **PageHeader**, top: 64 px, `surface` with `line` below, 32 px gutter. "Không gian làm việc" in `caption` over the route `<h1>` in `route-title`; then search (Ctrl K), the real-time indicator in `success-text`, the bell with a `danger-tint` count, the account button. The account menu drops from it: `surface`, `line`, `radius-md`, `shadow-drawer`, 240 px minimum, Esc closes.
- **SubTabs**, directly under the header on a workspace with sections: Kế toán's seven, Công & Lương's two. 40 px tabs on `surface`, `ink-muted`, the current one `navy` with a 2 px `navy` underline on the hairline; counts as chips inside the tab.
- **Main**: padding `space-6` top and 32 px sides on desktop, `space-4` on mobile; sections one `space-6` apart; the first thing in it is the work to do (WorkItem), the DỮ LIỆU MẪU stamp first in a prototype.
- **Drawer**, desktop: slides in on the right, `surface`, `line` on the left, `shadow-drawer`, 340–440 px for a record's detail; the notification centre is the same panel at up to 540 px, `role="dialog" aria-modal="true"`, with its own tabs (`role="tablist"`, buttons) because they switch content in place. Esc and the × button close it; focus returns to the row.
- **Sheet**, mobile: a bottom sheet with `radius-lg` on the top corners only, `shadow-drawer` cast upward, at most 70 vh, sticky above the bottom bar. It holds the Drawer's content and the Thêm items.
- **Mobile frame**: no rail. The header is the route title in `page-title` with the bell only. SubTabs become a horizontally scrolling row of 44 px pill chips (`line` border; current one `navy` with `on-navy`). The bottom bar is 56 px on `surface` with a `line` hairline above: the first four visible `NAV_ITEMS` as monogram + label in `ink-muted`, the current one `navy`, the rest under Thêm; it pads for the safe area.
- **Prototype aliases**: the artboards' `<helmet>` variables map 1:1 onto tokens with identical values; implement against the token names. `--sunk` → `surface-sunken`, `--bc` → `border-control`, `--ink2` → `ink-muted`, `--ink3` → `ink-subtle`, `--navyh` → `navy-hover`, `--tint` → `navy-tint`, `--okt` / `--okb` → `success-text` / `success-tint`, `--wt` / `--wb` → `warning-text` / `warning-tint`, `--dt` / `--db` → `danger-text` / `danger-tint`; `#fff` on navy is `on-navy`.

## Từ vựng trạng thái

Every data region has exactly five non-data states, and every screen uses the same words and the same block (StateBlock) for them. Never a bare spinner, a blank, or a zero in their place.

- **Đang tải**: skeleton bars in `surface-sunken` shaped like the content, `role="status" aria-busy="true"`.
- **Trống**: one sentence naming the scope ("Chưa có dữ liệu trong kỳ này.") and the first action.
- **Lỗi**: `role="alert"`, title and border in `danger-text`, the server's message verbatim with the time, and Thử lại.
- **Không có quyền**: names the viewer's role and the roles that may see it, with Về Bảng điều khiển. Replaces a blank page and a zero.
- **Đang đồng bộ**: an info chip and a `caption` with the last time and the refresh interval; `role="status"`.

A feed that does have data shows its sync state as a one-line SyncState banner above the rows. "Đã đọc" (read) never means "đã xử lý" (handled); a notification stays until its work is done.

## Ký hiệu bảo toàn (chỉ prototype)

The artboards annotate controls with four ParityMarker labels so a review can tell intent from today's app. They are prototype and test-fixture vocabulary only and never ship: a production build has no marker class and no marker text.

- **ĐANG HỎNG** (`danger-tint` / `danger-text`): 404 or dead today; the prototype keeps the intent.
- **ĐỀ XUẤT** (`navy-tint` / `navy`): backend exists, UI does not.
- **?** (`surface-sunken` / `ink-muted`, dashed `border-control`): the business rule needs clarifying; accessible name "Cần làm rõ".
- **THEO QUYỀN** (`warning-tint` / `warning-text`): shown only to the roles named after the middle dot.

## Components

Frame: AppRail, PageHeader, SubTabs, Drawer. Accounting: AppNav, WorkItem, DataTable, StatusChip, Button, SyncState, StateBlock. Prototype only: ParityMarker. Usage rules are in each component's README.

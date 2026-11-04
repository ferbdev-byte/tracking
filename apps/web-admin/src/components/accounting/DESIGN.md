---
name: FieldPulse Finance Desk
version: alpha
description: Compact accounting workspace retaining the FieldPulse dark and orange identity.
colors:
  canvas: "#0c1016"
  surface: "#131a23"
  border: "#26303c"
  primary: "#fafafa"
  secondary: "#aeb9c7"
  accent: "#fa5d19"
  accentSoft: "#f7a06d"
typography:
  heading:
    fontFamily: "inherit"
    fontSize: "36px"
    fontWeight: 750
    lineHeight: 1.2
    letterSpacing: "-0.045em"
  table:
    fontFamily: "inherit"
    fontSize: "13px"
    lineHeight: 1.5
spacing:
  page: "28px"
  compact: "12px"
rounded:
  panel: "16px"
  control: "9px"
---

## Overview
Observed identity inherits apps/web-admin/DESIGN.md. Proposed and implemented Finance Desk uses compact controls, a clear financial table, a collapsed import area and a right-side matching panel. No new financial automation or made-up metrics.

## Colors
Colors retain the existing canvas, surface and orange action palette. Source status stays visibly manual. Soft orange highlights selected actions and pending attention, never verified bank connectivity.

## Typography
Keep installed system/Geist fonts. Page titles 28–42px, table content 13px, compact metadata 11–12px. Financial values use tabular numerals. No large uppercase paragraphs.

## Layout
Desktop filters use four columns; medium widths two; phones one. Metrics use four columns, two on small screens. Transaction table scrolls horizontally when needed. Import instructions are revealed on request and stay open for preview. Matching panel is at most 560px, full width on phones. Page scroll remains enabled.

## Elevation & Depth
Opaque surfaces and subtle static gradients create hierarchy without blur or continuous animation.

## Shapes
Panels use 16px, controls 9px. Secondary actions keep subtle borders. Existing permissions and data lifecycle remain unchanged.

## Components
Primary work is filtering and reviewing rows. Import is secondary until requested. Help links remain accessible. Explicit source strip says manual statements and unknown account type. Errors retain existing alert semantics.

## Do's and Don'ts
Use actual API totals only. Keep hover/focus visible and honor reduced motion. Never imply bank balance or automatic ACB integration. No new library. Whole-period totals and 50-row pagination remain operational.

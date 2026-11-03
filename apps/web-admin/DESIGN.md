---
name: FieldPulse Field Operations
version: alpha
description: Dark operations workspace with warm orange accents and deliberate motion.
colors:
  canvas: "#0c1016"
  surface: "#131a23"
  elevated: "#1b2532"
  border: "#26303c"
  primary: "#fafafa"
  secondary: "#aeb9c7"
  muted: "#8d9bad"
  accent: "#fa5d19"
  accentSoft: "#f7a06d"
rounded:
  panel: "18px"
  control: "9px"
spacing:
  page: "24px"
  compact: "12px"
---

## Overview

Approved direction: keep FieldPulse orange, the globe and existing 3D interactions. Make the actual workspace visibly distinct from the former black-and-zinc dashboard. This is a presentation change, not a permissions or tracking change.

## Colors

Workspace tokens above are implemented in workspace.css under .fp-workspace. Login shares the canvas and accent through its scoped .fp-login styles. Status colors retain their established meaning. Orange is reserved for actions, selection and small editorial accents.

## Typography

Keep the installed Geist families. Page headings use 24–38px with tight spacing. Navigation is 12px. Metadata uses a small tracked mono style; functional body copy remains readable and does not use all caps.

## Layout

An expanded 224px rail frames the workspace. The header shows the actual route title. Dashboard has a short introduction and genuine live counts; the existing map, filters and data subscriptions remain intact. Gallery has an archive heading, searchable member column and a separate album area. Narrow layouts keep existing bottom navigation and employee-to-album flow.

## Elevation & Depth

Use crisp borders and differing surface values to create depth. No full-page blur or scale transition. Login card is opaque enough to avoid continuously sampling the animated globe behind it.

## Shapes

Panels use 18px corners, inputs 9px. Selected navigation has a warm inset edge and a low-opacity orange surface. Preserve the existing animated selection indicator.

## Components

Login retains globe rotation, orbital rings, particles, focus response and success animation. Gallery empty art uses a small transform-only CSS orbit instead of allocating another WebGL context. Search remains local and does not send typed names to another service. Photo cards support Enter and Space as well as pointer activation.

## Do's and Don'ts

Keep the validated 160ms route animation. Respect reduced motion for added animations. Do not invent network health, modify GPS ownership or couple data refreshes to page-level animation. Do not claim universal 60 FPS without a comparable hardware trace.

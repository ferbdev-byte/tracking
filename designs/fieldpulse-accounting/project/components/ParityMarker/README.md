ParityMarker is a 10 px label pinned beside a control in a prototype artboard to say how that control relates to the running app. It exists only in prototypes and test fixtures and is never shipped: a production build contains no `.mk` class and no marker text, and a marker in a merged PR is a bug.

**Four markers.** `ĐANG HỎNG` on `danger-tint` in `danger-text`: the control is 404 or dead today; the prototype keeps the intent instead of fixing it in place. `ĐỀ XUẤT` on `navy-tint` in `navy`: the backend exists, the UI does not; the prototype proposes a surface. `?` on `surface-sunken` in `ink-muted` with a 1 px dashed `border-control` border: the business rule needs clarifying before build; the glyph carries `role="img" aria-label="Cần làm rõ"`. `THEO QUYỀN` on `warning-tint` in `warning-text`: shown only to the roles named after the middle dot ("THEO QUYỀN · FIN").

**Form.** `font: 600 10px/14px`, letter-spacing .03em, padding 1 px 6 px, 4 px radius (below the radius scale on purpose, so it never reads as a StatusChip), 6 px after the label it annotates. One marker per control; it never replaces a label and never carries the only copy of a fact.

**A11y.** The three word markers are plain text; `?` is the one that needs an accessible name. Markers are not interactive and get no focus ring; `title` repeats the meaning on hover.

**When.** Design reviews, parity audits and the implementation checklist drawn from the artboards. Strip every marker before a screen ships. For a real state the user must see (failed sync, no permission) use StatusChip or StateBlock, never a marker.

// B240f (owner approved the demo 26/12/2026 12:48): the app slimmed by role. Staff and office get three tabs (Hôm nay · Việc ·
// Tôi), the accountant four (Hôm nay · Dòng tiền · Ghi · Tôi); quản lý, admin, IT and the owner keep their tabs and screens.
// Every role loses the "Màn này để …" line and the technical hints, and gets 17 pt text and 56 pt buttons (UI_GON alone).
// The slimmed steps (one-tap done with a photo, check-in that sends itself, the short leave reasons…) ask gonOn().
// The web demo (scratch/web, outside git) swaps this whole file so the viewer can still compare with the full UI.
// Imports nothing, like theme/uiKieu.ts.
export const UI_GON = true as boolean;

// shortcut: one module value, set by the tab navigator from the signed-in role before any screen draws; a role context
// would be cleaner if more than these few screens come to need it.
let slimRole = false;
export const setGonRole = (on: boolean) => { slimRole = on; };
/** The slimmed steps: staff, office and the accountant (navigation/roleGroups.ts gonTabs), never quản lý or the owner. */
export const gonOn = () => UI_GON && slimRole;

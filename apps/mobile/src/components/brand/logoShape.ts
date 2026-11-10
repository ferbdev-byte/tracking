// The app's mark (owner 11/11/2026 chose "B · Rồng ngậm ngọc" from four options): the dragon of the company's own logo,
// in its gold, on the ink of the app, holding a lime pearl in its mouth. "Bảo" is the jewel, "Long" is the dragon.
// The drawing lives in logoMark.json: the dragon was traced from the company's 512 px logo and fitted into a 64 x 64
// box. The app (FieldPulseLogo, LogoMotion) and the icon generator (scripts/generate-mobile-brand.cjs) both read that
// one file, so the launcher icon and the mark inside the app cannot drift apart.
import * as mark from './logoMark.json';

/** The mark is drawn in a 64 x 64 box. */
export const LOGO_BOX: number = mark.box;
/** The dragon, one closed path. It faces right; its tail sweeps down on the left. */
export const LOGO_DRAGON: string = mark.dragon;
/** Bounds of the dragon in the box: the window the opening wipe travels across. */
export const LOGO_DRAGON_BOX: { x: number; y: number; width: number; height: number } = mark.dragonBox;
/** The pearl in the open mouth: centre and radius. */
export const LOGO_PEARL: { x: number; y: number; r: number } = mark.pearl;
/** The company's gold, lighter at the top of the dragon. */
export const LOGO_GOLD = ['#F3D267', '#DCAF27'] as const;
/** The light that runs over the dragon. */
export const LOGO_SHINE = '#FFF7D6';

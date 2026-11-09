// Side-effect module, imported first by index.ts: imports are evaluated in order, so every screen module that loads after
// this one creates its styles with the app font (theme/fonts.ts installAppFont).
import { installAppFont } from './fonts';

installAppFont();

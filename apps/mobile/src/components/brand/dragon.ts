/* The BLS HUB dragon: idea 2, the body closed into a ring, approved by the owner on 25/12/2026 ("ok duyet").
   Drawing and motion are ported from the approved demo (C:/Orca/_tam/b241/demo/rig.js, ring body): seven states and
   two bridges ("Có mạng lại", "Tải xong"), every channel a spring stepped at 1/240 s, Reduce Motion keeping only colour
   and opacity changes. Self-drawn vector only.
   LogoMotion calls tick() and rigFrame() on the UI thread every frame, so in this file:
   - every function used there is a worklet declared after everything it calls (the worklets plugin turns a declaration
     into a constant, so a forward reference fails as the module loads);
   - a frame holds only path strings and numbers (d, cx/cy/r, opacity, strokeWidth). react-native-svg's JS layer passes
     those through when Reanimated hands settled values back to React; a `matrix` prop would be dropped there and the part
     would jump to the origin. */

export type DragonState = 'intro' | 'idle' | 'tap' | 'checkIn' | 'checkOut' | 'offline' | 'loading';
/** Props for one drawn part: a path, a circle or a group. */
export type Part = { [prop: string]: number | string };
export type Frame = { [part: string]: Part };
export type Rig = {
  v: Record<string, number>; dv: Record<string, number>; tg: Record<string, number>; pr: Record<string, string>; held: Record<string, number>;
  name: DragonState; from: DragonState | ''; want: DragonState; t: number; T: number; stamp: number; cues: number[]; lastPulse: number;
  reduce: boolean; ra: number[]; rl: number[]; rg: number[]; burstK: number; burstAmt: number; orbit: number; mane: number; maneV: number;
  sigT: number; acc: number; taps: number; dead: boolean;
};

export const COL = {
  ink: '#17140F', paper: '#F4EFE4', card: '#FFFDF8', lime: '#D4F03C', limeLo: '#A9C41F', gold1: '#F3D267', gold2: '#DCAF27',
  belly: '#FBEBB4', dim: '#7D7866', dimLo: '#5E5A4C', muted: '#8E8573', mouth: '#5A2430',
  // the back horn: the gold under the demo's 25 % ink shade, mixed in advance (one path instead of two)
  shade1: '#BCA351', shade2: '#AB8821',
} as const;
/** The demo's animated tile draws the 1024 box at this scale about its centre; hops and tosses stay inside it. */
export const DRAGON_FIT = 1.15;
/** Mở app: by INTRO_CAUGHT_MS the pearl is caught and lit; the entrance ends at INTRO_MS. "Tải xong" takes LOADED_MS. */
export const INTRO_CAUGHT_MS = 1650;
export const INTRO_MS = 2600;
export const LOADED_MS = 600;
export const SW = 13;

// 1024 box. The body is an arc of one circle; the head rides it and rests at NECK (degrees, y down).
const CX = 500, CY = 618, R = 165, NECK = -100, TAIL = -366, W_NECK = 112, W_TAIL = 16, HEAD = 0.9, TILT = 14;
const PEARL_X = 232, PEARL_Y = 28, PEARL_R = 62, HINGE_X = 112, HINGE_Y = 12, EYE_X = 78, EYE_Y = -98, ORBIT = 62;
const PV_X = CX, PV_Y = CY + R + 34;
const H = 1 / 240;
const RINGS = 5;

// Path data as numbers: a command code (0 M, 1 L, 2 Q, 3 C, 4 Z) and its points. Absolute commands only.
const SIZE = [2, 2, 4, 6, 0];
function parse(d: string): number[] {
  const out: number[] = [];
  const re = /([MLQCZ])([^MLQCZ]*)/g;
  for (let m = re.exec(d); m; m = re.exec(d)) {
    const code = 'MLQCZ'.indexOf(m[1]), n = SIZE[code], nums = (m[2].match(/-?[\d.]+/g) || []).map(Number);
    if (!n) { out.push(4); continue; }
    if (!nums.length || nums.length % n) throw new Error(`dragon: bad path ${d}`);
    for (let i = 0; i < nums.length; i += n) out.push(i && !code ? 1 : code, ...nums.slice(i, i + n));
  }
  return out;
}
/** Unit-circle arc from a to b degrees as cubic pieces of at most 60 degrees. */
function arc(a: number, b: number): number[] {
  const n = Math.ceil(Math.abs(b - a) / 60), r = Math.PI / 180, out = [0, Math.cos(a * r), Math.sin(a * r)];
  for (let i = 0; i < n; i++) {
    const p = (a + ((b - a) * i) / n) * r, q = (a + ((b - a) * (i + 1)) / n) * r, k = (4 / 3) * Math.tan((q - p) / 4);
    out.push(3, Math.cos(p) - k * Math.sin(p), Math.sin(p) + k * Math.cos(p), Math.cos(q) + k * Math.sin(q), Math.sin(q) - k * Math.cos(q), Math.cos(q), Math.sin(q));
  }
  return out;
}

// Head parts in head coordinates: origin at the neck joint, snout towards +x.
const HEAD_D = parse('M10 26C-40 20-58-40-52-92C-44-160 20-196 84-192C138-188 168-150 172-116C196-112 226-110 244-98C268-84 274-52 262-32C252-16 230-12 208-14L160-16C136-16 120 0 110 16C84 48 40 46 10 26Z');
const JAW_D = parse('M104 6C140 24 196 56 240 70C268 78 282 98 270 116C256 132 214 132 180 122C142 110 114 84 100 52C94 34 96 14 104 6Z');
const HORN_F = parse('M40-180C30-206 18-232 6-252C2-262 16-270 24-262C46-240 70-214 86-188Z');
const HORN_B = parse('M-6-158C-18-182-30-204-42-222C-48-231-36-239-28-232C-4-214 18-196 32-176Z');
const MANE = [
  parse('M-36-142C-70-150-104-146-132-128C-104-114-78-100-56-92Z'),
  parse('M-58-94C-94-96-124-84-148-60C-118-50-84-42-50-40Z'),
  parse('M-46-36C-78-30-104-14-124 8C-90 14-50 18-14 14Z'),
];
const MANE_PIVOT = [-46, -118, -54, -66, -30, -10];
const BROW_D = parse('M40-170Q76-186 112-166');
const SMILE_D = parse('M110 16C118 28 130 33 144 32');
const FANG_D = parse('M172-16L190-16L181 6Z');
const HAPPY_D = parse('M-40 14Q0-36 40 14');
const TUFT_D = parse('M0-9C14-30 44-44 74-38C60-26 54-16 52-6C64-2 74 10 78 26C50 26 22 18 0 9Z');
const STAR = parse('M0 -1Q0.2 -0.2 1 0Q0.2 0.2 0 1Q-0.2 0.2 -1 0Q-0.2 -0.2 0 -1Z');
const KAPPA = 0.5522847498307936;
const CIRCLE = [0, 1, 0, 3, 1, KAPPA, KAPPA, 1, 0, 1, 3, -KAPPA, 1, -1, KAPPA, -1, 0, 3, -1, -KAPPA, -KAPPA, -1, 0, -1, 3, KAPPA, -1, 1, -KAPPA, 1, 0, 4];
const SIG_ARC = arc(-140, -40);
const ORBIT_ARC = arc(0, 13);
const SPIKES = [0.1, 56, 0.22, 48, 0.34, 40, 0.46, 32, 0.58, 24];
export const RING_KEYS = ['ring0', 'ring1', 'ring2', 'ring3', 'ring4'];
export const ORBIT_KEYS = ['orbit0', 'orbit1', 'orbit2', 'orbit3', 'orbit4', 'orbit5', 'orbit6', 'orbit7', 'orbit8', 'orbit9'];
export const SPIKE_KEYS = ['spike0', 'spike1', 'spike2', 'spike3', 'spike4'];
export const MANE_KEYS = ['mane0', 'mane1', 'mane2'];
export const SIG_KEYS = ['sig0', 'sig1', 'sig2'];
const SIG_R = [30, 52, 74];
const EYE_LINE = Math.round((SW / HEAD) * 0.85 * 10) / 10 / 2; // half the demo's eye stroke n1(lw * 0.85), in head units

// ---------------------------------------------------------------- motion
// Every channel is a spring that chases a target; a state only sets targets (or, for a throw, the value itself), so a new
// state always starts from where the old one left the dragon: no cut, velocity carried over.
const SPRING: Record<string, number[]> = {}; // [stiffness, 2 * damping ratio * sqrt(stiffness)]
for (const [name, k, z] of [['snap', 900, 1], ['quick', 380, 0.9], ['fade', 150, 1], ['soft', 70, 0.85], ['curious', 55, 0.55], ['pop', 520, 0.45],
  ['bouncy', 300, 0.32], ['jelly', 240, 0.24], ['drop', 420, 0.5], ['shut', 1100, 0.6], ['catch', 1200, 0.7]] as [string, number, number][]) SPRING[name] = [k, 2 * z * Math.sqrt(k)];
const INIT: Record<string, number> = {
  rootX: 0, rootY: 0, rootRot: 0, rootSx: 1, rootSy: 1, swim: 1, vis: 1, headRot: 0, headX: 0, headY: 0, headSx: 1, headSy: 1, jaw: 0, eyeOpen: 1,
  eyeHappy: 0, lookX: 0, lookY: 0, pupil: 1, brow: 0, browY: 0, pearlX: 0, pearlY: 0, pearlS: 1, light: 1, glow: 0.6, orbitMix: 0, orbitSpeed: 0, sig: 0, tail: 0,
};
const DEF: Record<string, string> = {
  rootX: 'bouncy', rootY: 'drop', rootRot: 'bouncy', rootSx: 'bouncy', rootSy: 'bouncy', swim: 'soft', vis: 'quick', headRot: 'bouncy', headX: 'soft',
  headY: 'soft', headSx: 'pop', headSy: 'pop', jaw: 'pop', eyeOpen: 'snap', eyeHappy: 'quick', lookX: 'quick', lookY: 'quick', pupil: 'quick', brow: 'quick',
  browY: 'quick', pearlX: 'bouncy', pearlY: 'bouncy', pearlS: 'pop', light: 'fade', glow: 'soft', orbitMix: 'soft', orbitSpeed: 'soft', sig: 'fade', tail: 'soft',
};
export const CHANNELS = Object.keys(INIT);
// Under Reduce Motion only these change gradually (colour and opacity); everything else jumps to its still pose.
const TONAL: Record<string, boolean> = { vis: true, light: true, glow: true, sig: true };
const ZERO = ['rootX', 'rootY', 'rootRot', 'headRot', 'headX', 'headY', 'jaw', 'eyeHappy', 'lookX', 'lookY', 'brow', 'browY', 'pearlX', 'pearlY', 'orbitMix', 'orbitSpeed', 'sig', 'tail'];
const ONE = ['rootSx', 'rootSy', 'headSx', 'headSy', 'pupil', 'pearlS', 'light', 'vis', 'swim', 'eyeOpen'];
/** One-shot states and their length (s); the others last until told otherwise. */
const ONE_SHOT: Record<string, number> = { intro: 2.6, tap: 1.25, checkIn: 2.9, checkOut: 2.3 };
const TAP_HEAD = [0.06, 12, 0.18, -11, 0.3, 9, 0.42, -6, 0.54, 3, 0.66, 0];
const TAP_TAIL = [0.1, 14, 0.3, -10, 0.5, 6, 0.7, 0];
const IN_HEAD = [1.12, 10, 1.28, -9, 1.44, 8, 1.6, -5, 1.76, 2, 1.9, 0];
const OUT_HEAD = [0.04, 11, 0.28, -3, 0.52, 9, 0.78, 0];
const OUT_TAIL = [0.2, 12, 0.45, -8, 0.7, 6, 0.95, 0];

function clamp(v: number, a: number, b: number): number {
  'worklet';
  return Math.max(a, Math.min(b, v));
}
function n1(v: number): number {
  'worklet';
  return Math.round(v * 10) / 10;
}
function n3(v: number): number {
  'worklet';
  return Math.round(v * 1000) / 1000;
}

function to(s: Rig, k: string, x: number, p?: string): void {
  'worklet';
  s.tg[k] = x;
  s.pr[k] = p || DEF[k];
}
function setv(s: Rig, k: string, x: number): void {
  'worklet';
  s.dv[k] = (x - s.v[k]) / H;
  s.v[k] = x;
  s.tg[k] = x;
  s.held[k] = s.stamp;
}
function jump(s: Rig, k: string, x: number): void {
  'worklet';
  s.v[k] = x;
  s.dv[k] = 0;
  s.tg[k] = x;
}
/** True once per state visit, when the state's clock reaches `time`. */
function at(s: Rig, time: number): boolean {
  'worklet';
  if (s.t >= time && s.cues.indexOf(time) < 0) { s.cues.push(time); return true; }
  return false;
}
/** A lime ring from the pearl; a full pool replaces the ring nearest its end. */
function ring(s: Rig, life: number, g: number): void {
  'worklet';
  if (s.reduce) return;
  let j = 0, best = -1;
  for (let i = 0; i < RINGS; i++) {
    if (!(s.rl[i] > 0)) { j = i; break; }
    const k = s.ra[i] / s.rl[i];
    if (k > best) { best = k; j = i; }
  }
  s.ra[j] = 0;
  s.rl[j] = life;
  s.rg[j] = g;
}
function burst(s: Rig, amt: number): void {
  'worklet';
  if (!s.reduce) { s.burstK = 0; s.burstAmt = amt; }
}
function every(s: Rig, period: number): boolean {
  'worklet';
  const i = Math.floor(s.T / period);
  if (i !== s.lastPulse) { s.lastPulse = i; return true; }
  return false;
}
function keyAt(keys: number[], t: number): number {
  'worklet';
  let x = 0;
  for (let i = 0; i < keys.length; i += 2) if (t >= keys[i]) x = keys[i + 1];
  return x;
}
function hop(t: number, t0: number, t1: number, h: number): number | null {
  'worklet';
  if (t < t0 || t >= t1) return null;
  const u = (t - t0) / (t1 - t0);
  return -h * 4 * u * (1 - u);
}
function base(s: Rig): void {
  'worklet';
  for (let i = 0; i < ZERO.length; i++) to(s, ZERO[i], 0);
  for (let i = 0; i < ONE.length; i++) to(s, ONE[i], 1);
  to(s, 'glow', 0.6);
}
/** Đang tải starts where the pearl is: the angle of the mouth on the orbit circle. */
function orbitFromMouth(s: Rig): void {
  'worklet';
  const p = s.v, ph = TAIL + (NECK - TAIL) * p.swim;
  const fx = CX + R * Math.cos((ph * Math.PI) / 180) + p.headX, fy = CY + R * Math.sin((ph * Math.PI) / 180) + p.headY;
  const a = ((ph + 90 + TILT + p.headRot) * Math.PI) / 180, X = PEARL_X * (HEAD * p.headSx), Y = PEARL_Y * (HEAD * p.headSy);
  const mx = fx + X * Math.cos(a) - Y * Math.sin(a), my = fy + X * Math.sin(a) + Y * Math.cos(a);
  s.orbit = (Math.atan2(my - CY, mx - CX) * 180) / Math.PI;
}
// B240e (owner chose icon D with the launch animation, 26/12/2026 08:41): Mở app starts on the picture of the system splash
// (assets/splash-icon.png is this frame), the dragon already coiled and in full view, eyes half open, the pearl still above,
// so the splash hands over without a jump. It no longer fades in and swims along its ring (B241).
function enterIntro(s: Rig): void {
  'worklet';
  jump(s, 'light', 0.12);
  jump(s, 'glow', 0);
  jump(s, 'pearlY', -620);
  jump(s, 'eyeOpen', 0.3);
}
export function enterState(s: Rig, n: DragonState): void {
  'worklet';
  s.from = s.name;
  s.name = n;
  s.t = 0;
  s.cues = [];
  if (n === 'intro') enterIntro(s);
  else if (n === 'loading') orbitFromMouth(s);
}

// (1) Mở app: the dragon wakes, opens its mouth, the pearl drops in, the mouth shuts, the pearl lights.
function driveIntro(s: Rig): void {
  'worklet';
  base(s);
  const t = s.t;
  to(s, 'light', t < 1.42 ? 0.12 : 1, 'quick');
  to(s, 'glow', t < 1.42 ? 0 : t < 1.85 ? 1.8 : 0.6, t < 1.85 ? 'quick' : 'soft');
  if (s.reduce) {
    // the splash's picture holds through the window in which tick() restarts the entrance with motion (the phone's answer),
    // so a phone without Giảm chuyển động never sees the pearl snap into the mouth and back; then they change in one step
    if (t < 0.3) { to(s, 'pearlY', -620); to(s, 'eyeOpen', 0.3); }
    return;
  }
  to(s, 'eyeOpen', t < 0.6 ? 0.3 : 1, 'quick'); to(s, 'pupil', t > 0.6 && t < 1.6 ? 1.15 : 1);
  to(s, 'lookY', t > 0.75 && t < 1.32 ? -0.95 : 0); to(s, 'lookX', t > 0.75 && t < 1.32 ? 0.35 : 0);
  to(s, 'browY', t > 0.7 && t < 1.4 ? -10 : 0);
  to(s, 'jaw', t > 0.82 && t < 1.36 ? 1 : 0, t < 1.36 ? 'pop' : 'shut');
  if (t < 0.82) setv(s, 'pearlY', -620);
  else if (t < 1.38) { const f = (t - 0.82) / 0.56; setv(s, 'pearlY', -620 * (1 - f * f)); }
  else to(s, 'pearlY', 0, 'catch');
  const sq = t > 1.36 && t < 1.5; to(s, 'headSy', sq ? 0.86 : 1); to(s, 'headSx', sq ? 1.08 : 1);
  const land = t > 1.0 && t < 1.12; to(s, 'rootSy', land ? 0.94 : 1); to(s, 'rootSx', land ? 1.04 : 1);
  if (at(s, 1.42)) { ring(s, 1.5, 1); burst(s, 0.55); }
  if (at(s, 1.62)) ring(s, 1.7, 0.7);
  to(s, 'eyeHappy', t > 1.5 && t < 2.25 ? 1 : 0);
  to(s, 'tail', t > 1.5 && t < 2.3 ? 10 * Math.sin((2 * Math.PI * (t - 1.5)) / 0.5) : 0);
}
// (2) Nghỉ: breathes, blinks, glances about; the pearl beats lime and sends a soft ring every 2.4 s (the live dot).
// After Mất mạng it first cheers (Có mạng lại); after Đang tải the pearl settles back into the mouth (Tải xong).
function driveIdle(s: Rig): void {
  'worklet';
  base(s);
  const t = s.t, T = s.T;
  const back = s.from === 'offline' && t < 0.9;
  if (back) { to(s, 'eyeHappy', 1); to(s, 'glow', 1.5, 'quick'); if (at(s, 0.02)) { ring(s, 1.4, 1); burst(s, 0.4); } }
  if (s.from === 'loading') { if (t < 0.55) to(s, 'jaw', 0.5); if (at(s, 0.5)) ring(s, 1.4, 0.9); }
  if (!back) to(s, 'glow', 0.45 + 0.4 * (0.5 + 0.5 * Math.sin((2 * Math.PI * T) / 2.4)), 'soft');
  if (s.reduce) return;
  const br = Math.sin((2 * Math.PI * T) / 3.2);
  to(s, 'rootSy', 1 + 0.02 * br, 'soft'); to(s, 'rootSx', 1 - 0.012 * br, 'soft');
  to(s, 'headY', -5 * br, 'soft'); to(s, 'headRot', 1.6 * Math.sin((2 * Math.PI * T) / 6.4), 'soft');
  to(s, 'lookX', 0.35 * Math.sin((2 * Math.PI * T) / 7.3), 'soft'); to(s, 'lookY', 0.15 * Math.sin((2 * Math.PI * T) / 4.4), 'soft');
  const b = T % 7.6;
  to(s, 'eyeOpen', (b > 1.1 && b < 1.23) || (b > 4.9 && b < 5.03) || (b > 5.2 && b < 5.33) ? 0.05 : 1, 'snap');
  to(s, 'tail', 5 * Math.sin((2 * Math.PI * T) / 2.9), 'soft');
  if (every(s, 2.4)) ring(s, 1.7, 0.7);
}
// (3) Chạm vào logo: crouch, hop with a giggle shake of the head, happy eyes.
function driveTap(s: Rig): void {
  'worklet';
  base(s);
  const t = s.t;
  to(s, 'eyeHappy', t < 0.9 ? 1 : 0); to(s, 'glow', t < 0.7 ? 1.3 : 0.6, t < 0.7 ? 'quick' : 'soft'); to(s, 'browY', t < 0.9 ? -8 : 0);
  if (s.reduce) return;
  const y = hop(t, 0.1, 0.44, 64);
  if (y !== null) setv(s, 'rootY', y);
  const sy = t < 0.1 ? 0.84 : t < 0.3 ? 1.1 : t < 0.44 ? 1 : t < 0.56 ? 0.88 : 1;
  to(s, 'rootSy', sy, 'pop'); to(s, 'rootSx', 1 + (1 - sy) * 0.7, 'pop');
  to(s, 'headRot', keyAt(TAP_HEAD, t), 'jelly');
  to(s, 'pearlS', t > 0.1 && t < 0.32 ? 1.16 : 1);
  if (at(s, 0.14)) burst(s, 0.35);
  to(s, 'tail', keyAt(TAP_TAIL, t));
}
// (4) Vào ca thành công: big hop, tosses the pearl, catches it, flash, sparkles, a little victory wiggle.
function driveCheckIn(s: Rig): void {
  'worklet';
  base(s);
  const t = s.t;
  to(s, 'glow', t < 1.12 ? 0.9 : t < 1.6 ? 1.9 : 0.7, 'quick');
  to(s, 'eyeHappy', (s.reduce ? t < 2.4 : t > 1.15 && t < 2.4) ? 1 : 0); to(s, 'browY', t > 0.15 && t < 2.4 ? -10 : 0);
  if (s.reduce) return;
  const y = hop(t, 0.14, 0.62, 72);
  if (y !== null) setv(s, 'rootY', y);
  const sy = t < 0.14 ? 0.8 : t < 0.5 ? 1.1 : t < 0.62 ? 1 : t < 0.76 ? 0.86 : 1;
  to(s, 'rootSy', sy, 'pop'); to(s, 'rootSx', 1 + (1 - sy) * 0.7, 'pop');
  to(s, 'jaw', t > 0.12 && t < 1.06 ? 1 : 0, t < 1.06 ? 'pop' : 'shut');
  if (t >= 0.18 && t < 1.12) { const f = (t - 0.18) / 0.94; setv(s, 'pearlY', -250 * 4 * f * (1 - f)); } else to(s, 'pearlY', 0, 'catch');
  to(s, 'pearlS', t >= 0.18 && t < 1.12 ? 1.08 : 1);
  to(s, 'lookY', t > 0.2 && t < 1.1 ? -1 : 0); to(s, 'pupil', t > 0.2 && t < 1.1 ? 1.2 : 1);
  to(s, 'headRot', t < 0.14 ? 9 : t < 1.1 ? -14 : keyAt(IN_HEAD, t), t < 1.1 ? 'bouncy' : 'jelly');
  const sq = t > 1.08 && t < 1.22; to(s, 'headSy', sq ? 0.86 : 1); to(s, 'headSx', sq ? 1.08 : 1);
  if (at(s, 1.12)) { ring(s, 1.5, 1); burst(s, 1); }
  if (at(s, 1.3)) ring(s, 1.8, 0.8);
  to(s, 'tail', t > 1.15 && t < 2.5 ? 14 * Math.sin((2 * Math.PI * (t - 1.15)) / 0.42) : 0);
}
// (5) Kết thúc ca: a contented nod with closed happy eyes, a small hop, one soft sparkle.
function driveCheckOut(s: Rig): void {
  'worklet';
  base(s);
  const t = s.t;
  to(s, 'eyeHappy', t > 0.04 && t < 1.8 ? 1 : 0); to(s, 'browY', t < 1.8 ? -8 : 0);
  to(s, 'glow', t > 0.55 && t < 1.4 ? 1.3 : 0.6, 'quick');
  if (s.reduce) return;
  to(s, 'headRot', keyAt(OUT_HEAD, t), 'bouncy');
  const y = hop(t, 0.36, 0.66, 40);
  if (y !== null) setv(s, 'rootY', y);
  const sy = t > 0.3 && t < 0.36 ? 0.9 : t >= 0.36 && t < 0.56 ? 1.05 : t >= 0.66 && t < 0.78 ? 0.92 : 1;
  to(s, 'rootSy', sy, 'pop'); to(s, 'rootSx', 1 + (1 - sy) * 0.7, 'pop');
  if (at(s, 0.66)) { ring(s, 1.6, 0.85); burst(s, 0.5); }
  to(s, 'tail', keyAt(OUT_TAIL, t));
}
// (6) Mất mạng: the pearl goes dim grey, worried brow, the head turns one way and the other hunting for a signal.
function driveOffline(s: Rig): void {
  'worklet';
  base(s);
  const t = s.t, T = s.T;
  to(s, 'light', 0.08); to(s, 'glow', 0); to(s, 'sig', 1); to(s, 'brow', -0.9); to(s, 'browY', -4);
  if (s.reduce) { to(s, 'headRot', -6); to(s, 'lookX', -0.6); to(s, 'lookY', -0.5); return; }
  const left = t % 4 < 2;
  to(s, 'headRot', left ? -13 : 7, 'curious'); to(s, 'lookX', left ? -0.9 : 0.9); to(s, 'lookY', -0.7);
  to(s, 'headY', -6, 'soft');
  const br = Math.sin((2 * Math.PI * T) / 4);
  to(s, 'rootSy', 1 + 0.012 * br, 'soft'); to(s, 'rootSx', 1 - 0.008 * br, 'soft');
  const b = t % 4;
  to(s, 'eyeOpen', b > 1.7 && b < 1.83 ? 0.05 : 1, 'snap');
  to(s, 'tail', -8, 'soft');
}
// (7) Đang tải: the pearl leaves the mouth and spins round inside the coil with a lime trail; the eyes follow it.
function driveLoading(s: Rig): void {
  'worklet';
  base(s);
  if (s.reduce) { to(s, 'light', 0.55 + 0.45 * Math.abs(Math.cos((Math.PI * s.t) / 1.3))); to(s, 'glow', 0.4); return; }
  to(s, 'orbitMix', 1, 'soft'); to(s, 'orbitSpeed', 1, 'soft'); to(s, 'jaw', 0.4, 'quick'); to(s, 'glow', 0.9);
  const a = (s.orbit * Math.PI) / 180, dx = CX + ORBIT * Math.cos(a) - 540, dy = CY + ORBIT * Math.sin(a) - (CY - 208);
  to(s, 'lookX', clamp(dx / 80, -1, 1)); to(s, 'lookY', clamp(dy / 220, -1, 1));
  to(s, 'headRot', 7 * Math.sin(a) - 3, 'soft'); to(s, 'brow', 0.3);
}
function drive(s: Rig): void {
  'worklet';
  switch (s.name) {
    case 'intro': driveIntro(s); break;
    case 'tap': driveTap(s); break;
    case 'checkIn': driveCheckIn(s); break;
    case 'checkOut': driveCheckOut(s); break;
    case 'offline': driveOffline(s); break;
    case 'loading': driveLoading(s); break;
    default: driveIdle(s);
  }
}
/** One 1/240 s step: a one-shot that ran out hands over, the state sets targets, the springs move. */
export function substep(s: Rig): void {
  'worklet';
  const dur = ONE_SHOT[s.name];
  if (dur && s.t >= dur) enterState(s, ONE_SHOT[s.want] ? 'idle' : s.want);
  s.stamp += 1;
  drive(s);
  const v = s.v, dv = s.dv, tg = s.tg;
  for (let i = 0; i < CHANNELS.length; i++) {
    const k = CHANNELS[i];
    if (s.held[k] === s.stamp) continue;
    if (s.reduce && !TONAL[k]) { v[k] = tg[k]; dv[k] = 0; continue; }
    const sp = SPRING[s.pr[k]];
    dv[k] += (sp[0] * (tg[k] - v[k]) - sp[1] * dv[k]) * H;
    v[k] += dv[k] * H;
  }
  for (let j = 0; j < RINGS; j++) if (s.rl[j] > 0) { s.ra[j] += H; if (!(s.ra[j] < s.rl[j])) s.rl[j] = 0; }
  if (s.burstK < 1) s.burstK = Math.min(1, s.burstK + H / 0.95);
  s.orbit += ((v.orbitSpeed * 360) / 1.15) * H;
  // the mane trails the head's turns and the body's hops (follow-through)
  const aim = s.reduce ? 0 : clamp(-(dv.headRot + dv.rootRot) * 0.05 + dv.rootY * 0.02, -22, 22);
  s.maneV += (240 * (aim - s.mane) - 2 * 0.3 * Math.sqrt(240) * s.maneV) * H;
  s.mane += s.maneV * H;
  s.sigT += H;
  s.t += H;
  s.T += H;
}
/** Advances the rig by dt seconds in whole 1/240 s steps (the rest carries over to the next frame). */
export function stepRig(s: Rig, dt: number): void {
  'worklet';
  s.acc += dt;
  while (s.acc >= H - 1e-9) { substep(s); s.acc -= H; }
}
function setReduce(s: Rig, b: boolean): void {
  'worklet';
  s.reduce = b;
  if (b) { for (let j = 0; j < RINGS; j++) s.rl[j] = 0; s.burstK = 1; } // rings already in flight stop too
}
/** A one-shot asked for starts now; a lasting state waits for a running one-shot to end. */
function wantState(s: Rig, w: DragonState): void {
  'worklet';
  s.want = w;
  if (ONE_SHOT[w]) enterState(s, w);
  else if (!ONE_SHOT[s.name] && s.name !== w) enterState(s, w);
}
/** One UI frame: follow the screen's state, Reduce Motion and taps, then move `ms` milliseconds (at most 50). */
export function tick(s: Rig, ms: number, want: DragonState, reduce: boolean, taps: number): void {
  'worklet';
  if (reduce !== s.reduce) {
    setReduce(s, reduce);
    // the app assumes Giảm chuyển động until the phone answers, a moment after start: an entrance just begun restarts with motion
    if (!reduce && s.name === 'intro' && s.t < 0.3) enterState(s, 'intro');
  }
  if (taps !== s.taps) { s.taps = taps; if (s.name !== 'intro') enterState(s, 'tap'); }
  if (want !== s.want) wantState(s, want);
  stepRig(s, Math.min(ms, 50) / 1000);
}

/** A rig standing in `start` (the entrance, or the screen's state), asked to rest in `want`. Built on the JS thread. */
export function makeRig(start: DragonState, want: DragonState, reduce: boolean): Rig {
  const zero: Record<string, number> = {};
  for (const k of CHANNELS) zero[k] = 0;
  const s: Rig = {
    v: { ...INIT }, dv: { ...zero }, tg: { ...INIT }, pr: { ...DEF }, held: { ...zero }, name: start, from: '', want, t: 0, T: 0, stamp: 0, cues: [],
    lastPulse: -1, reduce, ra: [0, 0, 0, 0, 0], rl: [0, 0, 0, 0, 0], rg: [0, 0, 0, 0, 0], burstK: 1, burstAmt: 0, orbit: 0, mane: 0, maneV: 0,
    sigT: 0, acc: 0, taps: 0, dead: false,
  };
  if (start === 'intro') enterIntro(s);
  else if (start === 'loading') orbitFromMouth(s);
  return s;
}

// ---------------------------------------------------------------- drawing
// Matrices are [a, b, c, d, e, f] as in SVG matrix(a b c d e f); each helper appends one step on the right.
function move(m: number[], x: number, y: number): number[] {
  'worklet';
  return [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}
function turn(m: number[], deg: number): number[] {
  'worklet';
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [m[0] * c + m[2] * s, m[1] * c + m[3] * s, m[2] * c - m[0] * s, m[3] * c - m[1] * s, m[4], m[5]];
}
function grow(m: number[], sx: number, sy: number): number[] {
  'worklet';
  return [m[0] * sx, m[1] * sx, m[2] * sy, m[3] * sy, m[4], m[5]];
}
function turnAbout(m: number[], deg: number, x: number, y: number): number[] {
  'worklet';
  return move(turn(move(m, x, y), deg), -x, -y);
}
/** Path data placed by matrix m, as an SVG path string in box units (0.1 precision, like the demo). */
function bake(p: number[], m: number[]): string {
  'worklet';
  let s = '';
  let i = 0;
  while (i < p.length) {
    const c = p[i++];
    if (c === 4) { s += 'Z'; continue; }
    s += c === 0 ? 'M' : c === 1 ? 'L' : c === 2 ? 'Q' : 'C';
    const n = c < 2 ? 2 : c === 2 ? 4 : 6;
    for (let k = 0; k < n; k += 2) {
      const x = p[i + k], y = p[i + k + 1];
      s += (k ? ' ' : '') + n1(m[0] * x + m[2] * y + m[4]) + ' ' + n1(m[1] * x + m[3] * y + m[5]);
    }
    i += n;
  }
  return s;
}
function poly(xs: number[], ys: number[], m: number[]): string {
  'worklet';
  let s = '';
  for (let i = 0; i < xs.length; i++) s += (i ? 'L' : 'M') + n1(m[0] * xs[i] + m[2] * ys[i] + m[4]) + ' ' + n1(m[1] * xs[i] + m[3] * ys[i] + m[5]);
  return s + 'Z';
}
function widthAt(u: number, wn: number): number {
  'worklet';
  return W_TAIL + (wn - W_TAIL) * (1 - Math.pow(u, 1.7));
}
/** Body outline from the neck (u = 0) to a round tail tip (u = 1), and the lighter belly band on the inner side. */
function bodyPaths(ph: number, wn: number, m: number[]): { body: string; belly: string } {
  'worklet';
  const N = 96, r = Math.PI / 180, xs: number[] = [], ys: number[] = [], ix: number[] = [], iy: number[] = [], bx: number[] = [], by: number[] = [], cx: number[] = [], cy: number[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, phi = ph + (TAIL - ph) * u, w = widthAt(u, wn), c = Math.cos(phi * r), sn = Math.sin(phi * r);
    xs.push(CX + (R + w / 2) * c); ys.push(CY + (R + w / 2) * sn);
    ix.push(CX + (R - w / 2) * c); iy.push(CY + (R - w / 2) * sn);
    if (u >= 0.05 && u <= 0.88) {
      const bw = w * 0.2 * Math.sin((Math.PI * (u - 0.05)) / 0.83), rc = R - w * 0.22;
      bx.push(CX + (rc + bw / 2) * c); by.push(CY + (rc + bw / 2) * sn);
      cx.push(CX + (rc - bw / 2) * c); cy.push(CY + (rc - bw / 2) * sn);
    }
  }
  const a = TAIL * r, ox = Math.cos(a), oy = Math.sin(a), ex = CX + R * ox, ey = CY + R * oy;
  for (let k = 1; k < 8; k++) {
    const c = (Math.cos((Math.PI * k) / 8) * W_TAIL) / 2, sn = (Math.sin((Math.PI * k) / 8) * W_TAIL) / 2;
    xs.push(ex + c * ox + sn * oy); ys.push(ey + c * oy - sn * ox);
  }
  for (let i = N; i >= 0; i--) { xs.push(ix[i]); ys.push(iy[i]); }
  for (let i = cx.length - 1; i >= 0; i--) { bx.push(cx[i]); by.push(cy[i]); }
  return { body: poly(xs, ys, m), belly: poly(bx, by, m) };
}
const OFF_PATH = 'M0 0';

/** Every drawn part of the dragon for the rig's pose. Parts that did not move keep their previous values. */
export function rigFrame(s: Rig, prev: Frame | null): Frame {
  'worklet';
  const p = s.v, f: Frame = {}, r = Math.PI / 180;
  // head on the ring, turned along it; the root squashes and stretches about the lowest point of the body
  const ph = TAIL + (NECK - TAIL) * p.swim;
  const Fx = CX + R * Math.cos(ph * r) + p.headX, Fy = CY + R * Math.sin(ph * r) + p.headY;
  const Frot = ph + 90 + TILT + p.headRot, Fsx = HEAD * p.headSx, Fsy = HEAD * p.headSy;
  const wn = W_NECK * (0.5 + 0.5 * p.swim);
  const M = move(grow(turn(move([1, 0, 0, 1, 0, 0], p.rootX + PV_X, p.rootY + PV_Y), p.rootRot), p.rootSx, p.rootSy), -PV_X, -PV_Y);
  const HM = grow(turn(move(M, Fx, Fy), Frot), Fsx, Fsy);
  // the pearl follows the mouth (or its orbit) through the root but keeps its round shape
  const fa = Frot * r, mx = PEARL_X * Fsx, my = PEARL_Y * Fsy;
  const pmx = Fx + mx * Math.cos(fa) - my * Math.sin(fa), pmy = Fy + mx * Math.sin(fa) + my * Math.cos(fa);
  const oa = s.orbit * r, qx = pmx + (CX + ORBIT * Math.cos(oa) - pmx) * p.orbitMix, qy = pmy + (CY + ORBIT * Math.sin(oa) - pmy) * p.orbitMix;
  const px = M[0] * qx + M[2] * qy + M[4] + p.pearlX, py = M[1] * qx + M[3] * qy + M[5] + p.pearlY;
  const pr = PEARL_R * HEAD * p.pearlS * (1 - 0.22 * p.orbitMix);
  const cx = n1(px), cy = n1(py);

  f.vis = { opacity: n3(clamp(p.vis, 0, 1)) };
  const glowOn = p.glow > 0.02;
  f.glow = glowOn ? { cx, cy, r: n1(pr * (1.5 + 0.45 * Math.min(p.glow, 2))), opacity: n3(clamp(p.glow * 0.6, 0, 1)) }
    : prev && prev.glow.opacity === 0 ? prev.glow : { cx, cy, r: n1(pr), opacity: 0 };
  for (let j = 0; j < RINGS; j++) {
    const k = s.rl[j] > 0 ? s.ra[j] / s.rl[j] : 0, key = RING_KEYS[j];
    if (k > 0 && k < 1) {
      f[key] = { cx, cy, r: n1(pr * (1.08 + 2.6 * k)), strokeWidth: n1(11 * (1 - 0.6 * k)), opacity: n3(s.rg[j] * (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88)) };
    } else f[key] = prev && prev[key].opacity === 0 ? prev[key] : { cx, cy, r: n1(pr), strokeWidth: 11, opacity: 0 };
  }
  // Đang tải: the lime trail behind the pearl
  const orbitOn = p.orbitMix > 0.03;
  f.orbitG = { opacity: orbitOn ? n3(p.orbitMix) : 0 };
  for (let i = 0; i < 10; i++) {
    const key = ORBIT_KEYS[i];
    f[key] = orbitOn || !prev ? { d: bake(ORBIT_ARC, grow(turn(move(M, CX, CY), s.orbit - 125 + i * 12.5), ORBIT, ORBIT)) } : prev[key];
  }
  for (let i = 0; i < 5; i++) {
    const u = SPIKES[2 * i], k = (SPIKES[2 * i + 1] * wn) / W_NECK, phi = ph + (TAIL - ph) * u, w = widthAt(u, wn);
    const spot = move(M, CX + (R + w / 2 - 6) * Math.cos(phi * r), CY + (R + w / 2 - 6) * Math.sin(phi * r));
    f[SPIKE_KEYS[i]] = { d: bake([0, -0.55 * k, 6, 2, -0.28 * k, -0.55 * k, -0.46 * k, -1.02 * k, 2, 0.14 * k, -0.72 * k, 0.55 * k, 6, 4], turn(spot, phi + 90)) };
  }
  f.tail = { d: bake(TUFT_D, turn(move(M, CX + R * Math.cos(TAIL * r), CY + R * Math.sin(TAIL * r)), TAIL - 90 + p.tail)) };
  const B = bodyPaths(ph, wn, M);
  f.body = { d: B.body };
  f.belly = { d: B.belly };

  f.hornB = { d: bake(HORN_B, HM) };
  for (let i = 0; i < 3; i++) f[MANE_KEYS[i]] = { d: bake(MANE[i], turnAbout(HM, s.mane * (0.7 + 0.35 * i), MANE_PIVOT[2 * i], MANE_PIVOT[2 * i + 1])) };
  // inside of the mouth in deep red, so an open jaw reads as a mouth (not a loose part)
  const ja = p.jaw * 22, jc = Math.cos(ja * r), js = Math.sin(ja * r);
  f.mouth = { d: poly([HINGE_X, 160, 250, HINGE_X + 150 * jc - 50 * js, HINGE_X + 48 * jc - 32 * js], [HINGE_Y, -16, -16, HINGE_Y + 150 * js + 50 * jc, HINGE_Y + 48 * js + 32 * jc], HM) };
  f.jaw = { d: bake(JAW_D, turnAbout(HM, ja, HINGE_X, HINGE_Y)) };
  f.fang = { d: bake(FANG_D, HM) };
  f.hornF = { d: bake(HORN_F, HM) };
  f.head = { d: bake(HEAD_D, HM) };
  f.nostril = { d: bake(CIRCLE, grow(turn(move(HM, 250, -84), -18), 10, 6)) };
  f.smile = { d: bake(SMILE_D, HM) };
  // happy eyes: the open eye shuts like a blink, then the smile arc shows, so the two never overlap see-through
  const lx = clamp(p.lookX, -1, 1) * 12, ly = clamp(p.lookY, -1, 1) * 16;
  const hk = clamp(p.eyeHappy / 0.55, 0, 1), shut = hk * hk * (3 - 2 * hk), eo = Math.max(0.05, clamp(p.eyeOpen, 0.05, 1) * (1 - shut));
  const EM = move(HM, EYE_X, EYE_Y), OM = grow(EM, 1, eo);
  f.eyeG = { opacity: shut < 0.98 ? 1 : 0 };
  f.eye = { d: bake(CIRCLE, grow(OM, 54, 60)) };
  // the eye's outline as a filled ring (draw with evenodd): it squashes with the blink as the demo's scaled stroke does
  f.eyeLine = { d: bake(CIRCLE, grow(OM, 54 + EYE_LINE, 60 + EYE_LINE)) + bake(CIRCLE, grow(OM, 54 - EYE_LINE, 60 - EYE_LINE)) };
  f.pupil = { d: bake(CIRCLE, grow(move(OM, 8 + lx, 4 + ly), 32 * p.pupil, 32 * p.pupil)) };
  f.hl = { d: bake(CIRCLE, grow(move(OM, -4 + lx, -10 + ly), 11, 11)) + bake(CIRCLE, grow(move(OM, 19 + lx, 15 + ly), 5, 5)) };
  f.happy = { d: bake(HAPPY_D, EM), opacity: p.eyeHappy > 0.4 ? n3(clamp((p.eyeHappy - 0.4) / 0.25, 0, 1)) : 0 };
  f.brow = { d: bake(BROW_D, turnAbout(move(HM, 0, p.browY), p.brow * 15, 76, -176)) };
  // Mất mạng: three grey arcs that light one after another, as if hunting for a signal
  const sigOn = p.sig > 0.01;
  f.sigG = { opacity: sigOn ? n3(p.sig) : 0 };
  const SM = move(M, 716, 330);
  f.sigDot = sigOn || !prev ? { d: bake(CIRCLE, grow(SM, 10, 10)) } : prev.sigDot;
  for (let i = 0; i < 3; i++) {
    const key = SIG_KEYS[i], phase = (((s.sigT * 0.9 - i * 0.22) % 1) + 1) % 1;
    f[key] = sigOn || !prev ? { d: bake(SIG_ARC, grow(SM, SIG_R[i], SIG_R[i])), opacity: phase < 0.55 ? 1 : 0.25 } : prev[key];
  }

  f.pearl = { cx, cy, r: n1(pr) };
  f.crescent = { d: `M${n1(px + 0.816 * pr)} ${n1(py - 0.38 * pr)}A${n1(0.9 * pr)} ${n1(0.9 * pr)} 0 0 1 ${n1(px - 0.737 * pr)} ${n1(py + 0.516 * pr)}A${n1(1.25 * pr)} ${n1(1.25 * pr)} 0 0 0 ${n1(px + 0.816 * pr)} ${n1(py - 0.38 * pr)}Z` };
  f.limeG = { opacity: n3(clamp(p.light, 0, 1)) };
  f.pearlHl = { d: bake(CIRCLE, grow(turn(move([1, 0, 0, 1, 0, 0], px - 0.33 * pr, py - 0.36 * pr), -38), 0.27 * pr, 0.17 * pr)), opacity: n3(0.3 + 0.6 * p.light) };
  // sparkles from the pearl
  let lime = OFF_PATH, card = OFF_PATH, sparkO = 0;
  if (s.burstAmt > 0 && s.burstK < 1) {
    const k = s.burstK, amt = s.burstAmt, n = amt > 0.7 ? 12 : 8, e = 1 - Math.pow(1 - k, 3);
    lime = ''; card = '';
    for (let i = 0; i < n; i++) {
      const a = ((i * 360) / n + 14 + (i % 2) * 9) * r, d = 70 + (150 + 120 * amt) * e * (i % 2 ? 0.78 : 1);
      const z = (12 + 18 * amt) * Math.pow(1 - k, 0.7) * (i % 2 ? 0.7 : 1);
      if (z < 0.6) continue;
      const star = bake(STAR, grow(turn(move([1, 0, 0, 1, 0, 0], px + d * Math.cos(a), py + d * Math.sin(a)), k * 90), z, z));
      if (i % 3) lime += star; else card += star;
    }
    sparkO = n3(Math.min(1, 1.6 * (1 - k)));
    if (!lime) lime = OFF_PATH;
    if (!card) card = OFF_PATH;
  }
  f.sparkG = { opacity: sparkO };
  f.sparkLime = { d: lime };
  f.sparkCard = { d: card };
  return f;
}

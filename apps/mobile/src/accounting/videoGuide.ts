/**
 * Video hướng dẫn on the phone (07/11/2026): the web's step-by-step videos of Kế toán, played in a WebView from the web
 * (public files, test data only), with the steps listed under the player (tap a step to jump there).
 * videoGuides.json is written by scripts/video-guides/record.cjs, the same content as the web's copy
 * (tests/video-guide.test.cjs keeps the two equal). Pure data and rules only.
 */
import content from './videoGuides.json';

export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL || 'https://fieldpulse-baolong.vercel.app';

export type VideoStep = { text: string; at: number };
export type VideoLesson = {
  id: string; title: string; who: 'owner' | 'accountant'; sections: string[]; summary: string;
  video: string; poster: string; duration: number; steps: VideoStep[]; result: string;
};
export const VIDEO_LESSONS = content.lessons as VideoLesson[];

/** The SUPER_ADMIN sees every lesson, the accountant the accountant's ones, anyone else none (like the web). */
export function lessonsFor(role: string | null | undefined): VideoLesson[] {
  const r = String(role || '').toUpperCase();
  if (r === 'SUPER_ADMIN') return VIDEO_LESSONS;
  if (r === 'ACCOUNTANT') return VIDEO_LESSONS.filter(l => l.who === 'accountant');
  return [];
}

/** Index of the step playing at time t (seconds); -1 during the title card. Same rule as the web. */
export function activeStep(steps: VideoStep[], t: number): number {
  let i = -1;
  for (let k = 0; k < steps.length; k++) if (t + 0.05 >= steps[k].at) i = k;
  return i;
}

/** 52 → "0:52". */
export function clockLabel(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const esc = (v: string) => v.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);

/**
 * The player page inside the WebView: one <video> from the web, its time sent to the app twice a second, a failed load
 * reported, and window.seekTo(t) for the step list.
 */
export function playerHtml(lesson: VideoLesson, base: string = WEB_URL): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:#0f172a}video{display:block;width:100%;height:100%;object-fit:contain;background:#0f172a}</style></head>
<body><video id="v" controls playsinline preload="metadata" poster="${esc(base + lesson.poster)}" src="${esc(base + lesson.video)}"></video>
<script>var v=document.getElementById('v'),last=-1;
function send(m){if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(m));}
v.addEventListener('timeupdate',function(){var t=Math.floor(v.currentTime*2)/2;if(t!==last){last=t;send({type:'time',t:v.currentTime});}});
v.addEventListener('error',function(){send({type:'error'});});
window.seekTo=function(t){try{v.currentTime=t;v.play();}catch(e){}};</script></body></html>`;
}

/** A message from the player page; anything else is ignored. */
export function parsePlayerMessage(data: string): { type: 'time'; t: number } | { type: 'error' } | null {
  try {
    const m = JSON.parse(data);
    if (m?.type === 'time' && typeof m.t === 'number' && Number.isFinite(m.t)) return { type: 'time', t: m.t };
    if (m?.type === 'error') return { type: 'error' };
  } catch { /* not ours */ }
  return null;
}

/** The script the app injects to jump the video to a step. */
export const seekScript = (at: number) => `window.seekTo && window.seekTo(${Number(at) || 0}); true;`;

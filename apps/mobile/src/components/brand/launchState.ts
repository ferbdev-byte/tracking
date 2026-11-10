// Hand-over between the launch picture (LaunchIntro) and the first screen. The first screen mounts while the launch
// picture still covers it, so an entrance played at mount would never be seen: the mark on Đăng nhập waits here and
// drops into its tile as the picture clears. With no launch picture on screen (every later visit), nothing waits.

let showing = false;
const waiting = new Set<() => void>();

/** LaunchIntro, on mount. */
export function launchPictureShown(): void {
  showing = true;
}

/** LaunchIntro, when its picture starts to clear, and again when it unmounts (so a waiting entrance can never be lost). */
export function launchPictureLeaving(): void {
  showing = false;
  const run = [...waiting];
  waiting.clear();
  run.forEach(start => start());
}

/** Runs `start` now, or when the launch picture starts to clear if it is still up. Returns a cancel for unmount. */
export function afterLaunchPicture(start: () => void): () => void {
  if (!showing) {
    start();
    return () => {};
  }
  waiting.add(start);
  return () => { waiting.delete(start); };
}

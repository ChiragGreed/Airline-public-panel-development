// Preserve the context unlocked by the sign-in gesture through async authentication
// and React Strict Mode's effect replay. No media capture or sound starts here.
let context: AudioContext | null = null;
let owners = 0;
let cleanup: ReturnType<typeof setTimeout> | undefined;
function getContext() {
  clearTimeout(cleanup);
  if (typeof AudioContext === 'undefined') return null;
  if (!context || context.state === 'closed') context = new AudioContext();
  return context;
}
function disposeAfter(delay: number) {
  clearTimeout(cleanup);
  cleanup = setTimeout(() => {
    if (owners) return;
    const current = context; context = null;
    void current?.close().catch(() => {});
  }, delay);
}
export function unlockCallAudio() {
  try {
    const current = getContext();
    if (!owners) disposeAfter(30000); // Failed/cancelled sign-in cannot leave a context alive.
    return current?.resume().catch(() => {});
  } catch { return undefined; }
}
export function acquireCallAudio() {
  const current = getContext(); owners++;
  return current;
}
export function releaseCallAudio() {
  owners = Math.max(0, owners - 1);
  if (!owners) disposeAfter(0);
}

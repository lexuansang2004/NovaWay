let floating: Window | null = null;
const changed = 'novaway:journey-visibility';
export function journeyIsVisible(): boolean {
  return !document.hidden || !!(floating && !floating.closed && !floating.document.hidden);
}
export function observeJourneyVisibility(listener: () => void): () => void {
  document.addEventListener('visibilitychange', listener);
  document.addEventListener(changed, listener);
  return () => { document.removeEventListener('visibilitychange', listener); document.removeEventListener(changed, listener); };
}
export function registerJourneyFloatingWindow(win: Window): () => void {
  floating = win;
  const notify = () => document.dispatchEvent(new Event(changed));
  const release = () => {
    win.document.removeEventListener('visibilitychange', notify); win.removeEventListener('pagehide', release);
    if (floating === win) { floating = null; notify(); }
  };
  win.document.addEventListener('visibilitychange', notify); win.addEventListener('pagehide', release, { once: true }); notify();
  return release;
}
// Use the visible surface's clock so stale values expire even if the opener is throttled.
export function observeJourneyClock(tick: () => void): () => void {
  let clock: Window, timer: number;
  const arm = () => {
    if (clock) clock.clearInterval(timer);
    clock = floating && !floating.closed ? floating : window;
    tick(); timer = clock.setInterval(tick, 1000);
  };
  const stopVisibility = observeJourneyVisibility(arm); arm();
  return () => { stopVisibility(); clock.clearInterval(timer); };
}

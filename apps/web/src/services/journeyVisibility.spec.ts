import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { journeyIsVisible, observeJourneyVisibility, registerJourneyFloatingWindow, observeJourneyClock } from './journeyVisibility';
let main: EventTarget & { hidden: boolean }, release: (() => void)[];
beforeEach(() => { main = Object.assign(new EventTarget(), { hidden: false }); release = []; vi.stubGlobal('document', main); });
afterEach(() => { release.forEach(fn => fn()); vi.unstubAllGlobals(); });
function floating() { return Object.assign(new EventTarget(), { closed: false, document: Object.assign(new EventTarget(), { hidden: false }) }); }
describe('explicit visible journey surfaces', () => {
  it('moves the freshness clock to PiP and releases both timer owners correctly', () => {
    const owner = { setInterval: vi.fn(() => 11), clearInterval: vi.fn() }; vi.stubGlobal('window', owner);
    const tick = vi.fn(), stop = observeJourneyClock(tick); release.push(stop);
    const win = Object.assign(floating(), { setInterval: vi.fn(() => 22), clearInterval: vi.fn() });
    const close = registerJourneyFloatingWindow(win as unknown as Window); release.push(close);
    expect(owner.clearInterval).toHaveBeenCalledWith(11); expect(win.setInterval).toHaveBeenCalledWith(tick, 1000);
    close(); expect(win.clearInterval).toHaveBeenCalledWith(22); expect(owner.setInterval).toHaveBeenCalledTimes(2);
    stop(); expect(owner.clearInterval).toHaveBeenCalledTimes(2);
  });
  it('hidden owner alone cannot keep publishing', () => { expect(journeyIsVisible()).toBe(true); main.hidden = true; expect(journeyIsVisible()).toBe(false); });
  it('only a registered, open and visible PiP extends foreground', () => {
    main.hidden = true; const win = floating(); expect(journeyIsVisible()).toBe(false);
    release.push(registerJourneyFloatingWindow(win as unknown as Window)); expect(journeyIsVisible()).toBe(true);
    win.document.hidden = true; expect(journeyIsVisible()).toBe(false); win.document.hidden = false;
    win.closed = true; expect(journeyIsVisible()).toBe(false);
  });
  it('pagehide clears visibility and notifies before further samples', () => {
    const listener = vi.fn(); release.push(observeJourneyVisibility(listener)); main.hidden = true; const win = floating();
    release.push(registerJourneyFloatingWindow(win as unknown as Window)); expect(journeyIsVisible()).toBe(true);
    win.dispatchEvent(new Event('pagehide')); expect(journeyIsVisible()).toBe(false); expect(listener).toHaveBeenCalledTimes(2);
    win.document.dispatchEvent(new Event('visibilitychange')); expect(listener).toHaveBeenCalledTimes(2);
  });
  it('late cleanup of an older surface cannot clear a newer one; observer cleanup removes listeners', () => {
    main.hidden = true; const older = floating(), newer = floating(), listener = vi.fn();
    const stop = observeJourneyVisibility(listener); release.push(stop);
    const oldRelease = registerJourneyFloatingWindow(older as unknown as Window); release.push(oldRelease);
    release.push(registerJourneyFloatingWindow(newer as unknown as Window)); oldRelease(); expect(journeyIsVisible()).toBe(true);
    stop(); listener.mockClear(); main.dispatchEvent(new Event('visibilitychange')); newer.document.dispatchEvent(new Event('visibilitychange')); expect(listener).not.toHaveBeenCalled();
  });
});

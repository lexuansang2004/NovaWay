import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { useLiveTrip } from '@/services/useLiveTrip';
import { JourneyContext } from '@/contexts/journeyContext';
import LiveMapPage from '@/pages/LiveMapPage';
import { registerJourneyFloatingWindow } from '@/services/journeyVisibility';
import { JourneyRadarSlot } from './JourneyRadarHud';

export function JourneyWorkspace({ children }: { children: ReactNode }) {
  const live = useLiveTrip(), location = useLocation(), navigate = useNavigate();
  const onTrip = location.pathname === '/start-trip';
  const [host] = useState(() => { const node = document.createElement('div'); node.dataset.testid = 'journey-workspace'; return node; });
  const [pip, setPip] = useState<Window | null>(null), [collapsed, setCollapsed] = useState(false), [error, setError] = useState('');
  const pipRef = useRef<Window | null>(null), lease = useRef(0), mounted = useRef(false);
  const opening = useRef(false);
  const focusReturn = useRef<{ target: HTMLElement | null; lease: number; tripId: string } | null>(null);
  const visible = onTrip || !!live.trip || !!pip;
  const compact = !!pip || !onTrip;
  const supported = !!window.documentPictureInPicture && window.isSecureContext;
  const tripId = live.trip?.id;
  const active = useRef(tripId); active.current = tripId;
  // pagehide restores the host and clears the reference; close() can return first.
  const closeFloating = useCallback(() => { pipRef.current?.close(); }, []);
  const invalidateLease = useCallback(() => { lease.current++; focusReturn.current = null; }, []);
  const restoreFocus = useCallback(() => {
    const pending = focusReturn.current;
    if (!pending) return;
    if (!mounted.current || pipRef.current || opening.current || pending.lease !== lease.current || pending.tripId !== active.current) { focusReturn.current = null; return; }
    // pagehide may precede the opener gaining focus or React restoring Full/Mini CSS.
    if (document.hidden || !document.hasFocus() || host.dataset.mode === 'pip') return;
    focusReturn.current = null;
    const focused = document.activeElement;
    if (focused && focused !== document.body && focused !== document.documentElement && focused !== pending.target) return;
    const available = (node: HTMLElement | null): node is HTMLElement => !!node && node.isConnected && node.ownerDocument === document && node.tabIndex >= 0 &&
      !node.matches(':disabled') && !node.closest('[hidden], [inert], [aria-hidden="true"]') && node.checkVisibility({ checkVisibilityCSS: true }) && node.getClientRects().length > 0;
    const controls = Array.from(host.querySelectorAll<HTMLElement>('button, summary'));
    const target = available(pending.target) ? pending.target : controls.find(node => available(node) &&
      (node.getAttribute('aria-label') === 'Bản đồ nổi trên ứng dụng khác' || node.textContent?.trim() === 'Bản đồ nổi trên ứng dụng khác')) ??
      controls.find(node => available(node) && node.getAttribute('aria-label') === 'Thông tin chuyến đi');
    target?.focus();
  }, [host]);
  useEffect(() => {
    const cancel = () => { focusReturn.current = null; };
    window.addEventListener('focus', restoreFocus);
    document.addEventListener('pointerdown', cancel, true); document.addEventListener('keydown', cancel, true);
    return () => {
      window.removeEventListener('focus', restoreFocus);
      document.removeEventListener('pointerdown', cancel, true); document.removeEventListener('keydown', cancel, true);
      cancel();
    };
  }, [restoreFocus]);
  useLayoutEffect(() => {
    mounted.current = true; document.body.appendChild(host);
    return () => {
      mounted.current = false; invalidateLease();
      // Return the canvas to its original document before MapLibre releases window listeners.
      if (host.ownerDocument !== document) document.body.appendChild(host);
      closeFloating(); host.remove();
    };
  }, [host, closeFloating, invalidateLease]);
  useLayoutEffect(() => {
    host.className = 'journey-workspace ' + (pip ? 'journey-workspace-pip' : onTrip ? 'journey-workspace-full' : 'journey-workspace-mini');
    host.style.display = visible && !(collapsed && !onTrip && !pip) ? '' : 'none';
    host.dataset.mode = pip ? 'pip' : onTrip ? 'full' : collapsed ? 'collapsed' : 'mini';
    restoreFocus();
  }, [host, pip, onTrip, visible, collapsed, restoreFocus]);
  useEffect(() => { if (onTrip) setCollapsed(false); }, [onTrip]);
  useEffect(() => { if (!tripId) { invalidateLease(); closeFloating(); } }, [tripId, closeFloating, invalidateLease]);
  const restore = useCallback(() => { setCollapsed(false); pipRef.current?.close(); navigate('/start-trip'); window.focus(); }, [navigate]);
  async function openFloating() {
    if (!active.current || !supported || pipRef.current || opening.current) return;
    focusReturn.current = null;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    opening.current = true;
    const own = ++lease.current, tripId = active.current; setError('');
    try {
      const win = await window.documentPictureInPicture!.requestWindow({ width: 360, height: 280 });
      if (!mounted.current || own !== lease.current || active.current !== tripId) { win.close(); return; }
      win.document.title = 'NovaWay · Chuyến đi';
      for (const sheet of document.querySelectorAll('style, link[rel="stylesheet"]')) win.document.head.appendChild(sheet.cloneNode(true));
      win.document.body.style.margin = '0'; win.document.body.style.background = '#020617';
      pipRef.current = win;
      const releaseVisibility = registerJourneyFloatingWindow(win);
      win.addEventListener('pagehide', () => {
        releaseVisibility();
        if (pipRef.current === win) {
          pipRef.current = null;
          if (mounted.current) {
            if (own === lease.current && active.current === tripId) focusReturn.current = { target: opener, lease: own, tripId };
            document.body.appendChild(host); setPip(null);
          }
        }
      }, { once: true });
      win.document.body.appendChild(host); setCollapsed(false); setPip(win);
    } catch { if (mounted.current && own === lease.current) setError('Chưa mở được cửa sổ nổi. Bạn vẫn có thể dùng bản đồ thu nhỏ trong NovaWay.'); }
    finally { opening.current = false; }
  }
  return <JourneyContext.Provider value={{ live, restore, floating: !!pip }}>
    {children}
    {visible && createPortal(<><LiveMapPage compact={compact} onExpand={restore} onFloat={() => void openFloating()} pipSupported={supported} floatError={error} onCollapse={!onTrip && !pip ? () => setCollapsed(true) : undefined} /><JourneyRadarSlot tripId={tripId} mode={pip ? 'pip' : onTrip ? 'full' : 'mini'} /></>, host)}
    {live.trip && collapsed && !onTrip && !pip && <button type="button" data-testid="journey-bubble" onClick={() => setCollapsed(false)} className="fixed bottom-4 right-4 z-30 flex min-h-12 items-center gap-2 rounded-2xl border border-cyan-300/40 bg-slate-950 px-4 py-3 text-cyan-100 shadow-xl focus-visible:outline-2 focus-visible:outline-cyan-200"><MapPin aria-hidden="true" className="h-5 w-5" />Chuyến đi đang diễn ra</button>}
  </JourneyContext.Provider>;
}

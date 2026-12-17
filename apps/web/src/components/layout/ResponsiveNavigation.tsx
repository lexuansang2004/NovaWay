import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { Dialog } from 'radix-ui';
import { Menu, X } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { useLocale } from '@/contexts/locale';

// WEB-02 uses a CSS-pixel breakpoint, not a device/user-agent heuristic.
const DESKTOP_QUERY = '(min-width: 1024px)';

export function ResponsiveNavigation() {
  const { t } = useLocale();
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const desktopRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const transferFocus = useRef(false);
  const location = useLocation();
  const immersive = location.pathname === '/start-trip';
  const showSidebar = desktop && !immersive;

  useEffect(() => {
    const query = window.matchMedia(DESKTOP_QUERY);
    const change = () => {
      // Only relocate focus if it belonged to navigation, not the form/route.
      transferFocus.current = Boolean(
        desktopRef.current?.contains(document.activeElement) ||
        drawerRef.current?.contains(document.activeElement) ||
        document.activeElement === triggerRef.current ||
        document.querySelector('[data-slot="dropdown-menu-content"]')?.contains(document.activeElement),
      );
      setOpen(false);
      setDesktop(query.matches);
    };
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);

  useLayoutEffect(() => {
    if (!transferFocus.current) return;
    transferFocus.current = false;
    const target = showSidebar
      ? desktopRef.current?.querySelector<HTMLElement>('a[aria-current="page"], nav a')
      : triggerRef.current;
    target?.focus();
  }, [showSidebar]);

  // Browser Back/Forward or navigation initiated outside the drawer also closes it.
  useEffect(() => { setOpen(false); }, [location.key]);

  if (showSidebar) {
    return (
      <div ref={desktopRef} data-testid="desktop-navigation" className="h-full w-64 shrink-0 border-r border-white/5">
        <Sidebar onNavigate={() => { transferFocus.current = true; }} />
      </div>
    );
  }

  const header = (
    <header className={immersive ? 'pointer-events-none fixed left-[max(12px,env(safe-area-inset-left))] top-[max(12px,env(safe-area-inset-top))] journey-menu-trigger-layer' : 'flex shrink-0 items-center gap-3 border-b border-white/10 bg-slate-950 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2'}>
      <Dialog.Trigger asChild>
        <button ref={triggerRef} type="button" aria-label={t('Mở menu điều hướng', 'Open navigation menu')} className={`pointer-events-auto flex shrink-0 items-center justify-center rounded-2xl text-cyan-200 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ${immersive ? 'h-[44px] w-[44px] border border-white/15 bg-slate-950/90 shadow-lg backdrop-blur-md' : 'min-h-11 min-w-11'}`}>
          <Menu aria-hidden="true" className={immersive ? "h-[24px] w-[24px]" : "h-6 w-6"} />
        </button>
      </Dialog.Trigger>
      {!immersive && <span className="min-w-0 font-semibold text-white [overflow-wrap:anywhere]">NovaWay</span>}
    </header>
  );
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {immersive ? createPortal(header, document.body) : header}
      <Dialog.Portal>
        <Dialog.Overlay data-testid="navigation-backdrop" className="navigation-backdrop fixed inset-0 z-40 bg-slate-950/75" />
        <Dialog.Content
          ref={drawerRef}
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            // A desktop resize removes the trigger. Never focus that detached node.
            if (window.matchMedia(DESKTOP_QUERY).matches && !immersive) event.preventDefault();
          }}
          className="navigation-drawer fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(20rem,calc(100vw-2rem))] min-w-0 flex-col overflow-y-auto overscroll-contain border-r border-white/10 bg-slate-950 text-slate-100 shadow-xl"
        >
          <div className="flex shrink-0 items-start gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
            <Dialog.Title className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{t('Điều hướng NovaWay', 'NovaWay navigation')}</Dialog.Title>
            <Dialog.Close asChild>
              <button type="button" aria-label={t('Đóng menu điều hướng', 'Close navigation menu')} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-cyan-300">
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>
          <Sidebar hideBrand onNavigate={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

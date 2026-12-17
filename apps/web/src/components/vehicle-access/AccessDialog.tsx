import { useRef,type ReactNode } from 'react';
import { Dialog } from 'radix-ui';
import { X } from 'lucide-react';
import { secondary } from './access-ui';
export function AccessDialog({title,description,children,footer,onClose,busy=false}:{title:string;description:string;children:ReactNode;footer?:ReactNode;onClose:()=>void;busy?:boolean}){
  const returnFocus=useRef(document.activeElement instanceof HTMLElement?document.activeElement:null);
  return <Dialog.Root open onOpenChange={open=>{if(!open&&!busy)onClose();}}><Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm" />
    <Dialog.Content onCloseAutoFocus={e=>{e.preventDefault();if(document.hasFocus()&&returnFocus.current?.isConnected)returnFocus.current.focus();}} onEscapeKeyDown={e=>{if(busy)e.preventDefault();}} onPointerDownOutside={e=>e.preventDefault()}
      className="fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[min(760px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-cyan-300/30 bg-slate-900 text-slate-100 shadow-2xl outline-none [overflow-wrap:anywhere]">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-700 p-4 sm:px-7 sm:py-5"><div className="min-w-0"><p className="mb-1 text-xs tracking-widest text-cyan-300">TỪNG BƯỚC, RÕ RÀNG</p><Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title><Dialog.Description className="mt-2 text-sm text-slate-400">{description}</Dialog.Description></div><button type="button" aria-label="Đóng" disabled={busy} className={secondary+' shrink-0 px-3'} onClick={onClose}><X className="size-4" /></button></header>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-7">{children}</div>
      {footer&&<footer className="shrink-0 border-t border-slate-700 p-4 sm:px-7 sm:py-4">{footer}</footer>}
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}

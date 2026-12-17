import type { ComponentProps } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export function AccountNavigationLink({ children, className = '', direction = 'back', ...props }: ComponentProps<typeof Link> & { direction?: 'back' | 'forward' }) {
  const Icon = direction === 'back' ? ArrowLeft : ArrowRight;
  return <Link {...props} className={'inline-flex min-h-11 w-fit max-w-full items-center gap-2 rounded-xl border border-cyan-400/30 bg-slate-900/60 px-4 py-3 text-sm font-medium text-cyan-100 no-underline transition-colors hover:border-cyan-300/60 hover:bg-cyan-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ' + className}>
    <Icon aria-hidden="true" className="size-4 shrink-0" />
    <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
  </Link>;
}

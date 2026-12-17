import { Link } from 'react-router-dom';
import { Navigation } from 'lucide-react';

export function TermsLink({ from, icon = false }: { from: 'trip' | 'journey' | 'driver' | 'vehicles' | 'access' | 'privacy'; icon?: boolean }) {
  const label = 'Xem và đồng ý điều khoản';
  return <Link to={'/setup?step=terms&' + from + '=1'} aria-label={label}
    className={'inline-flex min-h-11 items-center text-sm font-semibold text-cyan-200 ' + (icon ? 'w-11 shrink-0 justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-cyan-200' : 'underline')}>
    {icon ? <Navigation aria-hidden="true" className="h-5 w-5" /> : label}
  </Link>;
}

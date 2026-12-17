import { useEffect, useState } from 'react';
import { roadSchemeAt } from './mapSchedule';
export function useRoadScheme() {
  const [scheme, setScheme] = useState(roadSchemeAt);
  useEffect(() => {
    const update = () => setScheme(roadSchemeAt());
    const timer = setInterval(update, 1000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => { clearInterval(timer); window.removeEventListener('focus', update); document.removeEventListener('visibilitychange', update); };
  }, []);
  return scheme;
}

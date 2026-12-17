import { useEffect, useSyncExternalStore } from 'react';
import { useAuth } from './AuthContext';

const changed = 'novaway:locale';
const subscribe = (listener: () => void) => {
  window.addEventListener(changed, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener('storage', listener);
  };
};

export function useLocale() {
  const { user } = useAuth();
  const key = user ? 'novaway:web:locale:' + user.id : null;
  const language = useSyncExternalStore(subscribe, () => {
    try { return key && localStorage.getItem(key) === 'en' ? 'en' : 'vi'; }
    catch { return 'vi'; }
  });
  return {
    language,
    t: (vi: string, en: string) => language === 'en' ? en : vi,
    setLanguage(next: 'vi' | 'en') {
      if (!key) return false;
      try { localStorage.setItem(key, next); } catch { return false; }
      window.dispatchEvent(new Event(changed));
      return true;
    },
  };
}

export function DocumentLanguage() {
  const { language } = useLocale();
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  return null;
}

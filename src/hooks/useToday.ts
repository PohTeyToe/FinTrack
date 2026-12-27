import { useSyncExternalStore } from 'react';
import { toDayString } from '../utils/formatters';

const today = () => toDayString(new Date());

const subscribe = (notify: () => void) => {
  let timer: ReturnType<typeof setTimeout>;
  const waitForMidnight = () => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    timer = setTimeout(() => {
      notify();
      waitForMidnight();
    }, midnight.getTime() - now.getTime() + 50);
  };
  waitForMidnight();
  // A sleeping computer misses midnight
  document.addEventListener('visibilitychange', notify);
  window.addEventListener('focus', notify);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', notify);
    window.removeEventListener('focus', notify);
  };
};

/** Today as YYYY-MM-DD, the same everywhere on the page and right again after midnight */
export const useToday = () => useSyncExternalStore(subscribe, today);

import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Current time, re-rendering every `everyMs` and on return to the app (countdowns, "Until" labels). */
export function useNow(everyMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setNow(new Date()); });
    return () => { clearInterval(id); sub.remove(); };
  }, [everyMs]);
  return now;
}

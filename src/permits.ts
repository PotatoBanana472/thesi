// "My permit covers this spot": device only. Council data says "permit zone" but not which area, so the driver ticks the spots their permit covers.
import 'expo-sqlite/localStorage/install';
import { useSyncExternalStore } from 'react';
import type { RuleType } from './rules.ts';

const KEY = 'permitSpots';
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: ReadonlySet<number> } = { raw: null, value: new Set() };

export function getPermits(): ReadonlySet<number> {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    let ids: number[] = [];
    try { ids = raw ? (JSON.parse(raw) as unknown[]).filter((x): x is number => typeof x === 'number') : []; } catch { /* corrupt reads as none */ }
    cache = { raw, value: new Set(ids) };
  }
  return cache.value;
}

export function setPermit(id: number, on: boolean) {
  const s = new Set(getPermits());
  if (on) s.add(id); else s.delete(id);
  localStorage.setItem(KEY, JSON.stringify([...s]));
  listeners.forEach((l) => l());
}

export function usePermits() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, getPermits);
}

/** Rule types to treat as parkable for this spot: the bay filter's type plus 'permit' if the driver's permit covers it. */
export function allowFor(permits: ReadonlySet<number>, id: number, bay?: RuleType | null): RuleType[] {
  return [...(bay ? [bay] : []), ...(permits.has(id) ? ['permit' as const] : [])];
}

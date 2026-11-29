// "Where I parked": device only, never sent to Supabase. localStorage JSON + one photo in the document dir.
import 'expo-sqlite/localStorage/install';
import { useSyncExternalStore } from 'react';
import { File, Paths } from 'expo-file-system';
import { z } from 'zod';

const KEY = 'parked';

export const ParkedSchema = z.object({
  lat: z.number(),
  lng: z.number(),
  at: z.string(), // ISO time it was saved
  note: z.string().optional(),
  photo: z.string().optional(), // file:// uri in Paths.document
  spotId: z.number().optional(),
});
export type Parked = z.infer<typeof ParkedSchema>;

const listeners = new Set<() => void>();
let cache: { raw: string | null; value: Parked | null } = { raw: null, value: null };

export function getParked(): Parked | null {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    let value: Parked | null = null;
    try { value = raw ? ParkedSchema.parse(JSON.parse(raw)) : null; } catch { /* corrupt entry reads as nothing */ }
    cache = { raw, value };
  }
  return cache.value;
}

function write(v: Parked | null) {
  if (v) localStorage.setItem(KEY, JSON.stringify(v));
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

function deletePhoto(uri?: string) {
  if (!uri) return;
  try { const f = new File(uri); if (f.exists) f.delete(); } catch { /* already gone */ }
}

/** Save the car's position. Keeps the old photo/note unless the car moved (~10 m). */
export function setParked(v: { lat: number; lng: number; spotId?: number }) {
  const old = getParked();
  const same = !!old && Math.abs(old.lat - v.lat) < 1e-4 && Math.abs(old.lng - v.lng) < 1e-4;
  if (old && !same) deletePhoto(old.photo);
  write({ ...(same ? old : {}), ...v, at: new Date().toISOString() });
}

export function setParkedNote(note: string) {
  const old = getParked();
  if (old) write({ ...old, note: note.trim() || undefined });
}

/** Copy a picker/camera image into app storage so it survives cache clears. */
export async function setParkedPhoto(sourceUri: string) {
  const old = getParked();
  if (!old) return;
  const dest = new File(Paths.document, `parked-${Date.now()}.jpg`);
  await new File(sourceUri).copy(dest);
  deletePhoto(old.photo);
  write({ ...old, photo: dest.uri });
}

export function clearParked() {
  deletePhoto(getParked()?.photo);
  write(null);
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function useParked(): Parked | null {
  return useSyncExternalStore(subscribe, getParked);
}

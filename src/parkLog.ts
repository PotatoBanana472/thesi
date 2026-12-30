// Proof of parking: each logged park keeps when, where, what the app said and the sign rules then, plus an optional
// sign photo, so a driver can challenge a fine. Device only, like parked.ts: never sent to Supabase.
import 'expo-sqlite/localStorage/install';
import { useSyncExternalStore } from 'react';
import { File, Paths } from 'expo-file-system';
import { z } from 'zod';
import { formatRule, RuleSchema } from './rules.ts';

const KEY = 'parkLog';
const KEEP = 30; // calibration knob: fines arrive by post weeks later; 30 parks covers that for most drivers

export const ProofSchema = z.object({
  at: z.string(), // ISO check-in time
  lat: z.number(),
  lng: z.number(),
  spotId: z.number(),
  label: z.string(),
  answer: z.string(), // the app's verdict at check-in: "Until 3:40pm • 2-hour limit"
  rules: z.array(RuleSchema),
  photo: z.string().optional(), // file:// in Paths.document
});
export type Proof = z.infer<typeof ProofSchema>;

const listeners = new Set<() => void>();
let cache: { raw: string | null; value: Proof[] } = { raw: null, value: [] };

export function getLog(): Proof[] {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    let value: Proof[] = [];
    try { value = raw ? z.array(ProofSchema).parse(JSON.parse(raw)) : []; } catch { /* corrupt or older shape reads as empty */ }
    cache = { raw, value };
  }
  return cache.value;
}

function write(log: Proof[]) {
  localStorage.setItem(KEY, JSON.stringify(log));
  listeners.forEach((l) => l());
}

const drop = (uri?: string) => { try { if (uri) { const f = new File(uri); if (f.exists) f.delete(); } } catch { /* gone */ } };

/** Newest first; the oldest past KEEP falls off with its photo. */
export function addProof(p: Omit<Proof, 'photo'>) {
  const log: Proof[] = [p, ...getLog()];
  log.slice(KEEP).forEach((x) => drop(x.photo));
  write(log.slice(0, KEEP));
}

/** Copy a camera image into app storage as this park's sign photo. */
export async function setProofPhoto(at: string, sourceUri: string) {
  const dest = new File(Paths.document, `proof-${Date.now()}.jpg`);
  await new File(sourceUri).copy(dest);
  write(getLog().map((x) => (x.at === at ? (drop(x.photo), { ...x, photo: dest.uri }) : x)));
}

export function deleteProof(at: string) {
  const log = getLog();
  drop(log.find((x) => x.at === at)?.photo);
  write(log.filter((x) => x.at !== at));
}

export const clearLog = () => { getLog().forEach((x) => drop(x.photo)); write([]); };

/** Plain text to send with a fine dispute. */
export const proofText = (p: Proof) => [
  `Parked: ${new Date(p.at).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })}`,
  `Where: ${p.label} (${p.lat.toFixed(5)}, ${p.lng.toFixed(5)})`,
  `ParkTill said: ${p.answer}`,
  `Signs on file: ${p.rules.map(formatRule).join('; ') || 'none'}`,
].join('\n');

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useParkLog = () => useSyncExternalStore(subscribe, getLog);

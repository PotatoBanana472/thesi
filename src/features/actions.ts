// Multi-step user actions that span the server, device storage and notifications.
import { useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { directionsUrl } from '../geo.ts';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { parseAuthLink } from '../authLink.ts';
import * as AppleAuthentication from 'expo-apple-authentication';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { haptic } from '../haptics.ts';
import { useLocation } from '../hooks/useLocation.ts';
import { cancelMoveCarReminder, cancelTowAlert, hideParkTimer, scheduleMoveCarReminder, scheduleTowAlert, showParkTimer } from '../hooks/useNotifications.ts';
import { clearParked, setParked } from '../parked.ts';
import { addProof } from '../parkLog.ts';
import { clearGuestStay, keepCard, useCheckIn, useCheckOut, useExtendStay, useReportFullness, useSession, type CheckIn, type SpotCard } from '../queries.ts';
import { extendBy } from '../free.ts';
import { evaluate, formatUntil, moveBy, nextTow, regionAt, verdictText } from '../rules.ts';
import { must, supabase } from '../supabase.ts';

/** Readable text for a Supabase/JS error. RPCs raise user-facing messages (e.g. the 150 m check-in rule). */
export const errorText = (e: unknown) => {
  const err = e as { code?: string; message?: string } | null;
  if (err?.code === '23505') return "You've already done that."; // unique_violation, e.g. a second report
  return err?.message || 'Something went wrong. Try again.';
};

/** Hands off to the platform maps app for turn-by-turn directions. */
export function openDirections(to: { lat: number; lng: number }, mode: 'walk' | 'drive') {
  Linking.openURL(directionsUrl(to, mode, Platform.OS === 'ios')).catch(() => Alert.alert("Couldn't open maps."));
}

// ParkTill doesn't take payment: metered spots hand off to the paid apps. The store page shows "Open" when the app is installed.
// ponytail: Android ids not verified for CellOPark/PayByPhone, so those open a Play search; add ids once checked.
const PAY_STORE: Record<string, { android?: string; ios: string }> = {
  EasyPark: { android: 'net.easypark.android', ios: 'id449594317' },
  PayStay: { android: 'au.com.paystay', ios: 'id879997168' },
  CellOPark: { ios: 'id574820474' },
  PayByPhone: { ios: 'id448474183' },
};

/** Any name works: unknown apps open a store search. EasyPark with a zone opens straight to that zone's start-parking screen
 *  (the app's own link, checked on Android); if EasyPark isn't installed the link fails and we fall back to the store. */
export function openPayApp(name: string, zone?: string | null) {
  if (name === 'EasyPark' && zone) {
    Linking.openURL(`easypark://action/parking/init?areaNo=${encodeURIComponent(zone)}&countryCode=AU`).catch(() => openPayApp(name));
    return;
  }
  const app = PAY_STORE[name];
  const url = Platform.OS === 'ios'
    ? (app ? `https://apps.apple.com/au/app/${app.ios}` : `https://apps.apple.com/au/search?term=${encodeURIComponent(name)}`)
    : (app?.android ? `https://play.google.com/store/apps/details?id=${app.android}` : `https://play.google.com/store/search?q=${encodeURIComponent(name)}&c=apps`);
  Linking.openURL(url).catch(() => Alert.alert(`Couldn't open ${name}.`));
}

/** "How full is it?" from someone there (the server checks 200 m kerb / 500 m car park). Tapping the current answer = agreeing.
 *  `locate` is the caller's: the map sheet passes its live fix so it doesn't start a second GPS watch. */
export function useSendFullness(spotId: number, locate: () => Promise<{ lat: number; lng: number } | null>) {
  const requireAuth = useRequireAuth();
  const report = useReportFullness(spotId);
  const [err, setErr] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  async function send(level: number) {
    if (locating || report.isPending || !requireAuth('fix')) return; // a double tap must not insert twice
    setErr(null);
    setLocating(true);
    const c = await locate().finally(() => setLocating(false));
    if (!c) return setErr('Turn on location to report. You need to be there.');
    report.mutate({ level, lat: c.lat, lng: c.lng }, { onSuccess: () => haptic.success(), onError: (e) => setErr(errorText(e)) });
  }
  const sent = report.isSuccess ? report.variables.level : null;
  return { send, err, sent, pending: locating || report.isPending };
}

// ---------- auth ----------

/** What the driver was doing when sign-in opened: the sign-in screen names it, so signing in reads as finishing that, not a gate. */
export type SignInWhy = 'save' | 'post' | 'fix';

/** Returns a guard: true if signed in, otherwise opens sign-in and returns false. While the stored session is still
 * loading (the first moments after launch) it returns false without opening sign-in: the user may well be signed in. */
export function useRequireAuth() {
  const { userId, loading } = useSession();
  return (why?: SignInWhy) => {
    if (userId) return true;
    if (loading) return false;
    router.push({ pathname: '/sign-in', params: why ? { why } : {} });
    return false;
  };
}

export async function signInWithApple() {
  const cred = await AppleAuthentication.signInAsync({ requestedScopes: [] });
  if (!cred.identityToken) throw new Error('Apple sign-in failed. Try again.');
  must(await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken }));
}

/** Google, or Apple off iOS: the provider's page opens in the browser, which returns to thesi://?code=... for useAuthLink.
 * ponytail: system browser via Linking (no native module, so it ships OTA); expo-web-browser's auth session is nicer, add at the next rebuild. */
export async function signInWithProvider(provider: 'google' | 'apple') {
  const { url } = must(await supabase.auth.signInWithOAuth({ provider, options: { skipBrowserRedirect: true } }));
  await Linking.openURL(url);
}

/** Domains that can never receive mail (RFC 2606): a code sent there bounces, and bounces get the project's email cut off. */
export const undeliverable = (email: string) => /@(example\.(com|net|org)|[^@]*\.(test|example|invalid|localhost))$/i.test(email.trim());

export async function sendEmailCode(email: string) {
  if (undeliverable(email)) throw new Error("That address can't get email. Check it and try again.");
  must(await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }));
}

/** Only accounts made in the Supabase dashboard have a password (the Play review account); nobody can sign up with one in the app. */
export async function signInWithPassword(email: string, password: string) {
  must(await supabase.auth.signInWithPassword({ email, password }));
}

export async function verifyEmailCode(email: string, token: string) {
  must(await supabase.auth.verifyOtp({ email, token, type: 'email' }));
}

/** Tapping the sign-in email's link opens the app with the session in the URL; sign in with it. Mount once, in the root layout. */
export function useAuthLink() {
  const url = Linking.useLinkingURL();
  useEffect(() => {
    const link = parseAuthLink(url);
    if (!link) return;
    if ('error' in link) { Alert.alert("Couldn't sign in", `${link.error}. Try again from the sign-in screen.`); return; }
    // The sign-in screen closes itself when the session arrives.
    supabase.auth.exchangeCodeForSession(link.code)
      .then(({ error }) => { if (error) throw error; })
      .catch((e) => Alert.alert("Couldn't sign in", errorText(e)));
  }, [url]);
}

export async function signOut() {
  must(await supabase.auth.signOut()); // throws offline: still signed in, so the stay, timer and reminders below must survive
  clearGuestStay(); // before any await: the signed-out screens re-read the kept stay on their next render
  await cancelMoveCarReminder();
  await cancelTowAlert();
  hideParkTimer();
}

/** Sign photos first (SQL can't delete storage objects), then the account, then this device's data. */
export async function deleteAccount(userId: string) {
  const bucket = supabase.storage.from('sign-photos');
  const data = must(await bucket.list(userId, { limit: 1000 }));
  if (data?.length) must(await bucket.remove(data.map((f) => `${userId}/${f.name}`)));
  must(await supabase.rpc('delete_account'));
  await cancelMoveCarReminder();
  await cancelTowAlert();
  hideParkTimer();
  clearParked();
  clearGuestStay();
  await supabase.auth.signOut();
}

// ---------- check in / out ----------

/** When the car must move: the sign as it read at check-in, capped by the 4 h auto check-out. */
export const checkInUntil = (ci: CheckIn, spot: Pick<SpotCard, 'rules' | 'lat' | 'lng'>) =>
  moveBy(evaluate(spot.rules, new Date(ci.started_at), regionAt(spot)), new Date(ci.expires_at));

/** Locate, check in (server enforces 150 m), remember where the car is, schedule the move-car reminder. */
export function useCheckInFlow() {
  const checkIn = useCheckIn();
  const { locate } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** minutes = how long the driver says they'll stay; the sign's limit still caps the reminder via checkInUntil. */
  async function run(spot: SpotCard, minutes: number): Promise<boolean> {
    setError(null);
    setBusy(true);
    try {
      const here = await locate();
      if (!here) { haptic.error(); setError('Turn on location to check in.'); return false; }
      const ci = await checkIn.mutateAsync({ spotId: spot.id, lat: here.lat, lng: here.lng, minutes });
      setParked({ lat: here.lat, lng: here.lng, spotId: spot.id });
      keepCard(spot);
      const start = new Date(ci.started_at);
      const v = evaluate(spot.rules, start, regionAt(spot));
      const said = verdictText(v, start);
      addProof({ at: ci.started_at, lat: here.lat, lng: here.lng, spotId: spot.id, label: spot.label, answer: `${said.head}. ${said.sub}`, rules: spot.rules });
      // A refused notification permission shouldn't fail the check-in.
      const until = checkInUntil(ci, spot);
      await scheduleMoveCarReminder(until, spot.label).catch(() => false);
      await scheduleTowAlert(nextTow(spot.rules, start, regionAt(spot)), new Date(ci.expires_at), spot.label).catch(() => {});
      await showParkTimer(until, new Date(ci.expires_at), spot.label).catch(() => {});
      haptic.success();
      return true;
    } catch (e) {
      haptic.error();
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, error };
}

/** "Add 30 min": extends the stay up to the sign's limit, then moves the reminder and lock-screen timer. Throws a readable reason. */
export function useExtendFlow() {
  const extend = useExtendStay();
  return {
    run: async (ci: CheckIn, spot: Pick<SpotCard, 'rules' | 'label' | 'lat' | 'lng'>, want = 30) => {
      const v = evaluate(spot.rules, new Date(ci.started_at), regionAt(spot));
      const signEnd = v.canPark ? v.until : null;
      const mins = extendBy(new Date(ci.expires_at), signEnd, new Date(), want);
      if (!mins) throw new Error(`The sign only allows until ${formatUntil(signEnd!)}.`);
      const next = await extend.mutateAsync(mins);
      const until = checkInUntil(next, spot);
      await scheduleMoveCarReminder(until, spot.label).catch(() => false);
      await showParkTimer(until, new Date(next.expires_at), spot.label).catch(() => {});
      await scheduleTowAlert(nextTow(spot.rules, new Date(), regionAt(spot)), new Date(next.expires_at), spot.label).catch(() => {});
      haptic.success();
      return mins;
    },
    busy: extend.isPending,
  };
}

export function useCheckOutFlow() {
  const checkOut = useCheckOut();
  return {
    run: async () => {
      await checkOut.mutateAsync();
      await cancelMoveCarReminder();
      await cancelTowAlert();
      hideParkTimer();
      clearParked();
    },
    busy: checkOut.isPending,
    error: checkOut.error ? errorText(checkOut.error) : null,
  };
}

// ---------- photos ----------

/** Camera if allowed, else the photo library. Null if cancelled. */
export async function takePhoto(from: 'camera' | 'library' = 'camera'): Promise<string | null> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  const cam = from === 'camera' && (await ImagePicker.requestCameraPermissionsAsync()).granted;
  const res = cam ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  return res.canceled ? null : res.assets[0].uri;
}

/** Shrink to 1280 px wide JPEG and upload to sign-photos/{uid}/{ms}.jpg (the path the DB check allows). */
export async function uploadSignPhoto(uri: string, userId: string): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: 1280 });
  const image = await ctx.renderAsync();
  const out = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
  const path = `${userId}/${Date.now()}.jpg`;
  const body = await new File(out.uri).arrayBuffer();
  must(await supabase.storage.from('sign-photos').upload(path, body, { contentType: 'image/jpeg' }));
  return path;
}

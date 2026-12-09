// Local move-car reminder. One at a time; id kept in localStorage so check-out can cancel it after a restart.
import 'expo-sqlite/localStorage/install';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { formatUntil, reminderAt } from '../rules.ts';
import { startParkTimer, stopParkTimer } from '../../modules/park-timer/index.ts';

const KEY = 'moveCarReminder';
const CHANNEL = 'move-car';

/** Call once at app start (root layout). */
export function setupNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  // Channel must exist before the Android 13+ permission prompt.
  if (Platform.OS === 'android') {
    // eslint-disable-next-line import/namespace -- re-exported via `export *`; tsc resolves it
    Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Move car reminders', importance: Notifications.AndroidImportance.HIGH });
  }
}

async function allowed(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export const hasMoveCarReminder = () => !!localStorage.getItem(KEY);

export async function cancelMoveCarReminder() {
  const id = localStorage.getItem(KEY);
  if (!id) return;
  localStorage.removeItem(KEY);
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

/**
 * Replace any pending reminder with one 10 min before `until`.
 * Returns false if notifications are off or `until` is already too close.
 * ponytail: Android without SCHEDULE_EXACT_ALARM may fire a few minutes late; the 10 min lead absorbs it.
 */
export async function scheduleMoveCarReminder(until: Date, spotLabel: string): Promise<boolean> {
  await cancelMoveCarReminder();
  const at = reminderAt(until);
  if (!at || !(await allowed())) return false;
  const id = await Notifications.scheduleNotificationAsync({
    content: { title: 'Move your car', body: `${spotLabel}: time is up at ${formatUntil(until)}.`, data: { url: '/parked' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
  });
  localStorage.setItem(KEY, id);
  return true;
}

/** Lock-screen countdown for the whole check-in (Android only; separate from the reminder toggle). */
export async function showParkTimer(until: Date, expires: Date, spotLabel: string) {
  if (await allowed()) startParkTimer(until, expires, 'Parked', `${spotLabel} • move by ${formatUntil(until)}`);
}
export const hideParkTimer = () => stopParkTimer();

/** Root layout: tapping a reminder opens its screen (also on cold start). */
export function useNotificationTaps() {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const url = last.notification.request.content.data?.url;
    if (typeof url === 'string') router.push(url as Href);
  }, [last]);
}

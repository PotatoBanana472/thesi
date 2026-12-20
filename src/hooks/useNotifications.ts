// Local "Still parked?" reminder with Add 30 min / I've left buttons. One at a time; id kept in localStorage so check-out can cancel it after a restart.
import 'expo-sqlite/localStorage/install';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { formatUntil, reminderAt } from '../rules.ts';
import { startParkTimer, stopParkTimer } from '../../modules/park-timer/index.ts';

const KEY = 'moveCarReminder';
const CHANNEL = 'move-car';
const CATEGORY = 'stay';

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
  // Both buttons open the app: the Parked screen does the work, so it needs no background task.
  Notifications.setNotificationCategoryAsync(CATEGORY, [
    { identifier: 'add30', buttonTitle: 'Add 30 min', options: { opensAppToForeground: true } },
    { identifier: 'left', buttonTitle: "I've left", options: { opensAppToForeground: true } },
  ]).catch(() => {});
}

// Reminder and lock-screen timer both ask at park time: share one in-flight check so Android prompts once.
let asking: Promise<boolean> | null = null;
function allowed(): Promise<boolean> {
  asking ??= (async () => {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  })().finally(() => { asking = null; });
  return asking;
}

/** 'ask' = the system prompt hasn't been shown yet, 'blocked' = off in Settings (the system won't ask again). */
export async function notificationStatus(): Promise<'granted' | 'ask' | 'blocked'> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'ask' : 'blocked';
}

// How many minutes before the stay ends the reminder fires; kept on the phone.
const LEAD_KEY = 'reminderLeadMin';
export const LEADS = [5, 10, 15, 20, 30, 45, 60];
export const reminderLead = () => { const n = Number(localStorage.getItem(LEAD_KEY)); return LEADS.includes(n) ? n : 10; };
export const setReminderLead = (min: number) => localStorage.setItem(LEAD_KEY, String(min));

export const hasMoveCarReminder = () => !!localStorage.getItem(KEY);

export async function cancelMoveCarReminder() {
  const id = localStorage.getItem(KEY);
  if (!id) return;
  localStorage.removeItem(KEY);
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

/**
 * Replace any pending reminder with one `reminderLead()` min before `until`.
 * Returns false if notifications are off or `until` is already too close.
 * ponytail: Android without SCHEDULE_EXACT_ALARM may fire a few minutes late; the lead absorbs it (5 min is tight).
 */
export async function scheduleMoveCarReminder(until: Date, spotLabel: string, lead = reminderLead()): Promise<boolean> {
  await cancelMoveCarReminder();
  const at = reminderAt(until, new Date(), lead);
  if (!at || !(await allowed())) return false;
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Still parked?', body: `${spotLabel}: your stay ends at ${formatUntil(until)}.`,
      data: { url: '/parked' }, categoryIdentifier: CATEGORY,
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
  });
  localStorage.setItem(KEY, id);
  return true;
}

// Tow alert: separate from the "Still parked?" toggle, since a tow costs far more than a fine. Off only if notifications are.
const TOW_KEY = 'towAlert';
export const TOW_LEAD_MIN = 15;

export async function cancelTowAlert() {
  const id = localStorage.getItem(TOW_KEY);
  if (!id) return;
  localStorage.removeItem(TOW_KEY);
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

/** "Clearway in 15 min" before `tow` (from nextTow), if it starts while the car is still checked in (before `expires`). */
export async function scheduleTowAlert(tow: Date | null, expires: Date, spotLabel: string): Promise<void> {
  await cancelTowAlert();
  const at = tow && tow < expires ? reminderAt(tow, new Date(), TOW_LEAD_MIN) : null;
  if (!at || !(await allowed())) return;
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: `Clearway starts at ${formatUntil(tow!)}`, body: `${spotLabel}: move your car before then or it can be towed.`,
      data: { url: '/parked' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
  });
  localStorage.setItem(TOW_KEY, id);
}

/** Lock-screen countdown for the whole check-in (Android only; separate from the reminder toggle). */
export async function showParkTimer(until: Date, expires: Date, spotLabel: string) {
  if (await allowed()) startParkTimer(until, expires, 'Parked', `${spotLabel} • move by ${formatUntil(until)}`);
}
export const hideParkTimer = () => stopParkTimer();

/** Root layout: tapping a reminder opens its screen (also on cold start); its buttons open Parked with the action. */
export function useNotificationTaps() {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!last) return;
    const act = last.actionIdentifier;
    if (act === 'add30' || act === 'left') {
      Notifications.dismissNotificationAsync(last.notification.request.identifier).catch(() => {});
      return router.push({ pathname: '/parked', params: { act, at: last.notification.date } });
    }
    if (act !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const url = last.notification.request.content.data?.url;
    if (typeof url === 'string') router.push(url as Href);
  }, [last]);
}

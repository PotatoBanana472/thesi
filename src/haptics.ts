// Haptic taps. Android uses the system haptic constants (the Vibrator fallback feels buzzy); iOS the Taptic Engine.
// Fire-and-forget: a device without haptics must never break the action.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const android = Platform.OS === 'android';
const quiet = (p: Promise<void>) => { p.catch(() => {}); };

export const haptic = {
  /** Chip or pin picked. */
  select: () => quiet(android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick) : Haptics.selectionAsync()),
  /** Action succeeded (check-in). */
  success: () => quiet(android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm) : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Action refused (e.g. too far to check in). */
  error: () => quiet(android ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Reject) : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};

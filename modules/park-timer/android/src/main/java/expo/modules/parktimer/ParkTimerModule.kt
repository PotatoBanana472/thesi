package expo.modules.parktimer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.os.Build
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext

private const val CHANNEL = "park-timer"
private const val ID = 7301

/** Ongoing lock-screen notification with a native countdown chronometer (goes negative once overdue). */
@ExpoModule("ParkTimer")
class ParkTimerModule : Module() {
  private val nm get() = androidContext.getSystemService(NotificationManager::class.java)

  @JS
  fun start(untilMs: Double, expiresMs: Double, title: String, body: String) {
    val ctx = androidContext
    if (Build.VERSION.SDK_INT >= 26) {
      nm.createNotificationChannel(NotificationChannel(CHANNEL, "Parking timer", NotificationManager.IMPORTANCE_LOW))
    }
    val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let {
      PendingIntent.getActivity(ctx, ID, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    @Suppress("DEPRECATION")
    val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(ctx, CHANNEL) else Notification.Builder(ctx)
    b.setSmallIcon(ctx.applicationInfo.icon)
      .setContentTitle(title)
      .setContentText(body)
      .setContentIntent(open)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setShowWhen(true)
      .setWhen(untilMs.toLong())
      .setUsesChronometer(true)
      .setChronometerCountDown(true)
    // The check-in auto-closes at expiresMs and the app can't check out after that, so drop the notification then.
    if (Build.VERSION.SDK_INT >= 26) b.setTimeoutAfter(maxOf(0L, expiresMs.toLong() - System.currentTimeMillis()))
    nm.notify(ID, b.build())
  }

  @JS
  fun stop() = nm.cancel(ID)
}

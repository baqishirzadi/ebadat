package com.afghandev.ebadat

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import kotlin.math.abs

class AdhanAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val payload = AdhanAlarmPayload.fromIntent(intent) ?: return
    val pending = goAsync()

    Thread {
      try {
        if (payload.type == "maintenance") {
          AdhanScheduleManager.handleMaintenanceAlarm(context.applicationContext)
          AdhanAlarmScheduler.cancel(context, payload.id)
          return@Thread
        }

        val nowMs = System.currentTimeMillis()
        val delaySeconds = ((nowMs - payload.expectedFireAtMs) / 1000L).coerceAtLeast(0L)
        AdhanNotificationChannels.ensureCreated(context)

        val launchIntent = context.packageManager
          .getLaunchIntentForPackage(context.packageName)
          ?.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra("notificationType", payload.type)
            putExtra("prayer", payload.prayer)
            putExtra("id", payload.id)
          }

        val contentIntent = launchIntent?.let {
          android.app.PendingIntent.getActivity(
            context,
            requestCodeForId("open-${payload.id}"),
            it,
            android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE,
          )
        }

        val largeIcon = BitmapFactory.decodeResource(context.resources, R.mipmap.ic_launcher_round)
        val builder = NotificationCompat.Builder(context, payload.channelId)
          .setSmallIcon(R.drawable.notification_icon)
          .setColor(ContextCompat.getColor(context, R.color.notification_icon_color))
          .setContentTitle(payload.title)
          .setContentText(payload.body)
          .setStyle(NotificationCompat.BigTextStyle().bigText(payload.body))
          .setAutoCancel(true)
          .setWhen(nowMs)
          .setShowWhen(true)
          .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
          .setPriority(
            if (payload.type == "adhan") {
              NotificationCompat.PRIORITY_MAX
            } else {
              NotificationCompat.PRIORITY_DEFAULT
            },
          )

        if (largeIcon != null) {
          builder.setLargeIcon(largeIcon)
        }

        if (payload.type == "adhan") {
          builder.setCategory(NotificationCompat.CATEGORY_ALARM)
        }

        contentIntent?.let { builder.setContentIntent(it) }

        val notificationManager = NotificationManagerCompat.from(context)
        val notificationId = requestCodeForId(payload.id)

        try {
          notificationManager.notify(notificationId, builder.build())
          Log.i(
            "AdhanDelay",
            "id=${payload.id} prayer=${payload.prayer} delaySeconds=$delaySeconds expected=${payload.expectedFireAtMs} actual=$nowMs",
          )
          val firedType = when {
            payload.id == AdhanAlarmScheduler.SYSTEM_TEST_ALARM_ID -> "system_test"
            payload.type == "maintenance" -> "maintenance"
            else -> "adhan"
          }
          AdhanFiredLogStore.get(context.applicationContext).append(
            id = payload.id,
            type = firedType,
            expectedFireAtMs = payload.expectedFireAtMs,
            actualFireAtMs = nowMs,
            prayer = payload.prayer,
          )
        } catch (error: SecurityException) {
          Log.e("AdhanAlarmReceiver", "Notification post denied", error)
        }

        AdhanAlarmScheduler.cancel(context, payload.id)
        AdhanScheduleManager.ensureScheduled(context.applicationContext, "alarm-fired-${payload.id}")
      } catch (error: Exception) {
        Log.e("AdhanAlarmReceiver", "Failed to handle alarm", error)
      } finally {
        pending.finish()
      }
    }.start()
  }

  private fun requestCodeForId(value: String): Int {
    val hash = value.hashCode()
    if (hash == Int.MIN_VALUE) return 0
    return abs(hash)
  }
}

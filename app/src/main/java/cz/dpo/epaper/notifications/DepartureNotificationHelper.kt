package cz.dpo.epaper.notifications

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import cz.dpo.epaper.model.DepartureItem

object DepartureNotificationHelper {
    const val CHANNEL_ID = "dpo_departures_alert_v2"
    const val EXTRA_TITLE = "extra_title"
    const val EXTRA_BODY = "extra_body"
    const val EXTRA_TARGET_TS_MS = "extra_target_ts_ms"

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val audioAttrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()

            val channel = NotificationChannel(
                CHANNEL_ID,
                "Odjezdy DPO (se zvukem)",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Upozornění na odchod z adresy na zastávku"
                setSound(soundUri, audioAttrs)
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 250, 150, 250)
            }
            manager.createNotificationChannel(channel)
        }
    }

    /**
     * Naplánuje notifikaci přesně na čas (odjezd - chůze - 90s rezerva).
     * Pokud je čas odchodu už v méně než 15 s, upozorní okamžitě.
     */
    fun scheduleLeaveAlert(
        context: Context,
        stopName: String,
        departure: DepartureItem,
        walkSeconds: Int,
    ): String {
        ensureChannel(context)
        val nowSec = System.currentTimeMillis() / 1000L
        val bufferSec = 90L
        val leaveInSec = (departure.targetTimestampSec - nowSec) - walkSeconds - bufferSec

        val ecvPart = departure.vehicleNumber?.let { " (EČV $it)" } ?: ""
        val walkMin = (walkSeconds + 59) / 60
        val exactFmt = java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.getDefault())
        val exactTimeStr = exactFmt.format(java.util.Date(departure.targetTimestampSec * 1000L))
        val title = "Vyraz na $stopName · Linka ${departure.shortName}$ecvPart"
        val body = "Odjezd $exactTimeStr směr ${departure.headsign} (chůze ~$walkMin min)."

        val intent = Intent(context, DepartureAlarmReceiver::class.java).apply {
            putExtra(EXTRA_TITLE, title)
            putExtra(EXTRA_BODY, body)
            putExtra(EXTRA_TARGET_TS_MS, departure.targetTimestampSec * 1000L)
        }

        val requestCode = departure.tripId.hashCode()
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val triggerAtMillis = System.currentTimeMillis() + (leaveInSec.coerceAtLeast(2L) * 1000L)

        val showIntent = PendingIntent.getActivity(
            context,
            0,
            Intent(context, cz.dpo.epaper.MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        try {
            alarmManager.setAlarmClock(
                AlarmManager.AlarmClockInfo(triggerAtMillis, showIntent),
                pendingIntent
            )
        } catch (_: SecurityException) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
        }

        return if (leaveInSec <= 15) {
            "Upozornění se zobrazí ihned — je čas vyrazit!"
        } else {
            val mins = leaveInSec / 60
            "Upozornění nastaveno za $mins min (90 s rezerva před chůzí)"
        }
    }
}

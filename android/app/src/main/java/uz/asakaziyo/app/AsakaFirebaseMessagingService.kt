package uz.asakaziyo.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject
import uz.asakaziyo.app.data.AsakaOfflineSyncWorker
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Pure testable ring-buffer deduplicator for FCM push & reminder events.
 */
object AsakaNotificationDeduplicator {
    private const val MAX_SEEN = 60

    fun shouldAcceptAndRecord(existingIdsCsv: String, eventKey: String): Pair<Boolean, String> {
        val cleanKey = eventKey.trim()
        if (cleanKey.isBlank()) return true to existingIdsCsv
        val list = existingIdsCsv
            .split("|")
            .map { it.trim() }
            .filter { it.isNotBlank() }
            .toMutableList()
        if (list.contains(cleanKey)) {
            return false to list.joinToString("|")
        }
        list.add(cleanKey)
        while (list.size > MAX_SEEN) {
            list.removeAt(0)
        }
        return true to list.joinToString("|")
    }
}

/**
 * ASAKA ZIYO v7.0.0 — Smart Firebase Cloud Messaging Service
 *
 * Features:
 * - Automatic FCM token registration & refresh sync to `POST /api/notifications/fcm-token`
 * - Safe no-crash operation when `google-services.json` is not bundled yet
 * - Event ID deduplication (zero duplicate push spam)
 * - Automatic background content manifest sync when Admin publishes new content
 * - Category-aware routing to 6 dedicated Android NotificationChannels + deep links (`targetView`)
 */
class AsakaFirebaseMessagingService : FirebaseMessagingService() {

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        if (token.isNotBlank()) {
            persistAndSyncFcmToken(applicationContext, token)
        }
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        val data = remoteMessage.data
        // Trigger background manifest & widget sync whenever backend pushes content update signal
        if (data["type"] == "content_sync" || data["refreshManifest"] == "true") {
            AsakaOfflineSyncWorker.enqueueImmediateSync(applicationContext)
            if (remoteMessage.notification == null && data["title"].isNullOrBlank()) {
                return
            }
        }

        val title = remoteMessage.notification?.title ?: data["title"] ?: "ASAKA ZIYO"
        val body = remoteMessage.notification?.body ?: data["body"] ?: ""
        val channelId = data["channelId"] ?: CHANNEL_ANNOUNCEMENTS
        val targetView = data["targetView"] ?: "home"
        val eventId = data["eventId"]
            ?: remoteMessage.messageId
            ?: "${channelId}_${title.hashCode()}_${body.hashCode()}"

        val prefs = getSharedPreferences(PREFS_DEDUP, Context.MODE_PRIVATE)
        val existingCsv = prefs.getString(KEY_SEEN_IDS, "").orEmpty()
        val (accepted, updatedCsv) = AsakaNotificationDeduplicator.shouldAcceptAndRecord(existingCsv, eventId)
        if (!accepted) return
        prefs.edit().putString(KEY_SEEN_IDS, updatedCsv).apply()

        showNotification(title, body, channelId, targetView)
    }

    private fun showNotification(title: String, messageBody: String, channelId: String, targetView: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                Log.w("ASAKA_ZIYO_FCM", "Skipping push notification: POST_NOTIFICATIONS not granted")
                return
            }
        }

        val intent = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra("targetView", targetView)
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            (System.currentTimeMillis() % 10000).toInt(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = AsakaIconUtils.renderLauncherBitmap(this)
        val notificationBuilder = NotificationCompat.Builder(this, channelId)
            .setSmallIcon(R.drawable.ic_stat_asaka_ziyo)
            .setLargeIcon(largeIcon)
            .setColor(ContextCompat.getColor(this, R.color.asaka_emerald_primary))
            .setContentTitle(title)
            .setContentText(messageBody)
            .setStyle(NotificationCompat.BigTextStyle().bigText(messageBody))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setContentIntent(pendingIntent)

        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify((System.currentTimeMillis() % 100000).toInt(), notificationBuilder.build())
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channels = listOf(
                NotificationChannel(
                    CHANNEL_PRAYER_PRE_REMINDER,
                    "Namoz Oldidan Eslatmalar (5–30 daqiqa)",
                    NotificationManager.IMPORTANCE_HIGH
                ),
                NotificationChannel(
                    CHANNEL_PRAYER_ADHAN,
                    "Namoz va Azon Eslatmalari",
                    NotificationManager.IMPORTANCE_HIGH
                ),
                NotificationChannel(
                    CHANNEL_ANNOUNCEMENTS,
                    "Masjid Eʼlonlari va Muhim Xabarlar",
                    NotificationManager.IMPORTANCE_HIGH
                ),
                NotificationChannel(
                    CHANNEL_NEWS_ARTICLES,
                    "Yangiliklar va Ilmiy Maqolalar",
                    NotificationManager.IMPORTANCE_HIGH
                ),
                NotificationChannel(
                    CHANNEL_CHAT_MESSAGES,
                    "Suhbat va Imom Savol-Javob Xabarlari",
                    NotificationManager.IMPORTANCE_HIGH
                ),
                NotificationChannel(
                    CHANNEL_DAILY_WISDOM,
                    "Kunlik Oyat, Hadis va Zikrlar",
                    NotificationManager.IMPORTANCE_DEFAULT
                )
            )
            channels.forEach { manager.createNotificationChannel(it) }
        }
    }

    companion object {
        private const val PREFS_DEDUP = "asaka_fcm_dedup_v6"
        private const val KEY_SEEN_IDS = "seen_event_ids_csv"
        private const val KEY_LAST_SYNCED_TOKEN = "last_synced_fcm_token"
        private val tokenExecutor = Executors.newSingleThreadExecutor()

        const val CHANNEL_PRAYER_PRE_REMINDER = "asaka_ziyo_prayer_pre_reminder"
        const val CHANNEL_PRAYER_ADHAN = "asaka_ziyo_prayer_adhan"
        const val CHANNEL_ANNOUNCEMENTS = "asaka_ziyo_announcements"
        const val CHANNEL_NEWS_ARTICLES = "asaka_ziyo_news_articles"
        const val CHANNEL_CHAT_MESSAGES = "asaka_ziyo_chat_messages"
        const val CHANNEL_DAILY_WISDOM = "asaka_ziyo_daily_wisdom"

        /**
         * Safely registers the device FCM token when `google-services.json` initializes FirebaseApp.
         * Never crashes or blocks local prayer reminders if FirebaseApp is not configured yet.
         */
        fun registerCurrentTokenIfConfigured(context: Context) {
            try {
                if (FirebaseApp.getApps(context).isEmpty()) return
                FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                    if (!task.isSuccessful) return@addOnCompleteListener
                    val token = task.result?.trim().orEmpty()
                    if (token.isNotBlank()) {
                        persistAndSyncFcmToken(context.applicationContext, token)
                    }
                }
            } catch (_: Throwable) {
                // Safe no-op when google-services.json is absent
            }
        }

        private fun persistAndSyncFcmToken(context: Context, token: String) {
            val prefs = context.getSharedPreferences(PREFS_DEDUP, Context.MODE_PRIVATE)
            if (prefs.getString(KEY_LAST_SYNCED_TOKEN, "") == token) return
            tokenExecutor.execute {
                var conn: HttpURLConnection? = null
                try {
                    val baseUrl = BuildConfig.BACKEND_BASE_URL.trimEnd('/')
                    val url = URL("$baseUrl/api/notifications/fcm-token")
                    conn = (url.openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 10_000
                        readTimeout = 10_000
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json; charset=utf-8")
                        setRequestProperty("Accept", "application/json")
                        setRequestProperty("User-Agent", "AsakaZiyo-Android/${BuildConfig.VERSION_NAME}")
                    }
                    val body = JSONObject().apply {
                        put("token", token)
                        put("platform", "android")
                        put("userAgent", "AsakaZiyo-Android/${BuildConfig.VERSION_NAME} (API ${Build.VERSION.SDK_INT})")
                    }
                    OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                        writer.write(body.toString())
                        writer.flush()
                    }
                    if (conn.responseCode in 200..299) {
                        prefs.edit().putString(KEY_LAST_SYNCED_TOKEN, token).apply()
                    }
                } catch (_: Exception) {
                    // Retry automatically on next app launch or token refresh
                } finally {
                    try { conn?.disconnect() } catch (_: Exception) {}
                }
            }
        }
    }
}

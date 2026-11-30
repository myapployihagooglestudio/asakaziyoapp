package uz.asakaziyo.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import uz.asakaziyo.app.data.MediaPlaybackSnapshot
import java.io.File

/**
 * ASAKA ZIYO v7.0.0 — Native Media3 ExoPlayer Background Playback Service
 *
 * Exposes reactive StateFlow<MediaPlaybackSnapshot> directly to Jetpack Compose Mini Player
 * & Full-Screen Audio Player while providing uninterrupted Lock Screen, Notification, Bluetooth,
 * AudioFocus, Headphone-Disconnect Pause, Seek, Speed (0.5x–2.0x), Repeat, Shuffle, Sleep Timer,
 * Buffering/Error Recovery (auto-retry + manual retry), and Persistent Resume Playback.
 */
class AsakaMediaPlaybackService : MediaSessionService() {
    private var mediaSession: MediaSession? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var sleepTimerRunnable: Runnable? = null
    private var progressPollerRunnable: Runnable? = null
    private var retryRunnable: Runnable? = null
    private var autoRetryAttempts = 0
    private var lastPersistAtMs = 0L

    override fun onCreate() {
        super.onCreate()
        val audioAttributes = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH)
            .build()

        val player = ExoPlayer.Builder(this)
            .setAudioAttributes(audioAttributes, true)
            .setHandleAudioBecomingNoisy(true)
            .build()

        player.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                syncStateFromPlayer(player)
                persistPlaybackProgress(force = !isPlaying)
                if (isPlaying) startProgressPoller(player) else stopProgressPoller()
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_READY) {
                    autoRetryAttempts = 0
                    _playbackState.update { it.copy(isBuffering = false, errorMessage = null) }
                } else if (playbackState == Player.STATE_BUFFERING) {
                    _playbackState.update { it.copy(isBuffering = true, errorMessage = null) }
                } else if (playbackState == Player.STATE_ENDED) {
                    _playbackState.update { it.copy(isBuffering = false) }
                    persistPlaybackProgress(force = true)
                }
                syncStateFromPlayer(player)
            }

            override fun onPlayerError(error: PlaybackException) {
                stopProgressPoller()
                val current = _playbackState.value
                val canAutoRetry = autoRetryAttempts < 1 && (current.audioUrl.isNotBlank() || current.localPath.isNotBlank())
                if (canAutoRetry) {
                    autoRetryAttempts++
                    _playbackState.update {
                        it.copy(
                            isPlaying = false,
                            isBuffering = true,
                            errorMessage = "Audio ulanishi qayta tiklanmoqda..."
                        )
                    }
                    cancelRetryRunnable()
                    val runnable = Runnable {
                        val resumePos = player.currentPosition.coerceAtLeast(current.positionMs)
                        loadAndPlay(
                            player = player,
                            trackKey = current.trackKey,
                            url = current.audioUrl,
                            localPath = current.localPath,
                            title = current.title,
                            artist = current.artist,
                            speed = current.speed,
                            startPositionMs = resumePos
                        )
                    }
                    retryRunnable = runnable
                    mainHandler.postDelayed(runnable, 1800L)
                } else {
                    _playbackState.update {
                        it.copy(
                            isPlaying = false,
                            isBuffering = false,
                            errorMessage = "Audio yuklanmadi (${error.errorCodeName}). Qayta urinib koʻring."
                        )
                    }
                }
            }
        })

        mediaSession = MediaSession.Builder(this, player).build()
    }

    private fun startProgressPoller(player: Player) {
        stopProgressPoller()
        val runnable = object : Runnable {
            override fun run() {
                syncStateFromPlayer(player)
                persistPlaybackProgress(force = false)
                if (player.isPlaying) {
                    mainHandler.postDelayed(this, 500L)
                }
            }
        }
        progressPollerRunnable = runnable
        mainHandler.post(runnable)
    }

    private fun stopProgressPoller() {
        progressPollerRunnable?.let { mainHandler.removeCallbacks(it) }
        progressPollerRunnable = null
    }

    private fun cancelRetryRunnable() {
        retryRunnable?.let { mainHandler.removeCallbacks(it) }
        retryRunnable = null
    }

    private fun syncStateFromPlayer(player: Player) {
        val dur = player.duration.takeIf { it > 0 && it != C.TIME_UNSET } ?: _playbackState.value.durationMs
        val pos = player.currentPosition.coerceAtLeast(0L)
        val buffering = player.playbackState == Player.STATE_BUFFERING
        _playbackState.update { current ->
            current.copy(
                isPlaying = player.isPlaying,
                isBuffering = buffering,
                positionMs = pos,
                durationMs = dur,
                speed = player.playbackParameters.speed,
                shuffleEnabled = player.shuffleModeEnabled,
                repeatMode = when (player.repeatMode) {
                    Player.REPEAT_MODE_ONE -> "one"
                    Player.REPEAT_MODE_ALL -> "all"
                    else -> "off"
                }
            )
        }
    }

    private fun persistPlaybackProgress(force: Boolean) {
        val now = System.currentTimeMillis()
        if (!force && now - lastPersistAtMs < 4_000L) return
        val snap = _playbackState.value
        if (snap.trackKey.isBlank() || snap.title.isBlank()) return
        lastPersistAtMs = now
        saveResumeSnapshot(applicationContext, snap)
    }

    private fun loadAndPlay(
        player: Player,
        trackKey: String,
        url: String,
        localPath: String,
        title: String,
        artist: String,
        speed: Float,
        startPositionMs: Long
    ) {
        val mediaUri = when {
            localPath.isNotBlank() && File(localPath).exists() -> Uri.fromFile(File(localPath))
            url.startsWith("https://") || url.startsWith("http://") -> Uri.parse(url)
            else -> null
        }

        if (mediaUri == null) {
            _playbackState.update {
                it.copy(
                    isPlaying = false,
                    isBuffering = false,
                    errorMessage = "Audio manzili topilmadi."
                )
            }
            return
        }

        val metadata = MediaMetadata.Builder()
            .setTitle(title)
            .setArtist(artist)
            .setAlbumTitle("ASAKA ZIYO — Qurʼon Ekotizimi")
            .build()
        val item = MediaItem.Builder()
            .setUri(mediaUri)
            .setMediaMetadata(metadata)
            .build()
        player.setMediaItem(item)
        player.playbackParameters = PlaybackParameters(speed.coerceIn(0.5f, 2.0f))
        player.prepare()
        if (startPositionMs > 1000L) {
            player.seekTo(startPositionMs)
        }
        player.playWhenReady = true
        _playbackState.update {
            it.copy(
                trackKey = trackKey.ifBlank { title },
                title = title,
                artist = artist,
                audioUrl = url,
                localPath = localPath,
                isPlaying = true,
                isBuffering = true,
                errorMessage = null,
                positionMs = startPositionMs.coerceAtLeast(0L),
                speed = speed.coerceIn(0.5f, 2.0f)
            )
        }
        persistPlaybackProgress(force = true)
        startProgressPoller(player)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)
        val player = mediaSession?.player ?: return START_STICKY
        when (intent?.action) {
            ACTION_PLAY_AUDIO -> {
                autoRetryAttempts = 0
                cancelRetryRunnable()
                val trackKey = intent.getStringExtra(EXTRA_TRACK_KEY).orEmpty().trim()
                val url = intent.getStringExtra(EXTRA_AUDIO_URL).orEmpty().trim()
                val localPath = intent.getStringExtra(EXTRA_LOCAL_PATH).orEmpty().trim()
                val title = intent.getStringExtra(EXTRA_TITLE).orEmpty().ifBlank { "Qurʼoni Karim" }
                val artist = intent.getStringExtra(EXTRA_ARTIST).orEmpty().ifBlank { "ASAKA ZIYO" }
                val speed = intent.getFloatExtra(EXTRA_SPEED, 1.0f).coerceIn(0.5f, 2.0f)
                val startPosMs = intent.getLongExtra(EXTRA_START_POSITION_MS, 0L).coerceAtLeast(0L)
                loadAndPlay(player, trackKey, url, localPath, title, artist, speed, startPosMs)
            }
            ACTION_RETRY_AUDIO -> {
                autoRetryAttempts = 0
                cancelRetryRunnable()
                val current = _playbackState.value
                if (current.audioUrl.isNotBlank() || current.localPath.isNotBlank()) {
                    loadAndPlay(
                        player = player,
                        trackKey = current.trackKey,
                        url = current.audioUrl,
                        localPath = current.localPath,
                        title = current.title.ifBlank { "Qurʼoni Karim" },
                        artist = current.artist.ifBlank { "ASAKA ZIYO" },
                        speed = current.speed,
                        startPositionMs = current.positionMs
                    )
                }
            }
            ACTION_PAUSE -> {
                player.playWhenReady = false
                syncStateFromPlayer(player)
                persistPlaybackProgress(force = true)
            }
            ACTION_RESUME -> {
                val current = _playbackState.value
                if (player.mediaItemCount == 0 && (current.audioUrl.isNotBlank() || current.localPath.isNotBlank())) {
                    loadAndPlay(
                        player = player,
                        trackKey = current.trackKey,
                        url = current.audioUrl,
                        localPath = current.localPath,
                        title = current.title.ifBlank { "Qurʼoni Karim" },
                        artist = current.artist.ifBlank { "ASAKA ZIYO" },
                        speed = current.speed,
                        startPositionMs = current.positionMs
                    )
                } else {
                    player.playWhenReady = true
                    syncStateFromPlayer(player)
                }
            }
            ACTION_SEEK_TO -> {
                val targetMs = intent.getLongExtra(EXTRA_POSITION_MS, 0L).coerceAtLeast(0L)
                player.seekTo(targetMs)
                syncStateFromPlayer(player)
                persistPlaybackProgress(force = true)
            }
            ACTION_SET_SPEED -> {
                val speed = intent.getFloatExtra(EXTRA_SPEED, 1.0f).coerceIn(0.5f, 2.0f)
                player.playbackParameters = PlaybackParameters(speed)
                syncStateFromPlayer(player)
            }
            ACTION_SET_REPEAT_MODE -> {
                val mode = intent.getStringExtra(EXTRA_REPEAT_MODE).orEmpty().lowercase()
                player.repeatMode = when (mode) {
                    "one" -> Player.REPEAT_MODE_ONE
                    "all" -> Player.REPEAT_MODE_ALL
                    else -> Player.REPEAT_MODE_OFF
                }
                syncStateFromPlayer(player)
            }
            ACTION_SET_SHUFFLE -> {
                val enabled = intent.getBooleanExtra(EXTRA_SHUFFLE, false)
                player.shuffleModeEnabled = enabled
                syncStateFromPlayer(player)
            }
            ACTION_SET_SLEEP_TIMER -> {
                val minutes = intent.getIntExtra(EXTRA_SLEEP_MINUTES, 0)
                cancelSleepTimer()
                _playbackState.update { it.copy(sleepTimerMinutes = minutes.coerceAtLeast(0)) }
                if (minutes > 0) {
                    val runnable = Runnable {
                        mediaSession?.player?.playWhenReady = false
                        _playbackState.update { it.copy(sleepTimerMinutes = 0, isPlaying = false) }
                        persistPlaybackProgress(force = true)
                    }
                    sleepTimerRunnable = runnable
                    mainHandler.postDelayed(runnable, minutes * 60_000L)
                }
            }
        }
        return START_STICKY
    }

    private fun cancelSleepTimer() {
        sleepTimerRunnable?.let { mainHandler.removeCallbacks(it) }
        sleepTimerRunnable = null
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? {
        return mediaSession
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        persistPlaybackProgress(force = true)
        val player = mediaSession?.player
        if (player == null || !player.playWhenReady || player.mediaItemCount == 0) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        persistPlaybackProgress(force = true)
        stopProgressPoller()
        cancelSleepTimer()
        cancelRetryRunnable()
        mediaSession?.run {
            player.release()
            release()
            mediaSession = null
        }
        super.onDestroy()
    }

    companion object {
        private const val RESUME_PREFS_NAME = "asaka_audio_resume_v7"
        private val _playbackState = MutableStateFlow(MediaPlaybackSnapshot())
        val playbackState: StateFlow<MediaPlaybackSnapshot> = _playbackState.asStateFlow()

        fun saveResumeSnapshot(context: Context, snap: MediaPlaybackSnapshot) {
            if (snap.trackKey.isBlank() || snap.title.isBlank()) return
            context.getSharedPreferences(RESUME_PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString("trackKey", snap.trackKey)
                .putString("title", snap.title)
                .putString("artist", snap.artist)
                .putString("audioUrl", snap.audioUrl)
                .putString("localPath", snap.localPath)
                .putLong("positionMs", snap.positionMs)
                .putLong("durationMs", snap.durationMs)
                .putFloat("speed", snap.speed)
                .apply()
        }

        fun restoreSavedSnapshotIfIdle(context: Context) {
            if (_playbackState.value.title.isNotBlank()) return
            val prefs = context.getSharedPreferences(RESUME_PREFS_NAME, Context.MODE_PRIVATE)
            val trackKey = prefs.getString("trackKey", "").orEmpty()
            val title = prefs.getString("title", "").orEmpty()
            val audioUrl = prefs.getString("audioUrl", "").orEmpty()
            val localPath = prefs.getString("localPath", "").orEmpty()
            if (trackKey.isBlank() || title.isBlank() || (audioUrl.isBlank() && localPath.isBlank())) return
            _playbackState.value = MediaPlaybackSnapshot(
                trackKey = trackKey,
                title = title,
                artist = prefs.getString("artist", "ASAKA ZIYO").orEmpty(),
                audioUrl = audioUrl,
                localPath = localPath,
                isPlaying = false,
                isBuffering = false,
                positionMs = prefs.getLong("positionMs", 0L).coerceAtLeast(0L),
                durationMs = prefs.getLong("durationMs", 0L).coerceAtLeast(0L),
                speed = prefs.getFloat("speed", 1.0f).coerceIn(0.5f, 2.0f)
            )
        }

        const val ACTION_PLAY_AUDIO = "uz.asakaziyo.app.action.PLAY_AUDIO"
        const val ACTION_RETRY_AUDIO = "uz.asakaziyo.app.action.RETRY_AUDIO"
        const val ACTION_PAUSE = "uz.asakaziyo.app.action.PAUSE"
        const val ACTION_RESUME = "uz.asakaziyo.app.action.RESUME"
        const val ACTION_SEEK_TO = "uz.asakaziyo.app.action.SEEK_TO"
        const val ACTION_SET_SPEED = "uz.asakaziyo.app.action.SET_SPEED"
        const val ACTION_SET_REPEAT_MODE = "uz.asakaziyo.app.action.SET_REPEAT_MODE"
        const val ACTION_SET_SHUFFLE = "uz.asakaziyo.app.action.SET_SHUFFLE"
        const val ACTION_SET_SLEEP_TIMER = "uz.asakaziyo.app.action.SET_SLEEP_TIMER"

        const val EXTRA_TRACK_KEY = "extra_track_key"
        const val EXTRA_AUDIO_URL = "extra_audio_url"
        const val EXTRA_LOCAL_PATH = "extra_local_path"
        const val EXTRA_TITLE = "extra_title"
        const val EXTRA_ARTIST = "extra_artist"
        const val EXTRA_POSITION_MS = "extra_position_ms"
        const val EXTRA_START_POSITION_MS = "extra_start_position_ms"
        const val EXTRA_SPEED = "extra_speed"
        const val EXTRA_REPEAT_MODE = "extra_repeat_mode"
        const val EXTRA_SHUFFLE = "extra_shuffle"
        const val EXTRA_SLEEP_MINUTES = "extra_sleep_minutes"
    }
}

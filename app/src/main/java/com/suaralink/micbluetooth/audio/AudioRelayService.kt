package com.suaralink.micbluetooth.audio

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Binder
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.suaralink.micbluetooth.MainActivity
import com.suaralink.micbluetooth.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Foreground Service agar proses streaming mikrofon ke speaker Bluetooth
 * tidak dihentikan oleh sistem Android ketika aplikasi berada di latar belakang.
 */
class AudioRelayService : Service() {

    inner class LocalBinder : Binder() {
        fun getService(): AudioRelayService = this@AudioRelayService
    }

    private val binder = LocalBinder()
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private lateinit var bluetoothRouter: BluetoothAudioRouter
    private lateinit var audioEngine: RealtimeAudioEngine

    private val _metrics = MutableStateFlow(AudioMetrics())
    val metrics: StateFlow<AudioMetrics> = _metrics.asStateFlow()

    private val _bluetoothState = MutableStateFlow(BluetoothSpeakerState())
    val bluetoothState: StateFlow<BluetoothSpeakerState> = _bluetoothState.asStateFlow()

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()

        audioEngine = RealtimeAudioEngine(sampleRate = 48000) { updated ->
            _metrics.value = updated
        }

        bluetoothRouter = BluetoothAudioRouter(this) { btState ->
            _bluetoothState.value = btState
        }
        bluetoothRouter.register()
    }

    override fun onBind(intent: Intent?): IBinder = binder

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP_STREAM) {
            stopStreaming()
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    fun startStreaming(useA2dpProfile: Boolean) {
        val notification = buildForegroundNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        bluetoothRouter.setStreamProfile(useA2dpProfile)
        audioEngine.start(
            scope = serviceScope,
            useVoiceCommunicationSource = !useA2dpProfile
        )
    }

    fun stopStreaming() {
        audioEngine.stop()
        bluetoothRouter.releaseBluetoothRouting()
        stopForeground(STOP_FOREGROUND_REMOVE)
    }

    fun setMicGain(gain: Float) {
        audioEngine.micGain = gain.coerceIn(0f, 2.5f)
    }

    fun setMuted(muted: Boolean) {
        audioEngine.isMuted = muted
    }

    fun setNoiseSuppression(enabled: Boolean) {
        audioEngine.noiseSuppressionEnabled = enabled
    }

    fun setEchoCancellation(enabled: Boolean) {
        audioEngine.echoCancellationEnabled = enabled
    }

    fun setSpeakerVolume(step: Int) {
        bluetoothRouter.setSystemSpeakerVolume(step)
    }

    fun setBluetoothProfile(useA2dp: Boolean) {
        val wasStreaming = _metrics.value.isStreaming
        if (wasStreaming) {
            audioEngine.stop()
            bluetoothRouter.setStreamProfile(useA2dp)
            audioEngine.start(serviceScope, useVoiceCommunicationSource = !useA2dp)
        } else {
            bluetoothRouter.setStreamProfile(useA2dp)
        }
    }

    private fun createNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.notif_channel_name),
            NotificationManager.IMPORTANCE_LOW
        )
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.createNotificationChannel(channel)
    }

    private fun buildForegroundNotification(): Notification {
        val openAppIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, AudioRelayService::class.java).apply { action = ACTION_STOP_STREAM },
            PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(getString(R.string.notif_streaming_title))
            .setContentText(getString(R.string.notif_streaming_body))
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true)
            .setContentIntent(openAppIntent)
            .addAction(android.R.drawable.ic_media_pause, "Hentikan", stopIntent)
            .build()
    }

    override fun onDestroy() {
        audioEngine.stop()
        bluetoothRouter.unregister()
        serviceScope.cancel()
        super.onDestroy()
    }

    companion object {
        const val CHANNEL_ID = "suaralink_audio_stream"
        const val NOTIFICATION_ID = 1001
        const val ACTION_STOP_STREAM = "com.suaralink.micbluetooth.ACTION_STOP_STREAM"
    }
}

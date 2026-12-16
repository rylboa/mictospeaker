export interface KotlinProjectConfig {
  appName: string;
  packageName: string;
  sampleRate: 44100 | 48000;
  bluetoothProfile: 'A2DP' | 'SCO';
  defaultGainPercent: number;
}

export interface ProjectFile {
  path: string;
  label: string;
  language: 'kotlin' | 'xml' | 'gradle' | 'markdown';
  summary: string;
  content: string;
}

export function buildKotlinProjectFiles(config: KotlinProjectConfig): ProjectFile[] {
  const pkgPath = config.packageName.replace(/\./g, '/');
  const isA2dp = config.bluetoothProfile === 'A2DP';

  const settingsGradle = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "${config.appName.replace(/[^a-zA-Z0-9]/g, '') || 'SuaraLinkMic'}"
include(":app")
`;

  const rootGradle = `plugins {
    id("com.android.application") version "8.7.3" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
}
`;

  const gradleProps = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`;

  const appGradle = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "${config.packageName}"
    compileSdk = 35

    defaultConfig {
        applicationId = "${config.packageName}"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
`;

  const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Izin perekaman mikrofon secara real-time -->
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <!-- Izin penyesuaian routing audio sistem dan Bluetooth -->
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

    <!-- Izin Bluetooth Android 11 ke bawah -->
    <uses-permission
        android:name="android.permission.BLUETOOTH"
        android:maxSdkVersion="30" />
    <uses-permission
        android:name="android.permission.BLUETOOTH_ADMIN"
        android:maxSdkVersion="30" />

    <!-- Izin Bluetooth Android 12+ (API 31+) untuk membaca perangkat audio terhubung -->
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />

    <!-- Izin Foreground Service mikrofon agar audio tetap jalan saat layar mati -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:allowBackup="true"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.Material.Light.NoActionBar"
        tools:targetApi="35">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".audio.AudioRelayService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="microphone" />
    </application>
</manifest>
`;

  const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${config.appName}</string>
    <string name="notif_channel_name">Streaming Mikrofon Aktif</string>
    <string name="notif_streaming_title">Mic ke Speaker Bluetooth Aktif</string>
    <string name="notif_streaming_body">Audio real-time sedang diteruskan ke speaker Bluetooth.</string>
</resources>
`;

  const audioEngineKt = `package ${config.packageName}.audio

import android.annotation.SuppressLint
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.sqrt
import kotlin.math.tanh

data class AudioMetrics(
    val isStreaming: Boolean = false,
    val levelDb: Float = -60f,
    val peakNormalized: Float = 0f,
    val isClipping: Boolean = false,
    val sampleRateHz: Int = ${config.sampleRate},
    val bufferFrames: Int = 0
)

/**
 * Mesin pemrosesan audio PCM real-time berlatensi rendah.
 * Mengambil sampel dari mikrofon HP via AudioRecord, menerapkan gain volume
 * serta soft-limiter agar suara tidak pecah, lalu mengirimkannya langsung ke AudioTrack.
 */
class RealtimeAudioEngine(
    private val sampleRate: Int = ${config.sampleRate},
    private val onMetricsUpdate: (AudioMetrics) -> Unit
) {
    private var audioRecord: AudioRecord? = null
    private var audioTrack: AudioTrack? = null
    private var noiseSuppressor: NoiseSuppressor? = null
    private var echoCanceler: AcousticEchoCanceler? = null
    private var streamingJob: Job? = null

    @Volatile
    var micGain: Float = ${((config.defaultGainPercent / 100)).toFixed(2)}f

    @Volatile
    var isMuted: Boolean = false

    @Volatile
    var noiseSuppressionEnabled: Boolean = true
        set(value) {
            field = value
            noiseSuppressor?.enabled = value
        }

    @Volatile
    var echoCancellationEnabled: Boolean = true
        set(value) {
            field = value
            echoCanceler?.enabled = value
        }

    @SuppressLint("MissingPermission")
    fun start(scope: CoroutineScope, useVoiceCommunicationSource: Boolean) {
        if (streamingJob?.isActive == true) return

        val channelIn = AudioFormat.CHANNEL_IN_MONO
        val channelOut = AudioFormat.CHANNEL_OUT_MONO
        val encoding = AudioFormat.ENCODING_PCM_16BIT

        val minRecordBuffer = AudioRecord.getMinBufferSize(sampleRate, channelIn, encoding)
        val minTrackBuffer = AudioTrack.getMinBufferSize(sampleRate, channelOut, encoding)

        // Gunakan buffer optimal agar latensi tetap rendah namun bebas putus-putus (underrun)
        val recordBufferBytes = maxOf(minRecordBuffer * 2, 2048)
        val trackBufferBytes = maxOf(minTrackBuffer * 2, 2048)

        val audioSource = if (useVoiceCommunicationSource) {
            MediaRecorder.AudioSource.VOICE_COMMUNICATION
        } else {
            MediaRecorder.AudioSource.MIC
        }

        val record = AudioRecord.Builder()
            .setAudioSource(audioSource)
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(encoding)
                    .setSampleRate(sampleRate)
                    .setChannelMask(channelIn)
                    .build()
            )
            .setBufferSizeInBytes(recordBufferBytes)
            .build()

        val usage = if (useVoiceCommunicationSource) {
            AudioAttributes.USAGE_VOICE_COMMUNICATION
        } else {
            AudioAttributes.USAGE_MEDIA
        }

        val contentType = if (useVoiceCommunicationSource) {
            AudioAttributes.CONTENT_TYPE_SPEECH
        } else {
            AudioAttributes.CONTENT_TYPE_MUSIC
        }

        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(usage)
                    .setContentType(contentType)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(encoding)
                    .setSampleRate(sampleRate)
                    .setChannelMask(channelOut)
                    .build()
            )
            .setBufferSizeInBytes(trackBufferBytes)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY)
            .build()

        if (NoiseSuppressor.isAvailable()) {
            noiseSuppressor = NoiseSuppressor.create(record.audioSessionId)?.apply {
                enabled = noiseSuppressionEnabled
            }
        }
        if (AcousticEchoCanceler.isAvailable()) {
            echoCanceler = AcousticEchoCanceler.create(record.audioSessionId)?.apply {
                enabled = echoCancellationEnabled
            }
        }

        audioRecord = record
        audioTrack = track

        record.startRecording()
        track.play()

        val frameSizeShorts = 512
        val pcmBuffer = ShortArray(frameSizeShorts)

        streamingJob = scope.launch(Dispatchers.Default) {
            var uiTickCounter = 0
            while (isActive) {
                val readCount = record.read(pcmBuffer, 0, pcmBuffer.size)
                if (readCount > 0) {
                    var sumSquares = 0.0
                    var maxSample = 0f
                    var clipped = false
                    val currentGain = if (isMuted) 0f else micGain

                    for (i in 0 until readCount) {
                        val normalized = pcmBuffer[i] / 32768f
                        val amplified = normalized * currentGain

                        // Soft-limiter (tanh) mencegah distorsi keras saat gain > 100%
                        val limited = if (abs(amplified) > 0.92f) {
                            clipped = true
                            tanh(amplified.toDouble()).toFloat()
                        } else {
                            amplified
                        }

                        val outShort = (limited.coerceIn(-1f, 1f) * 32767f).toInt().toShort()
                        pcmBuffer[i] = outShort

                        sumSquares += (limited * limited)
                        val absVal = abs(limited)
                        if (absVal > maxSample) maxSample = absVal
                    }

                    track.write(pcmBuffer, 0, readCount)

                    uiTickCounter++
                    if (uiTickCounter >= 4) {
                        uiTickCounter = 0
                        val rms = sqrt(sumSquares / readCount).toFloat()
                        val db = if (rms > 1e-5f) (20f * log10(rms)).coerceIn(-60f, 0f) else -60f
                        onMetricsUpdate(
                            AudioMetrics(
                                isStreaming = true,
                                levelDb = db,
                                peakNormalized = maxSample.coerceIn(0f, 1f),
                                isClipping = clipped,
                                sampleRateHz = sampleRate,
                                bufferFrames = readCount
                            )
                        )
                    }
                }
            }
        }
    }

    fun stop() {
        streamingJob?.cancel()
        streamingJob = null

        runCatching {
            audioRecord?.stop()
            audioRecord?.release()
        }
        runCatching {
            audioTrack?.pause()
            audioTrack?.flush()
            audioTrack?.stop()
            audioTrack?.release()
        }
        runCatching { noiseSuppressor?.release() }
        runCatching { echoCanceler?.release() }

        audioRecord = null
        audioTrack = null
        noiseSuppressor = null
        echoCanceler = null

        onMetricsUpdate(AudioMetrics(isStreaming = false, sampleRateHz = sampleRate))
    }
}
`;

  const bluetoothRouterKt = `package ${config.packageName}.audio

import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build

data class BluetoothSpeakerState(
    val isConnected: Boolean = false,
    val deviceName: String = "Belum ada speaker Bluetooth",
    val activeRouteLabel: String = "Speaker Internal",
    val mediaVolume: Int = 0,
    val maxMediaVolume: Int = 15,
    val isA2dpMode: Boolean = ${isA2dp}
)

/**
 * Mengelola deteksi perangkat audio Bluetooth (A2DP & SCO), routing audio keluar,
 * serta sinkronisasi tombol/slider volume media Android.
 */
class BluetoothAudioRouter(
    private val context: Context,
    private val onStateChanged: (BluetoothSpeakerState) -> Unit
) {
    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private var useA2dpProfile: Boolean = ${isA2dp}

    private val deviceCallback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
            refreshState()
        }

        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
            refreshState()
        }
    }

    private val volumeReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
            refreshState()
        }
    }

    fun register() {
        audioManager.registerAudioDeviceCallback(deviceCallback, null)
        val filter = IntentFilter("android.media.VOLUME_CHANGED_ACTION")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(volumeReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            context.registerReceiver(volumeReceiver, filter)
        }
        refreshState()
    }

    fun unregister() {
        audioManager.unregisterAudioDeviceCallback(deviceCallback)
        runCatching { context.unregisterReceiver(volumeReceiver) }
        releaseBluetoothRouting()
    }

    fun setStreamProfile(a2dp: Boolean) {
        useA2dpProfile = a2dp
        applyBluetoothRouting()
        refreshState()
    }

    fun setSystemSpeakerVolume(level: Int) {
        val streamType = if (useA2dpProfile) {
            AudioManager.STREAM_MUSIC
        } else {
            AudioManager.STREAM_VOICE_CALL
        }
        val maxVol = audioManager.getStreamMaxVolume(streamType)
        audioManager.setStreamVolume(streamType, level.coerceIn(0, maxVol), 0)
        refreshState()
    }

    @SuppressLint("MissingPermission")
    fun applyBluetoothRouting() {
        if (useA2dpProfile) {
            // Mode A2DP: Kualitas suara jernih (musik/pidato), memakai Speaker Bluetooth Media
            audioManager.mode = AudioManager.MODE_NORMAL
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                audioManager.clearCommunicationDevice()
            } else {
                @Suppress("DEPRECATION")
                audioManager.stopBluetoothSco()
                @Suppress("DEPRECATION")
                audioManager.isBluetoothScoOn = false
            }
        } else {
            // Mode SCO: Latensi panggilan suara lebih rendah, cocok untuk interkom
            audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val btSco = audioManager.availableCommunicationDevices.firstOrNull {
                    it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                        it.type == AudioDeviceInfo.TYPE_BLE_HEADSET
                }
                if (btSco != null) {
                    audioManager.setCommunicationDevice(btSco)
                }
            } else {
                @Suppress("DEPRECATION")
                audioManager.startBluetoothSco()
                @Suppress("DEPRECATION")
                audioManager.isBluetoothScoOn = true
            }
        }
    }

    fun releaseBluetoothRouting() {
        audioManager.mode = AudioManager.MODE_NORMAL
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            audioManager.clearCommunicationDevice()
        } else {
            @Suppress("DEPRECATION")
            audioManager.stopBluetoothSco()
            @Suppress("DEPRECATION")
            audioManager.isBluetoothScoOn = false
        }
    }

    @SuppressLint("MissingPermission")
    fun refreshState() {
        val outputs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        val btDevice = outputs.firstOrNull { device ->
            device.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
                device.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                device.type == AudioDeviceInfo.TYPE_BLE_SPEAKER ||
                device.type == AudioDeviceInfo.TYPE_BLE_HEADSET
        }

        val streamType = if (useA2dpProfile) {
            AudioManager.STREAM_MUSIC
        } else {
            AudioManager.STREAM_VOICE_CALL
        }

        val currentVol = audioManager.getStreamVolume(streamType)
        val maxVol = audioManager.getStreamMaxVolume(streamType)

        onStateChanged(
            BluetoothSpeakerState(
                isConnected = btDevice != null,
                deviceName = btDevice?.productName?.toString()?.takeIf { it.isNotBlank() }
                    ?: if (btDevice != null) "Speaker Bluetooth Terhubung" else "Belum ada speaker Bluetooth",
                activeRouteLabel = when {
                    btDevice == null -> "Speaker HP Internal"
                    useA2dpProfile -> "Bluetooth A2DP (Kualitas Tinggi)"
                    else -> "Bluetooth SCO (Latensi Rendah)"
                },
                mediaVolume = currentVol,
                maxMediaVolume = maxVol,
                isA2dpMode = useA2dpProfile
            )
        )
    }
}
`;

  const audioRelayServiceKt = `package ${config.packageName}.audio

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
import ${config.packageName}.MainActivity
import ${config.packageName}.R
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

        audioEngine = RealtimeAudioEngine(sampleRate = ${config.sampleRate}) { updated ->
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
        const val ACTION_STOP_STREAM = "${config.packageName}.ACTION_STOP_STREAM"
    }
}
`;

  const mainActivityKt = `package ${config.packageName}

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BluetoothAudio
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import ${config.packageName}.audio.AudioMetrics
import ${config.packageName}.audio.AudioRelayService
import ${config.packageName}.audio.BluetoothSpeakerState
import kotlin.math.roundToInt

class MainActivity : ComponentActivity() {

    private var relayService by mutableStateOf<AudioRelayService?>(null)
    private var isBound = false

    private val connection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, service: IBinder?) {
            val binder = service as AudioRelayService.LocalBinder
            relayService = binder.getService()
            isBound = true
        }

        override fun onServiceDisconnected(name: ComponentName?) {
            relayService = null
            isBound = false
        }
    }

    override fun onStart() {
        super.onStart()
        val intent = Intent(this, AudioRelayService::class.java)
        startService(intent)
        bindService(intent, connection, Context.BIND_AUTO_CREATE)
    }

    override fun onStop() {
        super.onStop()
        if (isBound) {
            unbindService(connection)
            isBound = false
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = lightColorScheme(
                    primary = Color(0xFF2563EB),
                    background = Color(0xFFF8FAFC),
                    surface = Color(0xFFFFFFFF)
                )
            ) {
                MicToBluetoothScreen(service = relayService)
            }
        }
    }
}

@Composable
fun MicToBluetoothScreen(service: AudioRelayService?) {
    val context = LocalContext.current
    val metrics by (service?.metrics?.collectAsState() ?: remember { mutableStateOf(AudioMetrics()) })
    val btState by (service?.bluetoothState?.collectAsState()
        ?: remember { mutableStateOf(BluetoothSpeakerState()) })

    var micGainPercent by remember { mutableFloatStateOf(${config.defaultGainPercent}f) }
    var isMuted by remember { mutableStateOf(false) }
    var noiseSuppression by remember { mutableStateOf(true) }
    var echoCancellation by remember { mutableStateOf(true) }
    var permissionMessage by remember { mutableStateOf<String?>(null) }

    val requiredPermissions = remember {
        buildList {
            add(Manifest.permission.RECORD_AUDIO)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                add(Manifest.permission.BLUETOOTH_CONNECT)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }.toTypedArray()
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val micGranted = results[Manifest.permission.RECORD_AUDIO] == true
        if (micGranted) {
            permissionMessage = null
            service?.startStreaming(btState.isA2dpMode)
        } else {
            permissionMessage = "Izin mikrofon diperlukan untuk meneruskan suara ke speaker."
        }
    }

    fun toggleStreaming() {
        if (metrics.isStreaming) {
            service?.stopStreaming()
            return
        }
        val missing = requiredPermissions.any { perm ->
            ContextCompat.checkSelfPermission(context, perm) != PackageManager.PERMISSION_GRANTED
        }
        if (missing) {
            permissionLauncher.launch(requiredPermissions)
        } else {
            permissionMessage = null
            service?.startStreaming(btState.isA2dpMode)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFFF8FAFC))
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(
            text = "${config.appName}",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold,
            color = Color(0xFF0F172A)
        )
        Text(
            text = "Streaming mikrofon Android ke speaker Bluetooth secara real-time",
            style = MaterialTheme.typography.bodyMedium,
            color = Color(0xFF475569)
        )

        // Kartu Status Bluetooth Output
        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Icon(
                        imageVector = Icons.Rounded.BluetoothAudio,
                        contentDescription = null,
                        tint = if (btState.isConnected) Color(0xFF2563EB) else Color(0xFF64748B)
                    )
                    Column {
                        Text(
                            text = btState.deviceName,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFF0F172A)
                        )
                        Text(
                            text = btState.activeRouteLabel,
                            style = MaterialTheme.typography.bodySmall,
                            color = Color(0xFF64748B)
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = btState.isA2dpMode,
                        onClick = { service?.setBluetoothProfile(true) },
                        label = { Text("A2DP (Jernih)") }
                    )
                    FilterChip(
                        selected = !btState.isA2dpMode,
                        onClick = { service?.setBluetoothProfile(false) },
                        label = { Text("SCO (Latensi Rendah)") }
                    )
                }
            }
        }

        // Meter Level Audio Real-time
        Card(
            colors = CardDefaults.cardColors(containerColor = Color(0xFF0F172A)),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = if (metrics.isStreaming) "Streaming Aktif" else "Siap Merekam",
                        color = if (metrics.isStreaming) Color(0xFF4ADE80) else Color(0xFF94A3B8),
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = "\${metrics.levelDb.roundToInt()} dBFS · \${metrics.sampleRateHz} Hz",
                        color = Color(0xFFCBD5E1),
                        style = MaterialTheme.typography.bodySmall
                    )
                }

                LinearProgressIndicator(
                    progress = { metrics.peakNormalized },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(10.dp)
                        .clip(RoundedCornerShape(8.dp)),
                    color = if (metrics.isClipping) Color(0xFFEF4444) else Color(0xFF3B82F6),
                    trackColor = Color(0xFF1E293B)
                )

                if (metrics.isClipping) {
                    Text(
                        text = "Peringatan: Sinyal audio terlalu keras (clipping), turunkan Gain Mic.",
                        color = Color(0xFFFCA5A5),
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }

        // Kontrol Volume Speaker & Gain Mikrofon
        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Rounded.VolumeUp, contentDescription = null, tint = Color(0xFF0F172A))
                        Text("Volume Speaker Bluetooth", fontWeight = FontWeight.SemiBold)
                    }
                    Text("\${btState.mediaVolume} / \${btState.maxMediaVolume}", color = Color(0xFF475569))
                }
                Slider(
                    value = btState.mediaVolume.toFloat(),
                    onValueChange = { service?.setSpeakerVolume(it.roundToInt()) },
                    valueRange = 0f..btState.maxMediaVolume.coerceAtLeast(1).toFloat(),
                    steps = (btState.maxMediaVolume - 1).coerceAtLeast(0)
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Penguatan Mic (Gain Boost)", fontWeight = FontWeight.SemiBold)
                    Text("\${micGainPercent.roundToInt()}%", color = Color(0xFF2563EB))
                }
                Slider(
                    value = micGainPercent,
                    onValueChange = {
                        micGainPercent = it
                        service?.setMicGain(it / 100f)
                    },
                    valueRange = 0f..200f
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Peredam Bising (Noise Suppressor)")
                    Switch(
                        checked = noiseSuppression,
                        onCheckedChange = {
                            noiseSuppression = it
                            service?.setNoiseSuppression(it)
                        }
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Peredam Gema (Echo Canceler)")
                    Switch(
                        checked = echoCancellation,
                        onCheckedChange = {
                            echoCancellation = it
                            service?.setEchoCancellation(it)
                        }
                    )
                }
            }
        }

        if (permissionMessage != null) {
            Text(
                text = permissionMessage!!,
                color = Color(0xFFDC2626),
                style = MaterialTheme.typography.bodySmall
            )
        }

        Spacer(modifier = Modifier.height(4.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Button(
                onClick = { toggleStreaming() },
                modifier = Modifier
                    .weight(1f)
                    .height(54.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (metrics.isStreaming) Color(0xFFDC2626) else Color(0xFF2563EB)
                )
            ) {
                Icon(
                    imageVector = if (metrics.isStreaming) Icons.Rounded.Stop else Icons.Rounded.Mic,
                    contentDescription = null
                )
                Spacer(modifier = Modifier.size(8.dp))
                Text(
                    text = if (metrics.isStreaming) "Hentikan Streaming" else "Mulai Mic ke Speaker",
                    fontWeight = FontWeight.SemiBold
                )
            }

            Button(
                onClick = {
                    isMuted = !isMuted
                    service?.setMuted(isMuted)
                },
                modifier = Modifier.size(54.dp),
                shape = CircleShape,
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (isMuted) Color(0xFF0F172A) else Color(0xFFE2E8F0),
                    contentColor = if (isMuted) Color.White else Color(0xFF0F172A)
                )
            ) {
                Icon(
                    imageVector = if (isMuted) Icons.Rounded.MicOff else Icons.Rounded.Mic,
                    contentDescription = "Bisukan Mikrofon"
                )
            }
        }
    }
}
`;

  const readmeMd = `# ${config.appName}

Proyek Android berbasis Kotlin & Jetpack Compose untuk mengalirkan suara dari mikrofon HP Android ke speaker Bluetooth secara real-time lengkap dengan kontrol volume dan penguatan gain.

## Konfigurasi Proyek
- Package: \`${config.packageName}\`
- Sample Rate: ${config.sampleRate} Hz (PCM 16-bit Mono)
- Profil Bluetooth Default: ${config.bluetoothProfile}
- Min SDK: 26 (Android 8.0) · Target SDK: 35 (Android 15)

## Cara Menjalankan di Android Studio
1. Ekstrak file ZIP ini ke folder komputer Anda.
2. Buka Android Studio (versi Ladybug atau lebih baru), pilih **Open** lalu arahkan ke folder hasil ekstrak.
3. Tunggu proses Gradle Sync selesai.
4. Hubungkan HP Android dengan USB Debugging aktif dan sambungkan HP ke Speaker Bluetooth terlebih dahulu.
5. Tekan tombol **Run (Shift + F10)** untuk menginstal aplikasi di HP.
6. Berikan izin **Mikrofon** dan **Perangkat Terdekat (Bluetooth)** saat aplikasi pertama kali dijalankan.
`;

  return [
    {
      path: `app/src/main/java/${pkgPath}/MainActivity.kt`,
      label: 'MainActivity.kt',
      language: 'kotlin',
      summary: 'Antarmuka Jetpack Compose, izin runtime Android 12–15, binding Foreground Service, dan slider volume.',
      content: mainActivityKt,
    },
    {
      path: `app/src/main/java/${pkgPath}/audio/RealtimeAudioEngine.kt`,
      label: 'RealtimeAudioEngine.kt',
      language: 'kotlin',
      summary: 'Pipeline AudioRecord -> Gain & Soft Limiter -> AudioTrack PCM 16-bit berlatensi rendah.',
      content: audioEngineKt,
    },
    {
      path: `app/src/main/java/${pkgPath}/audio/BluetoothAudioRouter.kt`,
      label: 'BluetoothAudioRouter.kt',
      language: 'kotlin',
      summary: 'Deteksi speaker Bluetooth A2DP/SCO, routing perangkat komunikasi, dan sinkronisasi volume sistem.',
      content: bluetoothRouterKt,
    },
    {
      path: `app/src/main/java/${pkgPath}/audio/AudioRelayService.kt`,
      label: 'AudioRelayService.kt',
      language: 'kotlin',
      summary: 'Foreground Service tipe microphone agar streaming tetap berjalan stabil saat layar HP mati.',
      content: audioRelayServiceKt,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      label: 'AndroidManifest.xml',
      language: 'xml',
      summary: 'Deklarasi izin RECORD_AUDIO, BLUETOOTH_CONNECT, MODIFY_AUDIO_SETTINGS, dan Foreground Service.',
      content: manifestXml,
    },
    {
      path: 'app/build.gradle.kts',
      label: 'app/build.gradle.kts',
      language: 'gradle',
      summary: 'Konfigurasi SDK 35, Kotlin 2.0, Jetpack Compose BOM, dan Coroutines Android.',
      content: appGradle,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      label: 'strings.xml',
      language: 'xml',
      summary: 'Nama aplikasi dan teks notifikasi streaming aktif.',
      content: stringsXml,
    },
    {
      path: 'build.gradle.kts',
      label: 'build.gradle.kts (Root)',
      language: 'gradle',
      summary: 'Plugin Android Gradle 8.7.3 dan Kotlin Compose Compiler.',
      content: rootGradle,
    },
    {
      path: 'settings.gradle.kts',
      label: 'settings.gradle.kts',
      language: 'gradle',
      summary: 'Konfigurasi repositori Google & Maven Central.',
      content: settingsGradle,
    },
    {
      path: 'gradle.properties',
      label: 'gradle.properties',
      language: 'gradle',
      summary: 'Pengaturan memori JVM dan AndroidX.',
      content: gradleProps,
    },
    {
      path: 'README.md',
      label: 'README.md',
      language: 'markdown',
      summary: 'Panduan instalasi dan pengujian langsung di HP Android.',
      content: readmeMd,
    },
  ];
}

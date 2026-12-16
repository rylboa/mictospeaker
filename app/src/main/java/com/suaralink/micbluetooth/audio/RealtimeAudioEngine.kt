package com.suaralink.micbluetooth.audio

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
    val sampleRateHz: Int = 48000,
    val bufferFrames: Int = 0
)

/**
 * Mesin pemrosesan audio PCM real-time berlatensi rendah.
 * Mengambil sampel dari mikrofon HP via AudioRecord, menerapkan gain volume
 * serta soft-limiter agar suara tidak pecah, lalu mengirimkannya langsung ke AudioTrack.
 */
class RealtimeAudioEngine(
    private val sampleRate: Int = 48000,
    private val onMetricsUpdate: (AudioMetrics) -> Unit
) {
    private var audioRecord: AudioRecord? = null
    private var audioTrack: AudioTrack? = null
    private var noiseSuppressor: NoiseSuppressor? = null
    private var echoCanceler: AcousticEchoCanceler? = null
    private var streamingJob: Job? = null

    @Volatile
    var micGain: Float = 1.10f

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

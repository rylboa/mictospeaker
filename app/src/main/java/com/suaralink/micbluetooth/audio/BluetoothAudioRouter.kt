package com.suaralink.micbluetooth.audio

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
    val isA2dpMode: Boolean = true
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
    private var useA2dpProfile: Boolean = true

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

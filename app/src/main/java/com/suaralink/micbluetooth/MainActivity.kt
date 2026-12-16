package com.suaralink.micbluetooth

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
import com.suaralink.micbluetooth.audio.AudioMetrics
import com.suaralink.micbluetooth.audio.AudioRelayService
import com.suaralink.micbluetooth.audio.BluetoothSpeakerState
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

    var micGainPercent by remember { mutableFloatStateOf(110f) }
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
            text = "SuaraLink Mic",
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
                        text = "${metrics.levelDb.roundToInt()} dBFS · ${metrics.sampleRateHz} Hz",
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
                    Text("${btState.mediaVolume} / ${btState.maxMediaVolume}", color = Color(0xFF475569))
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
                    Text("${micGainPercent.roundToInt()}%", color = Color(0xFF2563EB))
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

import React, { useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  Bluetooth,
  Download,
  Mic,
  MicOff,
  RefreshCw,
  Sliders,
  Square,
  Volume2,
  Waves,
} from 'lucide-react';
import { AndroidPhonePreview } from './components/AndroidPhonePreview';
import { KotlinProjectExplorer } from './components/KotlinProjectExplorer';
import { WaveformVisualizer } from './components/WaveformVisualizer';
import {
  buildKotlinProjectFiles,
  type KotlinProjectConfig,
} from './data/kotlinProjectFiles';
import { useRealtimeAudioRelay } from './hooks/useRealtimeAudioRelay';

export default function App() {
  const {
    isStreaming,
    errorMessage,
    inputDevices,
    outputDevices,
    selectedInputId,
    setSelectedInputId,
    selectedOutputId,
    changeOutputDevice,
    supportsSinkSelection,
    settings,
    setSettings,
    metrics,
    analyserRef,
    startStreaming,
    stopStreaming,
    playTestTone,
    refreshDevices,
  } = useRealtimeAudioRelay();

  const [projectConfig, setProjectConfig] = useState<KotlinProjectConfig>({
    appName: 'SuaraLink Mic',
    packageName: 'com.suaralink.micbluetooth',
    sampleRate: 48000,
    bluetoothProfile: 'A2DP',
    defaultGainPercent: 110,
  });

  const [isDownloadingTop, setIsDownloadingTop] = useState(false);

  const selectedOutputLabel = useMemo(() => {
    if (selectedOutputId === 'default') return 'Speaker Sistem / Bluetooth Aktif';
    return (
      outputDevices.find((d) => d.deviceId === selectedOutputId)?.label ??
      'Speaker Bluetooth Terhubung'
    );
  }, [outputDevices, selectedOutputId]);

  const handleToggleStreaming = () => {
    if (isStreaming) {
      stopStreaming();
    } else {
      startStreaming();
    }
  };

  const handleQuickDownloadZip = async () => {
    setIsDownloadingTop(true);
    try {
      const files = buildKotlinProjectFiles(projectConfig);
      const zip = new JSZip();
      for (const file of files) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug =
        projectConfig.appName.toLowerCase().replace(/[^a-z0-9]+/g, '-') ||
        'suaralink-kotlin';
      a.href = url;
      a.download = `${slug}-android-kotlin.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setIsDownloadingTop(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar: Kontrak 3 Zona */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          <a
            href="#live-audio"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            SuaraLink Studio
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#live-audio"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Live Audio
            </a>
            <a
              href="#proyek-kotlin"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Proyek Kotlin
            </a>
            <a
              href="#arsitektur"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Arsitektur
            </a>
            <a
              href="#panduan-build"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Panduan Build
            </a>
          </nav>

          <button
            type="button"
            onClick={handleQuickDownloadZip}
            disabled={isDownloadingTop}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isDownloadingTop ? 'Menyiapkan...' : 'Unduh Proyek (.zip)'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-16 px-4 py-10 sm:px-6 lg:px-8">
        {/* Bagian 1: Hero & Konsol Live Audio + Pratinjau HP Android */}
        <section id="live-audio" className="scroll-mt-20 space-y-8">
          <div className="max-w-3xl space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span>Kotlin 2.0</span>
              <span aria-hidden="true">·</span>
              <span>Jetpack Compose</span>
              <span aria-hidden="true">·</span>
              <span>Android API 26–35</span>
              <span aria-hidden="true">·</span>
              <span>AudioRecord &amp; AudioTrack PCM</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
              Mikrofon HP Android ke Speaker Bluetooth secara Real-Time
            </h1>
            <p className="text-base text-slate-600 leading-relaxed">
              Uji langsung aliran suara dari mikrofon ke speaker Bluetooth melalui konsol Web Audio di bawah ini, lalu unduh proyek Android Studio berbasis Kotlin lengkap dengan pengaturan volume, penguatan gain, dan Foreground Service.
            </p>
          </div>

          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Kolom Kiri: Konsol Kontrol Audio Langsung */}
            <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Konsol Streaming Audio Langsung
                  </h2>
                  <p className="text-xs text-slate-500">
                    Meneruskan sinyal mikrofon browser ke speaker terpilih secara real-time.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={refreshDevices}
                    aria-label="Muat ulang daftar perangkat audio"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Segarkan Perangkat</span>
                  </button>
                  <button
                    type="button"
                    onClick={playTestTone}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <Waves className="h-3.5 w-3.5" />
                    <span>Uji Speaker</span>
                  </button>
                </div>
              </div>

              {/* Pemilihan Perangkat Input & Output Bluetooth */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="mic-select"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1.5"
                  >
                    <Mic className="h-3.5 w-3.5 text-slate-500" />
                    <span>Sumber Mikrofon</span>
                  </label>
                  <select
                    id="mic-select"
                    value={selectedInputId}
                    onChange={(e) => setSelectedInputId(e.target.value)}
                    disabled={isStreaming}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60"
                  >
                    <option value="default">Mikrofon Default Perangkat</option>
                    {inputDevices.map((dev) => (
                      <option key={dev.deviceId} value={dev.deviceId}>
                        {dev.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="speaker-select"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1.5"
                  >
                    <Bluetooth className="h-3.5 w-3.5 text-blue-600" />
                    <span>Tujuan Speaker / Bluetooth</span>
                  </label>
                  <select
                    id="speaker-select"
                    value={selectedOutputId}
                    onChange={(e) => changeOutputDevice(e.target.value)}
                    disabled={!supportsSinkSelection}
                    className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60"
                  >
                    <option value="default">Output Audio Sistem (Default)</option>
                    {outputDevices.map((dev) => (
                      <option key={dev.deviceId} value={dev.deviceId}>
                        {dev.label}
                      </option>
                    ))}
                  </select>
                  {!supportsSinkSelection && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Browser ini memakai output speaker Bluetooth default dari sistem OS.
                    </p>
                  )}
                </div>
              </div>

              {/* Oscilloscope & Meter dBFS */}
              <WaveformVisualizer
                isStreaming={isStreaming}
                isMuted={settings.isMuted}
                metrics={metrics}
                analyserRef={analyserRef}
              />

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
                >
                  {errorMessage}
                </div>
              )}

              {/* Tombol Mulai / Hentikan + Mute */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleStreaming}
                  className={`inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white transition-colors whitespace-nowrap ${
                    isStreaming
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {isStreaming ? (
                    <>
                      <Square className="h-4 w-4 fill-current" />
                      <span>Hentikan Streaming Live</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" />
                      <span>Mulai Streaming Mic ke Speaker</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({ ...prev, isMuted: !prev.isMuted }))
                  }
                  className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                    settings.isMuted
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {settings.isMuted ? (
                    <>
                      <MicOff className="h-4 w-4" />
                      <span>Dibisukan</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" />
                      <span>Bisukan</span>
                    </>
                  )}
                </button>
              </div>

              {/* Pengaturan Volume Speaker & Gain Mikrofon */}
              <div className="space-y-5 border-t border-slate-100 pt-5">
                <div>
                  <div className="flex items-center justify-between text-sm mb-2">
                    <label htmlFor="master-vol" className="flex items-center gap-2 font-semibold text-slate-900">
                      <Volume2 className="h-4 w-4 text-slate-600" />
                      <span>Volume Master Speaker</span>
                    </label>
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {settings.speakerVolume}%
                    </span>
                  </div>
                  <input
                    id="master-vol"
                    type="range"
                    min={0}
                    max={100}
                    value={settings.speakerVolume}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        speakerVolume: Number(e.target.value),
                      }))
                    }
                    className="studio-slider w-full bg-slate-200"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm mb-2">
                    <label htmlFor="mic-gain" className="flex items-center gap-2 font-semibold text-slate-900">
                      <Sliders className="h-4 w-4 text-blue-600" />
                      <span>Penguatan Mikrofon (Gain Boost)</span>
                    </label>
                    <span className="font-mono text-sm font-semibold tabular-nums text-blue-600">
                      {settings.micGain}%
                    </span>
                  </div>
                  <input
                    id="mic-gain"
                    type="range"
                    min={0}
                    max={200}
                    value={settings.micGain}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSettings((prev) => ({ ...prev, micGain: val }));
                      setProjectConfig((prev) => ({ ...prev, defaultGainPercent: val }));
                    }}
                    className="studio-slider w-full bg-slate-200"
                  />
                  <p className="mt-1.5 text-xs text-slate-500">
                    Soft-limiter aktif otomatis untuk menahan distorsi saat gain dinaikkan di atas 100%.
                  </p>
                </div>
              </div>

              {/* Equalizer 3-Band & Filter DSP */}
              <div className="grid grid-cols-1 gap-6 border-t border-slate-100 pt-5 sm:grid-cols-2">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-700">
                      Equalizer Vokal (3-Band)
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          eq: { bassDb: 0, midDb: 0, trebleDb: 0 },
                        }))
                      }
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      Reset Flat
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <div className="flex justify-between text-xs text-slate-600 mb-1">
                        <span>Bass (220 Hz)</span>
                        <span className="font-mono tabular-nums">
                          {settings.eq.bassDb > 0 ? `+${settings.eq.bassDb}` : settings.eq.bassDb} dB
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        value={settings.eq.bassDb}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            eq: { ...prev.eq, bassDb: Number(e.target.value) },
                          }))
                        }
                        aria-label="Equalizer Bass"
                        className="studio-slider w-full bg-slate-200"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs text-slate-600 mb-1">
                        <span>Mid Vokal (1.2 kHz)</span>
                        <span className="font-mono tabular-nums">
                          {settings.eq.midDb > 0 ? `+${settings.eq.midDb}` : settings.eq.midDb} dB
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        value={settings.eq.midDb}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            eq: { ...prev.eq, midDb: Number(e.target.value) },
                          }))
                        }
                        aria-label="Equalizer Mid Vokal"
                        className="studio-slider w-full bg-slate-200"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs text-slate-600 mb-1">
                        <span>Treble (4.5 kHz)</span>
                        <span className="font-mono tabular-nums">
                          {settings.eq.trebleDb > 0 ? `+${settings.eq.trebleDb}` : settings.eq.trebleDb} dB
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        value={settings.eq.trebleDb}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            eq: { ...prev.eq, trebleDb: Number(e.target.value) },
                          }))
                        }
                        aria-label="Equalizer Treble"
                        className="studio-slider w-full bg-slate-200"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-700">
                    Pemrosesan Kejernihan Suara
                  </h3>

                  <label className="flex min-h-[42px] cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50">
                    <span>Peredam Bising (Noise Suppressor)</span>
                    <input
                      type="checkbox"
                      checked={settings.noiseSuppression}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          noiseSuppression: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-blue-600"
                    />
                  </label>

                  <label className="flex min-h-[42px] cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50">
                    <span>Peredam Gema (Echo Canceler)</span>
                    <input
                      type="checkbox"
                      checked={settings.echoCancellation}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          echoCancellation: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-blue-600"
                    />
                  </label>

                  <label className="flex min-h-[42px] cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50">
                    <span>Filter Low-Cut 85 Hz (Anti Dengung)</span>
                    <input
                      type="checkbox"
                      checked={settings.highPassEnabled}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          highPassEnabled: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-blue-600"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Kolom Kanan: Pratinjau Interaktif Aplikasi Android Compose */}
            <div className="flex flex-col items-center space-y-4 lg:col-span-5">
              <div className="text-center space-y-1">
                <h2 className="text-sm font-semibold text-slate-900">
                  Pratinjau Antarmuka Android (Jetpack Compose)
                </h2>
                <p className="text-xs text-slate-500">
                  Setiap tombol dan slider di mockup HP tersinkron langsung dengan mesin audio di samping.
                </p>
              </div>

              <AndroidPhonePreview
                appName={projectConfig.appName}
                bluetoothProfile={projectConfig.bluetoothProfile}
                onProfileChange={(profile) =>
                  setProjectConfig((prev) => ({ ...prev, bluetoothProfile: profile }))
                }
                isStreaming={isStreaming}
                onToggleStream={handleToggleStreaming}
                settings={settings}
                onChangeSettings={setSettings}
                metrics={metrics}
                outputLabel={selectedOutputLabel}
              />
            </div>
          </div>
        </section>

        {/* Bagian 2: Kode Sumber Lengkap Kotlin & Unduh ZIP */}
        <KotlinProjectExplorer
          config={projectConfig}
          onChangeConfig={setProjectConfig}
        />

        {/* Bagian 3: Arsitektur Aliran Audio & Perbandingan Profil Bluetooth */}
        <section id="arsitektur" className="scroll-mt-20 space-y-8 border-t border-slate-200 pt-12">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Arsitektur Audio Real-Time di Kotlin
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Aplikasi Android menggunakan buffer PCM 16-bit berlatensi rendah di dalam Foreground Service agar suara tidak terputus meskipun layar ponsel terkunci.
            </p>
          </div>

          {/* Alur Pipeline 4 Tahap */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <p className="font-mono text-xs font-semibold text-blue-600">01. Tangkap Suara</p>
              <h3 className="text-base font-bold text-slate-900">AudioRecord PCM</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Membaca sampel audio mono 16-bit dari mikrofon HP dengan frekuensi{' '}
                <span className="font-mono tabular-nums">{projectConfig.sampleRate} Hz</span> dalam potongan 512 frame.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <p className="font-mono text-xs font-semibold text-blue-600">02. Proses &amp; Gain</p>
              <h3 className="text-base font-bold text-slate-900">Soft Limiter &amp; DSP</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Menerapkan NoiseSuppressor, AcousticEchoCanceler, penguatan gain hingga 200%, serta kurva <span className="font-mono">tanh</span> anti-pecah.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <p className="font-mono text-xs font-semibold text-blue-600">03. Putar Ulang</p>
              <h3 className="text-base font-bold text-slate-900">AudioTrack Low-Latency</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Menulis buffer langsung ke <span className="font-mono">AudioTrack.MODE_STREAM</span> dengan flag{' '}
                <span className="font-mono">PERFORMANCE_MODE_LOW_LATENCY</span>.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <p className="font-mono text-xs font-semibold text-blue-600">04. Rute Keluar</p>
              <h3 className="text-base font-bold text-slate-900">Bluetooth A2DP / SCO</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Menyinkronkan output ke speaker Bluetooth aktif dan mengatur volume perangkat keras via{' '}
                <span className="font-mono">AudioManager.setStreamVolume</span>.
              </p>
            </div>
          </div>

          {/* Tabel Perbandingan Profil Bluetooth */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-3.5">Profil Bluetooth</th>
                  <th className="px-5 py-3.5">Kualitas Audio</th>
                  <th className="px-5 py-3.5">Estimasi Latensi</th>
                  <th className="px-5 py-3.5">Jalur Volume Android</th>
                  <th className="px-5 py-3.5">Cocok Untuk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs text-slate-700">
                <tr className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    A2DP (Advanced Audio Distribution)
                  </td>
                  <td className="px-5 py-3.5 font-mono tabular-nums">44.1 / 48 kHz Jernih</td>
                  <td className="px-5 py-3.5 font-mono tabular-nums">120 – 220 ms</td>
                  <td className="px-5 py-3.5 font-mono">STREAM_MUSIC</td>
                  <td className="px-5 py-3.5">Karaoke, MC acara, pengumuman speaker aktif</td>
                </tr>
                <tr className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-slate-900">
                    SCO / BLE Headset (Voice Link)
                  </td>
                  <td className="px-5 py-3.5 font-mono tabular-nums">8 – 16 kHz Suara</td>
                  <td className="px-5 py-3.5 font-mono tabular-nums">40 – 90 ms</td>
                  <td className="px-5 py-3.5 font-mono">STREAM_VOICE_CALL</td>
                  <td className="px-5 py-3.5">Interkom jarak dekat, panduan lapangan cepat</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Bagian 4: Panduan Build & Uji di Android Studio */}
        <section id="panduan-build" className="scroll-mt-20 space-y-6 border-t border-slate-200 pt-12">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Panduan Build ke HP Android
            </h2>
            <p className="text-sm text-slate-600">
              Ikuti langkah berikut untuk menjalankan proyek Kotlin ini langsung di smartphone Android Anda.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5">
              <div className="font-mono text-xs font-semibold text-slate-500">Langkah 01</div>
              <h3 className="text-sm font-bold text-slate-900">Ekstrak dan Buka di Android Studio</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Klik tombol Unduh Proyek (.zip), ekstrak foldernya, lalu buka lewat menu File &gt; Open di Android Studio Ladybug atau versi terbaru. Tunggu hingga Gradle Sync selesai.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5">
              <div className="font-mono text-xs font-semibold text-slate-500">Langkah 02</div>
              <h3 className="text-sm font-bold text-slate-900">Hubungkan Speaker Bluetooth Terlebih Dahulu</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Pasangkan (pair) HP Android dengan speaker Bluetooth melalui menu Pengaturan Bluetooth Android. Aplikasi otomatis mendeteksi perangkat via AudioDeviceCallback.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5">
              <div className="font-mono text-xs font-semibold text-slate-500">Langkah 03</div>
              <h3 className="text-sm font-bold text-slate-900">Izinkan Mikrofon &amp; Perangkat Terdekat</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Saat pertama kali menekan tombol Mulai, setujui izin RECORD_AUDIO, BLUETOOTH_CONNECT (Android 12+), dan notifikasi Foreground Service agar audio tetap berjalan di latar belakang.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5">
              <div className="font-mono text-xs font-semibold text-slate-500">Langkah 04</div>
              <h3 className="text-sm font-bold text-slate-900">Hindari Efek Feedback (Ngiung)</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Jauhkan mikrofon HP minimal 1,5 meter dari moncong speaker Bluetooth, aktifkan Peredam Gema, dan atur Volume Speaker terlebih dahulu sebelum menaikkan Gain Mic.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-16 border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span>SuaraLink Studio · Generator &amp; Konsol Audio Mic ke Speaker Bluetooth (Kotlin)</span>
          <a href="#proyek-kotlin" className="font-medium text-slate-700 hover:text-slate-900">
            Kembali ke Proyek Kotlin
          </a>
        </div>
      </footer>
    </div>
  );
}

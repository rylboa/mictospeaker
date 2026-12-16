import React from 'react';
import { Bluetooth, Mic, MicOff, Square, Volume2 } from 'lucide-react';
import type { AudioLiveMetrics, AudioRelaySettings } from '../hooks/useRealtimeAudioRelay';

interface AndroidPhonePreviewProps {
  appName: string;
  bluetoothProfile: 'A2DP' | 'SCO';
  onProfileChange: (profile: 'A2DP' | 'SCO') => void;
  isStreaming: boolean;
  onToggleStream: () => void;
  settings: AudioRelaySettings;
  onChangeSettings: React.Dispatch<React.SetStateAction<AudioRelaySettings>>;
  metrics: AudioLiveMetrics;
  outputLabel: string;
}

export const AndroidPhonePreview: React.FC<AndroidPhonePreviewProps> = ({
  appName,
  bluetoothProfile,
  onProfileChange,
  isStreaming,
  onToggleStream,
  settings,
  onChangeSettings,
  metrics,
  outputLabel,
}) => {
  const speakerStep = Math.round((settings.speakerVolume / 100) * 15);

  return (
    <div className="mx-auto w-full max-w-[330px] rounded-[34px] border border-slate-300 bg-slate-900 p-3 shadow-lg">
      {/* Layar HP Android */}
      <div className="overflow-hidden rounded-[26px] bg-slate-50 text-slate-900">
        {/* Status bar Android */}
        <div className="flex items-center justify-between px-5 pt-3 pb-2 text-[11px] font-medium text-slate-500 font-mono tabular-nums">
          <span>09:41</span>
          <div className="h-3.5 w-16 rounded-full bg-slate-900" aria-hidden="true" />
          <span className="flex items-center gap-1">
            <Bluetooth className="h-3 w-3 text-blue-600" />
            <span>92%</span>
          </span>
        </div>

        {/* Konten Jetpack Compose Screen */}
        <div className="px-4 pt-2 pb-5 space-y-3.5">
          <div>
            <h3 className="text-base font-bold tracking-tight text-slate-900 truncate">
              {appName}
            </h3>
            <p className="text-xs text-slate-500">
              Mic ke Speaker Bluetooth real-time
            </p>
          </div>

          {/* Kartu Output Bluetooth */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <Bluetooth className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {outputLabel}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {bluetoothProfile === 'A2DP'
                    ? 'Bluetooth A2DP (Kualitas Tinggi)'
                    : 'Bluetooth SCO (Latensi Rendah)'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onProfileChange('A2DP')}
                className={`min-h-[36px] rounded-md px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  bluetoothProfile === 'A2DP'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                A2DP (Jernih)
              </button>
              <button
                type="button"
                onClick={() => onProfileChange('SCO')}
                className={`min-h-[36px] rounded-md px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  bluetoothProfile === 'SCO'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                SCO (Cepat)
              </button>
            </div>
          </div>

          {/* Meter Level Audio */}
          <div className="rounded-2xl bg-slate-900 p-3 text-white space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className={isStreaming ? 'font-semibold text-green-400' : 'text-slate-400'}>
                {isStreaming ? 'Streaming Aktif' : 'Siap Merekam'}
              </span>
              <span className="font-mono tabular-nums text-slate-300">
                {metrics.levelDb} dBFS
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all duration-100 ${
                  metrics.isClipping ? 'bg-red-500' : 'bg-blue-500'
                }`}
                style={{ width: `${Math.round(metrics.peakNormalized * 100)}%` }}
              />
            </div>
          </div>

          {/* Pengaturan Volume Speaker & Gain */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="flex items-center gap-1.5 font-medium text-slate-800">
                  <Volume2 className="h-3.5 w-3.5 text-slate-600" />
                  Volume Speaker
                </span>
                <span className="font-mono tabular-nums text-slate-600">
                  {speakerStep} / 15
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.speakerVolume}
                onChange={(e) =>
                  onChangeSettings((prev) => ({
                    ...prev,
                    speakerVolume: Number(e.target.value),
                  }))
                }
                aria-label="Volume Speaker pada pratinjau Android"
                className="studio-slider w-full bg-slate-200"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-800">Gain Mic</span>
                <span className="font-mono tabular-nums font-medium text-blue-600">
                  {settings.micGain}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                value={settings.micGain}
                onChange={(e) =>
                  onChangeSettings((prev) => ({
                    ...prev,
                    micGain: Number(e.target.value),
                  }))
                }
                aria-label="Gain Mikrofon pada pratinjau Android"
                className="studio-slider w-full bg-slate-200"
              />
            </div>
          </div>

          {/* Tombol Aksi Utama (Thumb Zone) */}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onToggleStream}
              className={`flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                isStreaming
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {isStreaming ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Hentikan Streaming</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  <span>Mulai Mic ke Speaker</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeSettings((prev) => ({ ...prev, isMuted: !prev.isMuted }))
              }
              aria-label={settings.isMuted ? 'Aktifkan mikrofon' : 'Bisukan mikrofon'}
              className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full transition-colors ${
                settings.isMuted
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
              }`}
            >
              {settings.isMuted ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

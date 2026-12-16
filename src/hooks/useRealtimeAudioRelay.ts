import { useCallback, useEffect, useRef, useState } from 'react';

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
  kind: 'audioinput' | 'audiooutput';
}

export interface AudioLiveMetrics {
  levelDb: number;
  peakNormalized: number;
  isClipping: boolean;
  sampleRate: number;
  latencyMs: number;
}

export interface EqSettings {
  bassDb: number;
  midDb: number;
  trebleDb: number;
}

export interface AudioRelaySettings {
  speakerVolume: number; // 0 to 100
  micGain: number; // 0 to 200 (%)
  isMuted: boolean;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  highPassEnabled: boolean;
  eq: EqSettings;
}

const DEFAULT_SETTINGS: AudioRelaySettings = {
  speakerVolume: 85,
  micGain: 110,
  isMuted: false,
  echoCancellation: true,
  noiseSuppression: true,
  highPassEnabled: true,
  eq: { bassDb: 0, midDb: 2, trebleDb: 1 },
};

export function useRealtimeAudioRelay() {
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [inputDevices, setInputDevices] = useState<AudioDeviceOption[]>([]);
  const [outputDevices, setOutputDevices] = useState<AudioDeviceOption[]>([]);
  const [selectedInputId, setSelectedInputId] = useState<string>('default');
  const [selectedOutputId, setSelectedOutputId] = useState<string>('default');
  const [supportsSinkSelection, setSupportsSinkSelection] = useState<boolean>(false);
  const [settings, setSettings] = useState<AudioRelaySettings>(DEFAULT_SETTINGS);
  const [metrics, setMetrics] = useState<AudioLiveMetrics>({
    levelDb: -60,
    peakNormalized: 0,
    isClipping: false,
    sampleRate: 48000,
    latencyMs: 0,
  });

  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micGainNodeRef = useRef<GainNode | null>(null);
  const masterGainNodeRef = useRef<GainNode | null>(null);
  const highPassNodeRef = useRef<BiquadFilterNode | null>(null);
  const bassNodeRef = useRef<BiquadFilterNode | null>(null);
  const midNodeRef = useRef<BiquadFilterNode | null>(null);
  const trebleNodeRef = useRef<BiquadFilterNode | null>(null);
  const outputAudioElRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const waveformBufferRef = useRef<Float32Array<ArrayBuffer>>(
    new Float32Array(new ArrayBuffer(1024 * 4))
  );

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Mikrofon ${idx + 1}`,
          kind: 'audioinput' as const,
        }));
      const outputs = devices
        .filter((d) => d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Speaker Output ${idx + 1}`,
          kind: 'audiooutput' as const,
        }));
      setInputDevices(inputs);
      setOutputDevices(outputs);
    } catch {
      // Ignore enumeration errors before permission is granted
    }
  }, []);

  useEffect(() => {
    const testEl = document.createElement('audio') as HTMLAudioElement & {
      setSinkId?: (id: string) => Promise<void>;
    };
    setSupportsSinkSelection(typeof testEl.setSinkId === 'function');
    refreshDevices();

    if (navigator.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', refreshDevices);
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', refreshDevices);
      };
    }
  }, [refreshDevices]);

  // Sinkronkan node Web Audio saat pengaturan berubah secara live
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;

    if (micGainNodeRef.current) {
      const targetMicGain = settings.isMuted ? 0 : settings.micGain / 100;
      micGainNodeRef.current.gain.setTargetAtTime(targetMicGain, now, 0.02);
    }
    if (masterGainNodeRef.current) {
      masterGainNodeRef.current.gain.setTargetAtTime(settings.speakerVolume / 100, now, 0.02);
    }
    if (highPassNodeRef.current) {
      highPassNodeRef.current.frequency.setTargetAtTime(
        settings.highPassEnabled ? 85 : 10,
        now,
        0.02
      );
    }
    if (bassNodeRef.current) {
      bassNodeRef.current.gain.setTargetAtTime(settings.eq.bassDb, now, 0.02);
    }
    if (midNodeRef.current) {
      midNodeRef.current.gain.setTargetAtTime(settings.eq.midDb, now, 0.02);
    }
    if (trebleNodeRef.current) {
      trebleNodeRef.current.gain.setTargetAtTime(settings.eq.trebleDb, now, 0.02);
    }
  }, [settings]);

  // Ganti perangkat output speaker (Bluetooth / Speaker) secara langsung
  const changeOutputDevice = useCallback(async (deviceId: string) => {
    setSelectedOutputId(deviceId);
    const el = outputAudioElRef.current as (HTMLAudioElement & {
      setSinkId?: (id: string) => Promise<void>;
    }) | null;
    if (el && typeof el.setSinkId === 'function') {
      try {
        await el.setSinkId(deviceId);
      } catch {
        setErrorMessage('Browser tidak mengizinkan perpindahan perangkat output secara otomatis.');
      }
    }
  }, []);

  const stopStreaming = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (outputAudioElRef.current) {
      outputAudioElRef.current.pause();
      outputAudioElRef.current.srcObject = null;
      outputAudioElRef.current = null;
    }

    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    analyserRef.current = null;
    micGainNodeRef.current = null;
    masterGainNodeRef.current = null;
    setIsStreaming(false);
    setMetrics((prev) => ({
      ...prev,
      levelDb: -60,
      peakNormalized: 0,
      isClipping: false,
    }));
  }, []);

  const startStreaming = useCallback(async () => {
    setErrorMessage(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('Browser ini belum mendukung perekaman mikrofon Web Audio.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: selectedInputId !== 'default' ? { exact: selectedInputId } : undefined,
          echoCancellation: settings.echoCancellation,
          noiseSuppression: settings.noiseSuppression,
          autoGainControl: false,
        },
      });

      await refreshDevices();

      const ctx = new AudioContext({ latencyHint: 'interactive' });
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);

      const highPass = ctx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = settings.highPassEnabled ? 85 : 10;

      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 220;
      bass.gain.value = settings.eq.bassDb;

      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1200;
      mid.Q.value = 1.1;
      mid.gain.value = settings.eq.midDb;

      const treble = ctx.createBiquadFilter();
      treble.type = 'highshelf';
      treble.frequency.value = 4500;
      treble.gain.value = settings.eq.trebleDb;

      const micGain = ctx.createGain();
      micGain.gain.value = settings.isMuted ? 0 : settings.micGain / 100;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -4;
      limiter.knee.value = 8;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.12;

      const masterGain = ctx.createGain();
      masterGain.gain.value = settings.speakerVolume / 100;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.72;

      source.connect(highPass);
      highPass.connect(bass);
      bass.connect(mid);
      mid.connect(treble);
      treble.connect(micGain);
      micGain.connect(limiter);
      limiter.connect(masterGain);
      masterGain.connect(analyser);

      // Gunakan MediaStreamAudioDestinationNode bila browser mendukung setSinkId agar output bisa diarahkan ke Speaker Bluetooth
      const audioEl = new Audio() as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>;
      };
      if (typeof audioEl.setSinkId === 'function') {
        const dest = ctx.createMediaStreamDestination();
        masterGain.connect(dest);
        audioEl.srcObject = dest.stream;
        audioEl.autoplay = true;
        if (selectedOutputId !== 'default') {
          try {
            await audioEl.setSinkId(selectedOutputId);
          } catch {
            // Gunakan output default bila sinkId sebelumnya tidak tersedia
          }
        }
        await audioEl.play().catch(() => {});
        outputAudioElRef.current = audioEl;
      } else {
        masterGain.connect(ctx.destination);
      }

      audioCtxRef.current = ctx;
      mediaStreamRef.current = stream;
      analyserRef.current = analyser;
      micGainNodeRef.current = micGain;
      masterGainNodeRef.current = masterGain;
      highPassNodeRef.current = highPass;
      bassNodeRef.current = bass;
      midNodeRef.current = mid;
      trebleNodeRef.current = treble;

      waveformBufferRef.current = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      setIsStreaming(true);

      const baseLatencyMs = Math.round(((ctx.baseLatency || 0.012) + 0.01) * 1000);
      let frameCounter = 0;

      const tick = () => {
        if (!analyserRef.current) return;
        const buf = waveformBufferRef.current;
        analyserRef.current.getFloatTimeDomainData(buf);

        frameCounter++;
        if (frameCounter % 3 === 0) {
          let sumSq = 0;
          let peak = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = Math.abs(buf[i]);
            sumSq += buf[i] * buf[i];
            if (v > peak) peak = v;
          }
          const rms = Math.sqrt(sumSq / buf.length);
          const db = rms > 1e-5 ? Math.max(-60, Math.min(0, 20 * Math.log10(rms))) : -60;
          setMetrics({
            levelDb: Math.round(db),
            peakNormalized: Math.min(1, peak),
            isClipping: peak > 0.92,
            sampleRate: ctx.sampleRate,
            latencyMs: baseLatencyMs,
          });
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
        setErrorMessage('Akses mikrofon ditolak. Izinkan mikrofon pada browser untuk mencoba streaming langsung.');
      } else {
        setErrorMessage('Gagal mengaktifkan mikrofon. Pastikan perangkat audio terhubung.');
      }
      stopStreaming();
    }
  }, [
    refreshDevices,
    selectedInputId,
    selectedOutputId,
    settings.echoCancellation,
    settings.eq.bassDb,
    settings.eq.midDb,
    settings.eq.trebleDb,
    settings.highPassEnabled,
    settings.isMuted,
    settings.micGain,
    settings.noiseSuppression,
    settings.speakerVolume,
    stopStreaming,
  ]);

  // Uji bunyi singkat ke speaker Bluetooth terpilih
  const playTestTone = useCallback(async () => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.18); // E5
      const vol = Math.max(0.05, (settings.speakerVolume / 100) * 0.25);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);

      osc.connect(gain);

      const audioEl = new Audio() as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>;
      };
      if (typeof audioEl.setSinkId === 'function' && selectedOutputId !== 'default') {
        const dest = ctx.createMediaStreamDestination();
        gain.connect(dest);
        audioEl.srcObject = dest.stream;
        await audioEl.setSinkId(selectedOutputId).catch(() => {});
        await audioEl.play().catch(() => {});
      } else {
        gain.connect(ctx.destination);
      }

      osc.start();
      osc.stop(ctx.currentTime + 0.6);
      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 750);
    } catch {
      setErrorMessage('Tidak dapat memutar nada uji speaker.');
    }
  }, [selectedOutputId, settings.speakerVolume]);

  useEffect(() => {
    return () => {
      stopStreaming();
    };
  }, [stopStreaming]);

  return {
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
  };
}

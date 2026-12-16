import React, { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, FileCode2, FileText } from 'lucide-react';
import {
  buildKotlinProjectFiles,
  type KotlinProjectConfig,
} from '../data/kotlinProjectFiles';

interface KotlinProjectExplorerProps {
  config: KotlinProjectConfig;
  onChangeConfig: React.Dispatch<React.SetStateAction<KotlinProjectConfig>>;
}

export const KotlinProjectExplorer: React.FC<KotlinProjectExplorerProps> = ({
  config,
  onChangeConfig,
}) => {
  const files = useMemo(() => buildKotlinProjectFiles(config), [config]);
  const [selectedPath, setSelectedPath] = useState<string>(files[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState(false);

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? files[0],
    [files, selectedPath]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Fallback bila clipboard diblokir
    }
  };

  const handleDownloadZip = async () => {
    setIsZipping(true);
    try {
      const zip = new JSZip();
      for (const file of files) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = config.appName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'suaralink-kotlin';
      a.href = url;
      a.download = `${slug}-android-kotlin.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setIsZipping(false);
    }
  };

  const lines = activeFile.content.split('\n');

  return (
    <section id="proyek-kotlin" className="scroll-mt-20 space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Kode Sumber Proyek Android Kotlin
          </h2>
          <p className="text-sm text-slate-600 max-w-2xl">
            Proyek lengkap berbasis Kotlin 2.0, Jetpack Compose, Foreground Service, serta pipeline{' '}
            <span className="font-mono text-xs text-slate-800">AudioRecord → AudioTrack</span> siap dibuka di Android Studio.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={isZipping}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          <span>{isZipping ? 'Menyiapkan ZIP...' : 'Unduh Proyek Android (.zip)'}</span>
        </button>
      </div>

      {/* Bar Kustomisasi Konfigurasi Proyek Kotlin */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="kotlin-app-name" className="block text-xs font-medium text-slate-600 mb-1.5">
            Nama Aplikasi Android
          </label>
          <input
            id="kotlin-app-name"
            type="text"
            value={config.appName}
            onChange={(e) =>
              onChangeConfig((prev) => ({ ...prev, appName: e.target.value }))
            }
            className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="kotlin-package" className="block text-xs font-medium text-slate-600 mb-1.5">
            Package Name
          </label>
          <input
            id="kotlin-package"
            type="text"
            value={config.packageName}
            onChange={(e) =>
              onChangeConfig((prev) => ({
                ...prev,
                packageName: e.target.value.replace(/[^a-zA-Z0-9._]/g, ''),
              }))
            }
            className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">
            Sample Rate PCM
          </span>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() =>
                onChangeConfig((prev) => ({ ...prev, sampleRate: 44100 }))
              }
              className={`min-h-[32px] rounded-md text-xs font-mono font-medium whitespace-nowrap transition-colors ${
                config.sampleRate === 44100
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              44.1 kHz
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeConfig((prev) => ({ ...prev, sampleRate: 48000 }))
              }
              className={`min-h-[32px] rounded-md text-xs font-mono font-medium whitespace-nowrap transition-colors ${
                config.sampleRate === 48000
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              48 kHz
            </button>
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600 mb-1.5">
            Profil Bluetooth Default
          </span>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() =>
                onChangeConfig((prev) => ({ ...prev, bluetoothProfile: 'A2DP' }))
              }
              className={`min-h-[32px] rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                config.bluetoothProfile === 'A2DP'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              A2DP Media
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeConfig((prev) => ({ ...prev, bluetoothProfile: 'SCO' }))
              }
              className={`min-h-[32px] rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                config.bluetoothProfile === 'SCO'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              SCO Suara
            </button>
          </div>
        </div>
      </div>

      {/* Explorer & Viewer Terintegrasi */}
      <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-[290px_1fr]">
        {/* Daftar File Proyek */}
        <aside className="border-b border-slate-200 bg-slate-50/70 p-3 lg:border-b-0 lg:border-r">
          <div className="px-2 pb-2 text-xs font-semibold text-slate-500">
            Struktur Proyek ({files.length} Berkas)
          </div>
          <nav aria-label="Daftar berkas proyek Android Kotlin" className="space-y-1">
            {files.map((file) => {
              const isSelected = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex w-full min-h-[40px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-slate-900 font-semibold text-white'
                      : 'text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  {file.language === 'markdown' ? (
                    <FileText className="h-4 w-4 shrink-0 opacity-75" />
                  ) : (
                    <FileCode2 className="h-4 w-4 shrink-0 opacity-75" />
                  )}
                  <span className="truncate font-mono">{file.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Panel Kode */}
        <div className="flex min-w-0 flex-col bg-slate-950 text-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 px-4 py-3">
            <div className="min-w-0">
              <p className="font-mono text-xs text-blue-400 truncate">
                {activeFile.path}
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                {activeFile.summary}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedPath === activeFile.path ? (
                <>
                  <Check className="h-3.5 w-3.5 text-green-400" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Salin Kode</span>
                </>
              )}
            </button>
          </div>

          <div className="max-h-[540px] overflow-auto p-4 font-mono text-xs leading-relaxed">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, idx) => (
                  <tr key={idx} className="hover:bg-slate-900/70">
                    <td className="w-10 select-none pr-4 text-right text-slate-600 tabular-nums align-top">
                      {idx + 1}
                    </td>
                    <td className="whitespace-pre text-slate-100">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};

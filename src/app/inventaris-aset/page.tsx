'use client';

import {
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  Info,
  RefreshCw,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

const DEFAULT_SPREADSHEET_EMBED_URL =
  'https://docs.google.com/spreadsheets/d/1_EaiTedBNL_YRB_ZvRU2GwxRLooLiaPHs70q-FFhk0E/preview';

function toEmbedUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return DEFAULT_SPREADSHEET_EMBED_URL;
  // Jika URL masih berupa link /edit..., ubah otomatis ke mode /preview agar rapi di iframe
  if (trimmed.includes('/spreadsheets/d/') && !trimmed.includes('/pubhtml')) {
    return trimmed.replace(/\/edit(\?.*)?$/, '/preview');
  }
  return trimmed;
}

const GOOGLE_SHEETS_EMBED_URL = toEmbedUrl(
  process.env.NEXT_PUBLIC_GOOGLE_SHEETS_EMBED_URL || DEFAULT_SPREADSHEET_EMBED_URL
);

const GOOGLE_SHEETS_OPEN_URL =
  'https://docs.google.com/spreadsheets/d/1_EaiTedBNL_YRB_ZvRU2GwxRLooLiaPHs70q-FFhk0E/edit?usp=sharing';

export default function InventarisAsetKampusPublikPage() {
  const [reloadKey, setReloadKey] = useState(0);
  const isPlaceholder = GOOGLE_SHEETS_EMBED_URL.includes('GANTI_DENGAN_ID');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      {/* Header */}
      <header className="border-b border-slate-200 pb-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <span className="text-emerald-700 font-bold text-xs uppercase tracking-wider">
                Portal Informasi Publik
              </span>
              <h1 className="text-3xl font-extrabold text-slate-900 mt-1">
                Inventaris Aset Kampus
              </h1>
              <p className="text-sm text-slate-600 mt-1 max-w-3xl">
                Data induk aset Universitas Bhamada Slawi yang ditampilkan langsung dari Google Sheets secara real-time.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-slate-500" />
              Muat Ulang Tampilan
            </button>
            <a
              href={process.env.NEXT_PUBLIC_GOOGLE_SHEETS_EMBED_URL?.trim() || GOOGLE_SHEETS_OPEN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              Buka di Google Sheets
            </a>
          </div>
        </div>

        {/* Cross-link ke Inventaris KIR */}
        <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800 flex items-start gap-2">
          <ClipboardList className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
          <span>
            <strong>Mencari Kartu Inventaris Ruangan (KIR) per kelas atau ruang?</strong>{' '}
            <Link href="/inventaris" className="underline font-semibold text-blue-700">
              Buka Inventaris Ruangan &amp; Kelas (KIR) →
            </Link>
          </span>
        </div>
      </header>

      {isPlaceholder && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
          <p className="font-bold flex items-center gap-2">
            <Info className="w-4 h-4 text-amber-600 shrink-0" />
            URL Google Sheets Belum Diatur
          </p>
          <p className="text-amber-800">
            Atur URL melalui variabel <code className="px-1 py-0.5 rounded bg-amber-100 font-mono">NEXT_PUBLIC_GOOGLE_SHEETS_EMBED_URL</code>.
          </p>
        </div>
      )}

      {/* Responsive Google Sheets Iframe */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-600">
          <span className="font-semibold flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
            Pratinjau Langsung Google Sheets — Inventaris Aset Kampus
          </span>
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            Gunakan scroll atau Ctrl+F di dalam tabel jika diperlukan
          </span>
        </div>
        <div className="w-full bg-slate-100">
          <iframe
            key={reloadKey}
            src={GOOGLE_SHEETS_EMBED_URL}
            title="Inventaris Aset Kampus - Google Sheets"
            className="w-full h-[75vh] min-h-[520px] border-0 block"
            loading="lazy"
            allowFullScreen
          />
        </div>
      </section>
    </div>
  );
}

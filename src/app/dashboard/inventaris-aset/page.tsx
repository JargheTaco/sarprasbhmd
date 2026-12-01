'use client';

import { PaginationControls } from '@/components/PaginationControls';
import {
  extractSheetFilterOptions,
  filterSheetAssets,
  formatRupiahSheet,
  getConditionBadgeClass,
  paginateItems,
  SHEET_ASSET_CATEGORIES,
  SHEET_ASSET_CONDITIONS,
  type SheetAsset,
} from '@/lib/sheetsInventory';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Edit3,
  FileSpreadsheet,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

interface CurrentUser {
  role: 'ADMIN' | 'STAFF_SARPRAS' | 'KEPALA_SARPRAS' | 'KEPALA_ADMIN_UMUM';
}

const EMPTY_FORM = {
  kode_inventaris: '',
  nama_barang: '',
  kategori: 'Elektronik',
  gedung: '',
  ruang: '',
  jumlah: 1,
  tahun: new Date().getFullYear(),
  sumber_dana: 'YPTSH',
  harga_perolehan: 0,
  kondisi: 'Baik',
  spesifikasi: '',
};

export default function DashboardInventarisAsetPage() {
  const [assets, setAssets] = useState<SheetAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);

  // Filter & pagination states
  const [search, setSearch] = useState('');
  const [selectedBuilding, setSelectedBuilding] = useState('ALL');
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [selectedCondition, setSelectedCondition] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Feedback states
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  // Modal Create/Edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<SheetAsset | null>(null);
  const [formData, setFormData] = useState({ ...EMPTY_FORM });
  const [submitting, setSubmitting] = useState(false);

  // Modal Delete
  const [deleteTarget, setDeleteTarget] = useState<SheetAsset | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/sheets-assets', { cache: 'no-store' });
      const data = await res.json();
      setConfigured(data?.configured !== false);
      if (!res.ok || data?.success === false) {
        throw new Error(data?.error || 'Gagal mengambil data dari Google Sheets');
      }
      setAssets(Array.isArray(data?.assets) ? data.assets : []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data Google Sheets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/sheets-assets', { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        setConfigured(data?.configured !== false);
        if (!res.ok || data?.success === false) {
          throw new Error(data?.error || 'Gagal mengambil data dari Google Sheets');
        }
        setAssets(Array.isArray(data?.assets) ? data.assets : []);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data Google Sheets');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.authenticated) setCurrentUser(d.user);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const canEdit = currentUser?.role === 'ADMIN' || currentUser?.role === 'STAFF_SARPRAS';

  const { buildings, years } = useMemo(() => extractSheetFilterOptions(assets), [assets]);

  const filtered = useMemo(
    () =>
      filterSheetAssets(assets, {
        search,
        building: selectedBuilding,
        year: selectedYear,
        condition: selectedCondition,
      }),
    [assets, search, selectedBuilding, selectedYear, selectedCondition]
  );

  const { pageItems, safePage, totalPages, totalItems, startIndex, endIndex } = useMemo(
    () => paginateItems(filtered, currentPage, pageSize),
    [filtered, currentPage, pageSize]
  );

  const stats = useMemo(() => {
    let totalNilai = 0;
    let totalUnit = 0;
    let kondisiBaik = 0;
    let perluPerhatian = 0;
    for (const a of filtered) {
      totalNilai += a.harga_perolehan || 0;
      totalUnit += a.jumlah || 1;
      if (a.kondisi.toLowerCase().includes('rusak')) perluPerhatian += 1;
      else kondisiBaik += 1;
    }
    return { totalNilai, totalUnit, kondisiBaik, perluPerhatian };
  }, [filtered]);

  const handleOpenCreate = () => {
    setEditingAsset(null);
    setFormData({ ...EMPTY_FORM });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (asset: SheetAsset) => {
    setEditingAsset(asset);
    setFormData({
      kode_inventaris: asset.kode_inventaris,
      nama_barang: asset.nama_barang,
      kategori: asset.kategori || 'Umum',
      gedung: asset.gedung,
      ruang: asset.ruang === '-' ? '' : asset.ruang,
      jumlah: asset.jumlah || 1,
      tahun: asset.tahun || new Date().getFullYear(),
      sumber_dana: asset.sumber_dana || 'YPTSH',
      harga_perolehan: asset.harga_perolehan || 0,
      kondisi: asset.kondisi || 'Baik',
      spesifikasi: asset.spesifikasi || '',
    });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const action = editingAsset ? 'update' : 'create';
      const payload = {
        action,
        id: editingAsset ? editingAsset.id : undefined,
        data: {
          kode_inventaris: formData.kode_inventaris.trim(),
          nama_barang: formData.nama_barang.trim(),
          kategori: formData.kategori,
          gedung: formData.gedung.trim() || 'Umum',
          ruang: formData.ruang.trim() || '-',
          jumlah: Number(formData.jumlah) || 1,
          tahun: Number(formData.tahun) || null,
          sumber_dana: formData.sumber_dana.trim() || 'YPTSH',
          harga_perolehan: Number(formData.harga_perolehan) || 0,
          kondisi: formData.kondisi,
          spesifikasi: formData.spesifikasi.trim(),
        },
      };

      const res = await fetch('/api/sheets-assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Gagal menyimpan data ke Google Sheets.');
      }

      if (action === 'create' && data.item) {
        setAssets((prev) => [data.item as SheetAsset, ...prev]);
      } else if (action === 'update' && data.item) {
        setAssets((prev) =>
          prev.map((a) => (a.id === editingAsset?.id ? (data.item as SheetAsset) : a))
        );
      } else {
        await loadAssets();
      }

      setSuccessMsg(
        data.message ||
          (editingAsset
            ? `Data "${formData.nama_barang}" berhasil diperbarui.`
            : `Data "${formData.nama_barang}" berhasil ditambahkan.`)
      );
      setModalOpen(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch('/api/sheets-assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          id: deleteTarget.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Gagal menghapus data dari Google Sheets.');
      }

      setAssets((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      setSuccessMsg(`Aset "${deleteTarget.nama_barang}" (ID: ${deleteTarget.id}) berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data.');
    } finally {
      setDeleting(false);
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setSelectedBuilding('ALL');
    setSelectedYear('ALL');
    setSelectedCondition('ALL');
    setCurrentPage(1);
  };

  const hasActiveFilter =
    Boolean(search.trim()) ||
    selectedBuilding !== 'ALL' ||
    selectedYear !== 'ALL' ||
    selectedCondition !== 'ALL';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-emerald-700 font-bold text-xs uppercase tracking-wider">
              Database Google Sheets (JSON API)
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
              <Database className="w-3 h-3" />
              CRUD Berbasis ID Unik
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">
            Aset Kampus (Spreadsheet)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pengelolaan ribuan data aset kampus terhubung Google Sheets — terpisah dari{' '}
            <Link href="/dashboard/inventaris" className="text-blue-600 font-semibold hover:underline">
              Inventaris Ruangan &amp; Kelas (KIR)
            </Link>
            .
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowSetupGuide((prev) => !prev)}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Info className="w-4 h-4 text-blue-600" />
            <span>Panduan Apps Script</span>
          </button>

          <button
            type="button"
            onClick={loadAssets}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : 'text-slate-500'}`} />
            <span>Sinkron Ulang</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={handleOpenCreate}
              disabled={!configured}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Aset</span>
            </button>
          )}
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-blue-50 border border-blue-100 rounded-2xl px-4 py-3">
          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">Baris Data</p>
          <p className="text-lg font-black text-blue-900 mt-0.5">
            {filtered.length.toLocaleString('id-ID')} ({stats.totalUnit.toLocaleString('id-ID')} unit)
          </p>
        </div>
        <div className="bg-emerald-50 border border-emerald-100 rounded-2xl px-4 py-3">
          <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">Nilai Perolehan</p>
          <p className="text-lg font-black text-emerald-900 mt-0.5 truncate">
            {formatRupiahSheet(stats.totalNilai)}
          </p>
        </div>
        <div className="bg-green-50 border border-green-100 rounded-2xl px-4 py-3">
          <p className="text-[10px] font-bold text-green-600 uppercase tracking-wider">Kondisi Baik</p>
          <p className="text-lg font-black text-green-900 mt-0.5">
            {stats.kondisiBaik.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="bg-rose-50 border border-rose-100 rounded-2xl px-4 py-3">
          <p className="text-[10px] font-bold text-rose-600 uppercase tracking-wider">Rusak / Perlu Perhatian</p>
          <p className="text-lg font-black text-rose-900 mt-0.5">
            {stats.perluPerhatian.toLocaleString('id-ID')}
          </p>
        </div>
      </div>

      {/* Config Alert or Setup Guide */}
      {(!configured || showSetupGuide) && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-amber-700" />
              Konfigurasi Google Sheets &amp; Apps Script (JSON API)
            </p>
            {configured && (
              <button
                type="button"
                onClick={() => setShowSetupGuide(false)}
                className="text-amber-700 hover:underline font-semibold"
              >
                Tutup
              </button>
            )}
          </div>
          <ol className="list-decimal list-inside space-y-1 text-amber-800">
            <li>
              Buka Google Sheets → <strong>Extensions → Apps Script</strong>, lalu tempel kode dari file{' '}
              <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono">
                google-apps-script/inventaris-aset.gs
              </code>
              .
            </li>
            <li>
              Jalankan fungsi <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono">setupDanIsiIdKosong</code>{' '}
              sekali jika Anda sudah mengimpor ribuan data agar setiap baris memiliki kolom <code className="font-mono">id</code> unik.
            </li>
            <li>
              Deploy sebagai <strong>Web App</strong> (<em>Execute as: Me</em>, <em>Who has access: Anyone</em>).
            </li>
            <li>
              Tambahkan <code className="font-mono">GOOGLE_APPS_SCRIPT_URL</code> dan{' '}
              <code className="font-mono">GOOGLE_APPS_SCRIPT_SECRET_KEY</code> ke <code className="font-mono">.env.local</code> / Vercel Environment Variables.
            </li>
          </ol>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-emerald-600 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Client-side Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Cari kode, nama barang, ruang, spesifikasi, tahun..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:bg-white"
          />
        </div>

        <select
          value={selectedBuilding}
          onChange={(e) => {
            setSelectedBuilding(e.target.value);
            setCurrentPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          <option value="ALL">Semua Gedung</option>
          {buildings.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <select
          value={selectedYear}
          onChange={(e) => {
            setSelectedYear(e.target.value);
            setCurrentPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          <option value="ALL">Semua Tahun</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              Tahun {y}
            </option>
          ))}
        </select>

        <select
          value={selectedCondition}
          onChange={(e) => {
            setSelectedCondition(e.target.value);
            setCurrentPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          <option value="ALL">Semua Kondisi</option>
          {SHEET_ASSET_CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filter
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-16 text-center space-y-3 text-slate-500">
            <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-semibold">Memuat ribuan data dari Google Sheets...</p>
          </div>
        ) : pageItems.length === 0 ? (
          <div className="py-16 text-center space-y-2 px-4">
            <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-600">Tidak ada data aset ditemukan.</p>
            <p className="text-xs text-slate-400">
              Ubah filter atau klik &quot;Tambah Aset&quot; untuk menambahkan data baru ke Google Sheets.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200 bg-slate-50">
                    <th className="px-3 py-3 text-center w-12">No</th>
                    <th className="px-3 py-3 text-left">Kode / ID Unik</th>
                    <th className="px-3 py-3 text-left">Nama Barang</th>
                    <th className="px-3 py-3 text-left">Kategori</th>
                    <th className="px-3 py-3 text-left">Gedung &amp; Ruang</th>
                    <th className="px-3 py-3 text-center">Jml</th>
                    <th className="px-3 py-3 text-center">Tahun</th>
                    <th className="px-3 py-3 text-right">Harga Perolehan</th>
                    <th className="px-3 py-3 text-center">Kondisi</th>
                    {canEdit && <th className="px-3 py-3 text-center w-24">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageItems.map((asset, idx) => (
                    <tr
                      key={asset.id}
                      className={`hover:bg-emerald-50/40 transition-colors ${
                        idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center font-bold text-slate-500">
                        {startIndex + idx + 1}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <p className="font-mono text-[11px] font-semibold text-slate-700">
                          {asset.kode_inventaris || '-'}
                        </p>
                        <p className="font-mono text-[9px] text-slate-400 truncate max-w-[140px]" title={asset.id}>
                          ID: {asset.id}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900">{asset.nama_barang}</p>
                        {asset.spesifikasi && (
                          <p className="text-[10px] text-slate-500 line-clamp-1 max-w-xs">
                            {asset.spesifikasi}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                          {asset.kategori}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-800">{asset.gedung}</p>
                        <p className="text-[10px] text-slate-500">{asset.ruang}</p>
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold text-slate-800">
                        {asset.jumlah}
                      </td>
                      <td className="px-3 py-2.5 text-center text-slate-700">
                        {asset.tahun || '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-slate-700 whitespace-nowrap">
                        {formatRupiahSheet(asset.harga_perolehan)}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${getConditionBadgeClass(
                            asset.kondisi
                          )}`}
                        >
                          {asset.kondisi}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="px-3 py-2.5 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(asset)}
                              title="Edit aset berdasarkan ID unik"
                              className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-100 transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(asset)}
                              title="Hapus aset berdasarkan ID unik"
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <PaginationControls
              currentPage={safePage}
              totalPages={totalPages}
              totalItems={totalItems}
              startIndex={startIndex}
              endIndex={endIndex}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
            />
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => !submitting && setModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {editingAsset ? 'Edit Aset Kampus (Google Sheets)' : 'Tambah Aset Kampus Baru'}
                </h2>
                {editingAsset && (
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Target ID Unik: {editingAsset.id}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Kode / No. Inventaris</label>
                  <input
                    type="text"
                    placeholder="cth: 24.02.01.0001.B1.1.01.24"
                    value={formData.kode_inventaris}
                    onChange={(e) => setFormData({ ...formData, kode_inventaris: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">
                    Nama Barang <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="cth: LCD Proyektor Epson EB-X500"
                    value={formData.nama_barang}
                    onChange={(e) => setFormData({ ...formData, nama_barang: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Kategori</label>
                  <select
                    value={formData.kategori}
                    onChange={(e) => setFormData({ ...formData, kategori: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {SHEET_ASSET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Kondisi</label>
                  <select
                    value={formData.kondisi}
                    onChange={(e) => setFormData({ ...formData, kondisi: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {SHEET_ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">
                    Gedung <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    list="sheets-building-list"
                    placeholder="cth: Gedung B1"
                    value={formData.gedung}
                    onChange={(e) => setFormData({ ...formData, gedung: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <datalist id="sheets-building-list">
                    {buildings.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Ruang / Lokasi</label>
                  <input
                    type="text"
                    placeholder="cth: B1.2 / Ruang Rapat"
                    value={formData.ruang}
                    onChange={(e) => setFormData({ ...formData, ruang: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Jumlah (Unit)</label>
                  <input
                    type="number"
                    min={1}
                    value={formData.jumlah}
                    onChange={(e) => setFormData({ ...formData, jumlah: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Tahun Perolehan</label>
                  <input
                    type="number"
                    min={1990}
                    max={2100}
                    value={formData.tahun}
                    onChange={(e) => setFormData({ ...formData, tahun: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Sumber Dana</label>
                  <input
                    type="text"
                    placeholder="cth: YPTSH"
                    value={formData.sumber_dana}
                    onChange={(e) => setFormData({ ...formData, sumber_dana: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Harga Perolehan (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.harga_perolehan}
                    onChange={(e) =>
                      setFormData({ ...formData, harga_perolehan: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Spesifikasi / Keterangan</label>
                <textarea
                  rows={2}
                  placeholder="Merk, tipe, bahan, nomor seri, atau keterangan lain..."
                  value={formData.spesifikasi}
                  onChange={(e) => setFormData({ ...formData, spesifikasi: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? 'Menyimpan ke Sheets...'
                    : editingAsset
                    ? 'Simpan Perubahan'
                    : 'Tambah ke Google Sheets'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Hapus Aset dari Google Sheets?</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Baris aset berikut akan dihapus secara permanen dari Google Sheets berdasarkan ID uniknya:
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
              <p className="font-bold text-slate-900">{deleteTarget.nama_barang}</p>
              <p className="text-slate-600">
                Kode: <span className="font-mono">{deleteTarget.kode_inventaris || '-'}</span> •{' '}
                {deleteTarget.gedung} ({deleteTarget.ruang})
              </p>
              <p className="font-mono text-[10px] text-slate-400">ID: {deleteTarget.id}</p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


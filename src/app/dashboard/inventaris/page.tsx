'use client';

import { StatusBadge } from '@/components/StatusBadge';
import {
  AlertCircle,
  Building2,
  Car,
  ChevronDown,
  ChevronRight,
  Edit3,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import React, { useEffect, useMemo, useRef, useState } from 'react';

interface Asset {
  id: string;
  code: string;
  name: string;
  category: string;
  asset_type: string;
  building: string;
  room: string;
  location: string;
  condition: string;
  status: string;
  specs: string;
  capacity: number;
  purchase_year: number;
  purchase_date: string | null;
  purchase_price: number;
  depreciation_rate: number;
  depreciation_previous: number;
  depreciation_current: number;
  book_value: number;
  funding_source: string;
  created_at: string;
}

interface CurrentUser {
  role: 'ADMIN' | 'STAFF_SARPRAS' | 'KEPALA_SARPRAS';
}

interface KirSelection {
  building: string;
  room: string;
  assets: Asset[];
}

interface AssetLocation {
  building: string;
  room: string;
}

interface LocationOption {
  value: string;
  label: string;
  building?: string;
}

interface LocationComboboxProps {
  id: string;
  label: string;
  value: string;
  options: LocationOption[];
  placeholder: string;
  loading: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  onSelect?: (option: LocationOption) => void;
}

function LocationCombobox({
  id,
  label,
  value,
  options,
  placeholder,
  loading,
  disabled = false,
  onChange,
  onSelect,
}: LocationComboboxProps) {
  const [open, setOpen] = useState(false);
  const filteredOptions = options.filter(option =>
    `${option.label} ${option.value}`
      .toLocaleLowerCase('id-ID')
      .includes(value.trim().toLocaleLowerCase('id-ID'))
  );

  return (
    <div className="relative space-y-1">
      <label htmlFor={id} className="font-bold text-slate-700">{label}</label>
      <div className="relative">
        <input
          id={id}
          type="text"
          required
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && filteredOptions.length > 0}
          aria-controls={`${id}-options`}
          placeholder={placeholder}
          value={value}
          disabled={disabled}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onChange={event => {
            onChange(event.target.value);
            setOpen(true);
          }}
          onKeyDown={event => {
            if (event.key === 'Escape') setOpen(false);
            if (event.key === 'ArrowDown' && filteredOptions.length > 0) setOpen(true);
          }}
          className="w-full px-3 py-2 pr-9 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
        />
        <button
          type="button"
          aria-label={`Tampilkan pilihan ${label.toLowerCase()}`}
          aria-expanded={open && filteredOptions.length > 0}
          disabled={disabled || options.length === 0}
          onMouseDown={event => event.preventDefault()}
          onClick={() => setOpen(current => !current)}
          className="absolute inset-y-0 right-0 flex items-center px-2 text-slate-500 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>
      {open && filteredOptions.length > 0 && (
        <div
          id={`${id}-options`}
          role="listbox"
          className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
        >
          {filteredOptions.map(option => (
            <button
              key={`${option.value}:${option.label}`}
              type="button"
              role="option"
              aria-selected={option.value === value}
              onMouseDown={event => event.preventDefault()}
              onClick={() => {
                if (onSelect) onSelect(option);
                else onChange(option.value);
                setOpen(false);
              }}
              className="block w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700"
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      {open && loading && (
        <p className="absolute z-20 mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 shadow-lg">
          Memuat pilihan...
        </p>
      )}
    </div>
  );
}

const CATEGORIES = [
  { value: 'ALL', label: 'Semua Kategori' },
  { value: 'ELECTRONIC', label: 'Elektronik Pembelajaran' },
  { value: 'FURNITURE', label: 'Mebel & Perabot' },
  { value: 'VEHICLE', label: 'Kendaraan' },
  { value: 'ROOM', label: 'Ruang & Aula' },
  { value: 'BUILDING', label: 'Gedung' },
  { value: 'MACHINERY', label: 'Mesin Bengkel / Lab' },
  { value: 'ELECTRICAL', label: 'Kelistrikan & Genset' },
  { value: 'GENERAL', label: 'Inventaris Umum' },
];

const CATEGORY_LABEL: Record<string, string> = {
  ELECTRONIC: 'Elektronik',
  FURNITURE: 'Mebel',
  VEHICLE: 'Kendaraan',
  ROOM: 'Ruang',
  BUILDING: 'Gedung',
  MACHINERY: 'Mesin',
  ELECTRICAL: 'Kelistrikan',
  GENERAL: 'Umum',
};

const EMPTY_FORM = {
  code: '',
  name: '',
  category: 'ELECTRONIC',
  asset_type: 'INVENTARIS',
  building: '',
  room: '',
  location: '',
  condition: 'BAIK',
  status: 'TERSEDIA',
  specs: '',
  capacity: 1,
  purchase_year: new Date().getFullYear(),
  purchase_date: '',
  purchase_price: 0,
  depreciation_rate: 10,
  depreciation_previous: 0,
  depreciation_current: 0,
  book_value: 0,
  funding_source: 'YPTSH',
};

function formatRupiah(n: number) {
  if (!n) return '-';
  return 'Rp ' + n.toLocaleString('id-ID');
}

export default function InventarisPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedBuilding, setSelectedBuilding] = useState('ALL');
  const [selectedAssetType, setSelectedAssetType] = useState('ALL');
  const [selectedYear, setSelectedYear] = useState('ALL');
  const [allYears, setAllYears] = useState<number[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [expandedBuildings, setExpandedBuildings] = useState<Set<string>>(new Set());
  const [collapsedBuildings, setCollapsedBuildings] = useState<Set<string>>(new Set());
  const [kirSelection, setKirSelection] = useState<KirSelection | null>(null);
  const [kirLoadingRoom, setKirLoadingRoom] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [formData, setFormData] = useState({ ...EMPTY_FORM });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [assetLocations, setAssetLocations] = useState<AssetLocation[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(false);
  const [locationsError, setLocationsError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: 'asset'; asset: Asset }
    | { type: 'building'; building: string; assetCount: number }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const fetchAssets = async (searchQuery?: string) => {
    const currentRequestId = ++requestIdRef.current;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const q = (typeof searchQuery === 'string' ? searchQuery : search).trim();

    setLoading(true);
    try {
      let url = '/api/assets?';
      if (selectedCategory !== 'ALL') url += `category=${selectedCategory}&`;
      if (selectedAssetType !== 'ALL') url += `asset_type=${selectedAssetType}&`;
      if (selectedStatus !== 'ALL') url += `status=${selectedStatus}&`;
      if (selectedBuilding !== 'ALL') url += `building=${encodeURIComponent(selectedBuilding)}&`;
      if (selectedYear !== 'ALL') url += `year=${encodeURIComponent(selectedYear)}&`;
      if (q) url += `q=${encodeURIComponent(q)}&`;

      const res = await fetch(url, { signal: controller.signal });
      const data = await res.json();
      if (currentRequestId === requestIdRef.current && data?.assets) {
        setAssets(data.assets);
        if (selectedYear === 'ALL' && !q) {
          const yearSet = new Set<number>();
          for (const a of data.assets as Asset[]) {
            if (a.purchase_year && a.purchase_year > 1900) {
              yearSet.add(a.purchase_year);
            }
          }
          if (yearSet.size > 0) {
            setAllYears(Array.from(yearSet).sort((a, b) => b - a));
          }
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      console.error(err);
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  // Debounce search fetch ke server (300ms) untuk menghindari race condition
  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchAssets(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch langsung ketika filter dropdown berubah
  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchAssets(search);
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedCategory, selectedAssetType, selectedStatus, selectedBuilding, selectedYear]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.authenticated) setCurrentUser(data.user);
      })
      .catch(() => {});
  }, []);

  const canEdit = currentUser?.role === 'ADMIN' || currentUser?.role === 'STAFF_SARPRAS';

  const yearOptions = useMemo(() => {
    if (allYears.length > 0) return allYears;
    const years = [];
    const currentYear = new Date().getFullYear();
    for (let y = currentYear; y >= 2010; y--) {
      years.push(y);
    }
    return years;
  }, [allYears]);

  const filteredAssets = useMemo(() => {
    const trimmedSearch = search.trim();
    const searchLower = trimmedSearch.toLowerCase();
    const isYearSearch = /^\d{4}$/.test(trimmedSearch);
    const searchYear = isYearSearch ? parseInt(trimmedSearch, 10) : null;

    return assets.filter(asset => {
      if (selectedYear !== 'ALL' && String(asset.purchase_year) !== String(selectedYear)) {
        return false;
      }
      if (isYearSearch && searchYear) {
        if (asset.purchase_year !== searchYear) return false;
      } else if (searchLower) {
        const matches =
          asset.name?.toLowerCase().includes(searchLower) ||
          asset.code?.toLowerCase().includes(searchLower) ||
          asset.room?.toLowerCase().includes(searchLower) ||
          asset.building?.toLowerCase().includes(searchLower) ||
          asset.location?.toLowerCase().includes(searchLower) ||
          asset.specs?.toLowerCase().includes(searchLower);
        if (!matches) return false;
      }
      return true;
    });
  }, [assets, selectedYear, search]);

  const vehicleAssets = useMemo(
    () => filteredAssets.filter(asset => asset.category === 'VEHICLE'),
    [filteredAssets]
  );

  // Keep vehicles out of room-based KIR groups.
  const grouped = useMemo(() => {
    const map: Record<string, Record<string, Asset[]>> = {};

    for (const asset of filteredAssets) {
      if (asset.category === 'VEHICLE') continue;
      const bld = asset.building || 'Belum Ditentukan';
      const rm = asset.room || asset.location || 'Belum Ditentukan';
      if (!map[bld]) map[bld] = {};
      if (!map[bld][rm]) map[bld][rm] = [];
      map[bld][rm].push(asset);
    }
    return map;
  }, [filteredAssets]);

  const displayedAssets = useMemo(() => {
    const list: Asset[] = [...vehicleAssets];
    for (const bld of Object.keys(grouped)) {
      for (const rm of Object.keys(grouped[bld])) {
        list.push(...grouped[bld][rm]);
      }
    }
    return list;
  }, [grouped, vehicleAssets]);

  const buildings = Object.keys(grouped).sort();
  const buildingOptions = useMemo(
    () => [...new Set(assetLocations.map(({ building }) => building))]
      .sort()
      .map(building => ({ value: building, label: building })),
    [assetLocations]
  );
  const roomOptions = useMemo(
    () => assetLocations.map(({ building, room }) => ({
      value: room,
      label: `${room} — ${building}`,
      building,
    })),
    [assetLocations]
  );

  useEffect(() => {
    if (!modalOpen) return;
    let cancelled = false;

    const loadAssetLocations = async () => {
      setLocationsLoading(true);
      setLocationsError(null);
      try {
        const res = await fetch('/api/assets?locations=true');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal memuat daftar gedung dan ruang');
        if (!Array.isArray(data.locations)) {
          throw new Error('Format daftar gedung dan ruang tidak valid');
        }
        if (!cancelled) setAssetLocations(data.locations);
      } catch (error: unknown) {
        if (!cancelled) {
          setLocationsError(
            error instanceof Error ? error.message : 'Gagal memuat daftar gedung dan ruang'
          );
        }
      } finally {
        if (!cancelled) setLocationsLoading(false);
      }
    };

    loadAssetLocations();
    return () => {
      cancelled = true;
    };
  }, [modalOpen]);

  const toggleBuilding = (b: string) => {
    if (search.trim()) {
      setCollapsedBuildings(prev => {
        const next = new Set(prev);
        if (next.has(b)) next.delete(b); else next.add(b);
        return next;
      });
    } else {
      setExpandedBuildings(prev => {
        const next = new Set(prev);
        if (next.has(b)) next.delete(b); else next.add(b);
        return next;
      });
    }
  };

  const handleOpenCreate = () => {
    setEditingAsset(null);
    setFormData({ ...EMPTY_FORM });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (asset: Asset) => {
    setEditingAsset(asset);
    setFormData({
      code: asset.code,
      name: asset.name,
      category: asset.category,
      asset_type: asset.asset_type || 'INVENTARIS',
      building: asset.building || '',
      room: asset.room || '',
      location: asset.location || '',
      condition: asset.condition,
      status: asset.status,
      specs: asset.specs || '',
      capacity: asset.capacity || 1,
      purchase_year: asset.purchase_year || new Date().getFullYear(),
      purchase_date: asset.purchase_date || '',
      purchase_price: asset.purchase_price || 0,
      depreciation_rate: asset.depreciation_rate || 10,
      depreciation_previous: asset.depreciation_previous || 0,
      depreciation_current: asset.depreciation_current || 0,
      book_value: asset.book_value || 0,
      funding_source: asset.funding_source || 'YPTSH',
    });
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleOpenKir = async (building: string, room: string) => {
    setKirLoadingRoom(`${building}:${room}`);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        asset_type: 'INVENTARIS',
        building,
        room,
      });
      const res = await fetch(`/api/assets?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat data KIR');
      setKirSelection({ building, room, assets: data.assets || [] });
    } catch (error: unknown) {
      setErrorMsg(error instanceof Error ? error.message : 'Gagal memuat data KIR');
    } finally {
      setKirLoadingRoom(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const url = editingAsset ? `/api/assets/${editingAsset.id}` : '/api/assets';
      const method = editingAsset ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan aset');
      setModalOpen(false);
      await fetchAssets();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan sistem');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (asset: Asset) => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/assets/${asset.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus aset');
      setDeleteTarget(null);
      await fetchAssets();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Gagal menghapus aset');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteBuilding = async (building: string) => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/assets?building=${encodeURIComponent(building)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus gedung');
      setDeleteTarget(null);
      setExpandedBuildings(prev => {
        const next = new Set(prev);
        next.delete(building);
        return next;
      });
      await fetchAssets();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Gagal menghapus gedung');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'asset') {
      handleDelete(deleteTarget.asset);
    } else {
      handleDeleteBuilding(deleteTarget.building);
    }
  };

  const totalAssets = displayedAssets.length;
  const totalNilai = displayedAssets.reduce((sum, a) => sum + (a.purchase_price || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-blue-600 font-bold text-xs uppercase tracking-wider">
            Jobdesc 1 — Inventaris Ruangan &amp; Kelas (KIR)
          </span>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-0.5">
            Inventaris Ruangan &amp; Kelas (KIR)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pengelolaan inventaris ruangan/kelas dan sarpras yang dapat dipinjam. Kendaraan dinas dikelola di daftar terpisah. Untuk ribuan arsip aset induk, buka{' '}
            <Link href="/dashboard/inventaris-aset" className="text-emerald-700 font-semibold hover:underline">
              Aset Kampus (Spreadsheet)
            </Link>.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {canEdit && (
            <button
              onClick={handleOpenCreate}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Aset</span>
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>Cetak / Ekspor</span>
          </button>
        </div>
      </div>

      {/* Stat bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Aset', value: totalAssets.toLocaleString('id-ID'), color: 'blue' },
          { label: 'Nilai Perolehan', value: formatRupiah(totalNilai), color: 'emerald' },
          { label: 'Kondisi Baik', value: displayedAssets.filter(a => a.condition === 'BAIK').length.toLocaleString('id-ID'), color: 'green' },
          { label: 'Perlu Perhatian', value: displayedAssets.filter(a => a.condition !== 'BAIK').length.toLocaleString('id-ID'), color: 'rose' },
        ].map(s => (
          <div key={s.label} className={`bg-${s.color}-50 border border-${s.color}-100 rounded-2xl px-4 py-3`}>
            <p className={`text-[10px] font-bold text-${s.color}-600 uppercase tracking-wider`}>{s.label}</p>
            <p className={`text-lg font-black text-${s.color}-800 mt-0.5 truncate`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Feedback messages */}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter bar */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Cari kode, nama, tahun (cth: 2019), gedung, ruang..."
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              setCollapsedBuildings(new Set());
            }}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white"
          />
        </div>
        <select
          value={selectedCategory}
          onChange={e => setSelectedCategory(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select
          value={selectedAssetType}
          onChange={e => setSelectedAssetType(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          <option value="ALL">Semua Penyimpanan</option>
          <option value="INVENTARIS">Inventaris Aset</option>
          <option value="SARANA_PRASARANA">Sarana Prasarana (Dapat Dipinjam)</option>
        </select>
        <select
          value={selectedStatus}
          onChange={e => setSelectedStatus(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          <option value="ALL">Semua Status</option>
          <option value="TERSEDIA">Tersedia</option>
          <option value="DIPINJAM">Dipinjam</option>
          <option value="DALAM_PERAWATAN">Dalam Perawatan</option>
        </select>
        <select
          value={selectedBuilding}
          onChange={e => setSelectedBuilding(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          <option value="ALL">Semua Gedung</option>
          {Array.from(new Set(assets.map(a => a.building).filter(Boolean))).sort().map(b => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
        <select
          value={selectedYear}
          onChange={e => setSelectedYear(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          <option value="ALL">Semua Tahun</option>
          {yearOptions.map(y => (
            <option key={y} value={String(y)}>Tahun {y}</option>
          ))}
        </select>
        {(selectedCategory !== 'ALL' || selectedAssetType !== 'ALL' || selectedStatus !== 'ALL' || selectedBuilding !== 'ALL' || selectedYear !== 'ALL' || search.trim()) && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('ALL');
              setSelectedAssetType('ALL');
              setSelectedStatus('ALL');
              setSelectedBuilding('ALL');
              setSelectedYear('ALL');
              setCollapsedBuildings(new Set());
            }}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
            title="Reset Semua Filter"
          >
            Reset Filter
          </button>
        )}
      </div>

      {kirSelection && (
        <section className="print-kir rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Pratinjau Kartu Inventaris Ruangan</h2>
              <p className="text-xs text-slate-500">Data KIR lengkap untuk ruang yang dipilih.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
              >
                <Printer className="h-4 w-4" />
                Cetak KIR
              </button>
              <button
                type="button"
                onClick={() => setKirSelection(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>
          </div>

          <div className="kir-document font-serif text-black">
            <header className="relative flex min-h-[78px] items-center justify-center border-b-[3px] border-double border-black px-20 pb-2 text-center">
              <Image
                src="/logo-universitas.png"
                alt="Logo Universitas Bhamada Slawi"
                width={64}
                height={64}
                className="absolute left-2 top-1 h-14 w-14 object-contain"
              />
              <div>
                <h3 className="text-xl font-bold uppercase tracking-wide">Universitas Bhamada Slawi</h3>
                <p className="text-[11px]">Jl. Cut Nyak Dien, No. 16 Kalisapu Slawi. Telp. (0283) 3317706</p>
                <p className="text-[11px]">Slawi - Kab. Tegal</p>
              </div>
            </header>

            <div className="grid grid-cols-[100px_1fr] gap-x-2 py-3 text-sm">
              <span>Gedung</span><span>: {kirSelection.building.replace(/^Gedung\s*/i, '')}</span>
              <span>Ruang</span><span>: {kirSelection.room}</span>
              <span>Luas Ruang</span><span>: 80 m2</span>
            </div>

            {kirSelection.assets.length === 0 ? (
              <p className="border border-slate-400 py-5 text-center text-sm">
                Belum ada aset Inventaris Aset pada ruangan ini.
              </p>
            ) : (
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr>
                    {['No', 'Kode Inventaris', 'Nama Barang', 'Jumlah', 'Spesifikasi', 'Tahun Perolehan', 'Keterangan'].map((heading) => (
                      <th key={heading} className="border border-black px-2 py-1 text-center font-bold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {kirSelection.assets.map((asset, index) => (
                    <tr key={asset.id}>
                      <td className="border border-black px-2 py-1 text-center">{index + 1}</td>
                      <td className="border border-black px-2 py-1 text-center font-mono">{asset.code}</td>
                      <td className="border border-black px-2 py-1">{asset.name}</td>
                      <td className="border border-black px-2 py-1 text-center">{asset.capacity || 1}</td>
                      <td className="border border-black px-2 py-1">{asset.specs || '-'}</td>
                      <td className="border border-black px-2 py-1 text-center">{asset.purchase_year || '-'}</td>
                      <td className="border border-black px-2 py-1 text-center">{asset.condition === 'BAIK' ? 'Baik' : asset.condition}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <div className="mt-4 grid grid-cols-2 gap-8 text-center text-[11px]">
              <div>
                <p>Ka. BAU</p>
                <div className="h-16" />
                <p className="font-bold underline">Sidiq Pranoto, SE</p>
                <p>NIPY : 1973.10.03.00.016</p>
              </div>
              <div>
                <p>Kasubag Sarpras</p>
                <div className="h-16" />
                <p className="font-bold underline">Umi Salamah</p>
                <p>NIPY : 1969.12.07.96.004</p>
              </div>
            </div>
            <p className="mt-8 text-center text-[10px] italic">
              Daftar Inventaris Sarana Prasarana Universitas Bhamada
            </p>
          </div>
        </section>
      )}

      {/* Table grouped by gedung & ruang */}
      {loading ? (
        <div className="text-center py-12 text-slate-400 text-sm">Memuat data inventaris...</div>
      ) : buildings.length === 0 && vehicleAssets.length === 0 ? (
        <div className="text-center py-16 bg-white border border-slate-200 rounded-2xl">
          <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm font-medium">Tidak ada data inventaris ditemukan.</p>
          <p className="text-slate-400 text-xs mt-1">Coba ubah filter atau tambah aset baru.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {vehicleAssets.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="flex items-center gap-3 border-b border-slate-200 bg-gradient-to-r from-emerald-50 to-slate-50 px-5 py-4">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600">
                  <Car className="h-4 w-4 text-white" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Kendaraan Dinas</h2>
                  <p className="text-[10px] text-slate-500">{vehicleAssets.length} unit · dikelola terpisah dari KIR ruangan</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="w-12 px-3 py-2 text-center">No</th>
                      <th className="px-4 py-2 text-left">Kode Aset</th>
                      <th className="px-4 py-2 text-left">Kendaraan</th>
                      <th className="px-4 py-2 text-center">Lokasi</th>
                      <th className="px-4 py-2 text-center">Tahun</th>
                      <th className="px-4 py-2 text-right">Harga Perolehan</th>
                      <th className="px-4 py-2 text-center">Kondisi</th>
                      <th className="px-4 py-2 text-center">Status</th>
                      {canEdit && <th className="px-4 py-2 text-center">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {vehicleAssets.map((asset, index) => (
                      <tr key={asset.id} className="hover:bg-emerald-50/40">
                        <td className="px-3 py-2.5 text-center font-bold text-slate-500">{index + 1}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap font-mono text-[10px] text-slate-600">{asset.code}</td>
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-slate-900">{asset.name}</p>
                          {asset.specs && <p className="mt-0.5 max-w-sm text-[10px] text-slate-500">{asset.specs}</p>}
                        </td>
                        <td className="px-4 py-2.5 text-center text-slate-600">{asset.building || asset.location || '-'}</td>
                        <td className="px-4 py-2.5 text-center text-slate-600">{asset.purchase_year || '-'}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-right text-slate-700">{formatRupiah(asset.purchase_price)}</td>
                        <td className="px-4 py-2.5 text-center">
                          <StatusBadge type="condition" value={asset.condition} />
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <StatusBadge type="asset" value={asset.status} />
                        </td>
                        {canEdit && (
                          <td className="px-4 py-2.5 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handleOpenEdit(asset)}
                                title="Edit kendaraan"
                                className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-100"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => setDeleteTarget({ type: 'asset', asset })}
                                title="Hapus kendaraan"
                                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {buildings.map(building => {
            const isSearching = Boolean(search.trim());
            const isOpen = isSearching ? !collapsedBuildings.has(building) : expandedBuildings.has(building);
            const rooms = Object.keys(grouped[building]).sort();
            const buildingTotal = rooms.reduce((s, r) => s + grouped[building][r].length, 0);
            return (
              <div key={building} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                {/* Building header */}
                <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-50 to-slate-50">
                  <button
                    onClick={() => toggleBuilding(building)}
                    className="flex items-center gap-3 text-left hover:opacity-80 transition-opacity"
                  >
                    <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                      <Building2 className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">{building}</p>
                      <p className="text-[10px] text-slate-500">{rooms.length} ruang • {buildingTotal} item</p>
                    </div>
                    {isOpen
                      ? <ChevronDown className="w-5 h-5 text-slate-400" />
                      : <ChevronRight className="w-5 h-5 text-slate-400" />
                    }
                  </button>
                  {currentUser?.role === 'ADMIN' && (
                    <button
                      onClick={() => setDeleteTarget({ type: 'building', building, assetCount: buildingTotal })}
                      title="Hapus gedung beserta seluruh aset"
                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-100 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {isOpen && (
                  <div className="divide-y divide-slate-100">
                    {rooms.map(room => {
                      const roomAssets = grouped[building][room];
                      return (
                        <div key={room}>
                          {/* Room sub-header */}
                          <div className="px-5 py-2 bg-slate-50 flex items-center justify-between gap-3">
                            <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">{room}</p>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] bg-slate-200 text-slate-600 rounded-full px-2 py-0.5 font-semibold">
                                {roomAssets.length} barang
                              </span>
                              <button
                                type="button"
                                onClick={() => handleOpenKir(building, room)}
                                disabled={kirLoadingRoom === `${building}:${room}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-1 text-[10px] font-bold text-blue-700 hover:bg-blue-50 disabled:cursor-wait disabled:opacity-60"
                              >
                                <Printer className="h-3 w-3" />
                                {kirLoadingRoom === `${building}:${room}` ? 'Memuat...' : 'KIR / Cetak'}
                              </button>
                            </div>
                          </div>

                          {/* Table */}
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                                  <th className="px-3 py-2 text-center w-12">No</th>
                                  <th className="px-4 py-2 text-left">No. Inventaris</th>
                                  <th className="px-4 py-2 text-left">Nama Barang</th>
                                  <th className="px-4 py-2 text-center">Kategori</th>
                                  <th className="px-4 py-2 text-center">Disimpan di</th>
                                  <th className="px-4 py-2 text-center">Jml</th>
                                  <th className="px-4 py-2 text-center">Sumber Dana</th>
                                  <th className="px-4 py-2 text-center">Th. Beli</th>
                                  <th className="px-4 py-2 text-right">Harga Perolehan</th>
                                  <th className="px-4 py-2 text-center">Kondisi</th>
                                  <th className="px-4 py-2 text-center">Status</th>
                                  {canEdit && <th className="px-4 py-2 text-center">Aksi</th>}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-50">
                                {roomAssets.map((asset, idx) => (
                                  <tr key={asset.id} className={`hover:bg-blue-50/40 transition-colors ${idx % 2 === 0 ? '' : 'bg-slate-50/40'}`}>
                                    <td className="px-3 py-2.5 text-center font-bold text-slate-500 text-[11px] whitespace-nowrap">{idx + 1}</td>
                                    <td className="px-4 py-2.5 font-mono text-[10px] text-slate-600 whitespace-nowrap">{asset.code}</td>
                                    <td className="px-4 py-2.5 font-semibold text-slate-900">{asset.name}</td>
                                    <td className="px-4 py-2.5 text-center">
                                      <span className="bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                        {CATEGORY_LABEL[asset.category] || asset.category}
                                      </span>
                                    </td>
                                    <td className="px-4 py-2.5 text-center">
                                      <span className={asset.asset_type === 'SARANA_PRASARANA' ? 'bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full' : 'bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-full'}>
                                        {asset.asset_type === 'SARANA_PRASARANA' ? 'Dapat dipinjam' : 'Inventaris'}
                                      </span>
                                    </td>
                                    <td className="px-4 py-2.5 text-center font-bold text-slate-700">{asset.capacity || 1}</td>
                                    <td className="px-4 py-2.5 text-center text-slate-600">{asset.funding_source || '-'}</td>
                                    <td className="px-4 py-2.5 text-center text-slate-600">{asset.purchase_year || '-'}</td>
                                    <td className="px-4 py-2.5 text-right text-slate-700 whitespace-nowrap">{formatRupiah(asset.purchase_price)}</td>
                                    <td className="px-4 py-2.5 text-center">
                                      <StatusBadge type="condition" value={asset.condition} />
                                    </td>
                                    <td className="px-4 py-2.5 text-center">
                                      <StatusBadge type="asset" value={asset.status} />
                                    </td>
                                    {canEdit && (
                                      <td className="px-4 py-2.5 text-center">
                                        <div className="flex items-center justify-center gap-1">
                                          <button
                                            onClick={() => handleOpenEdit(asset)}
                                            title="Edit"
                                            className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-100 transition-colors"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            onClick={() => setDeleteTarget({ type: 'asset', asset })}
                                            title="Hapus"
                                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 transition-colors"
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
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-5 shadow-2xl my-8">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingAsset ? `Perbarui Data: ${editingAsset.name}` : 'Tambah Aset Baru'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 text-sm font-bold">
                ✕ Tutup
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              {/* Row 1: Kode + Kategori */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Kode / No. Inventaris *</label>
                  <input
                    type="text"
                    required
                    disabled={!!editingAsset}
                    placeholder="Contoh: BMD/INV/52/1/1/2008"
                    value={formData.code}
                    onChange={e => setFormData({ ...formData, code: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-slate-900 placeholder:text-slate-400 disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Kategori *</label>
                  <select
                    value={formData.category}
                    onChange={e => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="ELECTRONIC">Elektronik Pembelajaran</option>
                    <option value="FURNITURE">Mebel & Perabot (Meja, Kursi, Rak)</option>
                    <option value="VEHICLE">Kendaraan Dinas</option>
                    <option value="ROOM">Ruang Kelas & Aula</option>
                    <option value="BUILDING">Gedung</option>
                    <option value="MACHINERY">Mesin Bengkel / Lab</option>
                    <option value="ELECTRICAL">Kelistrikan & Genset</option>
                    <option value="GENERAL">Inventaris Umum</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Simpan ke Katalog *</label>
                <select
                  value={formData.asset_type}
                  onChange={e => setFormData({ ...formData, asset_type: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="INVENTARIS">Inventaris Aset (tetap / tidak dipinjam)</option>
                  <option value="SARANA_PRASARANA">Sarana Prasarana (dapat dipinjam)</option>
                </select>
                <p className="text-[10px] text-slate-500">
                  Aset mobil, ruang, gedung, dan peralatan pinjaman dapat dipilih sebagai Sarana Prasarana.
                </p>
              </div>

              {/* Row 2: Nama Barang */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700">Nama Barang / Aset *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: AC Daikin 2 PK / Meja Komputer Multi Partisi"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Row 3: Gedung + Ruang */}
              <div className="grid grid-cols-2 gap-3">
                <LocationCombobox
                  id="asset-building"
                  label="Gedung *"
                  value={formData.building}
                  options={buildingOptions}
                  placeholder="Ketik atau pilih gedung"
                  loading={locationsLoading}
                  onChange={building => setFormData({ ...formData, building, room: '' })}
                />
                <LocationCombobox
                  id="asset-room"
                  label="Ruang / Kelas *"
                  value={formData.room}
                  options={roomOptions}
                  placeholder="Ketik atau pilih ruang / kelas"
                  loading={locationsLoading}
                  onChange={room => setFormData({ ...formData, room })}
                  onSelect={option => {
                    setFormData({
                      ...formData,
                      room: option.value,
                      ...(option.building ? { building: option.building } : {}),
                    });
                  }}
                />
              </div>
              {locationsLoading && (
                <p className="text-[10px] text-slate-500">Memuat pilihan gedung dan ruang...</p>
              )}
              {locationsError && (
                <p role="alert" className="text-[10px] text-rose-600">
                  Gagal memuat pilihan gedung dan ruang: {locationsError}. Lokasi baru tetap bisa diketik.
                </p>
              )}
              {!locationsLoading && !locationsError && buildingOptions.length === 0 && (
                <p className="text-[10px] text-slate-500">Belum ada gedung dan ruang tersimpan di database.</p>
              )}

              {/* Row 4: Jumlah + Sumber Dana */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Jumlah Unit</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.capacity}
                    onChange={e => setFormData({ ...formData, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Sumber Dana</label>
                  <select
                    value={formData.funding_source}
                    onChange={e => setFormData({ ...formData, funding_source: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="YPTSH">YPTSH (Yayasan)</option>
                    <option value="APBD">APBD</option>
                    <option value="APBN">APBN</option>
                    <option value="Hibah">Hibah / Donasi</option>
                    <option value="Mandiri">Dana Mandiri</option>
                    <option value="PNBP">PNBP</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
              </div>

              {/* Row 5: Kondisi + Status */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Kondisi Fisik</label>
                  <select
                    value={formData.condition}
                    onChange={e => setFormData({ ...formData, condition: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="BAIK">Baik</option>
                    <option value="RUSAK_RINGAN">Rusak Ringan</option>
                    <option value="RUSAK_BERAT">Rusak Berat</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Status Ketersediaan</label>
                  <select
                    value={formData.status}
                    onChange={e => setFormData({ ...formData, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="TERSEDIA">Tersedia</option>
                    <option value="DIPINJAM">Sedang Dipinjam</option>
                    <option value="DALAM_PERAWATAN">Dalam Perawatan</option>
                  </select>
                </div>
              </div>

              {/* Row 6: Tanggal Perolehan + Tahun */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Tanggal Perolehan</label>
                  <input
                    type="date"
                    value={formData.purchase_date}
                    onChange={e => setFormData({ ...formData, purchase_date: e.target.value, purchase_year: e.target.value ? parseInt(e.target.value.split('-')[0]) : formData.purchase_year })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Tahun Pengadaan</label>
                  <input
                    type="number"
                    min="1990"
                    max="2099"
                    value={formData.purchase_year}
                    onChange={e => setFormData({ ...formData, purchase_year: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 7: Harga Perolehan + Nilai Buku */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Harga Perolehan (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    placeholder="0"
                    value={formData.purchase_price || ''}
                    onChange={e => setFormData({ ...formData, purchase_price: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Nilai Buku (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    placeholder="0"
                    value={formData.book_value || ''}
                    onChange={e => setFormData({ ...formData, book_value: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 8: Penyusutan */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Penyusutan (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={formData.depreciation_rate}
                    onChange={e => setFormData({ ...formData, depreciation_rate: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Penyusutan Th. Ini (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.depreciation_current || ''}
                    onChange={e => setFormData({ ...formData, depreciation_current: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Penyusutan Th. Lalu (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.depreciation_previous || ''}
                    onChange={e => setFormData({ ...formData, depreciation_previous: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 9: Spesifikasi */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700">Spesifikasi / Merk / Catatan</label>
                <textarea
                  rows={2}
                  placeholder="Merk, tipe, nomor seri, kapasitas teknis, catatan perawatan..."
                  value={formData.specs}
                  onChange={e => setFormData({ ...formData, specs: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Buttons */}
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : editingAsset ? 'Simpan Perubahan' : 'Tambah ke Inventaris'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 id="delete-dialog-title" className="text-lg font-bold text-slate-900">
                  Konfirmasi Penghapusan
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  {deleteTarget.type === 'asset'
                    ? `Hapus aset "${deleteTarget.asset.name}" (${deleteTarget.asset.code})?`
                    : `Hapus gedung "${deleteTarget.building}" beserta ${deleteTarget.assetCount} aset di dalamnya?`}
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
              Aset yang memiliki riwayat peminjaman selesai akan dihapus dari inventaris, tetapi tiket dan riwayatnya tetap disimpan. Penghapusan ditolak jika masih ada peminjaman aktif, riwayat perlengkapan, atau riwayat perawatan.
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

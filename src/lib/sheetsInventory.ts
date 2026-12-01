export interface SheetAsset {
  id: string;
  kode_inventaris: string;
  nama_barang: string;
  kategori: string;
  gedung: string;
  ruang: string;
  jumlah: number;
  tahun: number | null;
  sumber_dana: string;
  harga_perolehan: number;
  kondisi: string;
  spesifikasi: string;
  updated_at?: string;
}

export interface SheetAssetPayload {
  kode_inventaris: string;
  nama_barang: string;
  kategori: string;
  gedung: string;
  ruang: string;
  jumlah: number;
  tahun: number | null;
  sumber_dana: string;
  harga_perolehan: number;
  kondisi: string;
  spesifikasi: string;
}

export const SHEET_ASSET_CATEGORIES = [
  'Elektronik',
  'Mebel',
  'Kendaraan',
  'Mesin',
  'Kelistrikan',
  'Alat Lab / Kesehatan',
  'Umum',
];

export const SHEET_ASSET_CONDITIONS = ['Baik', 'Rusak Ringan', 'Rusak Berat'];

function pickField(raw: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (raw[key] !== undefined && raw[key] !== null && raw[key] !== '') {
      return raw[key];
    }
  }
  return '';
}

function toSafeNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/rp\.?/gi, '').replace(/\./g, '').replace(/,/g, '.').replace(/[^\d.-]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function normalizeSheetAsset(raw: Record<string, unknown>, index: number): SheetAsset {
  const idVal = String(pickField(raw, 'id', 'ID', 'uuid') || `ROW-${index + 2}`).trim();
  const rawYear = pickField(raw, 'tahun', 'tahun_perolehan', 'th_beli', 'purchase_year', 'th');
  const parsedYear = rawYear !== '' ? Number(rawYear) : null;

  return {
    id: idVal,
    kode_inventaris: String(pickField(raw, 'kode_inventaris', 'no_inventaris', 'kode', 'code') || '').trim(),
    nama_barang: String(pickField(raw, 'nama_barang', 'nama', 'jenis_barang', 'name') || '').trim(),
    kategori: String(pickField(raw, 'kategori', 'category') || 'Umum').trim(),
    gedung: String(pickField(raw, 'gedung', 'building') || 'Lainnya').trim(),
    ruang: String(pickField(raw, 'ruang', 'ruangan', 'lokasi', 'room', 'location') || '-').trim(),
    jumlah: Math.max(1, Math.round(toSafeNumber(pickField(raw, 'jumlah', 'qty', 'capacity'), 1))),
    tahun: parsedYear && Number.isFinite(parsedYear) && parsedYear > 1900 ? Math.round(parsedYear) : null,
    sumber_dana: String(pickField(raw, 'sumber_dana', 'funding_source') || 'YPTSH').trim(),
    harga_perolehan: Math.max(0, toSafeNumber(pickField(raw, 'harga_perolehan', 'harga', 'purchase_price'), 0)),
    kondisi: String(pickField(raw, 'kondisi', 'condition', 'keadaan') || 'Baik').trim(),
    spesifikasi: String(pickField(raw, 'spesifikasi', 'specs', 'keterangan') || '').trim(),
    updated_at: String(pickField(raw, 'updated_at') || '').trim() || undefined,
  };
}

export function formatRupiahSheet(n: number): string {
  if (!n || !Number.isFinite(n)) return '-';
  return 'Rp ' + Math.round(n).toLocaleString('id-ID');
}

export function getConditionBadgeClass(kondisi: string): string {
  const k = kondisi.toLowerCase();
  if (k.includes('berat')) return 'bg-rose-100 text-rose-700 border border-rose-200';
  if (k.includes('ringan') || k.includes('perlu')) return 'bg-amber-100 text-amber-700 border border-amber-200';
  return 'bg-emerald-100 text-emerald-700 border border-emerald-200';
}

export interface SheetFilterState {
  search: string;
  building: string;
  year: string;
  condition?: string;
}

export function extractSheetFilterOptions(assets: SheetAsset[]) {
  const buildingSet = new Set<string>();
  const yearSet = new Set<number>();

  for (const asset of assets) {
    if (asset.gedung) buildingSet.add(asset.gedung);
    if (asset.tahun && asset.tahun > 1900) yearSet.add(asset.tahun);
  }

  return {
    buildings: Array.from(buildingSet).sort((a, b) => a.localeCompare(b, 'id')),
    years: Array.from(yearSet).sort((a, b) => b - a),
  };
}

export function filterSheetAssets(assets: SheetAsset[], filters: SheetFilterState): SheetAsset[] {
  const q = filters.search.trim().toLowerCase();
  const isExactYearQuery = /^\d{4}$/.test(q);
  const queryYear = isExactYearQuery ? Number(q) : null;

  return assets.filter((asset) => {
    if (filters.building !== 'ALL' && asset.gedung !== filters.building) {
      return false;
    }
    if (filters.year !== 'ALL' && String(asset.tahun ?? '') !== filters.year) {
      return false;
    }
    if (
      filters.condition &&
      filters.condition !== 'ALL' &&
      asset.kondisi.toLowerCase() !== filters.condition.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      if (isExactYearQuery && queryYear) {
        if (asset.tahun === queryYear) return true;
      }
      return (
        asset.nama_barang.toLowerCase().includes(q) ||
        asset.kode_inventaris.toLowerCase().includes(q) ||
        asset.kategori.toLowerCase().includes(q) ||
        asset.gedung.toLowerCase().includes(q) ||
        asset.ruang.toLowerCase().includes(q) ||
        asset.sumber_dana.toLowerCase().includes(q) ||
        asset.spesifikasi.toLowerCase().includes(q) ||
        String(asset.tahun ?? '').includes(q)
      );
    }
    return true;
  });
}

export function paginateItems<T>(items: T[], page: number, pageSize: number) {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);

  return {
    pageItems: items.slice(startIndex, endIndex),
    safePage,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
  };
}

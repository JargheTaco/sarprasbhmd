'use client';

import { BLOCKING_LOAN_STATUSES } from '@/lib/loanApproval';
import { StatusBadge } from '@/components/StatusBadge';
import {
  Building2,
  Car,
  ClipboardList,
  Lock,
  MapPin,
  Package,
  Search,
  Send,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

interface Asset {
  id: string;
  code: string;
  name: string;
  category: string;
  asset_type: string;
  location: string;
  condition: string;
  status: string;
  specs: string;
  capacity: number;
  purchase_year: number;
}

interface ActiveLoanRef {
  ticket_code: string;
  status: string;
  asset_id?: string | null;
}

export default function KatalogPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [activeLoans, setActiveLoans] = useState<ActiveLoanRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let url = '/api/assets?asset_type=SARANA_PRASARANA&category=VEHICLE';
    if (search.trim()) url += `&q=${encodeURIComponent(search.trim())}`;

    let cancelled = false;
    Promise.all([
      fetch(url).then((res) => res.json()),
      fetch('/api/loans').then((res) => res.json()),
    ])
      .then(([assetsData, loansData]) => {
        if (cancelled) return;
        if (assetsData?.assets) {
          setAssets(assetsData.assets);
        }
        if (loansData?.loans) {
          setActiveLoans(
            loansData.loans.filter((loan: ActiveLoanRef) => BLOCKING_LOAN_STATUSES.includes(loan.status))
          );
        }
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [search]);

  const blockedVehicleMap = useMemo(() => {
    const map = new Map<string, ActiveLoanRef>();
    for (const loan of activeLoans) {
      if (loan.asset_id && !map.has(loan.asset_id)) {
        map.set(loan.asset_id, loan);
      }
    }
    return map;
  }, [activeLoans]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <span className="text-blue-600 font-bold text-xs uppercase tracking-wider">
            Layanan Peminjaman Sarpras
          </span>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">
            Katalog Armada Kendaraan Kampus
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Daftar unit mobil dan bis kampus yang tercatat di database. Ruangan dan perlengkapan lainnya dapat diajukan langsung di formulir peminjaman.
          </p>
        </div>

        <Link
          href="/pinjam"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md transition-colors shrink-0"
        >
          <Send className="w-4 h-4" />
          Ajukan Peminjaman
        </Link>
      </div>

      {/* Info cards: Room/Equipment without DB & Inventory portal */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-2.5">
          <Building2 className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
          <div>
            <strong className="block">Peminjaman Ruangan &amp; Perlengkapan (Tanpa Database):</strong>
            <span>
              Ruang kelas, aula, maupun barang seperti kabel HDMI dan kabel roll bisa langsung diisi di{' '}
              <Link href="/pinjam" className="underline font-semibold text-blue-700">
                Formulir Peminjaman →
              </Link>
            </span>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 flex items-start gap-2.5">
          <ClipboardList className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />
          <div>
            <strong className="block">Inventaris Aset Tetap Ruangan (KIR):</strong>
            <span>
              Untuk melihat meja, kursi, AC, dan aset ruangan lainnya, buka{' '}
              <Link href="/inventaris" className="underline font-semibold text-blue-700">
                Portal Inventaris Kelas &amp; Ruangan →
              </Link>
            </span>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative max-w-md w-full">
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setLoading(true);
              setSearch(e.target.value);
            }}
            placeholder="Cari mobil, bis, plat nomor, atau lokasi..."
            className="w-full pl-11 pr-4 py-2.5 rounded-xl bg-white border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 font-semibold">
          <Car className="w-4 h-4 text-blue-600" />
          <span>{assets.length} Unit Kendaraan</span>
        </div>
      </div>

      {/* Vehicles Grid */}
      {loading ? (
        <div className="p-16 text-center text-slate-500">Memuat data armada kendaraan...</div>
      ) : assets.length === 0 ? (
        <div className="p-16 text-center bg-white rounded-3xl border border-slate-200 text-slate-500 space-y-3">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <p>Belum ada unit kendaraan yang cocok dengan pencarian.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {assets.map((asset) => {
            const blockingLoan = blockedVehicleMap.get(asset.id);
            const canBorrow = !blockingLoan && asset.status === 'TERSEDIA' && asset.condition !== 'RUSAK_BERAT';

            return (
              <div
                key={asset.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition-shadow p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-md">
                      {asset.code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={asset.condition} type="condition" />
                      {blockingLoan ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                          <Lock className="w-3 h-3" />
                          Belum Kembali
                        </span>
                      ) : (
                        <StatusBadge status={asset.status} type="asset" />
                      )}
                    </div>
                  </div>

                  <h3 className="font-bold text-lg text-slate-900 mb-2 leading-snug">
                    {asset.name}
                  </h3>

                  <p className="text-xs text-slate-500 flex items-center gap-1.5 mb-3">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{asset.location}</span>
                  </p>

                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs text-slate-600 leading-relaxed mb-4">
                    <span className="font-bold text-slate-700 block mb-0.5">Spesifikasi &amp; Kapasitas:</span>
                    <p>{asset.specs || 'Tersedia untuk operasional akademik.'}</p>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    {asset.capacity > 0 && (
                      <>
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span>{asset.capacity} Orang</span>
                      </>
                    )}
                    {asset.purchase_year && (
                      <span className="text-[11px] text-slate-400 ml-1">
                        (Pengadaan {asset.purchase_year})
                      </span>
                    )}
                  </div>

                  {canBorrow ? (
                    <Link
                      href={`/pinjam?asset_id=${asset.id}`}
                      className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Pinjam Unit</span>
                    </Link>
                  ) : (
                    <span className="text-xs text-amber-700 font-semibold">
                      {blockingLoan ? `Aktif (${blockingLoan.ticket_code})` : 'Tidak Tersedia'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

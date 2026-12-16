'use client';

import { BLOCKING_LOAN_STATUSES, normalizeRoomKey } from '@/lib/loanApproval';
import { StatusBadge } from '@/components/StatusBadge';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Car,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Lock,
  MessageCircle,
  Package,
  Phone,
  Plus,
  Send,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useMemo, useState } from 'react';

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
}

interface ActiveLoanRef {
  ticket_code: string;
  status: string;
  asset_id?: string | null;
  room_building?: string | null;
  room_name?: string | null;
}

type BorrowKind = 'VEHICLE' | 'ROOM' | 'EQUIPMENT';

const BORROW_TABS: Array<{ label: string; val: BorrowKind; icon: typeof Car; desc: string }> = [
  { label: 'Mobil & Bis Kampus', val: 'VEHICLE', icon: Car, desc: 'Unit terdaftar di database' },
  { label: 'Ruangan & Gedung', val: 'ROOM', icon: Building2, desc: 'Input gedung & ruang' },
  { label: 'Perlengkapan (Kabel, Mic, dll)', val: 'EQUIPMENT', icon: Package, desc: 'Bebas tanpa database' },
];

const QUICK_EQUIPMENT_OPTIONS = [
  'Kabel HDMI',
  'Kabel Roll / Terminal Listrik',
  'Mic Wireless',
  'Proyektor / LCD',
  'Sound System Portable',
  'Layar Proyektor',
  'Pointer / Laser',
];

const APPROVAL_CONTACTS = [
  {
    role: 'Kepala Sarpras',
    name: 'Bu Umi',
    phone: '08156405157',
    whatsapp: '628156405157',
  },
  {
    role: 'Kepala BAUK',
    name: 'Pak Sidiq',
    phone: '081326971699',
    whatsapp: '6281326971699',
  },
] as const;

function PinjamFormContent() {
  const searchParams = useSearchParams();
  const preselectedAssetId = searchParams.get('asset_id');

  const [vehicles, setVehicles] = useState<Asset[]>([]);
  const [activeLoans, setActiveLoans] = useState<ActiveLoanRef[]>([]);
  const [borrowKind, setBorrowKind] = useState<BorrowKind>('VEHICLE');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(preselectedAssetId || '');
  const [roomBuilding, setRoomBuilding] = useState('');
  const [roomName, setRoomName] = useState('');

  // Perlengkapan non-database (preset cepat + input bebas)
  const [selectedEquipmentTags, setSelectedEquipmentTags] = useState<string[]>([]);
  const [customEquipment, setCustomEquipment] = useState('');

  const [formData, setFormData] = useState({
    borrower_name: '',
    borrower_id: '',
    borrower_role: 'Mahasiswa',
    borrower_phone: '',
    borrower_email: '',
    start_date: '',
    start_time: '08:00',
    end_date: '',
    end_time: '17:00',
    purpose: '',
    destination: '',
    driver_needed: false,
    driver_name: '',
    attachment_url: '',
  });

  const [loading, setLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successTicket, setSuccessTicket] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/assets?category=VEHICLE&asset_type=SARANA_PRASARANA').then((res) => res.json()),
      fetch('/api/loans').then((res) => res.json()),
    ])
      .then(([assetsData, loansData]) => {
        if (assetsData?.assets) {
          setVehicles(assetsData.assets);
          if (preselectedAssetId && assetsData.assets.some((a: Asset) => a.id === preselectedAssetId)) {
            setBorrowKind('VEHICLE');
            setSelectedVehicleId(preselectedAssetId);
          }
        }
        if (loansData?.loans) {
          setActiveLoans(
            loansData.loans.filter((loan: ActiveLoanRef) => BLOCKING_LOAN_STATUSES.includes(loan.status))
          );
        }
      })
      .catch((err) => console.error('Fetch borrow init error:', err))
      .finally(() => setDataLoading(false));
  }, [preselectedAssetId]);

  const blockedVehicleMap = useMemo(() => {
    const map = new Map<string, ActiveLoanRef>();
    for (const loan of activeLoans) {
      if (loan.asset_id && !map.has(loan.asset_id)) {
        map.set(loan.asset_id, loan);
      }
    }
    return map;
  }, [activeLoans]);

  const blockedRoomMap = useMemo(() => {
    const map = new Map<string, ActiveLoanRef>();
    for (const loan of activeLoans) {
      const key = normalizeRoomKey(loan.room_building, loan.room_name);
      if (key && !map.has(key)) {
        map.set(key, loan);
      }
    }
    return map;
  }, [activeLoans]);

  const roomConflict = useMemo(() => {
    if (borrowKind !== 'ROOM') return null;
    const key = normalizeRoomKey(roomBuilding, roomName);
    return key ? blockedRoomMap.get(key) || null : null;
  }, [borrowKind, roomBuilding, roomName, blockedRoomMap]);

  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId);

  const combinedEquipmentText = useMemo(() => {
    const customParts = customEquipment
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return [...selectedEquipmentTags, ...customParts].join(', ');
  }, [selectedEquipmentTags, customEquipment]);

  const toggleEquipmentTag = (tag: string) => {
    setSelectedEquipmentTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (borrowKind === 'VEHICLE') {
      if (!selectedVehicleId) {
        setErrorMsg('Silakan pilih unit mobil atau bis kampus yang ingin dipinjam.');
        return;
      }
      if (formData.driver_needed && !formData.driver_name.trim()) {
        setErrorMsg('Silakan isi nama sopir yang diperlukan.');
        return;
      }
      if (blockedVehicleMap.has(selectedVehicleId)) {
        setErrorMsg('Unit kendaraan tersebut masih dalam peminjaman aktif dan belum dikembalikan.');
        return;
      }
    }

    if (borrowKind === 'ROOM') {
      if (!roomBuilding || !roomName.trim()) {
        setErrorMsg('Silakan pilih gedung dan isi nama atau nomor ruangan yang ingin dipinjam.');
        return;
      }
      if (roomConflict) {
        setErrorMsg(
          `${roomBuilding} (${roomName.trim()}) sedang dipinjam (${roomConflict.ticket_code}) dan belum dikembalikan.`
        );
        return;
      }
    }

    if (borrowKind === 'EQUIPMENT' && !combinedEquipmentText) {
      setErrorMsg('Silakan pilih atau ketik perlengkapan yang ingin dipinjam (contoh: Kabel HDMI, Kabel Roll).');
      return;
    }

    if (!formData.start_date || !formData.end_date) {
      setErrorMsg('Tanggal mulai dan selesai peminjaman wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/loans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          driver_needed: borrowKind === 'VEHICLE' && formData.driver_needed,
          driver_name:
            borrowKind === 'VEHICLE' && formData.driver_needed ? formData.driver_name.trim() : null,
          asset_id: borrowKind === 'VEHICLE' ? selectedVehicleId : null,
          room_building: borrowKind === 'ROOM' ? roomBuilding : null,
          room_name: borrowKind === 'ROOM' ? roomName.trim() : null,
          equipment_items: borrowKind === 'VEHICLE' ? null : combinedEquipmentText || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengirim pengajuan peminjaman');
      }

      setSuccessTicket(data.ticket_code);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan sistem';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyTicket = () => {
    if (successTicket) {
      navigator.clipboard.writeText(successTicket);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const resetForm = () => {
    setSuccessTicket(null);
    setSelectedVehicleId('');
    setRoomBuilding('');
    setRoomName('');
    setSelectedEquipmentTags([]);
    setCustomEquipment('');
    setFormData({
      borrower_name: '',
      borrower_id: '',
      borrower_role: 'Mahasiswa',
      borrower_phone: '',
      borrower_email: '',
      start_date: '',
      start_time: '08:00',
      end_date: '',
      end_time: '17:00',
      purpose: '',
      destination: '',
      driver_needed: false,
      driver_name: '',
      attachment_url: '',
    });
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="mb-8">
        <span className="text-blue-600 font-bold text-xs uppercase tracking-wider">
          Layanan Publik Tanpa Akun
        </span>
        <h1 className="text-3xl font-extrabold text-slate-900 mt-1">
          Formulir Pengajuan Peminjaman Sarpras
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Ajukan peminjaman kendaraan kampus, ruangan/gedung, atau perlengkapan pendukung. Setelah disetujui{' '}
          <strong>Kepala Sarpras</strong> dan <strong>Kepala BAUK</strong>, Staff Sarpras akan memverifikasi penyerahan unit.
        </p>
      </div>

      {successTicket ? (
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-emerald-200 shadow-xl text-center space-y-6">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-slate-900">
              Pengajuan Peminjaman Berhasil Dikirim!
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Permohonan Anda sedang menunggu persetujuan <strong>Kepala Sarpras</strong> dan{' '}
              <strong>Kepala BAUK</strong>, lalu verifikasi penyerahan oleh Staff Sarpras.
            </p>
          </div>

          <div className="bg-blue-50 border-2 border-dashed border-blue-300 rounded-2xl p-6 max-w-md mx-auto space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">
              Kode Tiket Pelacakan Anda
            </span>
            <div className="flex items-center justify-center gap-3">
              <span className="text-2xl sm:text-3xl font-black font-mono text-blue-900 tracking-wider">
                {successTicket}
              </span>
              <button
                type="button"
                onClick={handleCopyTicket}
                className="p-2 rounded-lg bg-white border border-blue-200 text-blue-700 hover:bg-blue-100 transition-colors"
                title="Salin Kode Tiket"
              >
                {copied ? <Check className="w-5 h-5 text-emerald-600" /> : <Copy className="w-5 h-5" />}
              </button>
            </div>
            <p className="text-xs text-blue-600">
              Simpan kode ini untuk memantau persetujuan atau mencetak surat izin.
            </p>
          </div>

          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-left">
            <div className="mb-4">
              <h3 className="font-bold text-slate-900">Hubungi untuk tindak lanjut verifikasi</h3>
              <p className="mt-1 text-xs text-slate-600">
                Sertakan kode tiket di atas saat menghubungi Kepala Sarpras dan Kepala BAUK.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {APPROVAL_CONTACTS.map(contact => {
                const message = encodeURIComponent(
                  `Halo ${contact.name}, saya ingin menindaklanjuti pengajuan peminjaman dengan kode tiket ${successTicket}. Mohon bantu proses verifikasi. Terima kasih.`
                );

                return (
                  <div key={contact.role} className="rounded-xl border border-amber-200 bg-white p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{contact.role}</p>
                    <p className="mt-0.5 font-bold text-slate-900">{contact.name}</p>
                    <p className="mt-1 font-mono text-sm text-slate-700">{contact.phone}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a
                        href={`https://wa.me/${contact.whatsapp}?text=${message}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                      <a
                        href={`tel:+${contact.whatsapp}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Telepon
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <Link
              href={`/tracking?ticket=${successTicket}`}
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md transition-all"
            >
              <span>Buka Halaman Pelacakan</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={resetForm}
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition-colors"
            >
              Ajukan Peminjaman Lain
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-8">
          {errorMsg && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Pengajuan Gagal Diproses</p>
                <p className="text-xs mt-0.5">{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Section 1: Pilih Jenis Peminjaman */}
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm">
                  1
                </div>
                <h3 className="font-bold text-base text-slate-900">
                  Pilih Sarana &amp; Prasarana
                </h3>
              </div>
              <span className="text-xs text-rose-500 font-medium">* Wajib diisi</span>
            </div>

            {/* Kind Tabs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {BORROW_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = borrowKind === tab.val;
                return (
                  <button
                    type="button"
                    key={tab.val}
                    onClick={() => {
                      setBorrowKind(tab.val);
                      setErrorMsg(null);
                    }}
                    className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-950 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                    <div>
                      <span className="block text-xs font-bold">{tab.label}</span>
                      <span className="block text-[11px] text-slate-500">{tab.desc}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 1A: Mobil & Bis */}
            {borrowKind === 'VEHICLE' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Pilih unit kendaraan kampus. Unit yang sedang dipinjam atau belum dikonfirmasi pengembaliannya otomatis terkunci.
                </p>
                {dataLoading ? (
                  <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl">
                    Memuat daftar kendaraan...
                  </div>
                ) : vehicles.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl">
                    Belum ada data kendaraan pada katalog sarpras.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
                    {vehicles.map((vehicle) => {
                      const blocking = blockedVehicleMap.get(vehicle.id);
                      const isDisabled =
                        Boolean(blocking) ||
                        vehicle.status !== 'TERSEDIA' ||
                        vehicle.condition === 'RUSAK_BERAT';
                      const isSelected = selectedVehicleId === vehicle.id && !isDisabled;

                      return (
                        <button
                          type="button"
                          key={vehicle.id}
                          disabled={isDisabled}
                          onClick={() => setSelectedVehicleId(vehicle.id)}
                          className={`text-left p-4 rounded-xl border-2 transition-all ${
                            isDisabled
                              ? 'border-slate-200 bg-slate-100/80 opacity-65 cursor-not-allowed'
                              : isSelected
                              ? 'border-blue-600 bg-blue-50/50 shadow-sm cursor-pointer'
                              : 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <span className="text-[11px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                              {vehicle.code}
                            </span>
                            {blocking ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                                <Lock className="w-3 h-3" />
                                Menunggu Kembali ({blocking.ticket_code})
                              </span>
                            ) : (
                              <StatusBadge status={vehicle.status} type="asset" />
                            )}
                          </div>
                          <h4 className="font-bold text-sm text-slate-900 line-clamp-1 mb-1">
                            {vehicle.name}
                          </h4>
                          <p className="text-xs text-slate-500 line-clamp-1 mb-2">
                            Lokasi: {vehicle.location} · Kapasitas {vehicle.capacity || '-'} org
                          </p>
                          <p className="text-[11px] text-slate-600 line-clamp-2 bg-slate-50 p-1.5 rounded">
                            {vehicle.specs || 'Siap digunakan.'}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedVehicle && (
                  <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start gap-3">
                    <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block">Kendaraan Terpilih: {selectedVehicle.name}</span>
                      <p className="text-blue-700 mt-0.5">
                        Lokasi: {selectedVehicle.location} | Kondisi: {selectedVehicle.condition} | Kapasitas:{' '}
                        {selectedVehicle.capacity || '-'} orang
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 1B: Ruangan & Gedung */}
            {borrowKind === 'ROOM' && (
              <div className="space-y-4 rounded-xl bg-blue-50/70 border border-blue-100 p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Gedung Kampus *</label>
                    <select
                      required
                      value={roomBuilding}
                      onChange={(e) => setRoomBuilding(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      <option value="">Pilih gedung</option>
                      {Array.from('ABCDEFGHIJKL').map((building) => (
                        <option key={building} value={`Gedung ${building}`}>
                          Gedung {building}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Nama / Nomor Ruangan *</label>
                    <input
                      required
                      type="text"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="Contoh: E2.9, Aula Utama, Lab Komputer"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                {roomConflict ? (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Ruangan sedang terkunci:</strong> {roomBuilding} ({roomName.trim()}) saat ini masih
                      berada pada tiket <strong>{roomConflict.ticket_code}</strong> dan belum dikonfirmasi
                      pengembaliannya.
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-blue-800">
                    Ruangan tidak perlu didaftarkan satu per satu di database. Selama belum dikonfirmasi kembali, ruangan
                    tersebut tidak bisa dipinjam ulang.
                  </p>
                )}

                {/* Perlengkapan tambahan opsional untuk ruangan */}
                <div className="border-t border-blue-200 pt-4 space-y-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700">
                      Perlengkapan Tambahan (Opsional — Tanpa Database)
                    </label>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Pilih atau ketik perlengkapan yang dibutuhkan (misal: Kabel HDMI, Kabel Roll, Mic).
                    </p>
                  </div>
                  <EquipmentPicker
                    selectedTags={selectedEquipmentTags}
                    onToggleTag={toggleEquipmentTag}
                    customValue={customEquipment}
                    onCustomChange={setCustomEquipment}
                  />
                </div>
              </div>
            )}

            {/* 1C: Perlengkapan Standalone (Tanpa Database) */}
            {borrowKind === 'EQUIPMENT' && (
              <div className="space-y-4 rounded-xl bg-slate-50 border border-slate-200 p-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-800">
                    Pilih / Tuliskan Perlengkapan yang Dipinjam
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Barang seperti kabel HDMI, kabel roll, mic, atau proyektor dicatat langsung di tiket peminjaman tanpa perlu masuk ke database inventaris.
                  </p>
                </div>

                <EquipmentPicker
                  selectedTags={selectedEquipmentTags}
                  onToggleTag={toggleEquipmentTag}
                  customValue={customEquipment}
                  onCustomChange={setCustomEquipment}
                />

                {combinedEquipmentText && (
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                    <span className="font-bold">Perlengkapan dicatat:</span> {combinedEquipmentText}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 2: Waktu Peminjaman */}
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm">
                  2
                </div>
                <h3 className="font-bold text-base text-slate-900">Jadwal &amp; Waktu Peminjaman</h3>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Tanggal Mulai *</label>
                <input
                  type="date"
                  required
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Jam Mulai *</label>
                <input
                  type="time"
                  required
                  value={formData.start_time}
                  onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Tanggal Selesai *</label>
                <input
                  type="date"
                  required
                  value={formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Jam Selesai *</label>
                <input
                  type="time"
                  required
                  value={formData.end_time}
                  onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Identitas Pemohon */}
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm">
                  3
                </div>
                <h3 className="font-bold text-base text-slate-900">Identitas Pemohon</h3>
              </div>
              <span className="text-xs text-slate-400">Tanpa Perlu Login Akun</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Nama Lengkap Pemohon *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Dimas Arya Pratama"
                  value={formData.borrower_name}
                  onChange={(e) => setFormData({ ...formData, borrower_name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">NIM / NIP / NIDN *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: 22051204055"
                  value={formData.borrower_id}
                  onChange={(e) => setFormData({ ...formData, borrower_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Status Civitas *</label>
                <select
                  value={formData.borrower_role}
                  onChange={(e) => setFormData({ ...formData, borrower_role: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                >
                  <option value="Mahasiswa">Mahasiswa</option>
                  <option value="Dosen">Dosen / Tenaga Pengajar</option>
                  <option value="Staff/Tendik">Staff / Tenaga Kependidikan</option>
                  <option value="Ormawa/UKM">Organisasi Mahasiswa / UKM</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">No. WhatsApp / HP Aktif *</label>
                <input
                  type="tel"
                  required
                  placeholder="Contoh: 081234567890"
                  value={formData.borrower_phone}
                  onChange={(e) => setFormData({ ...formData, borrower_phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Email Kampus (Opsional)</label>
                <input
                  type="email"
                  placeholder="Contoh: nama@mhs.kampus.ac.id"
                  value={formData.borrower_email}
                  onChange={(e) => setFormData({ ...formData, borrower_email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Keperluan & Detail */}
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm">
                  4
                </div>
                <h3 className="font-bold text-base text-slate-900">Keperluan &amp; Detail Penggunaan</h3>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Tujuan / Keperluan Peminjaman *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Jelaskan agenda kegiatan (contoh: Kunjungan Studi Industri, Seminar Fakultas, Perkuliahan)..."
                  value={formData.purpose}
                  onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {borrowKind === 'VEHICLE' && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Rute / Kota Tujuan Perjalanan</label>
                    <input
                      type="text"
                      placeholder="Contoh: Tegal - Semarang (PP)"
                      value={formData.destination}
                      onChange={(e) => setFormData({ ...formData, destination: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                    />
                  </div>

                  <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={formData.driver_needed}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          driver_needed: e.target.checked,
                          driver_name: e.target.checked ? formData.driver_name : '',
                        })
                      }
                      className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                    />
                    <span className="text-xs font-semibold text-slate-700">
                      Memerlukan Driver / Supir Dinas dari Sarpras Kampus
                    </span>
                  </label>

                  {formData.driver_needed && (
                    <div className="space-y-1.5">
                      <label htmlFor="driver_name" className="text-xs font-bold text-slate-700">
                        Nama Sopir *
                      </label>
                      <input
                        id="driver_name"
                        name="driver_name"
                        type="text"
                        required
                        placeholder="Masukkan nama sopir"
                        value={formData.driver_name}
                        onChange={(e) => setFormData({ ...formData, driver_name: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Link Proposal / Surat Tugas (Opsional)</label>
                <input
                  type="url"
                  placeholder="https://drive.google.com/file/d/..."
                  value={formData.attachment_url}
                  onChange={(e) => setFormData({ ...formData, attachment_url: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading || Boolean(roomConflict)}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-base shadow-lg shadow-blue-600/30 hover:shadow-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <span>Sedang Memproses Pengajuan...</span>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  <span>Kirim Permohonan Peminjaman Sarpras</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function EquipmentPicker({
  selectedTags,
  onToggleTag,
  customValue,
  onCustomChange,
}: {
  selectedTags: string[];
  onToggleTag: (tag: string) => void;
  customValue: string;
  onCustomChange: (value: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {QUICK_EQUIPMENT_OPTIONS.map((tag) => {
          const selected = selectedTags.includes(tag);
          return (
            <button
              type="button"
              key={tag}
              onClick={() => onToggleTag(tag)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                selected
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
              }`}
            >
              {selected ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5 text-slate-400" />}
              <span>{tag}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-1">
        <label className="text-[11px] font-bold text-slate-700">
          Daftar / Jumlah Barang Lainnya (pisahkan dengan koma)
        </label>
        <input
          type="text"
          value={customValue}
          onChange={(e) => onCustomChange(e.target.value)}
          placeholder="Contoh: Kabel HDMI x2, Kabel Roll 10m, Baterai AA 4 buah"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
        />
      </div>
    </div>
  );
}

export default function PinjamPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-slate-500">Memuat formulir...</div>}>
      <PinjamFormContent />
    </Suspense>
  );
}

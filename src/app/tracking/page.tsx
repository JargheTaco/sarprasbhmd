'use client';

import { isPendingApproval } from '@/lib/loanApproval';
import { ApprovalContacts } from '@/components/ApprovalContacts';
import { OfficialLetterModal } from '@/components/OfficialLetterModal';
import { StatusBadge } from '@/components/StatusBadge';
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  PackageCheck,
  Printer,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useState } from 'react';

interface LoanDetail {
  id: string;
  ticket_code: string;
  borrower_name: string;
  borrower_id: string;
  borrower_role: string;
  borrower_phone: string;
  borrower_email?: string;
  asset_id?: string | null;
  asset_name: string;
  asset_code: string;
  asset_category: string;
  asset_location: string;
  equipment_items?: string | null;
  start_date: string;
  start_time: string;
  end_date: string;
  end_time: string;
  purpose: string;
  destination?: string;
  driver_needed?: number;
  driver_name?: string;
  status: string;
  staff_notes?: string;
  head_notes?: string;
  admin_umum_notes?: string;
  staff_verified_at?: string;
  staff_verified_by?: string;
  head_approved_at?: string;
  head_approved_by?: string;
  admin_umum_approved_at?: string;
  admin_umum_approved_by?: string;
  picked_up_at?: string;
  returned_at?: string;
  handover_to_name?: string;
  handover_to_nip?: string;
  handover_condition?: string;
  created_at: string;
}

function isLetterPrintable(status: string) {
  return ['APPROVED', 'IN_USE', 'RETURNED'].includes(status);
}

function TrackingContent() {
  const searchParams = useSearchParams();
  const initialTicket = searchParams.get('ticket') || '';

  const [inputTicket, setInputTicket] = useState(initialTicket);
  const [loan, setLoan] = useState<LoanDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(initialTicket));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showLetterModal, setShowLetterModal] = useState(false);

  const loadLoanData = async (code: string): Promise<{ loan: LoanDetail | null; error: string | null }> => {
    try {
      const res = await fetch(`/api/loans/${encodeURIComponent(code.trim())}`);
      const responseText = await res.text();
      let data: { loan?: LoanDetail; error?: string } = {};
      try {
        data = JSON.parse(responseText) as { loan?: LoanDetail; error?: string };
      } catch {
        return { loan: null, error: 'Server mengembalikan respons yang tidak valid. Silakan coba lagi.' };
      }

      if (!res.ok || !data.loan) {
        return { loan: null, error: data.error || 'Data tiket tidak ditemukan' };
      }
      return { loan: data.loan, error: null };
    } catch (err: unknown) {
      return { loan: null, error: err instanceof Error ? err.message : 'Gagal melacak tiket' };
    }
  };

  const fetchLoan = async (code: string) => {
    if (!code.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    const result = await loadLoanData(code);
    setLoan(result.loan);
    setErrorMsg(result.error);
    setLoading(false);
  };

  useEffect(() => {
    if (!initialTicket.trim()) return;
    let cancelled = false;
    loadLoanData(initialTicket).then((result) => {
      if (cancelled) return;
      setLoan(result.loan);
      setErrorMsg(result.error);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [initialTicket]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLoan(inputTicket);
  };

  // Timeline: 1. Pengajuan -> 2. Kepala Sarpras -> 3. Kepala BAUK -> 4. Penyerahan (Staff Sarpras) -> 5. Selesai (RETURNED)
  const getStepStatus = (stepIndex: number) => {
    if (!loan) return 'inactive';

    if (loan.status === 'REJECTED') {
      if (stepIndex === 1) return 'completed';
      if (stepIndex === 2) {
        if (loan.head_approved_at && loan.head_notes?.toLowerCase().includes('ditolak')) return 'rejected';
        if (loan.head_approved_at) return 'completed';
        return 'rejected';
      }
      if (stepIndex === 3) {
        if (loan.admin_umum_approved_at && loan.admin_umum_notes?.toLowerCase().includes('ditolak')) return 'rejected';
        if (loan.admin_umum_approved_at) return 'completed';
        return 'rejected';
      }
      return 'inactive';
    }

    if (stepIndex === 1) return 'completed';

    if (stepIndex === 2) {
      if (loan.head_approved_at) return 'completed';
      if (isPendingApproval(loan.status)) return 'current';
      return 'inactive';
    }

    if (stepIndex === 3) {
      if (loan.admin_umum_approved_at) return 'completed';
      if (isPendingApproval(loan.status)) return 'current';
      return 'inactive';
    }

    if (stepIndex === 4) {
      if (loan.status === 'APPROVED') return 'ready';
      if (loan.status === 'IN_USE') return 'current';
      if (loan.status === 'RETURNED') return 'completed';
      return 'inactive';
    }

    if (stepIndex === 5) {
      if (loan.status === 'RETURNED') return 'completed';
      return 'inactive';
    }

    return 'inactive';
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header Search Box */}
      <div className="bg-gradient-to-r from-blue-900 to-indigo-950 rounded-3xl p-6 sm:p-10 text-white shadow-xl">
        <div className="max-w-2xl">
          <span className="text-blue-300 font-bold text-xs uppercase tracking-wider">
            Portal Pelacakan Terbuka
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
            Lacak Status Permohonan Peminjaman
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
            Masukkan nomor tiket (contoh: <code className="text-sky-300 font-mono">SARPRAS-2026-0001</code>) untuk memantau persetujuan Kepala Sarpras, Kepala BAUK, dan verifikasi penyerahan oleh Staff Sarpras.
          </p>

          <form onSubmit={handleSearchSubmit} className="mt-6 flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={inputTicket}
                onChange={(e) => setInputTicket(e.target.value)}
                placeholder="Masukkan Kode Tiket (misal: SARPRAS-2026-0001)..."
                className="w-full pl-11 pr-4 py-3 rounded-xl bg-white text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-inner"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition-all shadow-md shrink-0 cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Mencari...' : 'Cek Status'}
            </button>
          </form>
        </div>
      </div>

      {/* Error Message */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Data Tidak Ditemukan</p>
            <p className="text-xs mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Loan Details View */}
      {loan && (
        <div className="space-y-8">
          {/* Status Banner */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <span className="text-sm font-mono font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-lg">
                  {loan.ticket_code}
                </span>
                <StatusBadge status={loan.status} type="loan" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                Peminjaman: {loan.asset_name}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Diajukan oleh: <span className="font-semibold text-slate-700">{loan.borrower_name}</span> ({loan.borrower_role}) pada {loan.created_at}
              </p>
            </div>

            {isLetterPrintable(loan.status) ? (
              <div className="flex flex-col items-end gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowLetterModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/30 transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Surat Peminjaman</span>
                </button>
                <p className="text-[11px] text-slate-500 text-right max-w-[15rem]">
                  Tunjukkan kepada Staff Sarpras / petugas saat penyerahan sarpras.
                </p>
              </div>
            ) : loan.status === 'REJECTED' || loan.status === 'CANCELLED' ? null : (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 max-w-xs shrink-0">
                Surat peminjaman dapat dicetak setelah disetujui oleh Kepala Sarpras dan Kepala BAUK.
              </p>
            )}
          </div>

          {isPendingApproval(loan.status) && (
            <ApprovalContacts ticketCode={loan.ticket_code} />
          )}

          {/* 5-Step Progress Tracker */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm">
            <h3 className="font-bold text-base text-slate-900 mb-6">
              Progres Verifikasi &amp; Penyerahan
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
              {/* Step 1: Pengajuan */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white mx-auto flex items-center justify-center font-bold text-xs">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-xs text-slate-900">1. Pengajuan Masuk</h4>
                <p className="text-[11px] text-slate-500">Diterima Sistem</p>
              </div>

              {/* Step 2: Kepala Sarpras */}
              <StepCard
                number="2"
                title="2. Kepala Sarpras"
                state={getStepStatus(2)}
                completedText="Disetujui"
                currentText="Menunggu Persetujuan"
                rejectedText="Ditolak"
                activeColor="purple"
              />

              {/* Step 3: Kepala BAUK */}
              <StepCard
                number="3"
                title="3. Kepala BAUK"
                state={getStepStatus(3)}
                completedText="Disetujui"
                currentText="Menunggu Persetujuan"
                rejectedText="Ditolak"
                activeColor="cyan"
              />

              {/* Step 4: Penyerahan Staff Sarpras */}
              <StepCard
                number="4"
                title="4. Penyerahan Sarpras"
                state={getStepStatus(4)}
                completedText="Sudah Diserahkan"
                readyText="Siap Diserahkan Staff"
                currentText="Sedang Dipinjam"
                activeColor="blue"
              />

              {/* Step 5: Selesai */}
              <StepCard
                number="5"
                title="5. Pengembalian"
                state={getStepStatus(5)}
                completedText="Selesai / Kembali"
                currentText="Menunggu Kembali"
                activeColor="slate"
              />
            </div>
          </div>

          {/* Approval & Handover Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Kepala Sarpras */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-purple-600" />
                  <h4 className="font-bold text-sm text-slate-900">Kepala Sarpras</h4>
                </div>
                {loan.head_approved_at ? (
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                    Terverifikasi
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full">
                    Menunggu
                  </span>
                )}
              </div>
              {loan.head_approved_at ? (
                <div className="text-xs space-y-2">
                  <p className="text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    {loan.head_notes || 'Disetujui oleh Kepala Sarpras.'}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Oleh: {loan.head_approved_by || 'Kepala Sarpras'} ({loan.head_approved_at})
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic py-3">Menunggu persetujuan Kepala Sarpras.</p>
              )}
            </div>

            {/* Kepala BAUK */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-cyan-600" />
                  <h4 className="font-bold text-sm text-slate-900">Kepala BAUK</h4>
                </div>
                {loan.admin_umum_approved_at ? (
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                    Terverifikasi
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full">
                    Menunggu
                  </span>
                )}
              </div>
              {loan.admin_umum_approved_at ? (
                <div className="text-xs space-y-2">
                  <p className="text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    {loan.admin_umum_notes || 'Disetujui oleh Kepala BAUK.'}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Oleh: {loan.admin_umum_approved_by || 'Kepala BAUK'} ({loan.admin_umum_approved_at})
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic py-3">Menunggu persetujuan Kepala BAUK.</p>
              )}
            </div>

            {/* Staff Sarpras (Penyerahan & Pengembalian) */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <PackageCheck className="w-5 h-5 text-blue-600" />
                  <h4 className="font-bold text-sm text-slate-900">Penyerahan (Staff)</h4>
                </div>
                {loan.picked_up_at ? (
                  <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">
                    Diserahkan
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
                    {loan.status === 'APPROVED' ? 'Siap Diambil' : 'Belum'}
                  </span>
                )}
              </div>
              {loan.picked_up_at ? (
                <div className="text-xs space-y-2">
                  <p className="text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    {loan.staff_notes || 'Penyerahan diverifikasi Staff Sarpras.'}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Petugas: {loan.staff_verified_by || 'Staff Sarpras'} · Diserahkan: {loan.picked_up_at}
                  </p>
                  {loan.returned_at && (
                    <p className="text-[10px] text-emerald-700 font-semibold">
                      Dikembalikan: {loan.returned_at}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic py-3">
                  {loan.status === 'APPROVED'
                    ? 'Silakan temui Staff Sarpras untuk verifikasi penyerahan.'
                    : 'Menunggu persetujuan pimpinan lengkap.'}
                </p>
              )}
            </div>
          </div>

          {/* Details Summary Table */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-bold text-base text-slate-900 border-b border-slate-100 pb-3">
              Rincian Pengajuan Peminjaman
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <span className="text-slate-500">Nama Pemohon:</span>
                <p className="font-semibold text-slate-800 text-sm">{loan.borrower_name}</p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-500">NIM / NIP &amp; Status:</span>
                <p className="font-semibold text-slate-800 text-sm">{loan.borrower_id} ({loan.borrower_role})</p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-500">No. WhatsApp Pemohon:</span>
                <p className="font-semibold text-slate-800 text-sm">{loan.borrower_phone}</p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-500">Sarpras yang Dipinjam:</span>
                <p className="font-semibold text-blue-900 text-sm">{loan.asset_name} ({loan.asset_code})</p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-500">Waktu Pelaksanaan:</span>
                <p className="font-semibold text-slate-800 text-sm">
                  {loan.start_date} ({loan.start_time}) s/d {loan.end_date} ({loan.end_time})
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-slate-500">Lokasi / Rute Tujuan:</span>
                <p className="font-semibold text-slate-800 text-sm">{loan.destination || loan.asset_location}</p>
              </div>
              {loan.driver_needed ? (
                <div className="space-y-1">
                  <span className="text-slate-500">Nama Sopir:</span>
                  <p className="font-semibold text-slate-800 text-sm">
                    {loan.driver_name || 'Disediakan Driver Kampus'}
                  </p>
                </div>
              ) : null}
              <div className="sm:col-span-2 space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="text-slate-500 font-bold">Keperluan / Agenda:</span>
                <p className="text-slate-700 text-xs mt-0.5 leading-relaxed">{loan.purpose}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {loan && (
        <OfficialLetterModal
          loan={loan}
          isOpen={showLetterModal}
          onClose={() => setShowLetterModal(false)}
        />
      )}
    </div>
  );
}

function StepCard({
  number,
  title,
  state,
  completedText,
  currentText,
  readyText,
  rejectedText = 'Ditolak',
  activeColor,
}: {
  number: string;
  title: string;
  state: string;
  completedText: string;
  currentText: string;
  readyText?: string;
  rejectedText?: string;
  activeColor: 'purple' | 'cyan' | 'blue' | 'slate';
}) {
  const activeStyle: Record<string, { box: string; dot: string }> = {
    purple: {
      box: 'bg-purple-50 border-purple-300 text-purple-900 ring-2 ring-purple-400',
      dot: 'bg-purple-600 text-white animate-pulse',
    },
    cyan: {
      box: 'bg-cyan-50 border-cyan-300 text-cyan-900 ring-2 ring-cyan-400',
      dot: 'bg-cyan-600 text-white animate-pulse',
    },
    blue: {
      box: 'bg-blue-50 border-blue-300 text-blue-900 ring-2 ring-blue-400',
      dot: 'bg-blue-600 text-white animate-pulse',
    },
    slate: {
      box: 'bg-slate-50 border-slate-200 text-slate-400',
      dot: 'bg-slate-300 text-white',
    },
  };

  let boxClass = 'bg-slate-50 border-slate-200 text-slate-400';
  let dotClass = 'bg-slate-300 text-white';
  let label = 'Menunggu';

  if (state === 'completed') {
    boxClass = 'bg-emerald-50 border-emerald-200 text-emerald-900';
    dotClass = 'bg-emerald-600 text-white';
    label = completedText;
  } else if (state === 'ready') {
    boxClass = 'bg-emerald-50 border-emerald-300 text-emerald-900 ring-2 ring-emerald-400';
    dotClass = 'bg-emerald-600 text-white';
    label = readyText || currentText;
  } else if (state === 'current') {
    boxClass = activeStyle[activeColor].box;
    dotClass = activeStyle[activeColor].dot;
    label = currentText;
  } else if (state === 'rejected') {
    boxClass = 'bg-rose-50 border-rose-200 text-rose-900';
    dotClass = 'bg-rose-600 text-white';
    label = rejectedText;
  }

  return (
    <div className={`p-4 rounded-2xl border text-center space-y-2 ${boxClass}`}>
      <div className={`w-8 h-8 rounded-full mx-auto flex items-center justify-center font-bold text-xs ${dotClass}`}>
        {state === 'completed' ? <CheckCircle2 className="w-5 h-5" /> : number}
      </div>
      <h4 className="font-bold text-xs">{title}</h4>
      <p className="text-[11px]">{label}</p>
    </div>
  );
}

export default function TrackingPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-slate-500">Memuat halaman pelacakan...</div>}>
      <TrackingContent />
    </Suspense>
  );
}

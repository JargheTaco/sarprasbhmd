'use client';

import {
  APPROVAL_STAGES,
  APPROVAL_STAGE_META,
  APPROVER_ROLE_LABEL,
  ApprovalStage,
  approvalProgressLabel,
  canSignStage,
  hasStageSigned,
  isOwnStage,
  isPendingApproval,
} from '@/lib/loanApproval';
import { OfficialLetterModal } from '@/components/OfficialLetterModal';
import { StatusBadge } from '@/components/StatusBadge';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Layers,
  PackageCheck,
  Phone,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

interface LoanItem {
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
  attachment_url?: string;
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

interface AuthUser {
  id: string;
  username: string;
  name: string;
  role: 'ADMIN' | 'STAFF_SARPRAS' | 'KEPALA_SARPRAS' | 'KEPALA_ADMIN_UMUM';
}

const STAGE_BUTTON_CLASS: Record<ApprovalStage, string> = {
  head: 'bg-purple-600 hover:bg-purple-700 text-white',
  admin_umum: 'bg-cyan-600 hover:bg-cyan-700 text-white',
};

const STAGE_BUTTON_LABEL: Record<ApprovalStage, string> = {
  head: 'Persetujuan Kepala Sarpras',
  admin_umum: 'Persetujuan Kepala BAUK',
};

function CrossRoleWarning({ stage, userName }: { stage: ApprovalStage; userName: string }) {
  const owner = APPROVER_ROLE_LABEL[APPROVAL_STAGE_META[stage].role];
  return (
    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs space-y-1">
      <p className="font-bold flex items-center gap-1.5">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        Perhatian: persetujuan ini milik {owner}
      </p>
      <p>
        {APPROVAL_STAGE_META[stage].label} seharusnya diisi oleh akun {owner}. Anda menandatanganinya sebagai
        cadangan atas nama {userName}.
      </p>
    </div>
  );
}

function PeminjamanContent() {
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab') || 'approval';
  const initialTab = ['approval', 'handover', 'active', 'archive'].includes(rawTab) ? rawTab : 'approval';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [loans, setLoans] = useState<LoanItem[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Modal states
  const [selectedLoan, setSelectedLoan] = useState<LoanItem | null>(null);
  const [activeStage, setActiveStage] = useState<ApprovalStage | null>(null);
  const [approvalNotes, setApprovalNotes] = useState('');

  const [handoverModalOpen, setHandoverModalOpen] = useState(false);
  const [handoverForm, setHandoverForm] = useState({
    handover_to_name: '',
    handover_to_nip: '',
    handover_condition: 'BAIK',
    notes: '',
  });

  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnCheck, setReturnCheck] = useState({
    condition_ok: true,
    cleanliness_ok: true,
    fuel_ok: true,
    notes: '',
    create_maintenance_ticket: false,
    maintenance_description: '',
  });

  const [letterModalOpen, setLetterModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [userRes, loansRes] = await Promise.all([fetch('/api/auth/me'), fetch('/api/loans')]);
      const userData = await userRes.json();
      const loansData = await loansRes.json();

      if (userData?.user) setUser(userData.user);
      if (loansData?.loans) setLoans(loansData.loans);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetch('/api/auth/me'), fetch('/api/loans')])
      .then(async ([userRes, loansRes]) => {
        const [userData, loansData] = await Promise.all([userRes.json(), loansRes.json()]);
        if (cancelled) return;
        if (userData?.user) setUser(userData.user);
        if (loansData?.loans) setLoans(loansData.loans);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredLoans = loans.filter((l) => {
    const matchSearch =
      !search.trim() ||
      l.ticket_code.toLowerCase().includes(search.toLowerCase()) ||
      l.borrower_name.toLowerCase().includes(search.toLowerCase()) ||
      l.asset_name.toLowerCase().includes(search.toLowerCase()) ||
      l.purpose.toLowerCase().includes(search.toLowerCase());

    if (!matchSearch) return false;

    if (activeTab === 'approval') return isPendingApproval(l.status);
    if (activeTab === 'handover') return l.status === 'APPROVED';
    if (activeTab === 'active') return l.status === 'IN_USE';
    if (activeTab === 'archive') return l.status === 'RETURNED' || l.status === 'REJECTED';
    return true;
  });

  const canHandleHandoverAndReturn = user?.role === 'STAFF_SARPRAS' || user?.role === 'ADMIN';

  // Submit Head / BAUK approval decision
  const handleStageDecision = async (action: 'APPROVE' | 'REJECT') => {
    if (!selectedLoan || !activeStage) return;
    setSubmitting(true);
    setActionError(null);

    try {
      const endpoint = APPROVAL_STAGE_META[activeStage].endpoint;
      const res = await fetch(`/api/loans/${selectedLoan.ticket_code}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          notes: approvalNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memproses persetujuan');

      setActiveStage(null);
      setSelectedLoan(null);
      setApprovalNotes('');
      await fetchData();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Terjadi kesalahan sistem');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Staff Sarpras handover verification
  const handleHandoverSubmit = async () => {
    if (!selectedLoan) return;
    setSubmitting(true);
    setActionError(null);

    try {
      const res = await fetch(`/api/loans/${selectedLoan.ticket_code}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(handoverForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memverifikasi penyerahan');

      setHandoverModalOpen(false);
      setSelectedLoan(null);
      await fetchData();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Gagal memverifikasi penyerahan');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Staff Sarpras return confirmation
  const handleReturnSubmit = async () => {
    if (!selectedLoan) return;
    setSubmitting(true);
    setActionError(null);

    try {
      const res = await fetch(`/api/loans/${selectedLoan.ticket_code}/return`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(returnCheck),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memproses pengembalian');

      setReturnModalOpen(false);
      setSelectedLoan(null);
      await fetchData();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Gagal memproses pengembalian');
    } finally {
      setSubmitting(false);
    }
  };

  const countApproval = loans.filter((l) => isPendingApproval(l.status)).length;
  const countHandover = loans.filter((l) => l.status === 'APPROVED').length;
  const countActive = loans.filter((l) => l.status === 'IN_USE').length;
  const countArchive = loans.filter((l) => l.status === 'RETURNED' || l.status === 'REJECTED').length;

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Meja Kerja Persetujuan &amp; Peminjaman Sarpras
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Kepala Sarpras dan Kepala BAUK menyetujui secara paralel, lalu Staff Sarpras memverifikasi penyerahan dan pengembalian.
          </p>
        </div>

        <div className="relative max-w-xs w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari peminjam / tiket / unit..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-white border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('approval')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'approval'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>1. Persetujuan Pimpinan</span>
          {countApproval > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                activeTab === 'approval' ? 'bg-amber-800 text-amber-100' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {countApproval}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('handover')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'handover'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
          }`}
        >
          <PackageCheck className="w-4 h-4" />
          <span>2. Verifikasi Penyerahan</span>
          {countHandover > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                activeTab === 'handover' ? 'bg-emerald-800 text-emerald-100' : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {countHandover}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('active')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'active'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
          }`}
        >
          <Car className="w-4 h-4" />
          <span>3. Sedang Dipinjam</span>
          {countActive > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                activeTab === 'active' ? 'bg-blue-800 text-blue-100' : 'bg-blue-100 text-blue-800'
              }`}
            >
              {countActive}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('archive')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'archive'
              ? 'bg-slate-800 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>4. Histori &amp; Arsip ({countArchive})</span>
        </button>
      </div>

      {/* Main List */}
      {loading ? (
        <div className="p-16 text-center text-slate-500">Memuat data peminjaman...</div>
      ) : filteredLoans.length === 0 ? (
        <div className="p-16 text-center bg-white rounded-3xl border border-slate-200 text-slate-500 space-y-2">
          <CheckCircle2 className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="font-semibold text-slate-700">Tidak ada pengajuan pada tab ini.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredLoans.map((loan) => (
            <div
              key={loan.id}
              className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition-shadow flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6"
            >
              {/* Left Column info */}
              <div className="space-y-3 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded">
                    {loan.ticket_code}
                  </span>
                  <StatusBadge status={loan.status} type="loan" />
                  <span className="text-xs text-slate-400">Diajukan: {loan.created_at}</span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900 flex flex-wrap items-center gap-2">
                    <span>{loan.asset_name}</span>
                    <span className="text-xs font-normal text-slate-500 font-mono">({loan.asset_code})</span>
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                    Keperluan: <span className="font-medium text-slate-800">{loan.purpose}</span>
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-500 pt-1">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Pemohon: <b className="text-slate-700">{loan.borrower_name}</b> ({loan.borrower_role}) -{' '}
                      {loan.borrower_id}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      WA: <b className="text-slate-700">{loan.borrower_phone}</b>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 sm:col-span-2">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    <span className="text-blue-900 font-medium">
                      Jadwal: {loan.start_date} ({loan.start_time}) s/d {loan.end_date} ({loan.end_time})
                    </span>
                  </div>
                </div>

                {/* Notes from approvers & staff */}
                {loan.head_notes && (
                  <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-100 text-xs text-purple-900">
                    <span className="font-bold text-purple-800">
                      Kepala Sarpras ({loan.head_approved_by || 'Kepala Sarpras'}):
                    </span>{' '}
                    {loan.head_notes}
                  </div>
                )}
                {loan.admin_umum_notes && (
                  <div className="p-2.5 rounded-xl bg-cyan-50 border border-cyan-100 text-xs text-cyan-900">
                    <span className="font-bold text-cyan-800">
                      Kepala BAUK ({loan.admin_umum_approved_by || 'Kepala BAUK'}):
                    </span>{' '}
                    {loan.admin_umum_notes}
                  </div>
                )}
                {loan.staff_notes && (
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700">
                    <span className="font-bold text-slate-800">
                      Penyerahan Staff ({loan.staff_verified_by || 'Staff Sarpras'}):
                    </span>{' '}
                    {loan.staff_notes}
                  </div>
                )}

                {/* Progress chips (2 pimpinan) */}
                {isPendingApproval(loan.status) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {APPROVAL_STAGES.map((stage) => {
                      const signed = hasStageSigned(loan, stage);
                      return (
                        <span
                          key={stage}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border ${
                            signed
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-white text-slate-400 border-slate-200'
                          }`}
                        >
                          {signed ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {APPROVAL_STAGE_META[stage].shortLabel}
                        </span>
                      );
                    })}
                    <span className="text-[10px] font-bold text-slate-500">({approvalProgressLabel(loan)})</span>
                  </div>
                )}
              </div>

              {/* Action Buttons Column */}
              <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0 w-full lg:w-52">
                {isPendingApproval(loan.status) && (
                  <div className="flex flex-col gap-1.5">
                    {APPROVAL_STAGES.map((stage) => {
                      const signed = hasStageSigned(loan, stage);
                      const allowed = canSignStage(user?.role, stage);
                      if (!allowed) return null;

                      return (
                        <button
                          key={stage}
                          onClick={() => {
                            setSelectedLoan(loan);
                            setActionError(null);
                            setApprovalNotes('');
                            setActiveStage(stage);
                          }}
                          className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${STAGE_BUTTON_CLASS[stage]}`}
                        >
                          {signed ? <CheckCircle2 className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                          <span>
                            {STAGE_BUTTON_LABEL[stage]}
                            {signed ? ' (Ulangi)' : ''}
                          </span>
                        </button>
                      );
                    })}

                    {!APPROVAL_STAGES.some((stage) => canSignStage(user?.role, stage)) && (
                      <p className="text-[10px] text-slate-400 text-center py-2 leading-relaxed">
                        Menunggu persetujuan{' '}
                        {APPROVAL_STAGES.filter((s) => !hasStageSigned(loan, s))
                          .map((s) => APPROVAL_STAGE_META[s].shortLabel)
                          .join(' & ')}
                      </p>
                    )}
                  </div>
                )}

                {loan.status === 'APPROVED' && (
                  <>
                    {canHandleHandoverAndReturn ? (
                      <button
                        onClick={() => {
                          setSelectedLoan(loan);
                          setActionError(null);
                          setHandoverForm({
                            handover_to_name: loan.borrower_name,
                            handover_to_nip: '',
                            handover_condition: 'BAIK',
                            notes: '',
                          });
                          setHandoverModalOpen(true);
                        }}
                        className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <PackageCheck className="w-4 h-4" />
                        <span>Verifikasi Penyerahan</span>
                      </button>
                    ) : (
                      <p className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-center">
                        Menunggu Staff Sarpras menyerahkan unit/kunci.
                      </p>
                    )}
                    <button
                      onClick={() => {
                        setSelectedLoan(loan);
                        setLetterModalOpen(true);
                      }}
                      className="w-full py-2 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-4 h-4 text-slate-500" />
                      <span>Cetak Surat Izin</span>
                    </button>
                  </>
                )}

                {loan.status === 'IN_USE' && (
                  <>
                    {canHandleHandoverAndReturn && (
                      <button
                        onClick={() => {
                          setSelectedLoan(loan);
                          setReturnModalOpen(true);
                          setActionError(null);
                        }}
                        className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Konfirmasi Pengembalian</span>
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setSelectedLoan(loan);
                        setLetterModalOpen(true);
                      }}
                      className="w-full py-2 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-4 h-4 text-slate-500" />
                      <span>Cetak Surat Izin</span>
                    </button>
                  </>
                )}

                {loan.status === 'RETURNED' && (
                  <button
                    onClick={() => {
                      setSelectedLoan(loan);
                      setLetterModalOpen(true);
                    }}
                    className="w-full py-2 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-slate-500" />
                    <span>Lihat Dokumen SK</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL 1: Persetujuan Sederhana (Kepala Sarpras / Kepala BAUK) */}
      {activeStage && selectedLoan && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">
                  {APPROVAL_STAGE_META[activeStage].label}
                </span>
                <h3 className="text-lg font-bold text-slate-900">Keputusan Persetujuan</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveStage(null);
                  setSelectedLoan(null);
                }}
                disabled={submitting}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold disabled:opacity-50"
              >
                Tutup
              </button>
            </div>

            {actionError && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            {user && !isOwnStage(user.role, activeStage) && (
              <CrossRoleWarning stage={activeStage} userName={user.name} />
            )}

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs space-y-1.5">
              <p className="font-mono font-bold text-blue-900">{selectedLoan.ticket_code}</p>
              <p className="font-bold text-slate-900">
                {selectedLoan.asset_name} ({selectedLoan.asset_code})
              </p>
              <p className="text-slate-600">
                Pemohon: {selectedLoan.borrower_name} ({selectedLoan.borrower_role})
              </p>
              <p className="text-slate-600">
                Jadwal: {selectedLoan.start_date} ({selectedLoan.start_time}) s/d {selectedLoan.end_date} (
                {selectedLoan.end_time})
              </p>
              <p className="text-slate-600">Keperluan: {selectedLoan.purpose}</p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Catatan / Disposisi (Opsional)</label>
              <textarea
                rows={2}
                placeholder="Tuliskan catatan atau alasan jika menolak..."
                value={approvalNotes}
                onChange={(e) => setApprovalNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleStageDecision('APPROVE')}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Setujui Peminjaman</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleStageDecision('REJECT')}
                className="py-3 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                <span>Tolak</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Verifikasi Penyerahan oleh Staff Sarpras */}
      {handoverModalOpen && selectedLoan && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                  Verifikasi Penyerahan Staff Sarpras
                </span>
                <h3 className="text-lg font-bold text-slate-900">Serah Terima Sarpras</h3>
              </div>
              <button
                type="button"
                onClick={() => setHandoverModalOpen(false)}
                disabled={submitting}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                Tutup
              </button>
            </div>

            {actionError && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100 text-xs space-y-1">
              <p className="font-mono font-bold text-emerald-900">{selectedLoan.ticket_code}</p>
              <p className="font-bold text-slate-900">{selectedLoan.asset_name}</p>
              <p className="text-slate-600">Pemohon: {selectedLoan.borrower_name}</p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Nama Penerima Unit / Kunci</label>
                <input
                  type="text"
                  value={handoverForm.handover_to_name}
                  onChange={(e) => setHandoverForm({ ...handoverForm, handover_to_name: e.target.value })}
                  placeholder="Nama pemohon / perwakilan yang mengambil"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">NIM / NIP Penerima (Opsional)</label>
                  <input
                    type="text"
                    value={handoverForm.handover_to_nip}
                    onChange={(e) => setHandoverForm({ ...handoverForm, handover_to_nip: e.target.value })}
                    placeholder="Opsional"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Kondisi Saat Diserahkan</label>
                  <select
                    value={handoverForm.handover_condition}
                    onChange={(e) => setHandoverForm({ ...handoverForm, handover_condition: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="BAIK">Baik</option>
                    <option value="RUSAK_RINGAN">Rusak Ringan</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Catatan Penyerahan (Opsional)</label>
                <textarea
                  rows={2}
                  placeholder="Contoh: Kunci, STNK, atau kabel lengkap diserahkan..."
                  value={handoverForm.notes}
                  onChange={(e) => setHandoverForm({ ...handoverForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleHandoverSubmit}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <PackageCheck className="w-4 h-4" />
              <span>Verifikasi &amp; Serahkan ke Pemohon</span>
            </button>
          </div>
        </div>
      )}

      {/* MODAL 3: Konfirmasi Pengembalian */}
      {returnModalOpen && selectedLoan && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">
                  Konfirmasi Pengembalian Staff Sarpras
                </span>
                <h3 className="text-lg font-bold text-slate-900">Pengecekan Pengembalian</h3>
              </div>
              <button
                onClick={() => setReturnModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                Tutup
              </button>
            </div>

            {actionError && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="space-y-3">
              <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={returnCheck.condition_ok}
                  onChange={(e) => setReturnCheck({ ...returnCheck, condition_ok: e.target.checked })}
                  className="w-4 h-4 text-emerald-600 rounded mt-0.5"
                />
                <span className="text-xs text-slate-800 font-medium">
                  Unit / ruangan / perlengkapan kembali lengkap dan dalam kondisi baik.
                </span>
              </label>

              <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={returnCheck.cleanliness_ok}
                  onChange={(e) => setReturnCheck({ ...returnCheck, cleanliness_ok: e.target.checked })}
                  className="w-4 h-4 text-emerald-600 rounded mt-0.5"
                />
                <span className="text-xs text-slate-800 font-medium">
                  Kebersihan dan kerapian terjaga, kunci/perlengkapan sudah diterima petugas.
                </span>
              </label>
            </div>

            {selectedLoan.asset_id && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={returnCheck.create_maintenance_ticket}
                    onChange={(e) =>
                      setReturnCheck({ ...returnCheck, create_maintenance_ticket: e.target.checked })
                    }
                    className="w-4 h-4 text-amber-600 rounded"
                  />
                  <span className="text-xs font-bold text-amber-900">
                    Ada Kerusakan? Buat Tiket Perawatan (Maintenance)
                  </span>
                </label>

                {returnCheck.create_maintenance_ticket && (
                  <input
                    type="text"
                    placeholder="Uraian kerusakan..."
                    value={returnCheck.maintenance_description}
                    onChange={(e) =>
                      setReturnCheck({ ...returnCheck, maintenance_description: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Catatan Pengembalian (Opsional)</label>
              <textarea
                rows={2}
                placeholder="Catatan kondisi akhir saat dikembalikan..."
                value={returnCheck.notes}
                onChange={(e) => setReturnCheck({ ...returnCheck, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleReturnSubmit}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Konfirmasi Pengembalian &amp; Buka Unit</span>
            </button>
          </div>
        </div>
      )}

      {selectedLoan && (
        <OfficialLetterModal
          loan={selectedLoan}
          isOpen={letterModalOpen}
          onClose={() => {
            setLetterModalOpen(false);
            setSelectedLoan(null);
          }}
        />
      )}
    </div>
  );
}

export default function PeminjamanPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-slate-500">Memuat meja peminjaman...</div>}>
      <PeminjamanContent />
    </Suspense>
  );
}

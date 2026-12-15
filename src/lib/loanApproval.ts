/**
 * Alur persetujuan peminjaman yang disederhanakan:
 *
 * 1. Pengajuan masuk dengan status `PENDING_APPROVAL`.
 * 2. Kepala Sarpras dan Kepala BAUK (role `KEPALA_ADMIN_UMUM`) menyetujui
 *    secara paralel tanpa saling menunggu urutan.
 * 3. Jika salah satu menolak -> status langsung `REJECTED`.
 * 4. Jika kedua pimpinan menyetujui -> status menjadi `APPROVED` (Siap Diserahkan).
 * 5. Staff Sarpras memverifikasi penyerahan barang/unit/kunci -> status menjadi `IN_USE`.
 * 6. Staff Sarpras mengonfirmasi pengembalian -> status menjadi `RETURNED`.
 *
 * File ini murni logika sehingga aman dipakai di server maupun client component.
 */

export type ApprovalStage = 'head' | 'admin_umum';

export const APPROVAL_STAGES: readonly ApprovalStage[] = ['head', 'admin_umum'];

export const TOTAL_APPROVAL_STAGES = APPROVAL_STAGES.length;

export type ApprovalRole = 'KEPALA_SARPRAS' | 'KEPALA_ADMIN_UMUM';

export interface ApprovalStageMeta {
  /** Nama lengkap untuk judul modal dan label antrean. */
  label: string;
  /** Nama pendek untuk chip tanda tangan. */
  shortLabel: string;
  role: ApprovalRole;
  /** Nama endpoint yang menangani tahap ini. */
  endpoint: string;
  atField: string;
  byField: string;
  notesField: string;
  checklistField: string;
}

export const APPROVAL_STAGE_META: Record<ApprovalStage, ApprovalStageMeta> = {
  head: {
    label: 'Persetujuan Kepala Sarpras',
    shortLabel: 'Kepala Sarpras',
    role: 'KEPALA_SARPRAS',
    endpoint: 'head-approve',
    atField: 'head_approved_at',
    byField: 'head_approved_by',
    notesField: 'head_notes',
    checklistField: 'head_checklist',
  },
  admin_umum: {
    label: 'Persetujuan Kepala BAUK',
    shortLabel: 'Kepala BAUK',
    role: 'KEPALA_ADMIN_UMUM',
    endpoint: 'admin-approve',
    atField: 'admin_umum_approved_at',
    byField: 'admin_umum_approved_by',
    notesField: 'admin_umum_notes',
    checklistField: 'admin_umum_checklist',
  },
};

/** Status tunggal tempat pengajuan menunggu tanda tangan Kepala Sarpras & Kepala BAUK. */
export const APPROVAL_STATUS = 'PENDING_APPROVAL';

/** Status lama masih mungkin tersimpan pada database yang belum dimigrasi. */
export const LEGACY_PENDING_STATUSES = [
  'PENDING_STAFF',
  'PENDING_HEAD',
  'PENDING_ADMIN_UMUM',
] as const;

export const PENDING_APPROVAL_STATUSES: string[] = [APPROVAL_STATUS, ...LEGACY_PENDING_STATUSES];

/** Status peminjaman yang masih aktif/belum dikembalikan sehingga memblokir peminjaman ulang. */
export const BLOCKING_LOAN_STATUSES: string[] = [
  APPROVAL_STATUS,
  ...LEGACY_PENDING_STATUSES,
  'APPROVED',
  'IN_USE',
];

export interface ApprovalSnapshot {
  status?: string | null;
  head_approved_at?: string | null;
  head_approved_by?: string | null;
  admin_umum_approved_at?: string | null;
  admin_umum_approved_by?: string | null;
}

export function isPendingApproval(status?: string | null): boolean {
  return !!status && PENDING_APPROVAL_STATUSES.includes(status);
}

export function hasStageSigned(loan: ApprovalSnapshot | null | undefined, stage: ApprovalStage): boolean {
  if (!loan) return false;
  const meta = APPROVAL_STAGE_META[stage];
  return Boolean(loan[meta.atField as keyof ApprovalSnapshot] && loan[meta.byField as keyof ApprovalSnapshot]);
}

export function countApprovals(loan: ApprovalSnapshot | null | undefined): number {
  return APPROVAL_STAGES.filter((stage) => hasStageSigned(loan, stage)).length;
}

export function isFullyApproved(loan: ApprovalSnapshot | null | undefined): boolean {
  return countApprovals(loan) === TOTAL_APPROVAL_STAGES;
}

export function awaitingStages(loan: ApprovalSnapshot | null | undefined): ApprovalStage[] {
  return APPROVAL_STAGES.filter((stage) => !hasStageSigned(loan, stage));
}

/** Tahap yang menjadi kewenangan utama sebuah role. */
export function stageForRole(role?: string | null): ApprovalStage | null {
  if (!role) return null;
  const found = APPROVAL_STAGES.find((stage) => APPROVAL_STAGE_META[stage].role === role);
  return found ?? null;
}

/**
 * Kewenangan persetujuan pimpinan:
 * - Kepala Sarpras (`KEPALA_SARPRAS`) menandatangani tahap `head`.
 * - Kepala BAUK (`KEPALA_ADMIN_UMUM`) menandatangani tahap `admin_umum`.
 * - `ADMIN` dapat menutupi kedua tahap sebagai cadangan.
 */
export function canSignStage(role?: string | null, stage?: ApprovalStage | null): boolean {
  if (!role || !stage) return false;
  if (role === 'ADMIN') return true;
  return APPROVAL_STAGE_META[stage].role === role;
}

/** True bila tahap tersebut milik role pengguna sendiri, bukan lewat kewenangan ADMIN. */
export function isOwnStage(role?: string | null, stage?: ApprovalStage | null): boolean {
  if (!role || !stage) return false;
  return APPROVAL_STAGE_META[stage].role === role;
}

/** Daftar tahap yang boleh ditangani oleh role tersebut. Kosong berarti tidak berwenang. */
export function signableStages(role?: string | null): ApprovalStage[] {
  return APPROVAL_STAGES.filter((stage) => canSignStage(role, stage));
}

export const APPROVER_ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Administrator',
  STAFF_SARPRAS: 'Staff Sarpras',
  KEPALA_SARPRAS: 'Kepala Sarpras',
  KEPALA_ADMIN_UMUM: 'Kepala BAUK',
};

/** Pesan penolakan kewenangan yang dipakai oleh endpoint persetujuan pimpinan. */
export function forbiddenStageMessage(stage: ApprovalStage) {
  const stageLabel = APPROVAL_STAGE_META[stage].label;
  const ownerLabel = APPROVER_ROLE_LABEL[APPROVAL_STAGE_META[stage].role];
  return `Akses ditolak. ${stageLabel} hanya bisa diisi oleh ${ownerLabel}.`;
}

/** Ringkasan progres tanda tangan, mis. "1 dari 2 persetujuan". */
export function approvalProgressLabel(loan: ApprovalSnapshot | null | undefined): string {
  const done = countApprovals(loan);
  return `${done} dari ${TOTAL_APPROVAL_STAGES} persetujuan`;
}

/** Normalisasi identitas ruangan agar pengecekan blokir sebelum RETURNED konsisten. */
export function normalizeRoomKey(building?: string | null, roomName?: string | null): string | null {
  const b = (building || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const r = (roomName || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!b || !r) return null;
  return `${b}::${r}`;
}

import { getCurrentUser } from '@/lib/auth';
import {
  APPROVAL_STAGES,
  APPROVER_ROLE_LABEL,
  canSignStage,
  forbiddenStageMessage,
} from '@/lib/loanApproval';
import {
  ApprovalError,
  applyStageDecision,
  ensurePendingApproval,
  findLoanByTicket,
} from '@/lib/loanApprovalServer';
import { NextRequest, NextResponse } from 'next/server';

interface Params {
  params: Promise<{ ticket: string }>;
}

const STAGE = 'head' as const;

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user || !canSignStage(user.role, STAGE)) {
      return NextResponse.json({ error: forbiddenStageMessage(STAGE) }, { status: 403 });
    }

    const { ticket } = await params;
    const body = await req.json().catch(() => ({}));
    const { action, notes } = body;

    const loan = await findLoanByTicket(ticket);
    ensurePendingApproval(loan);

    const result = await applyStageDecision(
      loan,
      {
        action: action === 'REJECT' ? 'REJECT' : 'APPROVE',
        notes,
        checklist: {
          approved: action !== 'REJECT',
          notes: typeof notes === 'string' ? notes : '',
        },
        atField: 'head_approved_at',
        byField: 'head_approved_by',
        notesField: 'head_notes',
        checklistField: 'head_checklist',
      },
      user.name
    );

    const actorLabel = APPROVER_ROLE_LABEL[user.role] || user.role;
    return NextResponse.json({
      success: true,
      message:
        action === 'REJECT'
          ? `Pengajuan ditolak oleh ${actorLabel}.`
          : result.isFullyApproved
          ? 'Persetujuan Kepala Sarpras dan Kepala BAUK lengkap. Menunggu penyerahan oleh Staff Sarpras.'
          : `Persetujuan dicatat atas nama ${actorLabel}. Menunggu ${APPROVAL_STAGES.length - result.signedCount} persetujuan lagi.`,
      loan: result.loan,
    });
  } catch (err: unknown) {
    if (err instanceof ApprovalError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('Head approve error:', err);
    return NextResponse.json({ error: 'Gagal memproses persetujuan Kepala Sarpras' }, { status: 500 });
  }
}

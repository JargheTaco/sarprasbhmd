import { isMissingColumn } from '@/lib/assetTypes';
import { getCurrentUser } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

interface Params {
  params: Promise<{ ticket: string }>;
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== 'STAFF_SARPRAS' && user.role !== 'ADMIN')) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Staff Sarpras atau Administrator yang dapat memverifikasi penyerahan.' },
        { status: 403 }
      );
    }

    const { ticket } = await params;

    const body = await req.json().catch(() => ({}));
    const handoverToName = typeof body.handover_to_name === 'string' ? body.handover_to_name.trim() : '';
    const handoverToNip = typeof body.handover_to_nip === 'string' ? body.handover_to_nip.trim() : '';
    const handoverCondition = ['BAIK', 'RUSAK_RINGAN', 'RUSAK_BERAT'].includes(body.handover_condition)
      ? body.handover_condition
      : 'BAIK';
    const staffNotes = typeof body.notes === 'string' ? body.notes.trim() : '';

    if (handoverToName && handoverToName.length > 120) {
      return NextResponse.json({ error: 'Nama penerima terlalu panjang' }, { status: 400 });
    }

    interface LoanRow {
      id: string;
      status: string;
      asset_id: string | null;
      borrower_name: string;
    }

    const { data: loans, error: findError } = await supabaseAdmin
      .from('loan_requests')
      .select('id, status, asset_id, borrower_name')
      .or(`ticket_code.eq.${ticket},id.eq.${ticket}`)
      .limit(1);
    if (findError) throw findError;
    const loan = loans?.[0] as LoanRow | undefined;

    if (!loan) {
      return NextResponse.json({ error: 'Peminjaman tidak ditemukan' }, { status: 404 });
    }

    if (loan.status !== 'APPROVED') {
      return NextResponse.json(
        { error: 'Hanya peminjaman berstatus "Disetujui (APPROVED)" yang dapat diverifikasi penyerahannya' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();

    const basePayload: Record<string, unknown> = {
      status: 'IN_USE',
      picked_up_at: now,
      staff_verified_at: now,
      staff_verified_by: user.name,
      staff_notes: staffNotes || 'Penyerahan sarpras telah diverifikasi oleh Staff Sarpras.',
    };

    const fullPayload: Record<string, unknown> = {
      ...basePayload,
      handover_to_name: handoverToName || loan.borrower_name,
      handover_condition: handoverCondition,
    };
    if (handoverToNip) fullPayload.handover_to_nip = handoverToNip;

    let { error: loanError } = await supabaseAdmin
      .from('loan_requests')
      .update(fullPayload)
      .eq('id', loan.id);

    if (loanError && isMissingColumn(loanError)) {
      console.warn('Kolom serah terima (handover_*) belum tersedia, diteruskan dengan kolom standar.');
      const retry = await supabaseAdmin
        .from('loan_requests')
        .update(basePayload)
        .eq('id', loan.id);
      loanError = retry.error;
    }
    if (loanError) throw loanError;

    const { data: additionalItems, error: itemError } = await supabaseAdmin
      .from('loan_request_items')
      .select('asset_id')
      .eq('loan_request_id', loan.id);
    if (itemError && itemError.code !== '42P01') throw itemError;

    const assetIds = [loan.asset_id, ...(additionalItems || []).map((item) => item.asset_id)].filter(
      (id): id is string => typeof id === 'string' && id.length > 0
    );
    if (assetIds.length > 0) {
      const { error: assetError } = await supabaseAdmin.from('assets')
        .update({ status: 'DIPINJAM' })
        .in('id', assetIds);
      if (assetError) throw assetError;
    }

    const { data: updated, error: fetchError } = await supabaseAdmin.from('loan_requests').select('*').eq('id', loan.id).single();
    if (fetchError) throw fetchError;

    return NextResponse.json({
      success: true,
      message: 'Penyerahan sarpras diverifikasi. Status: Sedang Dipinjam.',
      loan: updated,
    });
  } catch (err: unknown) {
    console.error('Dispatch error:', err);
    return NextResponse.json({ error: 'Gagal memproses verifikasi penyerahan sarpras' }, { status: 500 });
  }
}

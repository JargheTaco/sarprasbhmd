import { extractEquipmentFromLoan, formatLoanSummaryTitle } from '@/lib/loanEquipment';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

interface Params {
  params: Promise<{ ticket: string }>;
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { ticket } = await params;

    const { data: rows, error } = await supabaseAdmin
      .from('loan_requests')
      .select('*, assets(name, code, category, location, specs, condition)')
      .or(`ticket_code.eq.${ticket},id.eq.${ticket}`)
      .limit(1);
    if (error) throw error;

    const row = rows?.[0];
    if (!row) {
      return NextResponse.json(
        { error: `Pengajuan peminjaman dengan kode/ID ${ticket} tidak ditemukan` },
        { status: 404 }
      );
    }

    const { data: itemRows, error: itemError } = await supabaseAdmin
      .from('loan_request_items')
      .select('assets(name, code, category, location, specs, condition)')
      .eq('loan_request_id', row.id);
    if (itemError && itemError.code !== '42P01') throw itemError;

    const itemAssets = (itemRows || []).map((item) => item.assets?.[0]).filter(Boolean) as Array<{
      name?: string;
      code?: string;
      category?: string;
      location?: string;
      specs?: string;
      condition?: string;
    }>;

    const { equipmentText, cleanPurpose } = extractEquipmentFromLoan(row);
    const mainAsset = row.assets || row.asset_snapshot;
    const summary = formatLoanSummaryTitle({
      asset_id: row.asset_id,
      assets: mainAsset,
      itemAssets,
      room_building: row.room_building,
      room_name: row.room_name,
      equipmentText,
    });

    const loan = {
      ...row,
      purpose: cleanPurpose,
      equipment_items: equipmentText || null,
      asset_items: [...(mainAsset ? [mainAsset] : []), ...itemAssets],
      asset_name: summary.asset_name,
      asset_code: summary.asset_code,
      asset_category: summary.asset_category,
      asset_location: summary.asset_location,
      asset_specs: mainAsset?.specs,
      asset_condition: mainAsset?.condition,
      assets: undefined,
    };

    return NextResponse.json({ success: true, loan });
  } catch (err: unknown) {
    console.error('Get loan by ticket error:', err);
    return NextResponse.json(
      { error: 'Gagal memuat detail pengajuan peminjaman' },
      { status: 500 }
    );
  }
}

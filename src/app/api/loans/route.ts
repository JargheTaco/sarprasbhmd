import { isLoanableAsset, isMissingColumn } from '@/lib/assetTypes';
import { BLOCKING_LOAN_STATUSES, normalizeRoomKey } from '@/lib/loanApproval';
import {
  appendEquipmentTag,
  extractEquipmentFromLoan,
  formatLoanSummaryTitle,
  normalizeEquipmentText,
} from '@/lib/loanEquipment';
import { assertSupabaseConfigured, supabaseAdmin, supabaseConfigErrorMessage } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

interface RawLoanRow {
  id: string;
  ticket_code: string;
  borrower_name: string;
  borrower_id: string;
  borrower_role: string;
  borrower_phone: string;
  borrower_email?: string | null;
  asset_id?: string | null;
  room_building?: string | null;
  room_name?: string | null;
  equipment_items?: string | null;
  purpose: string;
  status: string;
  asset_snapshot?: {
    name?: string | null;
    code?: string | null;
    category?: string | null;
    location?: string | null;
    specs?: string | null;
  } | null;
  assets?: {
    name?: string | null;
    code?: string | null;
    category?: string | null;
    location?: string | null;
    specs?: string | null;
  } | null;
  [key: string]: unknown;
}

export async function GET(req: NextRequest) {
  try {
    assertSupabaseConfigured();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const assetId = searchParams.get('asset_id');
    const category = searchParams.get('category');
    const q = searchParams.get('q');

    let query = supabaseAdmin.from('loan_requests').select('*, assets(name, code, category, location, specs)');

    if (status && status !== 'ALL') {
      query = query.eq('status', status);
    }

    if (assetId) {
      query = query.eq('asset_id', assetId);
    }

    if (q) {
      query = query.or(
        `ticket_code.ilike.%${q}%,borrower_name.ilike.%${q}%,borrower_id.ilike.%${q}%,borrower_phone.ilike.%${q}%,purpose.ilike.%${q}%,room_name.ilike.%${q}%`
      );
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;

    const rows = (data || []) as RawLoanRow[];
    const loanIds = rows.map((loan) => loan.id);
    const { data: itemRows, error: itemError } =
      loanIds.length > 0
        ? await supabaseAdmin
            .from('loan_request_items')
            .select('loan_request_id, assets(name, code, category, location, specs)')
            .in('loan_request_id', loanIds)
        : { data: [], error: null };
    if (itemError && itemError.code !== '42P01') throw itemError;

    const loans = rows
      .map((loan) => {
        const mainAsset = loan.assets || loan.asset_snapshot;
        const itemAssets = (itemRows || [])
          .filter((item) => item.loan_request_id === loan.id)
          .map((item) => item.assets?.[0])
          .filter(Boolean) as Array<{ name?: string; code?: string; category?: string; location?: string; specs?: string }>;

        const { equipmentText, cleanPurpose } = extractEquipmentFromLoan(loan);
        const summary = formatLoanSummaryTitle({
          asset_id: loan.asset_id,
          assets: mainAsset,
          itemAssets,
          room_building: loan.room_building,
          room_name: loan.room_name,
          equipmentText,
        });

        return {
          ...loan,
          purpose: cleanPurpose,
          equipment_items: equipmentText || null,
          asset_items: [...(mainAsset ? [mainAsset] : []), ...itemAssets],
          asset_name: summary.asset_name,
          asset_code: summary.asset_code,
          asset_category: summary.asset_category,
          asset_location: summary.asset_location,
          asset_specs: mainAsset?.specs,
          assets: undefined,
        };
      })
      .filter((loan) => !category || category === 'ALL' || loan.asset_category === category);

    return NextResponse.json({ success: true, loans });
  } catch (err: unknown) {
    console.error('Fetch loans error:', err);
    const message =
      err instanceof Error && err.message.includes('Supabase belum dikonfigurasi')
        ? supabaseConfigErrorMessage
        : 'Gagal memuat data peminjaman';
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

// PUBLIC SUBMISSION - NO LOGIN REQUIRED
export async function POST(req: NextRequest) {
  try {
    assertSupabaseConfigured();
    const body = await req.json();
    const {
      borrower_name,
      borrower_id,
      borrower_role,
      borrower_phone,
      borrower_email,
      asset_id,
      start_date,
      start_time,
      end_date,
      end_time,
      purpose,
      destination,
      driver_needed,
      driver_name,
      attachment_url,
      room_building,
      room_name,
      equipment_items,
    } = body;

    const equipmentText = normalizeEquipmentText(equipment_items);
    const hasVehicle = Boolean(typeof asset_id === 'string' && asset_id.trim());
    const hasRoom = Boolean(
      typeof room_building === 'string' &&
        room_building.trim() &&
        typeof room_name === 'string' &&
        room_name.trim()
    );
    const hasEquipment = Boolean(equipmentText);
    const driverNeeded = Boolean(driver_needed);
    const driverName = typeof driver_name === 'string' ? driver_name.trim() : '';

    if (driverNeeded && hasVehicle && !driverName) {
      return NextResponse.json({ error: 'Nama sopir wajib diisi jika memerlukan sopir.' }, { status: 400 });
    }

    if (
      !borrower_name ||
      !borrower_id ||
      !borrower_phone ||
      (!hasVehicle && !hasRoom && !hasEquipment) ||
      !start_date ||
      !start_time ||
      !end_date ||
      !end_time ||
      !purpose
    ) {
      return NextResponse.json(
        { error: 'Mohon lengkapi seluruh kolom formulir dan pilih sarpras/ruangan/perlengkapan yang dipinjam' },
        { status: 400 }
      );
    }

    const startIso = `${start_date} ${start_time}`;
    const endIso = `${end_date} ${end_time}`;
    if (startIso >= endIso) {
      return NextResponse.json(
        { error: 'Waktu selesai peminjaman harus lebih akhir dari waktu mulai' },
        { status: 400 }
      );
    }

    // 1. Jika meminjam Kendaraan (disimpan di tabel assets): cek ketersediaan & kunci sampai RETURNED
    interface AssetCheck {
      id: string;
      name: string;
      category: string;
      location: string;
      specs: string | null;
      condition: string;
      status: string;
      asset_type?: string | null;
    }

    let vehicleAsset: AssetCheck | null = null;
    if (hasVehicle) {
      const selected = await supabaseAdmin
        .from('assets')
        .select('id, name, category, location, specs, condition, status, asset_type')
        .eq('id', asset_id)
        .maybeSingle<AssetCheck>();

      if (selected.error && isMissingColumn(selected.error)) {
        const legacy = await supabaseAdmin
          .from('assets')
          .select('id, name, category, location, specs, condition, status')
          .eq('id', asset_id)
          .maybeSingle<AssetCheck>();
        if (legacy.error) throw legacy.error;
        vehicleAsset = legacy.data;
      } else {
        if (selected.error) throw selected.error;
        vehicleAsset = selected.data;
      }

      if (!vehicleAsset) {
        return NextResponse.json({ error: 'Kendaraan yang dipilih tidak ditemukan' }, { status: 404 });
      }

      if (!isLoanableAsset(vehicleAsset) && vehicleAsset.category !== 'VEHICLE') {
        return NextResponse.json(
          { error: 'Unit yang dipilih bukan sarana peminjaman kendaraan.' },
          { status: 400 }
        );
      }

      if (vehicleAsset.status !== 'TERSEDIA' || vehicleAsset.condition === 'RUSAK_BERAT') {
        return NextResponse.json(
          { error: `Kendaraan (${vehicleAsset.name}) sedang tidak tersedia untuk dipinjam.` },
          { status: 400 }
        );
      }

      // Kunci total: kendaraan tidak boleh dipinjam lagi selama masih ada tiket yang belum RETURNED/REJECTED
      const { data: activeVehicleLoans, error: vehicleConflictError } = await supabaseAdmin
        .from('loan_requests')
        .select('ticket_code, status')
        .eq('asset_id', asset_id)
        .in('status', BLOCKING_LOAN_STATUSES)
        .limit(1);
      if (vehicleConflictError) throw vehicleConflictError;

      const blockingVehicle = activeVehicleLoans?.[0];
      if (blockingVehicle) {
        return NextResponse.json(
          {
            error: `Kendaraan (${vehicleAsset.name}) masih berada dalam peminjaman aktif (${blockingVehicle.ticket_code}) dan belum dikembalikan. Tidak dapat dipinjam lagi sebelum ada konfirmasi pengembalian.`,
          },
          { status: 409 }
        );
      }
    }

    // 2. Jika meminjam Ruangan / Gedung: tidak di database aset, tapi terkunci sampai RETURNED
    if (hasRoom) {
      const targetKey = normalizeRoomKey(room_building, room_name);
      const { data: activeRooms, error: roomConflictError } = await supabaseAdmin
        .from('loan_requests')
        .select('ticket_code, room_building, room_name, status')
        .in('status', BLOCKING_LOAN_STATUSES)
        .not('room_building', 'is', null)
        .not('room_name', 'is', null);
      if (roomConflictError) throw roomConflictError;

      const blockingRoom = (activeRooms || []).find(
        (row) => normalizeRoomKey(row.room_building, row.room_name) === targetKey
      );
      if (blockingRoom) {
        return NextResponse.json(
          {
            error: `${room_building} (${room_name.trim()}) masih berada dalam peminjaman aktif (${blockingRoom.ticket_code}) dan belum dikembalikan. Tidak dapat dipinjam lagi sebelum ada konfirmasi pengembalian.`,
          },
          { status: 409 }
        );
      }
    }

    // Generate unique friendly ticket code: SARPRAS-YYYY-XXXX
    const currentYear = new Date().getFullYear();
    const { count, error: countError } = await supabaseAdmin
      .from('loan_requests')
      .select('id', { count: 'exact', head: true })
      .like('ticket_code', `SARPRAS-${currentYear}-%`);
    if (countError) throw countError;

    const sequence = ((count || 0) + 1).toString().padStart(4, '0');
    const ticketCode = `SARPRAS-${currentYear}-${sequence}`;
    const id = `loan_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const baseInsertPayload = {
      id,
      ticket_code: ticketCode,
      borrower_name: String(borrower_name).trim(),
      borrower_id: String(borrower_id).trim(),
      borrower_role: borrower_role || 'Mahasiswa',
      borrower_phone: String(borrower_phone).trim(),
      borrower_email: borrower_email ? String(borrower_email).trim() : null,
      asset_id: hasVehicle ? asset_id : null,
      room_building: hasRoom ? String(room_building).trim() : null,
      room_name: hasRoom ? String(room_name).trim() : null,
      start_date,
      start_time,
      end_date,
      end_time,
      purpose: String(purpose).trim(),
      destination: destination ? String(destination).trim() : null,
      driver_needed: driverNeeded && hasVehicle,
      driver_name: driverNeeded && hasVehicle ? driverName : null,
      attachment_url: attachment_url ? String(attachment_url).trim() : null,
      status: 'PENDING_APPROVAL',
      created_at: now,
    };

    let { error: insertError } = await supabaseAdmin.from('loan_requests').insert({
      ...baseInsertPayload,
      equipment_items: hasEquipment ? equipmentText : null,
    });

    // Jika kolom equipment_items belum ada di Supabase, simpan tag perlengkapan di kolom purpose.
    if (insertError && isMissingColumn(insertError)) {
      const retry = await supabaseAdmin.from('loan_requests').insert({
        ...baseInsertPayload,
        purpose: hasEquipment ? appendEquipmentTag(String(purpose).trim(), equipmentText) : String(purpose).trim(),
      });
      insertError = retry.error;
    }
    if (insertError) throw insertError;

    const { data: createdRow, error: createdError } = await supabaseAdmin
      .from('loan_requests')
      .select('*, assets(name, code, category, location, specs)')
      .eq('id', id)
      .single();
    if (createdError) throw createdError;

    const { equipmentText: savedEquipment, cleanPurpose } = extractEquipmentFromLoan(createdRow);
    const summary = formatLoanSummaryTitle({
      asset_id: createdRow.asset_id,
      assets: createdRow.assets,
      room_building: createdRow.room_building,
      room_name: createdRow.room_name,
      equipmentText: savedEquipment,
    });

    return NextResponse.json({
      success: true,
      ticket_code: ticketCode,
      loan: {
        ...createdRow,
        purpose: cleanPurpose,
        equipment_items: savedEquipment || null,
        asset_name: summary.asset_name,
        asset_code: summary.asset_code,
        asset_category: summary.asset_category,
        asset_location: summary.asset_location,
        assets: undefined,
      },
      message: 'Pengajuan peminjaman berhasil dikirim. Simpan kode tiket untuk pelacakan.',
    });
  } catch (err: unknown) {
    console.error('Submit loan error:', err);
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      err.code === 'PGRST204' &&
      'message' in err &&
      typeof err.message === 'string' &&
      err.message.includes("'driver_name'")
    ) {
      return NextResponse.json(
        {
          error:
            'Kolom driver_name belum tersedia di Supabase. Jalankan supabase-migrations/20261216_loan_driver_name.sql di Supabase SQL Editor.',
        },
        { status: 503 }
      );
    }
    const message =
      err instanceof Error && err.message.includes('Supabase belum dikonfigurasi')
        ? supabaseConfigErrorMessage
        : 'Terjadi kegagalan server saat memproses pengajuan peminjaman';
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

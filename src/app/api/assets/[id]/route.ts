import {
  getSuggestedAssetType,
  isAssetType,
  isMissingColumn,
  withoutAssetType,
} from '@/lib/assetTypes';
import { AssetDeletionMigrationError, deleteAssetsPreservingHistory } from '@/lib/assetDeletion';
import { getCurrentUser } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';

interface Params {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const { data: asset, error } = await supabaseAdmin.from('assets').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!asset) {
      return NextResponse.json({ error: 'Aset tidak ditemukan' }, { status: 404 });
    }
    return NextResponse.json({ success: true, asset });
  } catch (err: unknown) {
    console.error('Get asset error:', err);
    return NextResponse.json({ error: 'Gagal mengambil detail aset' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== 'ADMIN' && user.role !== 'STAFF_SARPRAS')) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Petugas/Admin yang dapat mengubah aset.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await req.json();
    const {
      code: rawCode,
      name,
      category,
      building,
      room,
      location,
      condition,
      status,
      specs,
      capacity,
      asset_type,
      purchase_year,
      purchase_date,
      purchase_price,
      depreciation_rate,
      depreciation_previous,
      depreciation_current,
      book_value,
      funding_source,
    } = body;
    const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';

    if (!code || !name || !category || !building || !room) {
      return NextResponse.json(
        { error: 'Kode, Nama, Kategori, Gedung, dan Ruang aset wajib diisi' },
        { status: 400 }
      );
    }

    if (asset_type !== undefined && !isAssetType(asset_type)) {
      return NextResponse.json({ error: 'Pilihan simpan aset tidak valid' }, { status: 400 });
    }

    const { data: loaded, error: existingError } = await supabaseAdmin
      .from('assets')
      .select('id, asset_type')
      .eq('id', id)
      .maybeSingle();
    let existing = loaded as { id: string; asset_type?: string | null } | null;

    if (existingError && isMissingColumn(existingError)) {
      const fallback = await supabaseAdmin.from('assets').select('id').eq('id', id).maybeSingle();
      if (fallback.error) throw fallback.error;
      existing = fallback.data as { id: string } | null;
    } else if (existingError) {
      throw existingError;
    }

    if (!existing) {
      return NextResponse.json({ error: 'Aset tidak ditemukan' }, { status: 404 });
    }

    const { data: duplicate, error: duplicateError } = await supabaseAdmin
      .from('assets')
      .select('id')
      .eq('code', code)
      .neq('id', id)
      .maybeSingle();
    if (duplicateError) throw duplicateError;
    if (duplicate) {
      return NextResponse.json(
        { error: `Kode aset ${code} sudah digunakan oleh aset lain` },
        { status: 409 }
      );
    }

    const assetType = isAssetType(asset_type)
      ? asset_type
      : isAssetType(existing?.asset_type)
        ? existing.asset_type
        : getSuggestedAssetType(category);

    const payload = {
      code,
      name,
      category,
      building,
      room,
      location: location || `${building} - ${room}`,
      condition,
      status,
      specs: specs || null,
      capacity: Number(capacity) || 1,
      asset_type: assetType,
      purchase_year: Number(purchase_year) || new Date().getFullYear(),
      purchase_date: purchase_date || null,
      purchase_price: Number(purchase_price) || 0,
      depreciation_rate: Number(depreciation_rate) || 10,
      depreciation_previous: Number(depreciation_previous) || 0,
      depreciation_current: Number(depreciation_current) || 0,
      book_value: Number(book_value) || 0,
      funding_source: funding_source || 'YPTSH',
    };

    let { error: updateError } = await supabaseAdmin.from('assets').update(payload).eq('id', id);
    if (updateError && isMissingColumn(updateError)) {
      const retry = await supabaseAdmin.from('assets').update(withoutAssetType(payload)).eq('id', id);
      updateError = retry.error;
    }
    if (updateError) throw updateError;

    const { data: updated, error: fetchError } = await supabaseAdmin.from('assets').select('*').eq('id', id).single();
    if (fetchError) throw fetchError;
    return NextResponse.json({ success: true, asset: updated });
  } catch (err: unknown) {
    console.error('Update asset error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui data aset' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Hanya Admin yang dapat menghapus data aset' },
        { status: 403 }
      );
    }

    const { id } = await params;

    const result = await deleteAssetsPreservingHistory([id]);
    if (!result.success) {
      return NextResponse.json(
        { error: result.message },
        { status: result.code === 'ACTIVE_LOAN' ? 409 : 400 }
      );
    }

    return NextResponse.json({ success: true, message: 'Aset berhasil dihapus' });
  } catch (err: unknown) {
    console.error('Delete asset error:', err);
    if (err instanceof AssetDeletionMigrationError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json({ error: 'Gagal menghapus aset' }, { status: 500 });
  }
}


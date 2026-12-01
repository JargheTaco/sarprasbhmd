import { getCurrentUser } from '@/lib/auth';
import { normalizeSheetAsset } from '@/lib/sheetsInventory';
import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function getAppsScriptConfig() {
  const url = (
    process.env.GOOGLE_APPS_SCRIPT_URL ||
    process.env.NEXT_PUBLIC_GOOGLE_APPS_SCRIPT_URL ||
    ''
  ).trim();
  const secretKey = (process.env.GOOGLE_APPS_SCRIPT_SECRET_KEY || '').trim();
  return { url, secretKey };
}

export async function GET() {
  try {
    const { url } = getAppsScriptConfig();
    if (!url) {
      return NextResponse.json({
        success: true,
        configured: false,
        assets: [],
        message:
          'URL Google Apps Script (GOOGLE_APPS_SCRIPT_URL) belum diatur pada environment server.',
      });
    }

    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
      headers: {
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      throw new Error(`Apps Script merespons status HTTP ${res.status}`);
    }

    const text = await res.text();
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(
        'Respons dari Google Apps Script bukan JSON valid. Pastikan Deployment Web App diset "Who has access: Anyone".'
      );
    }

    if (json.success === false) {
      return NextResponse.json(
        {
          success: false,
          configured: true,
          error: String(json.error || 'Apps Script mengembalikan error'),
          assets: [],
        },
        { status: 502 }
      );
    }

    const rawRows = Array.isArray(json.data)
      ? json.data
      : Array.isArray(json.assets)
      ? json.assets
      : Array.isArray(json)
      ? json
      : [];

    const assets = rawRows.map((row, idx) =>
      normalizeSheetAsset((row || {}) as Record<string, unknown>, idx)
    );

    return NextResponse.json({
      success: true,
      configured: true,
      total: assets.length,
      fetched_at: json.fetched_at || new Date().toISOString(),
      assets,
    });
  } catch (err: unknown) {
    console.error('Fetch Google Sheets assets error:', err);
    return NextResponse.json(
      {
        success: false,
        configured: true,
        assets: [],
        error:
          err instanceof Error
            ? err.message
            : 'Gagal mengambil data dari Google Apps Script',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user || (user.role !== 'ADMIN' && user.role !== 'STAFF_SARPRAS')) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya Admin atau Staff Sarpras yang dapat mengubah data.' },
        { status: 403 }
      );
    }

    const { url, secretKey } = getAppsScriptConfig();
    if (!url) {
      return NextResponse.json(
        { error: 'GOOGLE_APPS_SCRIPT_URL belum dikonfigurasi di server.' },
        { status: 503 }
      );
    }
    if (!secretKey) {
      return NextResponse.json(
        { error: 'GOOGLE_APPS_SCRIPT_SECRET_KEY belum dikonfigurasi di server.' },
        { status: 503 }
      );
    }

    const body = await req.json();
    const action = String(body.action || '').toLowerCase().trim();

    if (!['create', 'update', 'delete'].includes(action)) {
      return NextResponse.json(
        { error: 'Action tidak valid. Gunakan create, update, atau delete.' },
        { status: 400 }
      );
    }

    const recordId =
      action === 'create'
        ? String(body.id || '').trim() || crypto.randomUUID()
        : String(body.id || '').trim();

    if ((action === 'update' || action === 'delete') && !recordId) {
      return NextResponse.json(
        { error: 'Kolom "id" unik wajib disertakan untuk operasi update atau delete.' },
        { status: 400 }
      );
    }

    if (action === 'create' && !String(body.data?.nama_barang || '').trim()) {
      return NextResponse.json(
        { error: 'Nama barang wajib diisi.' },
        { status: 400 }
      );
    }

    const forwardPayload = {
      action,
      secret_key: secretKey,
      id: recordId,
      data: body.data || {},
    };

    const res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      cache: 'no-store',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
        Accept: 'application/json',
      },
      body: JSON.stringify(forwardPayload),
    });

    const text = await res.text();
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(text);
    } catch {
      return NextResponse.json(
        {
          error:
            'Respons Google Apps Script tidak dapat diparsing. Pastikan deployment Web App sudah diperbarui.',
        },
        { status: 502 }
      );
    }

    if (!res.ok || json.success === false) {
      return NextResponse.json(
        { error: String(json.error || 'Apps Script menolak permintaan') },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      action,
      id: json.id || recordId,
      item: json.item
        ? normalizeSheetAsset(json.item as Record<string, unknown>, 0)
        : undefined,
      message: json.message || 'Operasi berhasil disimpan ke Google Sheets.',
    });
  } catch (err: unknown) {
    console.error('POST Google Sheets assets error:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Gagal mengirim data ke Google Apps Script',
      },
      { status: 500 }
    );
  }
}


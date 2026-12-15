import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    {
      error:
        'Verifikasi awal oleh Staff Sarpras tidak lagi diperlukan. Staff Sarpras melakukan verifikasi saat penyerahan sarpras (/dispatch) setelah disetujui Kepala Sarpras dan Kepala BAUK.',
    },
    { status: 410 }
  );
}

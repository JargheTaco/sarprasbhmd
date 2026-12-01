/**
 * ============================================================================
 * GOOGLE APPS SCRIPT - SIM-SARPRAS (INVENTARIS ASET KAMPUS)
 * ============================================================================
 * Petunjuk Singkat Setup:
 * 1. Buka Google Sheets -> Extensions -> Apps Script.
 * 2. Hapus kode bawaan, tempel seluruh kode ini, lalu simpan (Ctrl+S).
 * 3. Ubah SECRET_KEY di bawah ini dengan kunci rahasia yang kuat, dan samakan
 *    dengan GOOGLE_APPS_SCRIPT_SECRET_KEY di .env.local / Vercel.
 * 4. Jika sudah memiliki ribuan data di sheet, jalankan fungsi `setupDanIsiIdKosong`
 *    satu kali dari menu Run di Apps Script Editor agar setiap baris punya `id` unik.
 * 5. Klik Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. Salin Web App URL (/exec) ke GOOGLE_APPS_SCRIPT_URL di .env.local / Vercel.
 */

const SHEET_NAME = 'InventarisAset';
const SECRET_KEY = 'UBH-SARPRAS-SECRET-2026-UBAH-INI';

const HEADERS = [
  'id',
  'kode_inventaris',
  'nama_barang',
  'kategori',
  'gedung',
  'ruang',
  'jumlah',
  'tahun',
  'sumber_dana',
  'harga_perolehan',
  'kondisi',
  'spesifikasi',
  'updated_at',
];

function getTargetSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    // Jika sheet bernama SHEET_NAME belum ada, gunakan sheet pertama atau buat baru
    const sheets = ss.getSheets();
    sheet = sheets.length > 0 ? sheets[0] : ss.insertSheet(SHEET_NAME);
  }
  ensureHeaders_(sheet);
  return sheet;
}

function ensureHeaders_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return HEADERS;
  }

  const lastCol = Math.max(sheet.getLastColumn(), HEADERS.length);
  const existingHeaders = sheet
    .getRange(1, 1, 1, lastCol)
    .getValues()[0]
    .map(function (h) {
      return String(h || '').trim().toLowerCase();
    });

  // Pastikan kolom 'id' selalu ada di kolom pertama jika sheet masih kosong header
  if (!existingHeaders[0] && existingHeaders.every(function (h) { return !h; })) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    return HEADERS;
  }

  return existingHeaders;
}

function normalizeHeaderKey_(headerText) {
  return String(headerText || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getSecretKey_() {
  const propKey = PropertiesService.getScriptProperties().getProperty('SECRET_KEY');
  return propKey || SECRET_KEY;
}

/**
 * Jalankan fungsi ini SEKALI saja di editor Apps Script jika Anda sudah mengimpor
 * ribuan data dari Excel/CSV agar semua baris mendapatkan `id` unik otomatis.
 */
function setupDanIsiIdKosong() {
  const sheet = getTargetSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(normalizeHeaderKey_);
  let idColIdx = headers.indexOf('id');

  if (idColIdx === -1) {
    sheet.insertColumnBefore(1);
    sheet.getRange(1, 1).setValue('id').setFontWeight('bold');
    idColIdx = 0;
  }

  const idRange = sheet.getRange(2, idColIdx + 1, lastRow - 1, 1);
  const idValues = idRange.getValues();
  let updatedCount = 0;

  for (let i = 0; i < idValues.length; i++) {
    if (!String(idValues[i][0] || '').trim()) {
      idValues[i][0] = Utilities.getUuid();
      updatedCount++;
    }
  }

  if (updatedCount > 0) {
    idRange.setValues(idValues);
  }
  Logger.log('Selesai! Baris yang diisi id unik: ' + updatedCount);
}

/**
 * GET: Mengambil seluruh data aset sebagai JSON untuk client-side search, filter & pagination.
 */
function doGet(e) {
  try {
    const sheet = getTargetSheet_();
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();

    if (lastRow < 2 || lastCol < 1) {
      return jsonResponse_({
        success: true,
        total: 0,
        fetched_at: new Date().toISOString(),
        data: [],
      });
    }

    const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    const rawHeaders = values[0].map(normalizeHeaderKey_);
    const items = [];

    for (let r = 1; r < values.length; r++) {
      const row = values[r];
      const isRowEmpty = row.every(function (cell) {
        return cell === '' || cell === null || cell === undefined;
      });
      if (isRowEmpty) continue;

      const obj = {};
      for (let c = 0; c < rawHeaders.length; c++) {
        const key = rawHeaders[c];
        if (!key) continue;
        obj[key] = row[c];
      }

      // Fallback ID jika ada baris manual yang belum memiliki id
      if (!String(obj.id || '').trim()) {
        obj.id = 'ROW-' + (r + 1);
      }

      items.push(obj);
    }

    return jsonResponse_({
      success: true,
      total: items.length,
      fetched_at: new Date().toISOString(),
      data: items,
    });
  } catch (err) {
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : 'Gagal membaca data Google Sheets',
    });
  }
}

/**
 * POST: Operasi CRUD (create, update, delete) berdasarkan kolom `id` unik & validasi `secret_key`.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ success: false, error: 'Payload request kosong' });
    }

    const payload = JSON.parse(e.postData.contents);
    const providedKey = String(payload.secret_key || '').trim();
    const expectedKey = String(getSecretKey_() || '').trim();

    if (!providedKey || providedKey !== expectedKey) {
      return jsonResponse_({
        success: false,
        error: 'Akses ditolak: secret_key tidak valid.',
      });
    }

    const action = String(payload.action || '').toLowerCase().trim();
    const sheet = getTargetSheet_();
    const lastCol = Math.max(sheet.getLastColumn(), HEADERS.length);
    const headers = sheet
      .getRange(1, 1, 1, lastCol)
      .getValues()[0]
      .map(normalizeHeaderKey_);

    const idColIndex = headers.indexOf('id');
    if (idColIndex === -1) {
      return jsonResponse_({
        success: false,
        error: 'Kolom "id" tidak ditemukan pada baris header sheet.',
      });
    }

    const data = payload.data || {};
    const nowIso = new Date().toISOString();

    if (action === 'create') {
      const newId = String(payload.id || data.id || '').trim() || Utilities.getUuid();
      const namaBarang = String(data.nama_barang || '').trim();
      if (!namaBarang) {
        return jsonResponse_({
          success: false,
          error: 'Nama barang wajib diisi.',
        });
      }

      const rowValues = headers.map(function (colName) {
        if (colName === 'id') return newId;
        if (colName === 'updated_at') return nowIso;
        if (colName === 'jumlah') return Number(data.jumlah) || 1;
        if (colName === 'tahun') return data.tahun ? Number(data.tahun) : '';
        if (colName === 'harga_perolehan') return Number(data.harga_perolehan) || 0;
        return data[colName] !== undefined && data[colName] !== null ? data[colName] : '';
      });

      sheet.appendRow(rowValues);

      const createdItem = {};
      headers.forEach(function (colName, idx) {
        if (colName) createdItem[colName] = rowValues[idx];
      });

      return jsonResponse_({
        success: true,
        action: 'create',
        id: newId,
        item: createdItem,
        message: 'Aset berhasil ditambahkan ke Google Sheets.',
      });
    }

    if (action === 'update') {
      const targetId = String(payload.id || data.id || '').trim();
      if (!targetId) {
        return jsonResponse_({
          success: false,
          error: 'Parameter "id" unik wajib disertakan untuk mengubah data.',
        });
      }

      const rowNumber = findRowById_(sheet, idColIndex, targetId);
      if (rowNumber === -1) {
        return jsonResponse_({
          success: false,
          error: 'Data aset dengan id "' + targetId + '" tidak ditemukan.',
        });
      }

      const existingRow = sheet.getRange(rowNumber, 1, 1, headers.length).getValues()[0];
      const updatedRow = headers.map(function (colName, idx) {
        if (colName === 'id') return targetId;
        if (colName === 'updated_at') return nowIso;
        if (data[colName] === undefined) return existingRow[idx];
        if (colName === 'jumlah') return Number(data[colName]) || 1;
        if (colName === 'tahun') return data[colName] ? Number(data[colName]) : '';
        if (colName === 'harga_perolehan') return Number(data[colName]) || 0;
        return data[colName] !== null ? data[colName] : '';
      });

      sheet.getRange(rowNumber, 1, 1, headers.length).setValues([updatedRow]);

      const updatedItem = {};
      headers.forEach(function (colName, idx) {
        if (colName) updatedItem[colName] = updatedRow[idx];
      });

      return jsonResponse_({
        success: true,
        action: 'update',
        id: targetId,
        item: updatedItem,
        message: 'Data aset berhasil diperbarui.',
      });
    }

    if (action === 'delete') {
      const targetId = String(payload.id || '').trim();
      if (!targetId) {
        return jsonResponse_({
          success: false,
          error: 'Parameter "id" unik wajib disertakan untuk menghapus data.',
        });
      }

      const rowNumber = findRowById_(sheet, idColIndex, targetId);
      if (rowNumber === -1) {
        return jsonResponse_({
          success: false,
          error: 'Data aset dengan id "' + targetId + '" tidak ditemukan.',
        });
      }

      sheet.deleteRow(rowNumber);

      return jsonResponse_({
        success: true,
        action: 'delete',
        id: targetId,
        message: 'Data aset berhasil dihapus dari Google Sheets.',
      });
    }

    return jsonResponse_({
      success: false,
      error: 'Action tidak dikenali. Gunakan "create", "update", atau "delete".',
    });
  } catch (err) {
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : 'Terjadi kesalahan pada Google Apps Script.',
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Mencari nomor baris (1-based) berdasarkan kolom `id` unik, bukan nomor baris dari client.
 */
function findRowById_(sheet, idColIndex, targetId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;

  const idValues = sheet.getRange(2, idColIndex + 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < idValues.length; i++) {
    if (String(idValues[i][0] || '').trim() === targetId) {
      return i + 2; // Offset +2 karena array mulai dari 0 dan data dimulai di baris 2
    }
  }
  return -1;
}


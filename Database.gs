/**
 * Database.gs - Logika Lookup Acuan dbmaster (dbset.xlsx) & CRUD Google Sheets
 * Catatan: Aktifkan layanan lanjutan "Drive API" di Apps Script (Services + -> Drive API)
 * agar konversi baca .xlsx berjalan otomatis.
 */

function lookupTagFromDbmaster(searchTag) {
  if (!searchTag) return null;

  const folders = DriveApp.getFoldersByName(CONFIG.DBMASTER_FOLDER_NAME);
  if (!folders.hasNext()) {
    throw new Error("Folder '" + CONFIG.DBMASTER_FOLDER_NAME + "' tidak ditemukan di Google Drive.");
  }

  const folder = folders.next();
  const files = folder.getFilesByName(CONFIG.DBSET_FILENAME);
  if (!files.hasNext()) {
    throw new Error("File '" + CONFIG.DBSET_FILENAME + "' tidak ditemukan di folder dbmaster.");
  }

  const xlsxFile = files.next();
  const blob = xlsxFile.getBlob();

  // Konversi sementara file .xlsx menjadi Google Sheet untuk dibaca (Read-Only)
  const tempFile = Drive.Files.create(
    { name: "TEMP_LOOKUP_" + Date.now(), mimeType: MimeType.GOOGLE_SHEETS },
    blob
  );

  try {
    const tempSs = SpreadsheetApp.openById(tempFile.id);
    const sheet = tempSs.getSheets()[0];
    const data = sheet.getDataRange().getValues();
    if (data.length < 2) return null;

    const headers = data[0].map((h) => String(h).trim().toUpperCase());
    const idxTag = headers.indexOf("FH_LPBUD_NO_TAG") >= 0 ? headers.indexOf("FH_LPBUD_NO_TAG") : headers.indexOf("TAG");
    const idxNama = headers.indexOf("NAMA") >= 0 ? headers.indexOf("NAMA") : headers.indexOf("NAMA_BARANG");
    const idxAsal = headers.indexOf("ASAL") >= 0 ? headers.indexOf("ASAL") : headers.indexOf("LOKASI");
    const idxHarga = headers.indexOf("HARGA");
    const idxSeri = headers.indexOf("NO_SERI") >= 0 ? headers.indexOf("NO_SERI") : headers.indexOf("SERI");
    const idxStatus = headers.indexOf("STATUS");

    if (idxTag < 0) {
      throw new Error("Kolom FH_LPBUD_NO_TAG atau TAG tidak ditemukan di dbset.xlsx.");
    }

    for (let i = 1; i < data.length; i++) {
      const rowTag = String(data[i][idxTag] || "").trim().toUpperCase();
      if (rowTag === searchTag) {
        return {
          tag: rowTag,
          nama: idxNama >= 0 ? data[i][idxNama] : "",
          asal: idxAsal >= 0 ? data[i][idxAsal] : "",
          harga: idxHarga >= 0 ? data[i][idxHarga] : 0,
          seri: idxSeri >= 0 ? data[i][idxSeri] : "-",
          status: idxStatus >= 0 ? data[i][idxStatus] : "AKTIF"
        };
      }
    }
    return null;
  } finally {
    // Hapus file sementara agar Google Drive tetap bersih dan dbset.xlsx tidak berubah
    DriveApp.getFileById(tempFile.id).setTrashed(true);
  }
}

function getOrCreateSheet(sheetName, defaultHeaders) {
  const ss = SpreadsheetApp.openById(CONFIG.TARGET_SPREADSHEET_ID);
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.appendRow(defaultHeaders);
  }
  return sheet;
}

function getSheetRecords(sheetName) {
  const ss = SpreadsheetApp.openById(CONFIG.TARGET_SPREADSHEET_ID);
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const rows = sheet.getDataRange().getValues();
  if (rows.length < 2) return [];

  const keys = rows[0].map((k) => String(k).trim().toLowerCase());
  return rows.slice(1).map((r) => {
    const obj = {};
    keys.forEach((k, idx) => (obj[k] = r[idx]));
    return obj;
  });
}

function simpanMasuk(p) {
  const masterSheet = getOrCreateSheet(CONFIG.SHEET_MASTER, ["tag", "nama", "lokasi", "harga", "seri", "status", "user"]);
  const logSheet = getOrCreateSheet(CONFIG.SHEET_LOG, ["waktu", "jenis", "tag", "nama", "lokasi", "fpat"]);
  const now = new Date().toLocaleString("id-ID");

  const data = masterSheet.getDataRange().getValues();
  let foundRow = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim().toUpperCase() === p.tag) {
      foundRow = i + 1;
      break;
    }
  }

  if (p.sumber === "BARU" && foundRow > 0) {
    return { status: "error", message: "Nomor Tag sudah terdaftar di Master_Data." };
  }

  if (foundRow > 0) {
    masterSheet.getRange(foundRow, 1, 1, 7).setValues([[p.tag, p.nama, p.lokasi, p.harga, p.seri || "-", p.status, "-"]]);
  } else {
    masterSheet.appendRow([p.tag, p.nama, p.lokasi, p.harga, p.seri || "-", p.status, "-"]);
  }

  logSheet.appendRow([
    now,
    p.sumber === "DARI_TOKO" ? "MASUK (DARI_TOKO)" : "MASUK (BARU)",
    p.tag,
    p.nama,
    p.lokasi,
    p.fpat || "-"
  ]);

  if (p.fpat) {
    updateFPAT({ fpat: p.fpat, tag: p.tag, status: "Pending", keterangan: "Input Pembelian Baru" });
  }

  return { status: "success", message: "Data Barang Masuk berhasil disimpan." };
}

function simpanKeluar(p) {
  const masterSheet = getOrCreateSheet(CONFIG.SHEET_MASTER, ["tag", "nama", "lokasi", "harga", "seri", "status", "user"]);
  const logSheet = getOrCreateSheet(CONFIG.SHEET_LOG, ["waktu", "jenis", "tag", "nama", "lokasi", "fpat"]);
  const now = new Date().toLocaleString("id-ID");

  const data = masterSheet.getDataRange().getValues();
  let foundRow = -1;
  let itemName = p.nama;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim().toUpperCase() === p.tag) {
      foundRow = i + 1;
      itemName = data[i][1];
      break;
    }
  }

  if (foundRow < 0) {
    return { status: "error", message: "Nomor Tag tidak ditemukan di Master_Data." };
  }

  masterSheet.getRange(foundRow, 3).setValue(p.tujuan);
  masterSheet.getRange(foundRow, 6).setValue("KELUAR");
  masterSheet.getRange(foundRow, 7).setValue(p.user);

  logSheet.appendRow([now, "KELUAR", p.tag, itemName, p.tujuan, p.fpat]);
  return { status: "success", message: "Transaksi Barang Keluar berhasil dicatat." };
}

function updateFPAT(p) {
  const fpatSheet = getOrCreateSheet(CONFIG.SHEET_FPAT, ["fpat", "tanggal", "tag", "status", "keterangan"]);
  const now = new Date().toLocaleString("id-ID");
  const data = fpatSheet.getDataRange().getValues();

  let foundRow = -1;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim().toUpperCase() === p.fpat) {
      foundRow = i + 1;
      break;
    }
  }

  if (foundRow > 0) {
    fpatSheet.getRange(foundRow, 1, 1, 5).setValues([[p.fpat, now, p.tag, p.status, p.keterangan || "-"]]);
  } else {
    fpatSheet.appendRow([p.fpat, now, p.tag, p.status, p.keterangan || "-"]);
  }

  return { status: "success", message: "Status FPAT berhasil diperbarui." };
}

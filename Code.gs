/**
 * Code.gs - REST API Endpoint untuk GitHub Pages Frontend
 * Menghubungkan frontend GitHub ke Google Drive (dbmaster/dbset.xlsx) dan Google Sheets Transaksi.
 */

// KONFIGURASI ID (Ganti dengan ID Google Drive & Spreadsheet Anda)
const CONFIG = {
  DBMASTER_FOLDER_NAME: "dbmaster",
  DBSET_FILENAME: "dbset.xlsx",
  TARGET_SPREADSHEET_ID: "GANTI_DENGAN_ID_GOOGLE_SHEETS_TRANSAKSI_ANDA",
  SHEET_MASTER: "Master_Data",
  SHEET_LOG: "Log_Transaksi",
  SHEET_FPAT: "Monitoring_FPAT"
};

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || "init";
  try {
    if (action === "lookupTag") {
      const tag = (e.parameter.tag || "").trim().toUpperCase();
      const found = lookupTagFromDbmaster(tag);
      return jsonResponse(found ? { status: "found", data: found } : { status: "not_found" });
    }
    if (action === "init") {
      return jsonResponse({
        status: "success",
        master: getSheetRecords(CONFIG.SHEET_MASTER),
        logs: getSheetRecords(CONFIG.SHEET_LOG),
        fpat: getSheetRecords(CONFIG.SHEET_FPAT)
      });
    }
    return jsonResponse({ status: "error", message: "Action GET tidak dikenal." });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.toString() });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    // Tunggu antrean maksimal 15 detik agar penulisan tidak bentrok
    lock.waitLock(15000);

    const payload = JSON.parse(e.postData.contents);
    const action = payload.action;

    if (action === "simpanMasuk") {
      return jsonResponse(simpanMasuk(payload));
    }
    if (action === "simpanKeluar") {
      return jsonResponse(simpanKeluar(payload));
    }
    if (action === "updateFPAT") {
      return jsonResponse(updateFPAT(payload));
    }

    return jsonResponse({ status: "error", message: "Action POST tidak dikenal." });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

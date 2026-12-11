# Aplikasi Inventory & Monitoring FPAT (GitHub Pages + Google Drive/Sheets)

Aplikasi web untuk pengelolaan **Barang Masuk** (Kelompok A: *Masuk dari Toko* dengan lookup acuan tag, dan Kelompok B: *Pembelian Baru*), **Barang Keluar**, serta **Monitoring FPAT**.

## Arsitektur Sistem
1. **Frontend (`index.html`, `style.css`, `app.js`)**: Dijalankan di **GitHub Pages** sebagai antarmuka pengguna statis.
2. **Data Acuan Lookup (`Drive Saya > dbmaster > dbset.xlsx`)**: Hanya dibaca (*read-only*) saat melakukan input barang masuk dari toko berdasarkan kuncian nomor tag (`FH_LPBUD_NO_TAG`).
3. **Backend API (`backend-gas/Code.gs` & `Database.gs`)**: Google Apps Script yang menerima *request* JSON dari GitHub Pages, menggunakan `LockService` agar antrean tulis tidak bentrok, lalu menyimpan hasil transaksi ke Google Sheets (`Master_Data`, `Log_Transaksi`, `Monitoring_FPAT`).

## Cara Menjalankan

### Langkah 1: Siapkan Backend Google Apps Script
1. Buka [script.google.com](https://script.google.com) dan buat proyek baru.
2. Salin isi file `backend-gas/Code.gs` dan `backend-gas/Database.gs`.
3. Pada menu kiri **Services (+)**, tambahkan **Drive API** (agar script bisa membaca `dbset.xlsx` dari folder `dbmaster`).
4. Buat 1 file Google Sheets baru untuk menampung hasil transaksi, salin **Spreadsheet ID**-nya dari URL, lalu tempel ke variabel `TARGET_SPREADSHEET_ID` di `Code.gs`.
5. Klik **Deploy > New deployment > Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
6. Salin **Web App URL** yang muncul.

### Langkah 2: Jalankan Frontend di GitHub Pages
1. Upload file `index.html`, `style.css`, `app.js`, dan `README.md` ke repository GitHub Anda.
2. Buka **Settings > Pages** di repository GitHub, pilih branch `main` (root `/`), lalu simpan.
3. Buka URL GitHub Pages Anda, klik tombol **Pengaturan API** di pojok kanan atas, lalu tempel **Web App URL** dari Langkah 1.

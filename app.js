// Konfigurasi URL Google Apps Script Web App (bisa diisi langsung di sini atau lewat tombol Pengaturan API)
const DEFAULT_GAS_WEB_APP_URL = "";

const state = {
  gasUrl: localStorage.getItem("GAS_WEB_APP_URL") || DEFAULT_GAS_WEB_APP_URL,
  master: [],
  logs: [],
  fpat: [],
  // Data demo bawaan saat belum terhubung ke Google Apps Script
  demoAcuanDbmaster: [
    { tag: "TAG-2026-001", nama: "Barcode Scanner Zebra DS2208", asal: "Toko Palu Selatan", harga: 1850000, seri: "ZBR-88210", status: "AKTIF" },
    { tag: "TAG-2026-002", nama: "Printer Kasir Epson TM-T82X", asal: "Toko Pantoloan", harga: 2450000, seri: "EPS-44109", status: "AKTIF" },
    { tag: "TAG-2026-003", nama: "Monitor Dell 24 Inch", asal: "Toko Tadulako", harga: 2100000, seri: "DLL-77312", status: "AKTIF" }
  ]
};

// Inisialisasi UI
document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initModals();
  initForms();
  updateConnectionBadge();
  loadAllData();
});

function initTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.add("active");
    });
  });

  // Toggle Kelompok A (Dari Toko) vs Kelompok B (Pembelian Baru)
  document.querySelectorAll('input[name="kelompokMasuk"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      const isToko = e.target.value === "DARI_TOKO";
      document.getElementById("formMasukToko").classList.toggle("hidden", !isToko);
      document.getElementById("formMasukBaru").classList.toggle("hidden", isToko);
    });
  });
}

function initModals() {
  const modal = document.getElementById("configModal");
  document.getElementById("btnConfig").addEventListener("click", () => {
    document.getElementById("gasUrlInput").value = state.gasUrl;
    modal.classList.remove("hidden");
  });
  document.getElementById("btnCloseModal").addEventListener("click", () => {
    modal.classList.add("hidden");
  });
  document.getElementById("btnSaveGasUrl").addEventListener("click", () => {
    const url = document.getElementById("gasUrlInput").value.trim();
    state.gasUrl = url;
    localStorage.setItem("GAS_WEB_APP_URL", url);
    modal.classList.add("hidden");
    updateConnectionBadge();
    loadAllData();
    showToast("Konfigurasi URL API disimpan.");
  });
  document.getElementById("btnRefresh").addEventListener("click", loadAllData);
}

function updateConnectionBadge() {
  const badge = document.getElementById("connStatus");
  if (state.gasUrl) {
    badge.textContent = "Terhubung ke Google Apps Script";
    badge.className = "badge badge-ok";
  } else {
    badge.textContent = "Mode Demo (Atur URL API)";
    badge.className = "badge badge-warn";
  }
}

async function loadAllData() {
  if (!state.gasUrl) {
    renderAll();
    return;
  }
  try {
    const res = await fetch(`${state.gasUrl}?action=init`);
    const json = await res.json();
    if (json.status === "success") {
      state.master = json.master || [];
      state.logs = json.logs || [];
      state.fpat = json.fpat || [];
      renderAll();
      showToast("Data berhasil disinkronkan dari Google Sheets.");
    } else {
      showToast("Gagal memuat data: " + (json.message || "Error"));
    }
  } catch (err) {
    showToast("Koneksi API gagal. Periksa deployment Web App.");
  }
}

function initForms() {
  // 1. Lookup Nomor Tag ke dbmaster (dbset.xlsx)
  document.getElementById("btnLookupTag").addEventListener("click", lookupTagFromDbmaster);
  document.getElementById("scanTagInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      lookupTagFromDbmaster();
    }
  });

  // 2. Submit Barang Masuk dari Toko
  document.getElementById("formMasukToko").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      action: "simpanMasuk",
      sumber: "DARI_TOKO",
      tag: document.getElementById("scanTagInput").value.trim().toUpperCase(),
      nama: document.getElementById("tokoNama").value,
      asal: document.getElementById("tokoAsal").value,
      harga: Number(document.getElementById("tokoHarga").dataset.raw || 0),
      seri: document.getElementById("tokoSeri").value,
      lokasi: document.getElementById("tokoLokasiTujuan").value.trim(),
      status: document.getElementById("tokoStatusBaru").value
    };
    await submitTransaction(payload, () => {
      e.target.reset();
      document.getElementById("btnSubmitToko").disabled = true;
      document.getElementById("lookupFeedback").textContent = "";
    });
  });

  // 3. Submit Pembelian Baru
  document.getElementById("formMasukBaru").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      action: "simpanMasuk",
      sumber: "BARU",
      tag: document.getElementById("baruTag").value.trim().toUpperCase(),
      nama: document.getElementById("baruNama").value.trim(),
      lokasi: document.getElementById("baruLokasi").value.trim(),
      harga: Number(document.getElementById("baruHarga").value || 0),
      seri: document.getElementById("baruSeri").value.trim(),
      fpat: document.getElementById("baruFpat").value.trim().toUpperCase(),
      status: "READY"
    };
    await submitTransaction(payload, () => e.target.reset());
  });

  // 4. Autofill Nama Barang di Form Barang Keluar
  document.getElementById("keluarTag").addEventListener("input", (e) => {
    const tag = e.target.value.trim().toUpperCase();
    const found = state.master.find((item) => String(item.tag).toUpperCase() === tag);
    document.getElementById("keluarNama").value = found ? found.nama : "";
  });

  // 5. Submit Barang Keluar
  document.getElementById("formBarangKeluar").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      action: "simpanKeluar",
      tag: document.getElementById("keluarTag").value.trim().toUpperCase(),
      nama: document.getElementById("keluarNama").value || "-",
      fpat: document.getElementById("keluarFpat").value.trim().toUpperCase(),
      tujuan: document.getElementById("keluarTujuan").value.trim(),
      user: document.getElementById("keluarUser").value.trim(),
      catatan: document.getElementById("keluarCatatan").value.trim()
    };
    await submitTransaction(payload, () => e.target.reset());
  });

  // 6. Submit Monitoring FPAT
  document.getElementById("formFpat").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      action: "updateFPAT",
      fpat: document.getElementById("fpatNomor").value.trim().toUpperCase(),
      tag: document.getElementById("fpatTag").value.trim().toUpperCase(),
      status: document.getElementById("fpatStatus").value,
      keterangan: document.getElementById("fpatKet").value.trim()
    };
    await submitTransaction(payload, () => e.target.reset());
  });

  // 7. Filter Tabel Master
  document.getElementById("searchMaster").addEventListener("input", renderTables);
}

async function lookupTagFromDbmaster() {
  const tag = document.getElementById("scanTagInput").value.trim().toUpperCase();
  const feedback = document.getElementById("lookupFeedback");
  const btnSubmit = document.getElementById("btnSubmitToko");

  if (!tag) {
    feedback.textContent = "Masukkan nomor tag terlebih dahulu.";
    feedback.style.color = "var(--red)";
    return;
  }

  feedback.textContent = "Mencari tag di acuan dbmaster (dbset.xlsx)...";
  feedback.style.color = "var(--primary)";

  let item = null;
  if (state.gasUrl) {
    try {
      const res = await fetch(`${state.gasUrl}?action=lookupTag&tag=${encodeURIComponent(tag)}`);
      const json = await res.json();
      if (json.status === "found") item = json.data;
    } catch (err) {
      feedback.textContent = "Gagal menghubungi server lookup.";
      feedback.style.color = "var(--red)";
      return;
    }
  } else {
    item = state.demoAcuanDbmaster.find((x) => x.tag === tag) || null;
  }

  if (item) {
    document.getElementById("tokoNama").value = item.nama || "";
    document.getElementById("tokoAsal").value = item.asal || "";
    document.getElementById("tokoHarga").value = formatRupiah(item.harga || 0);
    document.getElementById("tokoHarga").dataset.raw = item.harga || 0;
    document.getElementById("tokoSeri").value = item.seri || "-";
    feedback.textContent = "Tag ditemukan di dbmaster! Silakan lengkapi lokasi tujuan dan konfirmasi.";
    feedback.style.color = "var(--green)";
    btnSubmit.disabled = false;
  } else {
    document.getElementById("tokoNama").value = "";
    document.getElementById("tokoAsal").value = "";
    document.getElementById("tokoHarga").value = "";
    document.getElementById("tokoSeri").value = "";
    feedback.textContent = "Tag tidak ada di Master / dbmaster (dbset.xlsx).";
    feedback.style.color = "var(--red)";
    btnSubmit.disabled = true;
  }
}

async function submitTransaction(payload, onSuccess) {
  if (!state.gasUrl) {
    applyLocalDemoTransaction(payload);
    onSuccess();
    renderAll();
    showToast("Tersimpan di Mode Demo lokal.");
    return;
  }

  try {
    const res = await fetch(state.gasUrl, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (json.status === "success") {
      onSuccess();
      showToast(json.message || "Transaksi berhasil disimpan!");
      await loadAllData();
    } else {
      showToast("Gagal: " + (json.message || "Terjadi kesalahan validasi"));
    }
  } catch (err) {
    showToast("Error jaringan saat mengirim data ke Apps Script.");
  }
}

function applyLocalDemoTransaction(p) {
  const now = new Date().toLocaleString("id-ID");
  if (p.action === "simpanMasuk") {
    const idx = state.master.findIndex((x) => x.tag === p.tag);
    const row = {
      tag: p.tag,
      nama: p.nama,
      lokasi: p.lokasi,
      harga: p.harga,
      seri: p.seri || "-",
      status: p.status,
      user: "-"
    };
    if (idx >= 0) state.master[idx] = row;
    else state.master.push(row);

    state.logs.unshift({
      waktu: now,
      jenis: p.sumber === "DARI_TOKO" ? "MASUK (DARI_TOKO)" : "MASUK (BARU)",
      tag: p.tag,
      nama: p.nama,
      lokasi: p.lokasi,
      fpat: p.fpat || "-"
    });
    if (p.fpat) {
      state.fpat.unshift({ fpat: p.fpat, tanggal: now, tag: p.tag, status: "Pending", keterangan: "Pembelian Baru" });
    }
  } else if (p.action === "simpanKeluar") {
    const idx = state.master.findIndex((x) => x.tag === p.tag);
    if (idx >= 0) {
      state.master[idx].lokasi = p.tujuan;
      state.master[idx].status = "KELUAR";
      state.master[idx].user = p.user;
    }
    state.logs.unshift({
      waktu: now,
      jenis: "KELUAR",
      tag: p.tag,
      nama: p.nama,
      lokasi: p.tujuan,
      fpat: p.fpat
    });
  } else if (p.action === "updateFPAT") {
    const idx = state.fpat.findIndex((x) => x.fpat === p.fpat);
    const row = { fpat: p.fpat, tanggal: now, tag: p.tag, status: p.status, keterangan: p.keterangan || "-" };
    if (idx >= 0) state.fpat[idx] = row;
    else state.fpat.unshift(row);
  }
}

function renderAll() {
  renderKpis();
  renderTables();
}

function renderKpis() {
  document.getElementById("kpiTotalUnit").textContent = state.master.length;
  document.getElementById("kpiMasukToko").textContent = state.logs.filter((l) => l.jenis.includes("DARI_TOKO")).length;
  document.getElementById("kpiMasukBaru").textContent = state.logs.filter((l) => l.jenis.includes("BARU")).length;
  document.getElementById("kpiKeluar").textContent = state.logs.filter((l) => l.jenis === "KELUAR").length;
  document.getElementById("kpiFpatAktif").textContent = state.fpat.filter((f) => ["Pending", "Approved"].includes(f.status)).length;
}

function renderTables() {
  const q = (document.getElementById("searchMaster").value || "").toLowerCase();
  const filteredMaster = state.master.filter(
    (m) =>
      String(m.tag).toLowerCase().includes(q) ||
      String(m.nama).toLowerCase().includes(q) ||
      String(m.lokasi).toLowerCase().includes(q)
  );

  document.getElementById("tbodyMaster").innerHTML = filteredMaster
    .map(
      (m) => `<tr>
        <td><strong>${escapeHtml(m.tag)}</strong></td>
        <td>${escapeHtml(m.nama)}</td>
        <td>${escapeHtml(m.lokasi)}</td>
        <td>${formatRupiah(m.harga)}</td>
        <td>${escapeHtml(m.seri || "-")}</td>
        <td>${escapeHtml(m.status)}</td>
        <td>${escapeHtml(m.user || "-")}</td>
      </tr>`
    )
    .join("");

  document.getElementById("masterTagList").innerHTML = state.master
    .map((m) => `<option value="${escapeHtml(m.tag)}">${escapeHtml(m.nama)}</option>`)
    .join("");

  document.getElementById("tbodyLog").innerHTML = state.logs
    .map(
      (l) => `<tr>
        <td>${escapeHtml(l.waktu)}</td>
        <td>${escapeHtml(l.jenis)}</td>
        <td><strong>${escapeHtml(l.tag)}</strong></td>
        <td>${escapeHtml(l.nama)}</td>
        <td>${escapeHtml(l.lokasi)}</td>
        <td>${escapeHtml(l.fpat || "-")}</td>
      </tr>`
    )
    .join("");

  document.getElementById("tbodyFpat").innerHTML = state.fpat
    .map(
      (f) => `<tr>
        <td><strong>${escapeHtml(f.fpat)}</strong></td>
        <td>${escapeHtml(f.tanggal)}</td>
        <td>${escapeHtml(f.tag)}</td>
        <td>${escapeHtml(f.status)}</td>
        <td>${escapeHtml(f.keterangan || "-")}</td>
      </tr>`
    )
    .join("");
}

function formatRupiah(num) {
  return "Rp " + Number(num || 0).toLocaleString("id-ID");
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  setTimeout(() => t.classList.add("hidden"), 3200);
}

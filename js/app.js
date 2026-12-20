/* ============================================================
 * Daftar Hadir Rapat & Kegiatan : Aplikasi Web Statis
 * Ekspor: PDF, Excel (.xlsx), CSV, JSON, ZIP (tanda tangan)
 * Penyimpanan: localStorage + (opsional) Google Sheet/Drive lewat server
 *              Apps Script (lihat js/online.js dan server/Code.gs)
 * ============================================================ */
(function () {
  "use strict";

  /* ---------- Konstanta & State ---------- */
  const LS_MEETINGS = "dh_meetings";
  const LS_ACTIVE = "dh_active";
  const LS_PEJABAT = "dh_pejabat";
  const LS_REFERENSI = "dh_referensi";
  const PERAN_LABEL = { pimpinan: "Pimpinan Rapat", notulis: "Notulis" };
  const JENIS_LABEL = { instansi: "Instansi", bagian: "Bagian / Unit" };
  let pejabat = [];
  let referensi = { instansi: [], bagian: [] };
  let bolehTambahRef = true;

  let meetings = [];
  let activeId = null;
  let currentSigParticipant = null; // id peserta yang sedang diisi TTD
  let sigPad = null;

  /* ---------- Util ---------- */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function uid() {
    return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function toISO(d) {
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function toHM(d) {
    const p = (n) => String(n).padStart(2, "0");
    return p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function sanitize(s) {
    return (s || "").trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "_") || "kegiatan";
  }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function fmtLongDate(iso) {
    if (!iso) return "-";
    const da = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const mo = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const d = new Date(iso + "T00:00:00");
    if (isNaN(d)) return iso;
    return da[d.getDay()] + ", " + d.getDate() + " " + mo[d.getMonth()] + " " + d.getFullYear();
  }

  const ZONA_WAKTU = ["WITA", "WIB", "WIT"];
  function zonaLabel(z) { return ZONA_WAKTU.indexOf(z) >= 0 ? z : "WITA"; }
  function jam(t) { return (t || "").replace(":", "."); }
  /** Contoh: "09.00 s.d. 12.00 WITA" atau "09.00 WITA s.d. selesai". */
  function waktuLabel(m) {
    const a = jam(m.waktuMulai), b = jam(m.waktuSelesai), z = zonaLabel(m.zonaWaktu);
    if (a && b) return a + " s.d. " + b + " " + z;
    if (a) return a + " " + z + " s.d. selesai";
    if (b) return "s.d. " + b + " " + z;
    return "-";
  }

  function modeLabel(mode) {
    switch (mode) {
      case "Daring": return "Daring (Online)";
      case "Hybrid": return "Hybrid (Offline & Online)";
      default: return "Luring (Offline)";
    }
  }

  function showToast(msg, type) {
    let host = $("#toastHost");
    if (!host) {
      host = document.createElement("div");
      host.id = "toastHost";
      const style = document.createElement("style");
      style.textContent =
        "#toastHost{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:200;display:flex;flex-direction:column;gap:8px;align-items:center}" +
        ".toast{background:#12233a;color:#fff;padding:11px 18px;border-radius:12px;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.25);animation:toastIn .2s ease}" +
        ".toast.ok{background:#1e8449}.toast.err{background:#c0392b}" +
        "@keyframes toastIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}";
      document.head.appendChild(style);
      document.body.appendChild(host);
    }
    const el = document.createElement("div");
    el.className = "toast" + (type ? " " + type : "");
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .4s"; }, 2200);
    setTimeout(() => el.remove(), 2700);
  }

  function download(filename, data, mime) {
    const blob = typeof data === "string"
      ? new Blob([data], { type: mime || "application/octet-stream" })
      : data;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(",");
    const mime = parts[0].match(/:(.*?);/)[1];
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  /* ---------- State (localStorage) ---------- */
  function loadState() {
    try { meetings = JSON.parse(localStorage.getItem(LS_MEETINGS)) || []; } catch (e) { meetings = []; }
    activeId = localStorage.getItem(LS_ACTIVE);
    try { pejabat = JSON.parse(localStorage.getItem(LS_PEJABAT)) || []; } catch (e) { pejabat = []; }
    try {
      const r = JSON.parse(localStorage.getItem(LS_REFERENSI)) || {};
      referensi = { instansi: Array.isArray(r.instansi) ? r.instansi : [], bagian: Array.isArray(r.bagian) ? r.bagian : [] };
    } catch (e) { referensi = { instansi: [], bagian: [] }; }
  }
  function saveReferensiState() {
    try { localStorage.setItem(LS_REFERENSI, JSON.stringify(referensi)); } catch (e) { /* abaikan */ }
  }
  function savePejabatState() {
    try { localStorage.setItem(LS_PEJABAT, JSON.stringify(pejabat)); } catch (e) { /* abaikan */ }
  }
  /* ---------- Gambar tanda tangan di IndexedDB ----------
   * localStorage hanya muat sekitar 5 MB, padahal 2.000 tanda tangan bisa lebih dari 20 MB.
   * Data kegiatan tetap di localStorage, gambar tanda tangan disimpan di IndexedDB.
   */
  const TTD_DB = "dh_ttd", TTD_STORE = "ttd", TANDA_IDB = "idb";
  let ttdDbPromise = null;
  const ttdTersimpan = new Map(); // kunci -> data URL yang sudah ada di IndexedDB
  let peringatanPenuh = false;
  function bukaTtdDb() {
    if (ttdDbPromise) return ttdDbPromise;
    ttdDbPromise = new Promise((resolve) => {
      try {
        if (!window.indexedDB) { resolve(null); return; }
        const req = window.indexedDB.open(TTD_DB, 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(TTD_STORE)) req.result.createObjectStore(TTD_STORE); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch (e) { resolve(null); }
    });
    return ttdDbPromise;
  }
  /** Semua gambar tanda tangan saat ini: kunci "idKegiatan|idPeserta" atau "idKegiatan|peran:pimpinan". */
  function daftarTtd() {
    const hasil = new Map();
    meetings.forEach((m) => {
      (m.peserta || []).forEach((p) => { if (p.ttd && p.ttd !== TANDA_IDB) hasil.set(m.id + "|" + p.id, p.ttd); });
      if (m.ttdPimpinan && m.ttdPimpinan !== TANDA_IDB) hasil.set(m.id + "|peran:pimpinan", m.ttdPimpinan);
      if (m.ttdNotulis && m.ttdNotulis !== TANDA_IDB) hasil.set(m.id + "|peran:notulis", m.ttdNotulis);
    });
    return hasil;
  }
  function tanpaGambar(list) {
    return list.map((m) => Object.assign({}, m, {
      ttdPimpinan: m.ttdPimpinan ? TANDA_IDB : null,
      ttdNotulis: m.ttdNotulis ? TANDA_IDB : null,
      peserta: (m.peserta || []).map((p) => (p.ttd ? Object.assign({}, p, { ttd: TANDA_IDB }) : p))
    }));
  }
  let ttdDbAktif = false; // true setelah gambar lama berhasil dimuat dari IndexedDB
  let simpanTertunda = false;
  function simpanTtdKeIdb() {
    return bukaTtdDb().then((db) => {
      if (!db) return false;
      const kini = daftarTtd();
      const tulis = [], buang = [];
      kini.forEach((v, k) => { if (ttdTersimpan.get(k) !== v) tulis.push([k, v]); });
      ttdTersimpan.forEach((v, k) => { if (!kini.has(k)) buang.push(k); });
      if (!tulis.length && !buang.length) return true;
      return new Promise((resolve) => {
        const tx = db.transaction(TTD_STORE, "readwrite");
        const st = tx.objectStore(TTD_STORE);
        tulis.forEach(([k, v]) => st.put(v, k));
        buang.forEach((k) => st.delete(k));
        tx.oncomplete = () => { tulis.forEach(([k, v]) => ttdTersimpan.set(k, v)); buang.forEach((k) => ttdTersimpan.delete(k)); resolve(true); };
        tx.onerror = tx.onabort = () => resolve(false);
      });
    });
  }
  /** Muat gambar tanda tangan dari IndexedDB ke data kegiatan (dipanggil sekali saat aplikasi dibuka). */
  function muatTtdDariIdb() {
    return bukaTtdDb().then((db) => {
      if (!db) return;
      return new Promise((resolve) => {
        const semua = new Map();
        const tx = db.transaction(TTD_STORE, "readonly");
        const req = tx.objectStore(TTD_STORE).openCursor();
        req.onsuccess = () => { const c = req.result; if (c) { semua.set(String(c.key), c.value); c.continue(); } };
        tx.oncomplete = () => {
          meetings.forEach((m) => {
            (m.peserta || []).forEach((p) => {
              const k = m.id + "|" + p.id;
              if (p.ttd === TANDA_IDB) p.ttd = semua.get(k) || null;
              if (p.ttd && semua.get(k) === p.ttd) ttdTersimpan.set(k, p.ttd);
            });
            ["Pimpinan", "Notulis"].forEach((K) => {
              const k = m.id + "|peran:" + K.toLowerCase();
              if (m["ttd" + K] === TANDA_IDB) m["ttd" + K] = semua.get(k) || null;
              if (m["ttd" + K] && semua.get(k) === m["ttd" + K]) ttdTersimpan.set(k, m["ttd" + K]);
            });
          });
          // gambar yang sudah tidak dipakai lagi (kegiatan dihapus) ikut dibuang
          semua.forEach((v, k) => { if (!ttdTersimpan.has(k)) ttdTersimpan.set(k, v); });
          resolve();
        };
        tx.onerror = tx.onabort = () => resolve();
      });
    }).then(() => {
      // tanda yang tidak ditemukan gambarnya: kosongkan, nanti diambil ulang dari Google Sheet
      meetings.forEach((m) => {
        (m.peserta || []).forEach((p) => { if (p.ttd === TANDA_IDB) { p.ttd = null; p.ttdTs = null; } });
        ["Pimpinan", "Notulis"].forEach((K) => { if (m["ttd" + K] === TANDA_IDB) { m["ttd" + K] = null; m["ttd" + K + "Ts"] = null; } });
      });
      ttdDbAktif = true;
    });
  }
  function saveState() {
    const tulisLokal = (isi) => {
      try {
        localStorage.setItem(LS_MEETINGS, isi);
        localStorage.setItem(LS_ACTIVE, activeId || "");
        return true;
      } catch (e) { return false; }
    };
    if (!ttdDbAktif) {
      // gambar lama belum selesai dimuat: tunda penyimpanan supaya tidak ada yang tertimpa
      simpanTertunda = true;
      return;
    }
    simpanTtdKeIdb().then((ok) => {
      const isi = ok ? JSON.stringify(tanpaGambar(meetings)) : JSON.stringify(meetings);
      if (!tulisLokal(isi) && !peringatanPenuh) {
        peringatanPenuh = true;
        showToast("Penyimpanan di perangkat ini penuh. Data yang sudah terkirim tetap aman di Google Sheet.", "err");
      }
    });
  }
  function ensureMeeting() {
    if (!meetings.length) {
      const now = new Date();
      const m = {
        id: uid(), judul: "Kegiatan Baru",
        tanggal: toISO(now), waktuMulai: toHM(now), waktuSelesai: "", zonaWaktu: "WITA", mode: "Luring",
        linkZoom: "", idRapat: "", passcode: "",
        tempat: "", pimpinan: "", notulis: "", agenda: "", status: "Dibuka",
        peserta: [], createdAt: Date.now()
      };
      meetings.push(m);
      activeId = m.id;
      saveState();
    }
    if (!meetings.find((x) => x.id === activeId)) {
      activeId = meetings[0].id;
      saveState();
    }
  }
  function currentMeeting() {
    return meetings.find((x) => x.id === activeId) || meetings[0];
  }

  /* ---------- Render ---------- */
  const MAKS_TERAKHIR = 5;
  /** Kegiatan diurutkan dari yang terbaru (tanggal, lalu waktu dibuat). */
  function urutTerbaru(list) {
    return list.slice().sort((a, b) =>
      String(b.tanggal || "").localeCompare(String(a.tanggal || "")) ||
      String(b.waktuMulai || "").localeCompare(String(a.waktuMulai || "")) ||
      (b.createdAt || 0) - (a.createdAt || 0));
  }
  function renderMeetingSelect() {
    const sel = $("#meetingSelect");
    sel.innerHTML = "";
    const urut = urutTerbaru(meetings);
    const tampil = urut.slice(0, MAKS_TERAKHIR);
    const aktif = meetings.find((x) => x.id === activeId);
    if (aktif && tampil.indexOf(aktif) < 0) tampil.push(aktif);
    tampil.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = (m.judul || "(Tanpa judul)") + (m.tanggal ? " (" + fmtShortDate(m.tanggal) + ")" : "");
      sel.appendChild(opt);
    });
    const sisa = meetings.length - tampil.length;
    const ar = document.createElement("option");
    ar.value = "__arsip__";
    ar.textContent = "🗂 Arsip Rapat" + (sisa > 0 ? " (" + sisa + " lainnya)" : "") + "…";
    sel.appendChild(ar);
    sel.value = activeId;
  }
  function fmtShortDate(iso) {
    const d = new Date(iso + "T00:00:00");
    if (isNaN(d)) return iso;
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  }

  /* ---------- Arsip Rapat ---------- */
  const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  function openArsip() {
    const tahun = [...new Set(meetings.map((m) => String(m.tanggal || "").slice(0, 4)).filter((t) => /^\d{4}$/.test(t)))].sort().reverse();
    const selT = $("#arTahun");
    const tLama = selT.value;
    selT.innerHTML = '<option value="">Semua tahun</option>' + tahun.map((t) => '<option value="' + t + '">' + t + "</option>").join("");
    if (tahun.indexOf(tLama) >= 0) selT.value = tLama;
    const selB = $("#arBulan");
    if (!selB.options.length) {
      selB.innerHTML = '<option value="">Semua bulan</option>' + NAMA_BULAN.map((b, i) => '<option value="' + String(i + 1).padStart(2, "0") + '">' + b + "</option>").join("");
    }
    renderArsip();
    $("#arsipModal").classList.remove("hidden");
    $("#arsipModal").setAttribute("aria-hidden", "false");
    setTimeout(() => $("#arCari").focus(), 30);
  }
  function closeArsip() {
    $("#arsipModal").classList.add("hidden");
    $("#arsipModal").setAttribute("aria-hidden", "true");
  }
  function renderArsip() {
    const q = normNama($("#arCari").value);
    const bulan = $("#arBulan").value;
    const tahun = $("#arTahun").value;
    const list = urutTerbaru(meetings).filter((m) => {
      const tgl = String(m.tanggal || "");
      if (tahun && tgl.slice(0, 4) !== tahun) return false;
      if (bulan && tgl.slice(5, 7) !== bulan) return false;
      if (q && normNama([m.judul, m.tempat, m.pimpinan, m.notulis, m.agenda].join(" ")).indexOf(q) < 0) return false;
      return true;
    });
    $("#arInfo").textContent = list.length + " dari " + meetings.length + " kegiatan";
    const host = $("#arList");
    host.innerHTML = "";
    if (!list.length) {
      const e = document.createElement("p"); e.className = "pj-empty"; e.textContent = "Tidak ada kegiatan yang cocok.";
      host.appendChild(e);
      return;
    }
    list.forEach((m) => {
      const row = document.createElement("div");
      row.className = "ar-row" + (m.id === activeId ? " aktif" : "");
      const t = document.createElement("div");
      const j = document.createElement("div"); j.className = "ar-judul"; j.textContent = m.judul || "(Tanpa judul)";
      const meta = document.createElement("div"); meta.className = "ar-meta";
      const bagian = [];
      if (m.tanggal) bagian.push(fmtLongDate(m.tanggal));
      if (m.waktuMulai) bagian.push(waktuLabel(m));
      if (m.tempat) bagian.push(m.tempat);
      bagian.push((m.peserta || []).length + " peserta");
      if (m.id === activeId) bagian.push("sedang dibuka");
      meta.textContent = bagian.join(" · ");
      t.appendChild(j); t.appendChild(meta);
      const a = document.createElement("div"); a.className = "ar-actions";
      const mk = (label, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-sm " + cls; b.textContent = label; b.addEventListener("click", fn); a.appendChild(b); };
      mk("Buka", "btn-primary", () => { bukaKegiatan(m.id); closeArsip(); });
      mk("PDF", "btn-ghost", () => { bukaKegiatan(m.id); cetakSetelahSegar(); });
      mk("Hapus", "btn-danger", () => { deleteMeeting(m); renderArsip(); });
      row.appendChild(t); row.appendChild(a);
      host.appendChild(row);
    });
  }
  function bukaKegiatan(id) {
    if (activeId === id) return;
    activeId = id;
    lastSyncAt = null;
    saveState();
    renderAll();
    startPolling();
  }
  /** Ambil daftar hadir terbaru dari Sheet dulu (bila tersambung), lalu cetak PDF. */
  function cetakSetelahSegar() {
    const m = currentMeeting();
    if (window.Online.hasAdmin() && m && m.serverSaved) {
      showToast("Mengambil daftar hadir terbaru…");
      refreshFromServer(true).then(exportPDF, exportPDF);
    } else {
      exportPDF();
    }
  }

  function syncFormFromMeeting() {
    const m = currentMeeting();
    if (!m) return;
    $("#fJudul").value = m.judul || "";
    $("#fTanggal").value = m.tanggal || "";
    $("#fWaktuMulai").value = m.waktuMulai || "";
    $("#fWaktuSelesai").value = m.waktuSelesai || "";
    $("#fZona").value = zonaLabel(m.zonaWaktu);
    $("#fMode").value = m.mode || "Luring";
    $("#fLinkZoom").value = m.linkZoom || "";
    $("#fIdRapat").value = m.idRapat || "";
    $("#fPasscode").value = m.passcode || "";
    $("#fTempat").value = m.tempat || "";
    renderPejabatSelects();
    $("#fAgenda").value = m.agenda || "";
    $("#fTerima").checked = m.status !== "Ditutup";
    updateModeFields();
  }

  function normNama(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }

  /* ---------- Daftar Pimpinan Rapat & Notulis ---------- */
  function renderPejabatSelects() {
    const m = currentMeeting();
    if (!m) return;
    ["Pimpinan", "Notulis"].forEach((K) => {
      const peran = K.toLowerCase();
      const sel = $("#f" + K);
      sel.innerHTML = "";
      const add = (value, text) => { const o = document.createElement("option"); o.value = value; o.textContent = text; sel.appendChild(o); return o; };
      add("", "Pilih " + PERAN_LABEL[peran]);
      const list = pejabat.filter((x) => x.peran === K);
      list.forEach((x) => add(x.id, x.nama));
      let val = "";
      const byId = list.find((x) => x.id === m[peran + "Id"]);
      const byName = list.find((x) => normNama(x.nama) === normNama(m[peran]));
      if (byId) val = byId.id;
      else if (m[peran] && byName) val = byName.id;
      else if (m[peran]) { add("__lama__", m[peran]); val = "__lama__"; }
      add("__tambah__", "+ Tambah nama baru…");
      sel.value = val;
      sel.dataset.prev = val;
      updateNipHint(K);
    });
  }
  function updateNipHint(K) {
    const m = currentMeeting();
    const v = $("#f" + K).value;
    const pj = pejabat.find((x) => x.id === v);
    const nip = pj ? pj.nip : (v === "__lama__" ? m[K.toLowerCase() + "Nip"] : "");
    $("#f" + K + "Nip").textContent = nip ? "NIP. " + nip : "";
  }
  function onPejabatSelect(ev) {
    const sel = ev.target;
    const K = sel.id.slice(1);
    if (sel.value === "__tambah__") {
      sel.value = sel.dataset.prev || "";
      openPejabatModal(K);
      return;
    }
    sel.dataset.prev = sel.value;
    updateNipHint(K);
  }

  function openPejabatModal(peranK) {
    resetPejabatForm(peranK);
    renderPejabatList();
    $("#pejabatModal").classList.remove("hidden");
    $("#pejabatModal").setAttribute("aria-hidden", "false");
    setTimeout(() => $("#pjNama").focus(), 30);
  }
  function closePejabatModal() {
    $("#pejabatModal").classList.add("hidden");
    $("#pejabatModal").setAttribute("aria-hidden", "true");
    // pertahankan pilihan yang sedang dibuat di form
    const keep = { Pimpinan: $("#fPimpinan").value, Notulis: $("#fNotulis").value };
    renderPejabatSelects();
    ["Pimpinan", "Notulis"].forEach((K) => {
      const sel = $("#f" + K);
      if (keep[K] && keep[K] !== "__tambah__" && [...sel.options].some((o) => o.value === keep[K])) { sel.value = keep[K]; sel.dataset.prev = keep[K]; }
      updateNipHint(K);
    });
  }
  function resetPejabatForm(peranK) {
    $("#pjId").value = "";
    $("#pjNama").value = "";
    $("#pjNip").value = "";
    if (peranK) $("#pjPeran").value = peranK;
    $("#pjSave").textContent = "Simpan ke Daftar";
    $("#pjCancel").classList.add("hidden");
  }
  function renderPejabatList() {
    const host = $("#pjList");
    host.innerHTML = "";
    ["Pimpinan", "Notulis"].forEach((K) => {
      const h = document.createElement("h4");
      h.textContent = PERAN_LABEL[K.toLowerCase()];
      host.appendChild(h);
      const list = pejabat.filter((x) => x.peran === K);
      if (!list.length) {
        const e = document.createElement("p");
        e.className = "pj-empty";
        e.textContent = "Belum ada nama.";
        host.appendChild(e);
      }
      list.forEach((x) => {
        const row = document.createElement("div");
        row.className = "pj-row";
        const t = document.createElement("div");
        t.className = "pj-text";
        const n = document.createElement("div"); n.className = "pj-nama"; n.textContent = x.nama;
        const nip = document.createElement("div"); nip.className = "pj-nip"; nip.textContent = x.nip ? "NIP. " + x.nip : "NIP belum diisi";
        t.appendChild(n); t.appendChild(nip);
        const a = document.createElement("div");
        a.className = "pj-actions";
        const eb = document.createElement("button"); eb.type = "button"; eb.className = "btn btn-ghost btn-sm"; eb.textContent = "Ubah";
        eb.addEventListener("click", () => {
          $("#pjId").value = x.id; $("#pjPeran").value = x.peran; $("#pjNama").value = x.nama; $("#pjNip").value = x.nip || "";
          $("#pjSave").textContent = "Simpan Perubahan"; $("#pjCancel").classList.remove("hidden"); $("#pjNama").focus();
        });
        const db = document.createElement("button"); db.type = "button"; db.className = "btn btn-danger btn-sm"; db.textContent = "Hapus";
        db.addEventListener("click", () => removePejabat(x));
        a.appendChild(eb); a.appendChild(db);
        row.appendChild(t); row.appendChild(a);
        host.appendChild(row);
      });
    });
  }
  function savePejabatForm(ev) {
    ev.preventDefault();
    const nama = $("#pjNama").value.trim();
    if (!nama) { showToast("Nama wajib diisi.", "err"); $("#pjNama").focus(); return; }
    const nip = $("#pjNip").value.replace(/\s+/g, "").trim();
    const id = $("#pjId").value || uid();
    const item = { id: id, peran: $("#pjPeran").value === "Notulis" ? "Notulis" : "Pimpinan", nama: nama, nip: nip };
    const i = pejabat.findIndex((x) => x.id === id);
    if (i >= 0) pejabat[i] = item; else pejabat.push(item);
    savePejabatState();
    resetPejabatForm(item.peran);
    renderPejabatList();
    if (window.Online.hasAdmin()) {
      window.Online.savePejabat(item).then(() => showToast("Tersimpan di daftar dan Google Sheet.", "ok"))
        .catch((e) => showToast("Tersimpan di perangkat ini, tetapi gagal ke Google Sheet: " + e.message, "err"));
    } else {
      showToast("Tersimpan di daftar.", "ok");
    }
  }
  function removePejabat(x) {
    if (!window.confirm("Hapus " + x.nama + " dari daftar " + PERAN_LABEL[x.peran.toLowerCase()] + "?")) return;
    pejabat = pejabat.filter((y) => y.id !== x.id);
    savePejabatState();
    renderPejabatList();
    if (window.Online.hasAdmin()) window.Online.deletePejabat(x.id).catch((e) => showToast("Gagal menghapus di Google Sheet: " + e.message, "err"));
  }
  function syncPejabatFromServer() {
    if (!window.Online.hasAdmin()) return Promise.resolve();
    return window.Online.listPejabat().then((res) => {
      const server = res.pejabat || [];
      const ids = {};
      server.forEach((x) => { ids[x.id] = true; });
      // nama yang baru ada di perangkat ini ikut dikirim ke Sheet
      const lokal = pejabat.filter((x) => !ids[x.id]);
      pejabat = server.concat(lokal);
      savePejabatState();
      renderPejabatSelects();
      return Promise.all(lokal.map((x) => window.Online.savePejabat(x).catch(() => null)));
    }).catch(() => null);
  }

  /* ---------- Pilihan Instansi & Bagian ---------- */
  const PILIH_BARU = "__baru__";
  const refDicek = {}; // nama Instansi/Bagian dari peserta yang sudah dicocokkan dengan Sheet
  function urutNama(list) { return list.slice().sort((a, b) => a.nama.localeCompare(b.nama, "id")); }
  /** Isi dropdown Instansi/Bagian; nilai yang tidak ada di daftar ditampilkan di kotak "baru". */
  function renderPilih(sel, nilai) {
    const jenis = sel.dataset.pilih;
    const baru = document.getElementById(sel.id.replace(/Sel$/, "Baru"));
    const sekarang = nilai !== undefined ? nilai : getPilih(sel);
    sel.innerHTML = "";
    const add = (v, t) => { const o = document.createElement("option"); o.value = v; o.textContent = t; sel.appendChild(o); };
    add("", "Pilih " + JENIS_LABEL[jenis].toLowerCase());
    urutNama(referensi[jenis] || []).forEach((x) => add(x.nama, x.nama));
    const admin = !pvRouteId;
    if (admin || bolehTambahRef) add(PILIH_BARU, "+ Tambah " + (jenis === "instansi" ? "instansi" : "bagian") + " baru…");
    setPilih(sel, sekarang);
    if (baru && sel.value !== PILIH_BARU) baru.classList.add("hidden");
  }
  function getPilih(sel) {
    if (sel.value === PILIH_BARU) {
      const baru = document.getElementById(sel.id.replace(/Sel$/, "Baru"));
      return baru ? baru.value.trim() : "";
    }
    return sel.value;
  }
  function setPilih(sel, nilai) {
    nilai = String(nilai || "").trim();
    const baru = document.getElementById(sel.id.replace(/Sel$/, "Baru"));
    const cocok = [...sel.options].find((o) => o.value && o.value !== PILIH_BARU && normNama(o.value) === normNama(nilai));
    if (!nilai) { sel.value = ""; if (baru) { baru.value = ""; baru.classList.add("hidden"); } return; }
    if (cocok) { sel.value = cocok.value; if (baru) { baru.value = ""; baru.classList.add("hidden"); } return; }
    // nilai di luar daftar (mis. hasil pencarian): tampilkan sebagai isian baru
    if (![...sel.options].some((o) => o.value === PILIH_BARU)) {
      const o = document.createElement("option"); o.value = nilai; o.textContent = nilai;
      sel.insertBefore(o, sel.options[1] || null);
      sel.value = nilai;
      return;
    }
    sel.value = PILIH_BARU;
    if (baru) { baru.value = nilai; baru.classList.remove("hidden"); }
  }
  function onPilihChange(ev) {
    const sel = ev.target;
    const baru = document.getElementById(sel.id.replace(/Sel$/, "Baru"));
    if (!baru) return;
    if (sel.value === PILIH_BARU) { baru.classList.remove("hidden"); baru.focus(); }
    else { baru.classList.add("hidden"); baru.value = ""; }
  }
  function renderSemuaPilih() { $$("select[data-pilih]").forEach((sel) => renderPilih(sel)); }
  /** Catat nama Instansi/Bagian baru di daftar perangkat ini (server menambahkannya saat data dikirim). */
  function ingatReferensi(jenis, nama) {
    nama = String(nama || "").trim();
    if (!nama) return;
    if ((referensi[jenis] || []).some((x) => normNama(x.nama) === normNama(nama))) return;
    referensi[jenis].push({ id: "", nama: nama });
    saveReferensiState();
  }
  function syncReferensiFromServer() {
    if (!window.Online.available) return Promise.resolve();
    return window.Online.listReferensi().then((res) => {
      const server = res.referensi || { instansi: [], bagian: [] };
      const kirim = [];
      ["instansi", "bagian"].forEach((j) => {
        const ada = {};
        (server[j] || []).forEach((x) => { ada[normNama(x.nama)] = true; });
        // nama yang baru dicatat di perangkat ini ikut dikirim ke Sheet
        (referensi[j] || []).forEach((x) => { if (!ada[normNama(x.nama)] && !x.id) kirim.push({ jenis: j, nama: x.nama }); });
        referensi[j] = (server[j] || []).concat((referensi[j] || []).filter((x) => !ada[normNama(x.nama)] && !x.id));
      });
      saveReferensiState();
      renderSemuaPilih();
      if (!window.Online.hasAdmin()) return null;
      return Promise.all(kirim.map((it) => window.Online.saveReferensi(it).then((r) => {
        const x = referensi[it.jenis].find((y) => normNama(y.nama) === normNama(it.nama));
        if (x && r && r.id) x.id = r.id;
      }).catch(() => null))).then(saveReferensiState);
    }).catch(() => null);
  }

  function openRefModal(jenis) {
    resetRefForm(jenis);
    renderRefList();
    $("#refModal").classList.remove("hidden");
    $("#refModal").setAttribute("aria-hidden", "false");
    setTimeout(() => $("#rfNama").focus(), 30);
    syncReferensiFromServer().then(renderRefList);
  }
  function closeRefModal() {
    $("#refModal").classList.add("hidden");
    $("#refModal").setAttribute("aria-hidden", "true");
    renderSemuaPilih();
  }
  function resetRefForm(jenis) {
    $("#rfId").value = "";
    $("#rfNama").value = "";
    if (jenis) $("#rfJenis").value = jenis;
    $("#rfSave").textContent = "Simpan ke Daftar";
    $("#rfCancel").classList.add("hidden");
    $("#rfJenis").disabled = false;
  }
  function renderRefList() {
    const host = $("#rfList");
    host.innerHTML = "";
    ["instansi", "bagian"].forEach((j) => {
      const h = document.createElement("h4");
      h.textContent = JENIS_LABEL[j];
      host.appendChild(h);
      const list = urutNama(referensi[j] || []);
      if (!list.length) {
        const e = document.createElement("p"); e.className = "pj-empty"; e.textContent = "Belum ada nama.";
        host.appendChild(e);
      }
      list.forEach((x) => {
        const row = document.createElement("div"); row.className = "pj-row";
        const t = document.createElement("div"); t.className = "pj-text";
        const n = document.createElement("div"); n.className = "pj-nama"; n.textContent = x.nama;
        t.appendChild(n);
        const a = document.createElement("div"); a.className = "pj-actions";
        const eb = document.createElement("button"); eb.type = "button"; eb.className = "btn btn-ghost btn-sm"; eb.textContent = "Ubah";
        eb.addEventListener("click", () => {
          $("#rfId").value = x.id || ("nama:" + x.nama); $("#rfJenis").value = j; $("#rfJenis").disabled = true; $("#rfNama").value = x.nama;
          $("#rfSave").textContent = "Simpan Perubahan"; $("#rfCancel").classList.remove("hidden"); $("#rfNama").focus();
        });
        const db = document.createElement("button"); db.type = "button"; db.className = "btn btn-danger btn-sm"; db.textContent = "Hapus";
        db.addEventListener("click", () => removeRef(j, x));
        a.appendChild(eb); a.appendChild(db);
        row.appendChild(t); row.appendChild(a);
        host.appendChild(row);
      });
    });
  }
  function saveRefForm(ev) {
    ev.preventDefault();
    const jenis = $("#rfJenis").value === "bagian" ? "bagian" : "instansi";
    const nama = $("#rfNama").value.trim();
    if (!nama) { showToast("Nama wajib diisi.", "err"); $("#rfNama").focus(); return; }
    const idLama = $("#rfId").value;
    const list = referensi[jenis];
    const lama = idLama ? list.find((x) => (x.id || ("nama:" + x.nama)) === idLama) : null;
    if (list.some((x) => x !== lama && normNama(x.nama) === normNama(nama))) {
      showToast("\"" + nama + "\" sudah ada di daftar " + JENIS_LABEL[jenis] + ".", "err"); return;
    }
    const item = lama || { id: "", nama: nama };
    item.nama = nama;
    if (!lama) list.push(item);
    saveReferensiState();
    resetRefForm(jenis);
    renderRefList();
    if (window.Online.hasAdmin()) {
      window.Online.saveReferensi({ id: item.id || undefined, jenis: jenis, nama: nama }).then((r) => {
        if (r && r.id) { item.id = r.id; saveReferensiState(); }
        showToast("Tersimpan di daftar dan Google Sheet.", "ok");
      }).catch((e) => showToast("Tersimpan di perangkat ini, tetapi gagal ke Google Sheet: " + e.message, "err"));
    } else {
      showToast("Tersimpan di daftar.", "ok");
    }
  }
  function removeRef(jenis, x) {
    if (!window.confirm("Hapus " + x.nama + " dari daftar " + JENIS_LABEL[jenis] + "?")) return;
    referensi[jenis] = referensi[jenis].filter((y) => y !== x);
    saveReferensiState();
    renderRefList();
    if (x.id && window.Online.hasAdmin()) window.Online.deleteReferensi(x.id).catch((e) => showToast("Gagal menghapus di Google Sheet: " + e.message, "err"));
  }

  /* ---------- Pencarian data peserta (NIP/NIDN/NIM) ---------- */
  function normNip(s) { return String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, ""); }
  const JENIS_NO = ["NIP", "NIDN", "NIM", "NIK"];
  const CONTOH_NO = { NIP: "Ketik NIP Anda", NIDN: "Ketik NIDN Anda", NIM: "Ketik NIM Anda", NIK: "16 angka NIK di KTP" };
  function jenisNo(v) { return JENIS_NO.indexOf(v) >= 0 ? v : "NIP"; }
  /** Nomor induk yang boleh ditampilkan: NIK tamu tidak pernah ditampilkan. */
  function nomorTampil(p) {
    if (p.jenisNomor === "NIK") return "NIK (disembunyikan)";
    return p.nip ? (p.jenisNomor && p.jenisNomor !== "NIP" ? p.jenisNomor + " " : "") + p.nip : "-";
  }
  function nomorSah(jenis, nomor) {
    const k = normNip(nomor);
    return jenis === "NIK" ? /^\d{16}$/.test(k) : k.length >= 5;
  }
  function pesanNomor(jenis) { return jenis === "NIK" ? "NIK harus 16 angka." : "Tulis " + jenis + " dulu (minimal 5 karakter)."; }
  function isiDariData(prefix, d) {
    $("#" + prefix + "Nama").value = d.nama || "";
    $("#" + prefix + "Jabatan").value = d.jabatan || "";
    setPilih($("#" + prefix + "InstansiSel"), d.instansi || "");
    setPilih($("#" + prefix + "BagianSel"), d.bagian || "");
  }
  function hint(el, teks, jenis) {
    el.textContent = teks;
    el.classList.remove("ok", "err");
    if (jenis) el.classList.add(jenis);
  }
  /** Penyelenggara: cari dulu di kegiatan yang tersimpan di perangkat ini, lalu di Google Sheet. */
  function cariPesertaAdmin() {
    const nip = $("#pNip").value.trim();
    const jenis = jenisNo($("#pJenisNo").value);
    const el = $("#pCariHint");
    const kunci = normNip(nip);
    if (!nomorSah(jenis, nip)) { hint(el, pesanNomor(jenis), "err"); $("#pNip").focus(); return; }
    let lokal = null;
    meetings.forEach((m) => (m.peserta || []).forEach((p) => {
      if (jenisNo(p.jenisNomor) === jenis && normNip(p.nip) === kunci && (!lokal || (p.ttdTs || 0) >= (lokal.ttdTs || 0))) lokal = p;
    }));
    if (lokal) { isiDariData("p", lokal); hint(el, "Data ditemukan. Periksa dan ubah bila ada yang berubah.", "ok"); return; }
    const m = currentMeeting();
    if (!window.Online.hasAdmin() || !m || !m.serverSaved) { hint(el, "Belum ada data untuk nomor ini. Silakan isi lengkap.", ""); $("#pNama").focus(); return; }
    hint(el, "Mencari…", "");
    window.Online.cari(m.id, nip, true, jenis).then((res) => {
      if (res.ditemukan) { isiDariData("p", res.data); hint(el, "Data ditemukan. Periksa dan ubah bila ada yang berubah.", "ok"); }
      else { hint(el, "Belum ada data untuk nomor ini. Silakan isi lengkap.", ""); $("#pNama").focus(); }
    }).catch((e) => hint(el, "Pencarian gagal: " + e.message, "err"));
  }

  /* ---------- Tanda tangan pengesahan (Pimpinan Rapat & Notulis) ---------- */
  function renderPengesahan() {
    const m = currentMeeting();
    if (!m) return;
    [["pimpinan", "Pimpinan"], ["notulis", "Notulis"]].forEach(([peran, K]) => {
      $("#pg" + K + "Nama").textContent = m[peran] ? m[peran] + (m[peran + "Nip"] ? " (NIP. " + m[peran + "Nip"] + ")" : "") : "Belum dipilih";
      const btn = $("#pg" + K + "Ttd");
      btn.innerHTML = "";
      if (m["ttd" + K]) {
        const img = document.createElement("img");
        img.src = m["ttd" + K];
        img.alt = "Tanda tangan " + PERAN_LABEL[peran];
        btn.appendChild(img);
        btn.title = "Ganti tanda tangan";
      } else {
        const ph = document.createElement("span");
        ph.className = "ttd-placeholder";
        ph.textContent = "Belum tanda tangan";
        btn.appendChild(ph);
        btn.title = "Tanda tangan di perangkat ini";
      }
    });
  }

  function updateModeFields() {
    const mode = $("#fMode").value;
    const show = (mode === "Daring" || mode === "Hybrid");
    $("#remoteFields").classList.toggle("hidden", !show);
  }

  function readFormIntoMeeting() {
    const m = currentMeeting();
    if (!m) return;
    m.judul = $("#fJudul").value.trim();
    m.tanggal = $("#fTanggal").value;
    m.waktuMulai = $("#fWaktuMulai").value;
    m.waktuSelesai = $("#fWaktuSelesai").value;
    m.zonaWaktu = zonaLabel($("#fZona").value);
    m.tempat = $("#fTempat").value.trim();
    ["pimpinan", "notulis"].forEach((peran) => {
      const K = peran === "pimpinan" ? "Pimpinan" : "Notulis";
      const v = $("#f" + K).value;
      const lamaNama = m[peran] || "";
      if (v === "__lama__") return; // nama lama yang tidak ada di daftar tetap dipakai
      const pj = pejabat.find((x) => x.id === v);
      m[peran] = pj ? pj.nama : "";
      m[peran + "Nip"] = pj ? (pj.nip || "") : "";
      m[peran + "Id"] = pj ? pj.id : "";
      // Penandatangan diganti: tanda tangan lama tidak berlaku
      if (normNama(lamaNama) !== normNama(m[peran])) { m["ttd" + K] = null; m["ttd" + K + "Ts"] = null; }
    });
    m.agenda = $("#fAgenda").value.trim();
    m.mode = $("#fMode").value || "Luring";
    m.linkZoom = $("#fLinkZoom").value.trim();
    m.idRapat = $("#fIdRapat").value.trim();
    m.passcode = $("#fPasscode").value.trim();
    m.status = $("#fTerima").checked ? "Dibuka" : "Ditutup";
  }

  function renderTable() {
    const m = currentMeeting();
    const tbody = $("#pesertaBody");
    tbody.innerHTML = "";
    const hadir = m.peserta.filter((p) => p.ttd).length;
    $("#countChip").textContent = m.peserta.length + " peserta · " + hadir + " TTD";

    if (!m.peserta.length) {
      $("#emptyState").style.display = "block";
      return;
    }
    $("#emptyState").style.display = "none";

    m.peserta.forEach((p, i) => {
      const tr = document.createElement("tr");

      const tdNo = document.createElement("td");
      tdNo.className = "c-no";
      tdNo.textContent = i + 1;

      const tdNama = document.createElement("td");
      const nSpan = document.createElement("div");
      nSpan.className = "nama-cell";
      nSpan.textContent = p.nama || "-";
      const sSpan = document.createElement("div");
      sSpan.className = "sub-cell";
      sSpan.textContent = [p.jabatan, p.bagian, p.instansi].filter(Boolean).join(" · ");
      tdNama.appendChild(nSpan);
      tdNama.appendChild(sSpan);
      if (p.synced) {
        const badge = document.createElement("div");
        badge.className = "src-badge" + (p.sumber === "Link peserta" ? " link" : "");
        badge.textContent = p.sumber === "Link peserta" ? "📱 Isi sendiri lewat link" : "☁️ Tersimpan di Google Sheet";
        tdNama.appendChild(badge);
      }

      const tdNip = document.createElement("td");
      tdNip.textContent = nomorTampil(p);

      const tdJab = document.createElement("td");
      tdJab.textContent = [p.jabatan, p.bagian, p.instansi].filter(Boolean).join(" · ") || "-";

      const tdTtd = document.createElement("td");
      tdTtd.className = "ttd-cell";
      const thumb = document.createElement("button");
      thumb.type = "button";
      thumb.className = "ttd-thumb";
      thumb.title = p.ttd ? "Lihat / ganti tanda tangan" : "Isi tanda tangan";
      if (p.ttd) {
        const img = document.createElement("img");
        img.src = p.ttd;
        img.alt = "Tanda tangan";
        thumb.appendChild(img);
      } else {
        const ph = document.createElement("span");
        ph.className = "ttd-placeholder";
        ph.textContent = "Tanda tangan";
        thumb.appendChild(ph);
      }
      thumb.addEventListener("click", () => openSignature(p.id));
      tdTtd.appendChild(thumb);

      const tdAksi = document.createElement("td");
      tdAksi.className = "c-aksi";
      const del = document.createElement("button");
      del.type = "button";
      del.className = "icon-btn del";
      del.title = "Hapus peserta";
      del.textContent = "🗑";
      del.addEventListener("click", () => removePeserta(p.id));
      tdAksi.appendChild(del);

      tr.appendChild(tdNo);
      tr.appendChild(tdNama);
      tr.appendChild(tdNip);
      tr.appendChild(tdJab);
      tr.appendChild(tdTtd);
      tr.appendChild(tdAksi);
      tbody.appendChild(tr);
    });
  }

  function renderAll() {
    renderMeetingSelect();
    syncFormFromMeeting();
    renderTable();
    renderPengesahan();
    renderNotulen();
  }

  /* ---------- Notulen rapat (penyelenggara) ---------- */
  let ntEditor = null, ntTimer = null, ntSimpanTimer = null, ntJalan = null;
  function infoRapat(m) {
    return { pimpinan: m.pimpinan, waktuMulai: m.waktuMulai, waktuSelesai: m.waktuSelesai, zonaWaktu: m.zonaWaktu };
  }
  function saranPIC() {
    const m = currentMeeting();
    const nama = [];
    const tambah = (x) => { x = String(x || "").trim(); if (x && nama.indexOf(x) < 0) nama.push(x); };
    if (m) { tambah(m.pimpinan); tambah(m.notulis); m.peserta.forEach((p) => tambah(p.nama)); }
    pejabat.forEach((x) => tambah(x.nama));
    return nama;
  }
  function renderNotulen() {
    const m = currentMeeting();
    if (!m || !$("#ntEditor")) return;
    if (!ntEditor) ntEditor = window.Notulen.pasangEditor($("#ntEditor"), { ubah: onNotulenUbah, saranPIC: saranPIC });
    if (ntEditor.sedangDiketik()) return;
    // pembuka/penutup otomatis mengikuti data kegiatan terbaru (pimpinan, jam)
    if (m.notulen) m.notulen = window.Notulen.selaraskan(m.notulen, infoRapat(m));
    ntEditor.setIsi(m.notulen || window.Notulen.baru(infoRapat(m)));
    updateNtStatus();
  }
  function jamKini() { const d = new Date(); return pad2(d.getHours()) + "." + pad2(d.getMinutes()); }
  function updateNtStatus(teks, jenis) {
    const el = $("#ntStatus");
    if (!el) return;
    const m = currentMeeting();
    if (!teks) {
      if (!m.notulen && !m.notulenTs) { teks = "Belum ada notulen"; jenis = ""; }
      else if (m.notulenUbah) {
        teks = window.Online.hasAdmin() ? "Belum tersimpan ke Google Sheet" : "Tersimpan di perangkat ini";
        jenis = window.Online.hasAdmin() ? "warn" : "";
      } else { teks = "Tersimpan di Google Sheet" + (m.notulenOleh === "Notulis" ? " · diisi Notulis" : ""); jenis = "ok"; }
    }
    el.textContent = teks;
    el.className = "chip " + (jenis || "");
  }
  function onNotulenUbah(n) {
    const m = currentMeeting();
    m.notulen = n;
    m.notulenUbah = true;
    clearTimeout(ntTimer);
    ntTimer = setTimeout(saveState, 600);
    updateNtStatus();
    if (window.Online.hasAdmin()) {
      clearTimeout(ntSimpanTimer);
      ntSimpanTimer = setTimeout(() => simpanNotulenServer(true), 3000);
    }
  }
  /** Kirim notulen ke Google Sheet. Bila notulis sudah mengubahnya lebih dulu, Bapak memilih versi mana yang dipakai. */
  function simpanNotulenServer(diam) {
    const m = currentMeeting();
    clearTimeout(ntSimpanTimer);
    if (ntEditor && m.notulen) { m.notulen = ntEditor.isi(); }
    if (!window.Online.hasAdmin()) {
      saveState();
      if (!diam) showToast("Notulen tersimpan di perangkat ini. Isi Kunci Admin untuk menyimpannya ke Google Sheet.");
      return Promise.resolve();
    }
    if (!m.notulen) m.notulen = ntEditor ? ntEditor.isi() : window.Notulen.baru(infoRapat(m));
    if (ntJalan) return ntJalan.then(() => simpanNotulenServer(diam));
    const kirim = m.notulen;
    updateNtStatus("Menyimpan…", "");
    const awal = m.serverSaved ? Promise.resolve() : pushMeeting(m);
    const janji = awal.then(() => window.Online.saveNotulen(m.id, kirim, m.notulenTs || null)).then((r) => {
      m.notulenTs = r.ts;
      m.notulenOleh = "Penyelenggara";
      if (m.notulen === kirim) m.notulenUbah = false;
      saveState();
      if (currentMeeting() === m) updateNtStatus("Tersimpan di Google Sheet " + jamKini(), "ok");
      if (!diam) showToast("Notulen tersimpan.", "ok");
    }).catch((e) => {
      if (e && e.code === "KONFLIK" && e.data && e.data.notulen) {
        const srv = e.data.notulen;
        const pakai = window.confirm("Notulen kegiatan ini baru saja diubah" + (srv.oleh === "Notulis" ? " oleh Notulis" : " di perangkat lain") +
          ".\n\nOK: pakai versi terbaru itu.\nBatal: timpa dengan isian di layar ini.");
        m.notulenTs = srv.ts;
        if (pakai) {
          m.notulen = window.Notulen.normal(srv.isi || {});
          m.notulenOleh = srv.oleh;
          m.notulenUbah = false;
          saveState();
          if (currentMeeting() === m && ntEditor) ntEditor.setIsi(m.notulen);
          updateNtStatus();
          return;
        }
        ntJalan = null;
        m.notulenUbah = true;
        return simpanNotulenServer(diam);
      }
      updateNtStatus("Gagal menyimpan ke Google Sheet", "err");
      if (!diam) showToast("Gagal menyimpan notulen: " + e.message + " Isian tetap tersimpan di perangkat ini.", "err");
    }).finally(() => { if (ntJalan === janji) ntJalan = null; });
    ntJalan = janji;
    return janji;
  }
  /** Terima notulen terbaru dari server (mis. diisi Notulis) bila di layar ini tidak sedang diubah. */
  function mergeNotulen(m, n) {
    if (!n || m.notulenUbah) return false;
    if (currentMeeting() === m && ntEditor && ntEditor.sedangDiketik()) return false;
    m.notulen = window.Notulen.normal(n.isi || {});
    m.notulenTs = n.ts;
    m.notulenOleh = n.oleh;
    if (currentMeeting() === m && ntEditor) { ntEditor.setIsi(m.notulen); updateNtStatus(); }
    return true;
  }
  function namaNotulen(m, ext) {
    const kata = String(m.judul || "Rapat").replace(/[\\/:*?"<>|]+/g, " ").split(/\s+/).filter(Boolean).slice(0, 6).join(" ");
    const d = new Date((m.tanggal || toISO(new Date())) + "T00:00:00");
    const tgl = isNaN(d) ? "" : " " + d.getDate() + " " + NAMA_BULAN[d.getMonth()] + " " + d.getFullYear();
    return "Notulen " + kata + tgl + ext;
  }
  function siapkanNotulenEkspor(m) {
    if (ntEditor && m.notulen && !ntEditor.sedangDiketik()) m.notulen = ntEditor.isi();
    const salin = Object.assign({}, m, { notulen: m.notulen || window.Notulen.baru(infoRapat(m)) });
    const ttd = (data) => (data ? imageSize(data).then((size) => ({ data: data, size: size })) : Promise.resolve(null));
    return tungguSegar().then(() => Promise.all([loadPdfAssets(), ttd(m.ttdPimpinan), ttd(m.ttdNotulis)]))
      .then(([assets, a, b]) => {
        const kop = assets.kop ? imageSize(assets.kop) : Promise.resolve(null);
        return kop.then((sz) => [salin, Object.assign({}, assets, { kopW: sz ? sz.w : 1654, kopH: sz ? sz.h : 389 }), { pimpinan: a, notulis: b }]);
      });
  }
  function eksporNotulenWord() {
    const m = currentMeeting();
    showToast("Menyiapkan notulen Word…");
    Promise.all([loadDocxLib(), siapkanNotulenEkspor(m)]).then(([D, [salin, assets, ttd]]) =>
      D.Packer.toBlob(window.Notulen.buatWord(D, salin, assets, ttd))
    ).then((blob) => {
      download(namaNotulen(m, ".docx"), blob);
      showToast("Notulen Word diekspor.", "ok");
    }).catch((e) => { console.error(e); showToast("Gagal membuat notulen Word: " + e.message, "err"); });
  }
  function eksporNotulenPDF() {
    const m = currentMeeting();
    if (typeof window.jspdf === "undefined") { showToast("Library PDF belum termuat.", "err"); return; }
    showToast("Menyiapkan notulen PDF…");
    siapkanNotulenEkspor(m).then(([salin, assets, ttd]) => {
      window.Notulen.buatPDF(window.jspdf.jsPDF, salin, assets, ttd).save(namaNotulen(m, ".pdf"));
      showToast("Notulen PDF diekspor.", "ok");
    }).catch((e) => { console.error(e); showToast("Gagal membuat notulen PDF: " + e.message, "err"); });
  }

  /* ---------- Aksi Kegiatan ---------- */
  function saveMeeting() {
    readFormIntoMeeting();
    saveState();
    renderMeetingSelect();
    renderNotulen(); // kalimat pembuka/penutup otomatis ikut data kegiatan terbaru
    const m = currentMeeting();
    if (!window.Online.hasAdmin()) {
      showToast("Data kegiatan disimpan di perangkat ini.", "ok");
      return;
    }
    pushMeeting(m).then(() => {
      showToast("Data kegiatan disimpan ke Google Sheet.", "ok");
      startPolling();
    }).catch((e) => {
      showToast("Tersimpan di perangkat ini, tetapi gagal ke Google Sheet: " + e.message, "err");
    });
  }

  function pushMeeting(m) {
    return window.Online.saveMeeting(m).then((res) => {
      if (res && res.tokenPimpinan) m.tokenPimpinan = res.tokenPimpinan;
      if (res && res.tokenNotulis) m.tokenNotulis = res.tokenNotulis;
      m.serverSaved = true;
      m.pendingPush = false;
      saveState();
      return true;
    }).catch((e) => {
      if (e && e.code === "DIHAPUS") {
        // sudah dihapus dari perangkat lain: buang juga di sini
        buangKegiatanLokal(m.id);
        showToast("Kegiatan \"" + (m.judul || "") + "\" sudah dihapus di Google Sheet.", "err");
        throw e;
      }
      m.pendingPush = true;
      saveState();
      throw e;
    });
  }

  function buangKegiatanLokal(id) {
    meetings = meetings.filter((x) => x.id !== id);
    if (!meetings.find((x) => x.id === activeId)) {
      const urut = meetings.slice().sort((a, b) => String(b.tanggal || "").localeCompare(String(a.tanggal || "")));
      activeId = urut[0] ? urut[0].id : null;
    }
    ensureMeeting();
    saveState();
    lastSyncAt = null;
    renderAll();
    startPolling();
  }

  /** Hapus kegiatan: di Sheet hanya ditandai "Dihapus", tanda tangan di Drive tetap ada. */
  function deleteMeeting(target) {
    const m = target || currentMeeting();
    if (!m) return;
    const nama = m.judul || "Kegiatan";
    const diServer = window.Online.available && (m.serverSaved || (m.peserta || []).some((p) => p.synced));
    if (diServer && !window.Online.hasAdmin()) {
      openSettings("Isi Kunci Admin dulu untuk menghapus kegiatan yang sudah tersimpan di Google Sheet.");
      return;
    }
    const pesan = "Hapus kegiatan \"" + nama + "\"?\n\n" +
      (m.peserta.length ? "Daftar hadirnya (" + m.peserta.length + " peserta) ikut hilang dari aplikasi. " : "") +
      (diServer
        ? "Link peserta dan link tanda tangan tidak berlaku lagi. Di Google Sheet kegiatan ini hanya ditandai \"Dihapus\", dan tanda tangan di Google Drive tetap tersimpan, jadi masih bisa dipulihkan."
        : "Kegiatan ini hanya ada di perangkat ini dan tidak bisa dipulihkan.");
    if (!window.confirm(pesan)) return;
    stopPolling();
    if (!diServer) { buangKegiatanLokal(m.id); showToast("Kegiatan dihapus.", "ok"); return; }
    window.Online.deleteMeeting(m.id).then(() => {
      buangKegiatanLokal(m.id);
      if (!$("#arsipModal").classList.contains("hidden")) renderArsip();
      showToast("Kegiatan \"" + nama + "\" dihapus.", "ok");
    }).catch((e) => {
      startPolling();
      showToast("Gagal menghapus di Google Sheet: " + e.message + " Kegiatan belum dihapus.", "err");
    });
  }

  function newMeeting() {
    const now = new Date();
    const m = {
      id: uid(), judul: "Kegiatan Baru",
      tanggal: toISO(now), waktuMulai: toHM(now), waktuSelesai: "", zonaWaktu: "WITA", mode: "Luring",
      linkZoom: "", idRapat: "", passcode: "",
      tempat: "", pimpinan: "", notulis: "", agenda: "", status: "Dibuka",
      peserta: [], createdAt: Date.now()
    };
    meetings.push(m);
    activeId = m.id;
    saveState();
    renderAll();
    lastSyncAt = null;
    startPolling();
    $("#fJudul").focus();
    showToast("Kegiatan baru dibuat.", "ok");
  }

  /* ---------- Peserta ---------- */
  function addPeserta(ev) {
    ev.preventDefault();
    const nama = $("#pNama").value.trim();
    if (!nama) {
      showToast("Nama peserta wajib diisi.", "err");
      $("#pNama").focus();
      return;
    }
    const m = currentMeeting();
    const nip = $("#pNip").value.trim();
    const jenis = jenisNo($("#pJenisNo").value);
    if (nip && !nomorSah(jenis, nip)) { showToast(pesanNomor(jenis), "err"); $("#pNip").focus(); return; }
    if (nip && m.peserta.some((p) => jenisNo(p.jenisNomor) === jenis && normNip(p.nip) === normNip(nip))) {
      showToast((jenis === "NIK" ? "NIK ini" : jenis + " " + nip) + " sudah ada di daftar hadir kegiatan ini.", "err");
      return;
    }
    const instansi = getPilih($("#pInstansiSel"));
    const bagian = getPilih($("#pBagianSel"));
    m.peserta.push({
      id: uid(),
      nama: nama,
      nip: nip,
      jenisNomor: nip ? jenis : "",
      jabatan: $("#pJabatan").value.trim(),
      instansi: instansi,
      bagian: bagian,
      ttd: null,
      ttdTs: null
    });
    ingatReferensi("instansi", instansi);
    ingatReferensi("bagian", bagian);
    $("#pNama").value = "";
    $("#pNip").value = "";
    $("#pJabatan").value = "";
    renderSemuaPilih();
    setPilih($("#pInstansiSel"), "");
    setPilih($("#pBagianSel"), "");
    hint($("#pCariHint"), "", "");
    saveState();
    renderTable();
    $("#pNip").focus();
  }

  function removePeserta(id) {
    const m = currentMeeting();
    const p = m.peserta.find((x) => x.id === id);
    if (!p) return;
    const dropLocal = () => {
      m.peserta = m.peserta.filter((x) => x.id !== id);
      saveState();
      renderTable();
    };
    if (!p.synced) {
      dropLocal();
      showToast("Peserta dihapus.");
      return;
    }
    if (!window.Online.hasAdmin()) {
      showToast("Peserta ini tersimpan di Google Sheet. Isi Kunci Admin di Pengaturan untuk menghapusnya.", "err");
      return;
    }
    if (!window.confirm("Hapus " + (p.nama || "peserta ini") + " dari daftar hadir?\nData dan tanda tangannya juga dihapus dari Google Sheet dan Drive.")) return;
    window.Online.deletePeserta(m.id, p.id).then(() => {
      dropLocal();
      showToast("Peserta dihapus dari daftar hadir.", "ok");
    }).catch((e) => showToast("Gagal menghapus: " + e.message, "err"));
  }

  /* ---------- Modal Tanda Tangan ---------- */
  function openSignature(pid) {
    const m = currentMeeting();
    let p;
    if (pid.indexOf("peran:") === 0) {
      const peran = pid.slice(6), K = peran === "pimpinan" ? "Pimpinan" : "Notulis";
      readFormIntoMeeting();
      if (!m[peran]) { showToast("Pilih " + PERAN_LABEL[peran] + " dulu di Data Kegiatan.", "err"); return; }
      p = { nama: PERAN_LABEL[peran] + ": " + m[peran], ttd: m["ttd" + K] };
    } else {
      p = m.peserta.find((x) => x.id === pid);
    }
    if (!p) return;
    currentSigParticipant = pid;
    $("#sigFor").textContent = p.nama || "Peserta";
    $("#signatureModal").classList.remove("hidden");
    $("#signatureModal").setAttribute("aria-hidden", "false");

    const canvas = $("#sigCanvas");
    setTimeout(() => {
      if (sigPad) sigPad.destroy();
      sigPad = new SignaturePad(canvas);
      const ph = $("#sigPlaceholder");
      sigPad.onChange = () => ph.classList.toggle("hidden", !sigPad.isEmpty);
      if (p.ttd) { sigPad.loadDataURL(p.ttd); ph.classList.add("hidden"); }
      else { ph.classList.remove("hidden"); }
    }, 30);
  }

  function closeSignature() {
    $("#signatureModal").classList.add("hidden");
    $("#signatureModal").setAttribute("aria-hidden", "true");
    currentSigParticipant = null;
    if (sigPad) { sigPad.destroy(); sigPad = null; }
  }

  function saveOfficialSignature(peran) {
    const m = currentMeeting();
    if (!sigPad || sigPad.isEmpty) {
      showToast("Tanda tangan masih kosong, silakan tulis dulu di kotak.", "err");
      return;
    }
    const K = peran === "pimpinan" ? "Pimpinan" : "Notulis";
    m["ttd" + K] = sigPad.toCompactDataURL();
    m["ttd" + K + "Ts"] = Date.now();
    saveState();
    renderPengesahan();
    closeSignature();
    if (!window.Online.hasAdmin()) { showToast("Tanda tangan disimpan di perangkat ini.", "ok"); return; }
    pushMeeting(m).then(() => window.Online.signOfficial(m.id, peran, m["ttd" + K])).then((res) => {
      if (res && res.ts) m["ttd" + K + "Ts"] = res.ts;
      saveState();
      showToast("Tanda tangan " + PERAN_LABEL[peran] + " disimpan ke Google Sheet.", "ok");
    }).catch((e) => showToast("Tersimpan di perangkat ini saja: " + e.message, "err"));
  }

  function saveSignatureFromModal() {
    if (String(currentSigParticipant || "").indexOf("peran:") === 0) { saveOfficialSignature(currentSigParticipant.slice(6)); return; }
    const m = currentMeeting();
    const p = m.peserta.find((x) => x.id === currentSigParticipant);
    if (!p) return;
    if (!sigPad || sigPad.isEmpty) {
      showToast("Tanda tangan masih kosong, silakan tulis dulu di kotak.", "err");
      return;
    }
    p.ttd = sigPad.toCompactDataURL();
    p.ttdTs = Date.now();
    saveState();
    renderTable();
    closeSignature();
    if (!window.Online.hasAdmin()) {
      showToast("Tanda tangan disimpan di perangkat ini.", "ok");
      return;
    }
    const kirim = () => window.Online.submit(m.id,
      { nama: p.nama, nip: p.nip, jenisNomor: p.jenisNomor || (p.nip ? "NIP" : ""), jabatan: p.jabatan, instansi: p.instansi, bagian: p.bagian },
      p.ttd, { pid: p.id, asAdmin: true });
    (m.serverSaved ? Promise.resolve() : pushMeeting(m)).then(kirim).then((res) => {
      p.synced = true;
      p.sumber = "Penyelenggara";
      if (res && res.ts) p.ttdTs = res.ts;
      saveState();
      renderTable();
      showToast("Tanda tangan disimpan ke Google Sheet.", "ok");
    }).catch((e) => {
      showToast("Tersimpan di perangkat ini saja: " + e.message, "err");
    });
  }

  /* ---------- Nama file hasil ekspor ---------- */
  function baseName() {
    const m = currentMeeting();
    const date = (m.tanggal || toISO(new Date())).replace(/-/g, "");
    return sanitize(m.judul) + "_" + date;
  }

  /* ---------- Ekspor JSON ---------- */
  /** Salinan kegiatan tanpa NIK tamu (NIK tidak ikut diekspor). */
  function tanpaNik(m) {
    return Object.assign({}, m, { peserta: (m.peserta || []).map((p) => (p.jenisNomor === "NIK" ? Object.assign({}, p, { nip: "" }) : p)) });
  }
  function exportJSON() {
    const m = currentMeeting();
    download(baseName() + ".json", JSON.stringify(tanpaNik(m), null, 2), "application/json");
    showToast("JSON diekspor.", "ok");
  }

  /* ---------- Ekspor CSV ---------- */
  function exportCSV() {
    const m = currentMeeting();
    const rows = [["No", "Nama", "Nomor Induk", "Jabatan", "Bagian", "Instansi", "Status TTD", "Waktu TTD"]];
    m.peserta.forEach((p, i) => {
      rows.push([
        i + 1, p.nama, nomorTampil(p), p.jabatan || "-", p.bagian || "-", p.instansi || "-",
        p.ttd ? "Ada" : "Belum",
        p.ttdTs ? new Date(p.ttdTs).toLocaleString("id-ID") : "-"
      ]);
    });
    const esc = (v) => {
      const s = String(v == null ? "" : v);
      return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(";")).join("\r\n");
    download(baseName() + ".csv", csv, "text/csv;charset=utf-8");
    showToast("CSV diekspor.", "ok");
  }

  /* ---------- Ekspor Excel ---------- */
  function exportExcel() {
    const m = currentMeeting();
    if (typeof XLSX === "undefined") { showToast("Library Excel belum termuat.", "err"); return; }

    const aoa = [];
    aoa.push(["DAFTAR HADIR KEGIATAN"]);
    aoa.push(["Judul Kegiatan", m.judul || "-"]);
    aoa.push(["Hari / Tanggal", fmtLongDate(m.tanggal)]);
    aoa.push(["Waktu", waktuLabel(m)]);
    aoa.push(["Mode Rapat", modeLabel(m.mode)]);
    aoa.push(["Tempat", m.tempat || "-"]);
    aoa.push(["Pimpinan Rapat", (m.pimpinan || "-") + (m.pimpinanNip ? " (NIP. " + m.pimpinanNip + ")" : "")]);
    aoa.push(["Notulis", (m.notulis || "-") + (m.notulisNip ? " (NIP. " + m.notulisNip + ")" : "")]);
    aoa.push(["Agenda Rapat", m.agenda || "-"]);
    if ((m.mode === "Daring" || m.mode === "Hybrid") && (m.linkZoom || m.idRapat || m.passcode)) {
      aoa.push(["Link Zoom", m.linkZoom || "-"]);
      aoa.push(["ID Rapat", m.idRapat || "-"]);
      aoa.push(["Passcode", m.passcode || "-"]);
    }
    aoa.push([]);
    aoa.push(["No", "Nama", "Nomor Induk", "Jabatan", "Bagian", "Instansi", "Tanda Tangan"]);
    m.peserta.forEach((p, i) => {
      aoa.push([i + 1, p.nama, nomorTampil(p), p.jabatan || "-", p.bagian || "-", p.instansi || "-", p.ttd ? "Ada (lihat PNG/ZIP)" : "Belum"]);
    });
    aoa.push([]);
    const hadir = m.peserta.filter((p) => p.ttd).length;
    aoa.push(["Rekapitulasi", "Hadir", hadir, "Tidak Hadir / Belum TTD", m.peserta.length - hadir]);

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [
      { wch: 5 }, { wch: 34 }, { wch: 22 }, { wch: 22 }, { wch: 26 }, { wch: 30 }, { wch: 20 }
    ];
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Daftar Hadir");
    XLSX.writeFile(wb, baseName() + ".xlsx");
    showToast("Excel diekspor.", "ok");
  }

  /* ---------- Ekspor PDF ---------- */
  // Warna Kemenkes (hijau toska) untuk kepala tabel PDF
  // Warna lembut nuansa Kemenkes, tetap terbaca bila dicetak hitam-putih
  const PDF_TEAL_DARK = [0, 96, 92];
  const PDF_TEAL_SOFT = [214, 238, 235];
  const PDF_ROW_SOFT = [246, 251, 250];
  const PDF_LINE = [160, 186, 183];
  const PDF_INK = [30, 30, 30];
  let pdfAssetsCache = null;

  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  }
  function fetchDataURL(url) {
    return fetch(url).then((r) => {
      if (!r.ok) throw new Error("Gagal memuat " + url);
      return r.blob();
    }).then(blobToDataURL);
  }
  /** Kop surat dan huruf (setara Arial) dimuat sekali saat pertama mengekspor PDF. */
  function loadPdfAssets() {
    if (pdfAssetsCache) return pdfAssetsCache;
    const kop = fetchDataURL("img/kop-daftar-hadir.png").catch(() => null);
    const reg = fetchDataURL("lib/fonts/DHSans-Regular.ttf").catch(() => null);
    const bold = fetchDataURL("lib/fonts/DHSans-Bold.ttf").catch(() => null);
    pdfAssetsCache = Promise.all([kop, reg, bold]).then(([k, r, b]) => ({
      kop: k,
      fontRegular: r ? r.split(",")[1] : null,
      fontBold: b ? b.split(",")[1] : null
    }));
    return pdfAssetsCache;
  }
  /** Ukuran asli gambar tanda tangan, agar tidak gepeng di PDF. */
  function imageSize(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      img.onload = () => finish(img.naturalWidth && img.naturalHeight ? { w: img.naturalWidth, h: img.naturalHeight } : null);
      img.onerror = () => finish(null);
      setTimeout(() => finish(null), 3000);
      img.src = dataUrl;
    });
  }

  /**
   * Siapkan gambar tanda tangan peserta untuk dokumen: dikecilkan ke lebar 320 piksel
   * dan dijadikan JPEG berlatar warna baris tabel. Hasilnya: berkas PDF/Word jauh lebih
   * kecil dan cepat dibuat walau pesertanya ribuan. Bila gagal, gambar asli dipakai.
   * Hasil: [{ w, h, data, fmt }] (fmt "JPEG" atau "PNG"), null untuk yang tanpa ttd.
   */
  const LEBAR_TTD_DOK = 320;
  function siapkanTtdDokumen(m) {
    const hasil = new Array(m.peserta.length).fill(null);
    let i = 0;
    const satu = (idx) => {
      const p = m.peserta[idx];
      if (!p || !p.ttd) return Promise.resolve();
      const latar = idx % 2 ? "rgb(" + PDF_ROW_SOFT.join(",") + ")" : "#ffffff";
      return kecilkanTtd(p.ttd, latar).then((g) => { hasil[idx] = g; });
    };
    // diproses 40 sekaligus supaya perangkat tidak kehabisan memori
    const kerja = () => (i < m.peserta.length ? satu(i++).then(kerja) : Promise.resolve());
    const pekerja = [];
    for (let k = 0; k < Math.min(40, m.peserta.length); k++) pekerja.push(kerja());
    return Promise.all(pekerja).then(() => hasil);
  }
  function kecilkanTtd(dataUrl, latar) {
    return new Promise((resolve) => {
      const img = new Image();
      let selesai = false;
      const akhiri = (v) => { if (!selesai) { selesai = true; resolve(v); } };
      img.onload = () => {
        const w0 = img.naturalWidth, h0 = img.naturalHeight;
        if (!w0 || !h0) { akhiri(null); return; }
        try {
          const skala = Math.min(1, LEBAR_TTD_DOK / w0);
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(w0 * skala));
          c.height = Math.max(1, Math.round(h0 * skala));
          const ctx = c.getContext("2d");
          ctx.fillStyle = latar;
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const jpg = c.toDataURL("image/jpeg", 0.88);
          if (/^data:image\/jpeg;base64,/.test(jpg)) akhiri({ w: w0, h: h0, data: jpg, fmt: "JPEG" });
          else akhiri({ w: w0, h: h0, data: dataUrl, fmt: "PNG" });
        } catch (e) {
          akhiri({ w: w0, h: h0, data: dataUrl, fmt: "PNG" });
        }
      };
      img.onerror = () => akhiri(null);
      setTimeout(() => akhiri(null), 8000);
      img.src = dataUrl;
    });
  }

  /* ---------- Ekspor Word (.docx) ---------- */
  let docxLibPromise = null;
  /** Pustaka docx (MIT) cukup besar, jadi baru dimuat saat pertama mengekspor Word. */
  function loadDocxLib() {
    if (window.docx) return Promise.resolve(window.docx);
    if (docxLibPromise) return docxLibPromise;
    docxLibPromise = new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = "lib/docx.min.js?v=9.5.1";
      sc.onload = () => (window.docx ? resolve(window.docx) : reject(new Error("Pustaka Word tidak termuat.")));
      sc.onerror = () => { docxLibPromise = null; reject(new Error("Pustaka Word tidak termuat. Periksa koneksi internet.")); };
      document.head.appendChild(sc);
    });
    return docxLibPromise;
  }
  function dataUrlBytes(dataUrl) {
    const bin = atob(String(dataUrl).split(",")[1] || "");
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }
  /** Ukuran gambar (piksel Word) yang muat di kotak maksW x maksH mm tanpa gepeng. */
  function ukuranMuat(size, maksW, maksH) {
    const sz = size || { w: 600, h: 250 };
    let w = maksW, h = maksW * sz.h / sz.w;
    if (h > maksH) { h = maksH; w = maksH * sz.w / sz.h; }
    const px = (mm) => Math.round(mm / 25.4 * 96);
    return { width: px(w), height: px(h) };
  }

  function exportWord() {
    const m = currentMeeting();
    showToast(m.peserta.length > 300 ? "Menyiapkan dokumen Word untuk " + m.peserta.length + " peserta, mohon tunggu…" : "Menyiapkan dokumen Word…");
    const resmi = [m.ttdPimpinan, m.ttdNotulis].map((t) => (t ? imageSize(t) : Promise.resolve(null)));
    tungguSegar().then(() => Promise.all([loadDocxLib(), loadPdfAssets(), siapkanTtdDokumen(m), Promise.all(resmi)])).then(([D, assets, sizes, sizesResmi]) => {
      const doc = buildWord(D, m, assets, sizes, sizesResmi);
      return D.Packer.toBlob(doc);
    }).then((blob) => {
      download(baseName() + ".docx", blob);
      showToast("Word diekspor.", "ok");
    }).catch((e) => {
      console.error(e);
      showToast("Gagal membuat Word: " + e.message, "err");
    });
  }

  function buildWord(D, m, assets, sizes, sizesResmi) {
    const FONT = "Arial";
    const TEAL = "00605C", TEAL_SOFT = "D6EEEB", ROW_SOFT = "F6FBFA", GARIS = "A0BAB7", INK = "1C2733";
    const mm = (v) => Math.round(v * 56.6929); // milimeter ke twip
    const contentW = 180; // A4 210 mm dikurangi margin kiri-kanan 15 mm
    const teks = (t, o) => new D.TextRun(Object.assign({ text: String(t == null ? "" : t), font: FONT, size: 20, color: INK }, o || {}));
    const para = (anak, o) => new D.Paragraph(Object.assign({ children: Array.isArray(anak) ? anak : [anak], spacing: { before: 0, after: 0 } }, o || {}));
    const tanpaGaris = { top: { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" }, bottom: { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" },
      left: { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" }, right: { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" },
      insideHorizontal: { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" }, insideVertical: { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" } };
    const garis = { style: D.BorderStyle.SINGLE, size: 4, color: GARIS };
    const isi = [];

    // ---- Kop surat ----
    if (assets.kop) {
      isi.push(para(new D.ImageRun({ type: "png", data: dataUrlBytes(assets.kop),
        transformation: ukuranMuat({ w: 1654, h: 389 }, contentW, 60) }), { alignment: D.AlignmentType.CENTER }));
    }

    // ---- Judul ----
    isi.push(para(teks("DAFTAR HADIR", { bold: true, size: 28, color: TEAL }), { alignment: D.AlignmentType.CENTER, spacing: { before: 160, after: 60 } }));
    isi.push(para(teks((m.judul || "Kegiatan").toUpperCase(), { bold: true, size: 24 }), { alignment: D.AlignmentType.CENTER, spacing: { after: 200 } }));

    // ---- Identitas kegiatan ----
    const daring = m.mode === "Daring" || m.mode === "Hybrid";
    const info = [["Hari/Tanggal", fmtLongDate(m.tanggal)], ["Waktu", waktuLabel(m)], ["Mode Rapat", modeLabel(m.mode)]];
    if (m.tempat) info.push(["Tempat", m.tempat]);
    if (m.pimpinan) info.push(["Pimpinan Rapat", m.pimpinan]);
    if (m.notulis) info.push(["Notulis", m.notulis]);
    if (m.agenda) info.push(["Agenda", m.agenda]);
    if (daring && m.linkZoom) info.push(["Link Rapat Daring", m.linkZoom]);
    if (daring && m.idRapat) info.push(["ID Rapat", m.idRapat]);
    if (daring && m.passcode) info.push(["Passcode", m.passcode]);
    const nilai = (v) => {
      if (/^https?:\/\/\S+$/i.test(v)) {
        return [para(new D.ExternalHyperlink({ link: v, children: [teks(v, { color: "0563C1", underline: {} })] }))];
      }
      return String(v).split("\n").map((b) => para(teks(b)));
    };
    isi.push(new D.Table({
      width: { size: mm(contentW), type: D.WidthType.DXA },
      columnWidths: [mm(36), mm(4), mm(contentW - 40)],
      layout: D.TableLayoutType.FIXED,
      borders: tanpaGaris,
      rows: info.map(([k, v]) => new D.TableRow({ children: [
        new D.TableCell({ width: { size: mm(36), type: D.WidthType.DXA }, borders: tanpaGaris, children: [para(teks(k, { bold: true, color: TEAL }))] }),
        new D.TableCell({ width: { size: mm(4), type: D.WidthType.DXA }, borders: tanpaGaris, children: [para(teks(":"))] }),
        new D.TableCell({ width: { size: mm(contentW - 40), type: D.WidthType.DXA }, borders: tanpaGaris, children: nilai(v) })
      ] }))
    }));

    const hadir = m.peserta.filter((p) => p.ttd).length;
    isi.push(para(teks("Jumlah peserta hadir: " + hadir + " orang", { bold: true }), { spacing: { before: 160, after: 80 } }));

    // ---- Tabel peserta ----
    // kolom No dilebarkan bila nomor sampai 4 angka (1.000 peserta lebih)
    const lebarNo = m.peserta.length >= 1000 ? 12 : 9;
    const lebar = [lebarNo, 59 - lebarNo, 37, 50, contentW - 59 - 37 - 50];
    const sel = (anak, i, o) => new D.TableCell(Object.assign({
      width: { size: mm(lebar[i]), type: D.WidthType.DXA },
      verticalAlign: D.VerticalAlign.CENTER,
      margins: { top: mm(1), bottom: mm(1), left: mm(1.5), right: mm(1.2) },
      borders: { top: garis, bottom: garis, left: garis, right: garis },
      children: anak
    }, o || {}));
    const n = m.peserta.length;
    const kepala = new D.TableRow({ tableHeader: true, cantSplit: true, height: { value: mm(8), rule: D.HeightRule.ATLEAST },
      children: ["No", "Nama", "Jabatan", "Instansi/Bagian", "Tanda Tangan"].map((h, i) =>
        sel([para(teks(h, { bold: true, size: 19, color: TEAL }), { alignment: D.AlignmentType.CENTER })], i, { shading: { fill: TEAL_SOFT, type: D.ShadingType.CLEAR, color: "auto" } })) });
    const baris = m.peserta.map((p, idx) => {
      // baris terakhir ditahan bersama blok tanda tangan di bawahnya
      const tahan = idx === n - 1;
      const pr = (t, o) => para(teks(t, { size: 19 }), Object.assign({ keepNext: tahan }, o || {}));
      const g = sizes[idx];
      const ttd = p.ttd
        ? [para(new D.ImageRun({ type: g && g.fmt === "JPEG" ? "jpg" : "png", data: dataUrlBytes(g && g.data ? g.data : p.ttd), transformation: ukuranMuat(g, lebar[4] - 4, 13) }), { alignment: D.AlignmentType.CENTER, keepNext: tahan })]
        : [pr("")];
      const isiInst = [p.instansi, p.bagian].filter(Boolean);
      const latar = idx % 2 ? { shading: { fill: ROW_SOFT, type: D.ShadingType.CLEAR, color: "auto" } } : {};
      return new D.TableRow({ cantSplit: true, height: { value: mm(16), rule: D.HeightRule.ATLEAST }, children: [
        sel([pr(String(idx + 1), { alignment: D.AlignmentType.CENTER })], 0, latar),
        sel([pr(p.nama || "-")], 1, latar),
        sel([pr(p.jabatan || "-")], 2, latar),
        sel(isiInst.length ? isiInst.map((t) => pr(t)) : [pr("-")], 3, latar),
        sel(ttd, 4, latar)
      ] });
    });
    isi.push(new D.Table({
      width: { size: mm(contentW), type: D.WidthType.DXA },
      columnWidths: lebar.map(mm),
      layout: D.TableLayoutType.FIXED,
      rows: [kepala].concat(baris)
    }));

    // ---- Blok pengesahan: Pimpinan Rapat (kiri), Notulis (kanan) ----
    isi.push(para(teks(""), { keepNext: true, spacing: { after: 120 } }));
    const tglTtd = fmtLongDate(m.tanggal || toISO(new Date())).replace(/^[^,]+,\s*/, "");
    const blok = (baris1, baris2, ttd, size, nama, nip) => {
      const anak = [para(teks(baris1), { keepNext: true }), para(teks(baris2), { keepNext: true })];
      anak.push(ttd
        ? para(new D.ImageRun({ type: "png", data: dataUrlBytes(ttd), transformation: ukuranMuat(size, 50, 20) }), { keepNext: true, spacing: { before: 60, after: 60 } })
        : para(teks(""), { keepNext: true, spacing: { before: 900 } }));
      anak.push(para(teks(nama || "(.................................................)", { bold: true }), { keepNext: true }));
      anak.push(para(teks(nip ? "NIP. " + nip : "NIP. ..............................................")));
      return anak;
    };
    const kolom = (contentW - 6) / 2;
    isi.push(new D.Table({
      width: { size: mm(contentW), type: D.WidthType.DXA },
      columnWidths: [mm(kolom), mm(6), mm(kolom)],
      layout: D.TableLayoutType.FIXED,
      borders: tanpaGaris,
      rows: [new D.TableRow({ cantSplit: true, children: [
        new D.TableCell({ width: { size: mm(kolom), type: D.WidthType.DXA }, borders: tanpaGaris,
          children: blok("Mengetahui,", "Pimpinan Rapat,", m.ttdPimpinan, sizesResmi[0], m.pimpinan, m.pimpinanNip) }),
        new D.TableCell({ width: { size: mm(6), type: D.WidthType.DXA }, borders: tanpaGaris, children: [para(teks(""))] }),
        new D.TableCell({ width: { size: mm(kolom), type: D.WidthType.DXA }, borders: tanpaGaris,
          children: blok("Makassar, " + tglTtd, "Notulis,", m.ttdNotulis, sizesResmi[1], m.notulis, m.notulisNip) })
      ] })]
    }));

    const kaki = new D.Footer({ children: [para([
      teks("Halaman ", { size: 16, color: "6E6E6E" }),
      new D.TextRun({ children: [D.PageNumber.CURRENT], font: FONT, size: 16, color: "6E6E6E" }),
      teks(" dari ", { size: 16, color: "6E6E6E" }),
      new D.TextRun({ children: [D.PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: "6E6E6E" })
    ], { alignment: D.AlignmentType.CENTER, style: "KakiHalaman" })] });

    return new D.Document({
      creator: "Aplikasi Daftar Hadir",
      title: "Daftar Hadir " + (m.judul || "Kegiatan"),
      styles: {
        default: { document: { run: { font: FONT, size: 20 } } },
        paragraphStyles: [{ id: "KakiHalaman", name: "Kaki Halaman", basedOn: "Normal", run: { font: FONT, size: 16, color: "6E6E6E" } }]
      },
      sections: [{
        properties: { page: { size: { width: mm(210), height: mm(297) }, margin: { top: mm(8), bottom: mm(18), left: mm(15), right: mm(15), footer: mm(8), header: mm(5) } } },
        footers: { default: kaki },
        children: isi
      }]
    });
  }

  function exportPDF() {
    const m = currentMeeting();
    if (typeof window.jspdf === "undefined") { showToast("Library PDF belum termuat.", "err"); return; }
    showToast(m.peserta.length > 300 ? "Menyiapkan PDF untuk " + m.peserta.length + " peserta, mohon tunggu…" : "Menyiapkan PDF…");
    const resmi = [m.ttdPimpinan, m.ttdNotulis].map((t) => (t ? imageSize(t) : Promise.resolve(null)));
    tungguSegar().then(() => Promise.all([loadPdfAssets(), siapkanTtdDokumen(m), Promise.all(resmi)])).then(([assets, sizes, sizesResmi]) => {
      buildPDF(m, assets, sizes, sizesResmi).save(baseName() + ".pdf");
      showToast("PDF diekspor.", "ok");
    }).catch((e) => {
      console.error(e);
      showToast("Gagal membuat PDF: " + e.message, "err");
    });
  }

  function fitImage(doc, data, size, x, y, maxW, maxH, align) {
    if (!data) return;
    const sz = size || { w: 600, h: 250 };
    let w = maxW, h = maxW * sz.h / sz.w;
    if (h > maxH) { h = maxH; w = maxH * sz.w / sz.h; }
    const xx = align === "center" ? x + (maxW - w) / 2 : x;
    try { doc.addImage(data, "PNG", xx, y + (maxH - h) / 2, w, h, undefined, "FAST"); } catch (e) { /* abaikan gambar rusak */ }
  }

  function buildPDF(m, assets, sizes, sizesResmi, opsi) {
    sizesResmi = sizesResmi || [];
    opsi = opsi || {};
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4", compress: true });
    if (typeof doc.autoTable !== "function") throw new Error("Pustaka tabel PDF belum termuat.");

    const pageW = 210, pageH = 297, margin = 15, contentW = pageW - margin * 2;
    let FONT = "helvetica";
    if (assets.fontRegular && assets.fontBold) {
      doc.addFileToVFS("DHSans-Regular.ttf", assets.fontRegular);
      doc.addFont("DHSans-Regular.ttf", "DHSans", "normal");
      doc.addFileToVFS("DHSans-Bold.ttf", assets.fontBold);
      doc.addFont("DHSans-Bold.ttf", "DHSans", "bold");
      FONT = "DHSans";
    }
    doc.setProperties({ title: "Daftar Hadir " + (m.judul || "Kegiatan") });
    doc.setTextColor(...PDF_INK);

    // ---- Kop surat (sama dengan kop naskah dinas) ----
    let y;
    if (assets.kop) {
      const kopW = 189, kopH = kopW * 583 / 2481;
      doc.addImage(assets.kop, "PNG", (pageW - kopW) / 2, 4.76, kopW, kopH, undefined, "FAST");
      y = 4.76 + kopH + 2;
    } else {
      const L = window.APP_LOGOS || {};
      if (L.poltekkes) doc.addImage(L.poltekkes, "PNG", margin, 8, 46, 12.2);
      if (L.blu) doc.addImage(L.blu, "PNG", pageW - margin - 15, 6, 15, 15);
      doc.setFont(FONT, "bold"); doc.setFontSize(11);
      doc.text("POLITEKNIK KESEHATAN MAKASSAR", pageW / 2, 16, { align: "center" });
      y = 28;
    }

    // ---- Judul ----
    doc.setFont(FONT, "bold");
    doc.setFontSize(14);
    doc.setTextColor(...PDF_TEAL_DARK);
    doc.text("DAFTAR HADIR", pageW / 2, y + 4, { align: "center" });
    doc.setTextColor(...PDF_INK);
    y += 10;
    doc.setFontSize(12);
    const judulLines = doc.splitTextToSize((m.judul || "Kegiatan").toUpperCase(), contentW - 10);
    doc.text(judulLines, pageW / 2, y, { align: "center", lineHeightFactor: 1.25 });
    y += judulLines.length * 5.3 + 3;

    // ---- Identitas kegiatan (tinggi baris mengikuti isi) ----
    const daring = m.mode === "Daring" || m.mode === "Hybrid";
    const info = [
      ["Hari/Tanggal", fmtLongDate(m.tanggal)],
      ["Waktu", waktuLabel(m)],
      ["Mode Rapat", modeLabel(m.mode)]
    ];
    if (m.tempat) info.push(["Tempat", m.tempat]);
    if (m.pimpinan) info.push(["Pimpinan Rapat", m.pimpinan]);
    if (m.notulis) info.push(["Notulis", m.notulis]);
    if (m.agenda) info.push(["Agenda", m.agenda]);
    if (daring && m.linkZoom) info.push(["Link Rapat Daring", m.linkZoom]);
    if (daring && m.idRapat) info.push(["ID Rapat", m.idRapat]);
    if (daring && m.passcode) info.push(["Passcode", m.passcode]);

    doc.autoTable({
      startY: y,
      margin: { left: margin, right: margin },
      theme: "plain",
      body: info.map(([k, v]) => [k, ":", v]),
      styles: { font: FONT, fontSize: 10, cellPadding: { top: 0.7, bottom: 0.7, left: 0, right: 1 }, textColor: PDF_INK, valign: "top", overflow: "linebreak" },
      columnStyles: {
        0: { cellWidth: 36, fontStyle: "bold", textColor: PDF_TEAL_DARK },
        1: { cellWidth: 4 },
        2: { cellWidth: contentW - 40 }
      },
      didParseCell: (d) => {
        if (d.section === "body" && d.column.index === 2 && /^https?:\/\//i.test(String(d.cell.raw || ""))) {
          d.cell.styles.textColor = [5, 99, 193];
        }
      },
      didDrawCell: (d) => {
        if (d.section === "body" && d.column.index === 2 && /^https?:\/\//i.test(String(d.cell.raw || ""))) {
          doc.link(d.cell.x, d.cell.y, d.cell.width, d.cell.height, { url: String(d.cell.raw) });
        }
      }
    });
    y = doc.lastAutoTable.finalY + 4;

    const hadir = m.peserta.filter((p) => p.ttd).length;
    doc.setFont(FONT, "bold");
    doc.setFontSize(10);
    doc.text("Jumlah peserta hadir: " + hadir + " orang", margin, y + 2);
    y += 5;

    // ---- Tabel peserta ----
    // kolom No dilebarkan bila nomor sampai 4 angka (1.000 peserta lebih)
    const lebarNo = m.peserta.length >= 1000 ? 12 : 9;
    const colW = { no: lebarNo, nama: 59 - lebarNo, jab: 37, inst: 50, ttd: contentW - 59 - 37 - 50 };
    const tabel = (dari, sampai, startY, showHead) => doc.autoTable({
      startY: startY,
      margin: { left: margin, right: margin, top: 15, bottom: 18 },
      head: [["No", "Nama", "Jabatan", "Instansi/Bagian", "Tanda Tangan"]],
      rowPageBreak: "avoid",
      showHead: showHead,
      body: m.peserta.slice(dari, sampai).map((p, i) => [
        String(dari + i + 1),
        p.nama || "-",
        p.jabatan || "-",
        [p.instansi, p.bagian].filter(Boolean).join("\n") || "-",
        ""
      ]),
      theme: "grid",
      styles: { font: FONT, fontSize: 9.5, cellPadding: { top: 1.8, bottom: 1.8, left: 1.8, right: 1.5 }, minCellHeight: 16, valign: "middle", textColor: PDF_INK, lineColor: PDF_LINE, lineWidth: 0.2, overflow: "linebreak" },
      headStyles: { font: FONT, fontStyle: "bold", fillColor: PDF_TEAL_SOFT, textColor: PDF_TEAL_DARK, halign: "center", minCellHeight: 8 },
      alternateRowStyles: { fillColor: PDF_ROW_SOFT },
      columnStyles: {
        0: { cellWidth: colW.no, halign: "center" },
        1: { cellWidth: colW.nama },
        2: { cellWidth: colW.jab },
        3: { cellWidth: colW.inst },
        4: { cellWidth: colW.ttd }
      },
      didParseCell: (d) => {
        // warna selang-seling mengikuti nomor peserta, juga pada tabel lanjutan
        if (d.section === "body") d.cell.styles.fillColor = (dari + d.row.index) % 2 ? PDF_ROW_SOFT : [255, 255, 255];
      },
      didDrawCell: (d) => {
        if (d.section !== "body" || d.column.index !== 4) return;
        const idx = dari + d.row.index;
        const p = m.peserta[idx];
        if (!p || !p.ttd) return;
        const size = sizes[idx] || { w: 600, h: 250 };
        const maxW = d.cell.width - 4, maxH = d.cell.height - 3;
        let w = maxW, h = maxW * size.h / size.w;
        if (h > maxH) { h = maxH; w = maxH * size.w / size.h; }
        const x = d.cell.x + (d.cell.width - w) / 2;
        const yy = d.cell.y + (d.cell.height - h) / 2;
        const g = sizes[idx];
        try {
          if (g && g.fmt === "JPEG") doc.addImage(g.data, "JPEG", x, yy, w, h);
          else doc.addImage(p.ttd, "PNG", x, yy, w, h, undefined, "FAST");
        } catch (e) { /* abaikan gambar rusak */ }
      }
    });
    const n = m.peserta.length;
    if (opsi.pindahAkhir && n > 1) {
      // baris terakhir dibawa ke halaman baru bersama blok tanda tangan
      tabel(0, n - 1, y, "everyPage");
      doc.addPage();
      tabel(n - 1, n, 15, "firstPage");
    } else {
      tabel(0, n, y, "everyPage");
    }
    y = doc.lastAutoTable.finalY + 9;

    // ---- Blok pengesahan: Pimpinan Rapat (kiri), Notulis (kanan) ----
    doc.setFont(FONT, "bold"); doc.setFontSize(10);
    const barisNama = Math.max(1, ...[m.pimpinan, m.notulis].map((t) => doc.splitTextToSize(t || "x", 80).length));
    const blockH = 39 + (barisNama - 1) * 4.6;
    if (y + blockH > pageH - 14) {
      // blok tanda tangan tidak boleh sendirian di halaman terakhir
      if (!opsi.pindahAkhir && m.peserta.length > 1) return buildPDF(m, assets, sizes, sizesResmi, { pindahAkhir: true });
      doc.addPage(); y = 25;
    }
    const colWBlok = 80;
    const leftX = margin + 2, rightX = pageW - margin - colWBlok;
    const tglTtd = fmtLongDate(m.tanggal || toISO(new Date())).replace(/^[^,]+,\s*/, "");
    doc.setFont(FONT, "normal");
    doc.setFontSize(10);
    doc.text("Mengetahui,", leftX, y);
    doc.text("Pimpinan Rapat,", leftX, y + 5);
    doc.text("Makassar, " + tglTtd, rightX, y);
    doc.text("Notulis,", rightX, y + 5);
    fitImage(doc, m.ttdPimpinan, sizesResmi[0], leftX, y + 7, 50, 20, "left");
    fitImage(doc, m.ttdNotulis, sizesResmi[1], rightX, y + 7, 50, 20, "left");
    const nameY = y + 32;
    const tulisNama = (nama, nip, x) => {
      doc.setFont(FONT, "bold");
      const baris = doc.splitTextToSize(nama || "(.................................................)", colWBlok);
      doc.text(baris, x, nameY);
      doc.setFont(FONT, "normal");
      doc.text(nip ? "NIP. " + nip : "NIP. ..............................................", x, nameY + baris.length * 4.6);
    };
    tulisNama(m.pimpinan, m.pimpinanNip, leftX);
    tulisNama(m.notulis, m.notulisNip, rightX);

    // ---- Nomor halaman ----
    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i);
      doc.setFont(FONT, "normal");
      doc.setFontSize(8);
      doc.setTextColor(110, 110, 110);
      doc.text("Halaman " + i + " dari " + total, pageW / 2, pageH - 8, { align: "center" });
    }
    doc.setTextColor(...PDF_INK);
    return doc;
  }

  /* ---------- ZIP semua tanda tangan ---------- */
  function exportZip() {
    const m = currentMeeting();
    if (typeof JSZip === "undefined") { showToast("Library ZIP belum termuat.", "err"); return; }
    const withSig = m.peserta.filter((p) => p.ttd);
    if (!withSig.length) { showToast("Belum ada tanda tangan untuk diekspor.", "err"); return; }

    const zip = new JSZip();
    const folder = zip.folder(sanitize(m.judul));
    m.peserta.forEach((p, i) => {
      if (p.ttd) folder.file(pad2(i + 1) + "_" + sanitize(p.nama) + ".png", dataUrlToBlob(p.ttd));
    });
    const readme = "Daftar hadir: " + m.judul + "\nTanggal: " + fmtLongDate(m.tanggal) + "\nJumlah tanda tangan: " + withSig.length + "\n";
    folder.file("README.txt", readme);
    zip.generateAsync({ type: "blob" }).then((blob) => {
      download(baseName() + "_ttd.zip", blob);
      showToast("ZIP tanda tangan diekspor.", "ok");
    });
  }

  /* ---------- Cadangan penuh (semua kegiatan) ---------- */
  function backupAll() {
    const stamp = toISO(new Date()).replace(/-/g, "");
    const payload = { exportedAt: new Date().toISOString(), meetings: meetings.map(tanpaNik) };
    download("cadangan_daftar_hadir_" + stamp + ".json", JSON.stringify(payload, null, 2), "application/json");
    showToast("Cadangan penuh diunduh.", "ok");
  }

  /* ---------- Sinkron dengan Google Sheet (penyelenggara) ---------- */
  let pollTimer = null;
  let genPantau = 0;
  let lastSyncAt = null;

  function setSyncChip(state, text) {
    const el = $("#syncChip");
    if (!el) return;
    el.className = "chip sync-chip " + (state || "");
    el.textContent = text;
  }

  function updateSyncChipIdle() {
    if (!window.Online.available) { setSyncChip("off", "📴 Hanya di perangkat ini"); return; }
    if (!window.Online.getAdminKey()) { setSyncChip("warn", "🔑 Isi Kunci Admin di Pengaturan"); return; }
    const m = currentMeeting();
    if (m && !m.serverSaved) { setSyncChip("warn", "☁️ Simpan kegiatan untuk menyambung"); return; }
    if (lastSyncAt) setSyncChip("ok", "☁️ Tersambung · diperbarui " + toHM(lastSyncAt));
    else setSyncChip("", "☁️ Menyambung…");
  }

  function mergeServerPeserta(m, list) {
    const byId = {};
    list.forEach((it) => { byId[it.id] = it; });
    list.forEach((it) => {
      let p = m.peserta.find((x) => x.id === it.id);
      if (!p) { p = { id: it.id, ttd: null, ttdTs: null }; m.peserta.push(p); }
      p.nama = it.nama || "";
      p.nip = it.nip || "";
      p.jabatan = it.jabatan || "";
      p.instansi = it.instansi || "";
      p.bagian = it.bagian || "";
      p.jenisNomor = it.jenisNomor || (it.nip ? "NIP" : "");
      p.sumber = it.sumber || "";
      p.synced = true;
      if (it.ttd) { p.ttd = it.ttd; p.ttdTs = it.ts || p.ttdTs; }
    });
    // Peserta yang sudah dihapus di Sheet / perangkat lain ikut hilang di sini.
    m.peserta = m.peserta.filter((p) => !p.synced || byId[p.id]);
    // nama Instansi/Bagian baru dari peserta: ambil daftar terbaru dari Sheet
    let perluSync = false;
    const cek = (j, v) => {
      if (!v || refDicek[j + ":" + normNama(v)]) return;
      refDicek[j + ":" + normNama(v)] = true;
      if (!(referensi[j] || []).some((x) => normNama(x.nama) === normNama(v))) perluSync = true;
    };
    list.forEach((it) => { cek("instansi", it.instansi); cek("bagian", it.bagian); });
    if (perluSync) syncReferensiFromServer();
  }

  function mergePengesahan(m, pg) {
    if (!pg) return;
    [["pimpinan", "Pimpinan"], ["notulis", "Notulis"]].forEach(([peran, K]) => {
      const it = pg[peran];
      if (!it) return;
      if (!it.ts) {
        // Belum ada di Sheet: tanda tangan yang dibuat di perangkat ini dikirim
        if (m["ttd" + K] && m[peran] && window.Online.hasAdmin() && !m["kirim" + K]) {
          m["kirim" + K] = true;
          window.Online.signOfficial(m.id, peran, m["ttd" + K]).then((r) => { m["ttd" + K + "Ts"] = r.ts; saveState(); })
            .catch(() => null).then(() => { m["kirim" + K] = false; });
        }
        return;
      }
      if (it.ttd) m["ttd" + K] = it.ttd;
      m["ttd" + K + "Ts"] = it.ts;
    });
  }

  let segarSedangJalan = null;
  function refreshFromServer(quiet) {
    const m = currentMeeting();
    if (!m || !window.Online.hasAdmin() || !m.serverSaved) { updateSyncChipIdle(); return Promise.resolve(); }
    // jangan menumpuk permintaan bila putaran sebelumnya belum selesai
    if (segarSedangJalan && segarSedangJalan.m === m) return segarSedangJalan.p;
    if (!quiet) setSyncChip("", "☁️ Memperbarui…");
    let putaran = 0;
    const ambil = () => {
      const known = m.peserta.filter((p) => p.synced && p.ttd && p.ttdTs).map((p) => p.id + "@" + p.ttdTs);
      if (m.ttdPimpinan && m.ttdPimpinanTs) known.push("pimpinan@" + m.ttdPimpinanTs);
      if (m.ttdNotulis && m.ttdNotulisTs) known.push("notulis@" + m.ttdNotulisTs);
      if (m.notulenTs) known.push("notulen@" + m.notulenTs);
      return window.Online.listPeserta(m.id, known).then((res) => {
        if (currentMeeting() !== m) return;
        mergeServerPeserta(m, res.peserta || []);
        mergePengesahan(m, res.pengesahan);
        mergeNotulen(m, res.notulen);
        saveState();
        renderTable();
        renderPengesahan();
        putaran++;
        // server mengirim gambar tanda tangan bertahap (150 per permintaan)
        if (res.lagi && putaran < 40) {
          setSyncChip("", "☁️ Mengambil tanda tangan… " + m.peserta.filter((p) => p.ttd).length + "/" + m.peserta.length);
          return ambil();
        }
      });
    };
    const p = ambil().then(() => {
      if (currentMeeting() !== m) return;
      lastSyncAt = new Date();
      updateSyncChipIdle();
    }).catch((e) => {
      if (e.code === "BUKAN_ADMIN") setSyncChip("err", "🔑 Kunci Admin salah");
      else setSyncChip("err", "⚠️ Gagal memperbarui");
      if (!quiet) showToast("Gagal mengambil daftar hadir: " + e.message, "err");
    }).finally(() => { if (segarSedangJalan && segarSedangJalan.p === p) segarSedangJalan = null; });
    segarSedangJalan = { m: m, p: p };
    return p;
  }

  /** Bila tanda tangan sedang diambil dari server, tunggu sampai selesai sebelum mengekspor. */
  function tungguSegar() {
    return segarSedangJalan ? segarSedangJalan.p.catch(() => null) : Promise.resolve();
  }

  /** Jeda pemantauan: 15 detik, 30 detik bila peserta di atas 300 supaya server tidak terbebani. */
  function jedaPantau() {
    const m = currentMeeting();
    return m && m.peserta.length > 300 ? 30000 : 15000;
  }

  function startPolling() {
    stopPolling();
    updateSyncChipIdle();
    if (!window.Online.hasAdmin()) return;
    refreshFromServer(true);
    const gen = ++genPantau;
    const putar = () => {
      pollTimer = setTimeout(() => {
        const lanjut = () => { if (pollTimer && gen === genPantau) putar(); };
        if (document.hidden) lanjut();
        else refreshFromServer(true).then(lanjut, lanjut);
      }, jedaPantau());
    };
    putar();
  }
  function stopPolling() {
    genPantau++;
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
  }

  /** Ambil daftar kegiatan dari Sheet (agar bisa dipakai di perangkat lain). */
  function syncMeetingsFromServer() {
    if (!window.Online.hasAdmin()) return Promise.resolve();
    return window.Online.listMeetings().then((res) => {
      const list = res.meetings || [];
      const dihapus = res.dihapus || [];
      if (dihapus.length) {
        meetings = meetings.filter((x) => dihapus.indexOf(x.id) < 0);
        if (!meetings.find((x) => x.id === activeId)) { activeId = meetings[0] && meetings[0].id; lastSyncAt = null; }
        ensureMeeting();
      }
      const pending = [];
      list.forEach((r) => {
        let m = meetings.find((x) => x.id === r.id);
        if (m && m.pendingPush) { pending.push(m); return; }
        if (!m) {
          m = { id: r.id, peserta: [], createdAt: Date.now() };
          meetings.push(m);
        }
        ["judul", "tanggal", "waktuMulai", "waktuSelesai", "mode", "tempat", "pimpinan",
          "notulis", "agenda", "linkZoom", "idRapat", "passcode"].forEach((k) => { m[k] = r[k] || ""; });
        ["pimpinanNip", "notulisNip", "tokenPimpinan", "tokenNotulis"].forEach((k) => { m[k] = r[k] || m[k] || ""; });
        if (r.pimpinan !== undefined) { m.pimpinan = r.pimpinan || ""; m.pimpinanNip = r.pimpinanNip || ""; }
        if (r.notulis !== undefined) { m.notulis = r.notulis || ""; m.notulisNip = r.notulisNip || ""; }
        m.mode = m.mode || "Luring";
        m.zonaWaktu = ZONA_WAKTU.indexOf(r.zonaWaktu) >= 0 ? r.zonaWaktu : zonaLabel(m.zonaWaktu);
        m.status = r.status === "Ditutup" ? "Ditutup" : "Dibuka";
        m.serverSaved = true;
      });
      meetings.filter((m) => m.pendingPush && pending.indexOf(m) < 0).forEach((m) => pending.push(m));
      // Hapus "Kegiatan Baru" kosong bawaan bila server sudah punya kegiatan
      if (list.length) {
        meetings = meetings.filter((m) => m.serverSaved || m.peserta.length || m.judul !== "Kegiatan Baru" || m.tempat || m.agenda);
        if (!meetings.find((x) => x.id === activeId)) activeId = meetings[0] && meetings[0].id;
        ensureMeeting();
      }
      saveState();
      renderAll();
      return Promise.all(pending.map((m) => pushMeeting(m).catch(() => null)));
    });
  }

  /* ---------- Modal Pengaturan ---------- */
  function openSettings(note) {
    $("#setServer").textContent = window.Online.available
      ? "Server Google Sheet sudah dipasang."
      : "Server Google Sheet belum dipasang (alamat server di js/config.js masih kosong).";
    $("#setServer").className = "set-status " + (window.Online.available ? "ok" : "err");
    $("#setKey").value = window.Online.getAdminKey();
    $("#setNote").textContent = note || "";
    $("#setResult").textContent = "";
    $("#settingsModal").classList.remove("hidden");
    $("#settingsModal").setAttribute("aria-hidden", "false");
    setTimeout(() => $("#setKey").focus(), 30);
  }
  function closeSettings() {
    $("#settingsModal").classList.add("hidden");
    $("#settingsModal").setAttribute("aria-hidden", "true");
  }
  function saveSettings() {
    const key = $("#setKey").value.trim();
    const out = $("#setResult");
    window.Online.setAdminKey(key);
    if (!key) {
      out.textContent = "Kunci Admin dihapus dari perangkat ini.";
      out.className = "set-status";
      stopPolling();
      updateSyncChipIdle();
      return;
    }
    if (!window.Online.available) {
      out.textContent = "Kunci disimpan, tetapi server belum dipasang.";
      out.className = "set-status err";
      return;
    }
    out.textContent = "Menguji sambungan…";
    out.className = "set-status";
    window.Online.ping().then((res) => {
      if (!res.admin) {
        out.textContent = "✖ Kunci Admin salah. Periksa lagi kunci dari log skrip.";
        out.className = "set-status err";
        return;
      }
      out.textContent = "✔ Tersambung sebagai penyelenggara.";
      out.className = "set-status ok";
      syncPejabatFromServer();
      syncReferensiFromServer();
      syncMeetingsFromServer().then(startPolling).catch(() => startPolling());
    }).catch((e) => {
      out.textContent = "✖ " + e.message;
      out.className = "set-status err";
    });
  }
  function toggleKeyVisibility() {
    const el = $("#setKey");
    el.type = el.type === "password" ? "text" : "password";
    $("#setKeyShow").textContent = el.type === "password" ? "Lihat" : "Sembunyikan";
  }

  /* ---------- Bagikan link ---------- */
  function participantUrl(m) {
    return location.origin + location.pathname + "?m=" + encodeURIComponent(m.id);
  }
  function officialUrl(m, peran) {
    const K = peran === "pimpinan" ? "Pimpinan" : "Notulis";
    return participantUrl(m) + "&peran=" + peran + "&k=" + encodeURIComponent(m["token" + K] || "");
  }
  function copyText(text, msg) {
    const done = () => showToast(msg || "Link disalin.", "ok");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => window.prompt("Salin link berikut:", text));
    } else {
      window.prompt("Salin link berikut:", text);
    }
  }
  /** Link notulensi: notulis membuka halaman isian notulen tanpa perlu tanda tangan. */
  function notulenUrl(m) {
    return participantUrl(m) + "&notulen=1&k=" + encodeURIComponent(m.tokenNotulis || "");
  }
  function notulenInvite(m) {
    return "Mohon isi notulen " + (m.judul || "rapat") + (m.tanggal ? " (" + fmtLongDate(m.tanggal) + ")" : "") +
      " melalui link berikut:\n" + notulenUrl(m);
  }
  /** Salin link notulensi; kegiatan disimpan ke Google Sheet dulu bila belum. */
  function salinLinkNotulen() {
    const m = currentMeeting();
    if (!window.Online.available) { showToast("Server Google Sheet belum dipasang, jadi link notulensi belum bisa dibuat.", "err"); return; }
    if (!window.Online.getAdminKey()) { openSettings("Isi Kunci Admin dulu supaya link notulensi bisa dibuat."); return; }
    const siap = m.serverSaved && m.tokenNotulis ? Promise.resolve() : (readFormIntoMeeting(), pushMeeting(m));
    siap.then(() => copyText(notulenUrl(m), "Link notulensi disalin. Kirim kepada notulis."))
      .catch((e) => showToast("Gagal membuat link notulensi: " + e.message, "err"));
  }
  function officialInvite(m, peran) {
    return "Mohon tanda tangan sebagai " + PERAN_LABEL[peran] + " pada daftar hadir " + (m.judul || "kegiatan") +
      (m.tanggal ? " (" + fmtLongDate(m.tanggal) + ")" : "") + " melalui link berikut:\n" + officialUrl(m, peran);
  }

  function renderQR(url) {
    const img = $("#shareQR");
    if (typeof window.qrcode !== "function") { img.removeAttribute("src"); return; }
    const qr = window.qrcode(0, "M");
    qr.addData(url);
    qr.make();
    img.src = qr.createDataURL(6, 8);
  }

  function openShareModal() {
    const m = currentMeeting();
    if (!m) return;
    if (!window.Online.available) {
      showToast("Server Google Sheet belum dipasang, jadi link peserta belum bisa dibuat. Lihat panduan di README.", "err");
      return;
    }
    if (!window.Online.getAdminKey()) {
      openSettings("Isi Kunci Admin dulu supaya link peserta bisa dibuat.");
      return;
    }
    readFormIntoMeeting();
    saveState();
    renderMeetingSelect();
    $("#shareReady").classList.add("hidden");
    $("#shareWait").classList.remove("hidden");
    $("#shareWait").textContent = "Menyimpan kegiatan ke Google Sheet…";
    $("#shareTitle").textContent = m.judul || "Kegiatan";
    $("#shareModal").classList.remove("hidden");
    $("#shareModal").setAttribute("aria-hidden", "false");
    pushMeeting(m).then(() => {
      const url = participantUrl(m);
      $("#shareLink").value = url;
      renderQR(url);
      $("#shareClosed").classList.toggle("hidden", m.status !== "Ditutup");
      [["pimpinan", "Pimpinan"], ["notulis", "Notulis"]].forEach(([peran, K]) => {
        const ada = !!(m[peran] && m["token" + K]);
        $("#off" + K + "Nama").textContent = m[peran] ? ": " + m[peran] : ": belum dipilih di Data Kegiatan";
        $("#off" + K).querySelectorAll("button").forEach((b) => { b.disabled = !ada; });
      });
      // link notulensi selalu ada sejak kegiatan dibuat
      $("#offNotulen").querySelectorAll("button").forEach((b) => { b.disabled = !m.tokenNotulis; });
      $("#offNotulenNama").textContent = m.notulis ? ": untuk " + m.notulis : ": untuk notulis rapat";
      $("#shareWait").classList.add("hidden");
      $("#shareReady").classList.remove("hidden");
      startPolling();
    }).catch((e) => {
      $("#shareWait").textContent = "✖ Gagal menyimpan ke Google Sheet: " + e.message;
    });
  }
  function closeShareModal() {
    $("#shareModal").classList.add("hidden");
    $("#shareModal").setAttribute("aria-hidden", "true");
  }
  function copyShareLink() {
    const el = $("#shareLink");
    const done = () => showToast("Link disalin.", "ok");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(el.value).then(done).catch(() => { el.select(); document.execCommand("copy"); done(); });
    } else { el.select(); document.execCommand("copy"); done(); }
  }
  function inviteText(m, url) {
    const wl = waktuLabel(m);
    const waktu = [m.tanggal ? fmtLongDate(m.tanggal) : "", wl !== "-" ? "pukul " + wl : ""].filter(Boolean).join(", ");
    return "Daftar hadir " + (m.judul || "kegiatan") + (waktu ? " (" + waktu + ")" : "") +
      ".\nSilakan isi daftar hadir dan tanda tangan melalui link berikut:\n" + url;
  }
  function shareWhatsApp() {
    const m = currentMeeting();
    const url = $("#shareLink").value;
    window.open("https://wa.me/?text=" + encodeURIComponent(inviteText(m, url)), "_blank", "noopener");
  }
  function downloadQR() {
    const src = $("#shareQR").getAttribute("src");
    if (!src) return;
    download("QR_" + baseName() + ".gif", dataUrlToBlob(src));
  }

  /* ---------- Mode Peserta (buka link ?m=...) ---------- */
  function getRouteMeetingId() {
    return new URLSearchParams(location.search).get("m");
  }

  let pvPad = null;
  let pvRouteId = null;

  /** Notulis mengisi notulen dari link tanda tangannya; tersimpan otomatis ke Google Sheet penyelenggara. */
  function mulaiNotulenNotulis(id, token, info, pt) {
    const panel = $("#pvNotulen");
    panel.classList.remove("hidden");
    const st = (t, k) => { const e = $("#pvNtStatus"); e.textContent = t; e.className = "nt-status " + (k || ""); };
    const kunciDraf = "dh_notulen_draf_" + id;
    let versi = null, isi = null, kotor = false, timer = null, jalan = null, siap = false;
    const simpanDraf = () => { try { localStorage.setItem(kunciDraf, JSON.stringify({ versi: versi, isi: isi })); } catch (e) { /* abaikan */ } };
    const buangDraf = () => { try { localStorage.removeItem(kunciDraf); } catch (e) { /* abaikan */ } };
    const jadwal = (ms) => { clearTimeout(timer); timer = setTimeout(simpan, ms == null ? 3000 : ms); };
    const ed = window.Notulen.pasangEditor($("#pvNtEditor"), {
      ubah: (n) => { if (!siap) return; isi = n; kotor = true; simpanDraf(); st("Belum tersimpan…"); jadwal(); }
    });
    function simpan() {
      clearTimeout(timer);
      if (!siap) return Promise.resolve();
      if (jalan) { jadwal(1500); return jalan; }
      if (!kotor) { st("Tersimpan", "ok"); return Promise.resolve(); }
      const kirim = isi;
      st("Menyimpan…");
      jalan = window.Online.saveNotulen(id, kirim, versi, token).then((r) => {
        versi = r.ts;
        if (isi === kirim) { kotor = false; buangDraf(); st("Tersimpan " + jamKini(), "ok"); }
        else { simpanDraf(); jadwal(); }
      }).catch((e) => {
        if (e && e.code === "KONFLIK" && e.data && e.data.notulen) {
          const srv = e.data.notulen;
          versi = srv.ts;
          const pakai = window.confirm("Notulen ini baru saja diubah oleh penyelenggara.\n\nOK: pakai versi terbaru itu.\nBatal: timpa dengan isian Anda.");
          if (pakai) { isi = window.Notulen.normal(srv.isi || {}); kotor = false; buangDraf(); ed.setIsi(isi); st("Memakai versi terbaru dari penyelenggara.", "ok"); }
          else { simpanDraf(); jadwal(100); }
          return;
        }
        st("Gagal menyimpan: " + e.message + " Isian tetap tersimpan di HP ini; tekan Simpan Notulen untuk mencoba lagi.", "err");
      }).finally(() => { jalan = null; });
      return jalan;
    }
    st("Memuat notulen…");
    window.Online.getNotulen(id, token).then((res) => {
      const srv = res.notulen;
      versi = srv ? srv.ts : null;
      let draf = null;
      try { draf = JSON.parse(localStorage.getItem(kunciDraf) || "null"); } catch (e) { draf = null; }
      const infoR = { pimpinan: pt.pimpinan, waktuMulai: info.waktuMulai, waktuSelesai: info.waktuSelesai, zonaWaktu: info.zonaWaktu };
      if (draf && draf.isi && draf.versi === versi) {
        isi = window.Notulen.normal(draf.isi); kotor = true;
      } else {
        isi = srv && srv.isi ? window.Notulen.selaraskan(srv.isi, infoR) : window.Notulen.baru(infoR);
      }
      ed.setIsi(isi);
      siap = true;
      if (kotor) { st("Ada isian yang belum tersimpan, sedang dikirim…"); jadwal(300); }
      else st(srv ? "Tersimpan · terakhir diubah " + String(srv.diubah || "").slice(0, 16) : "Belum ada notulen. Silakan mulai mengisi.", srv ? "ok" : "");
    }).catch((e) => st("Gagal memuat notulen: " + e.message + " Muat ulang halaman ini.", "err"));
    $("#pvNtSimpan").addEventListener("click", () => {
      if (!siap) return;
      isi = ed.isi(); kotor = true; simpan();
    });
    window.addEventListener("beforeunload", (ev) => { if (kotor) { simpanDraf(); ev.preventDefault(); ev.returnValue = ""; } });
  }

  function setupParticipantMode(routeId) {
    pvRouteId = routeId;
    const qs = new URLSearchParams(location.search);
    const modeNotulen = qs.get("notulen") === "1";
    const peran = modeNotulen ? "notulis" : (qs.get("peran") === "pimpinan" || qs.get("peran") === "notulis" ? qs.get("peran") : null);
    const token = qs.get("k") || "";
    document.querySelectorAll("main > section").forEach((s) => {
      s.classList.toggle("hidden", s.id !== "participantView");
    });
    const sw = document.querySelector(".meeting-switch");
    if (sw) sw.style.display = "none";
    const fn = document.querySelector(".footer-note");
    if (fn) fn.textContent = modeNotulen ? "Notulen tersimpan di Google Sheet milik penyelenggara kegiatan."
      : "Data Anda dikirim ke penyelenggara kegiatan dan hanya dipakai untuk daftar hadir.";
    $("#participantView").classList.remove("hidden");

    const form = $("#pvForm");
    const done = $("#pvDone");
    const showStatus = (msg, kind) => {
      const s = $("#pvStatus");
      s.textContent = msg;
      s.className = "pv-status " + (kind || "");
    };
    const stop = (title, msg) => {
      $("#pvTitle").textContent = title;
      $("#pvMeta").textContent = "";
      $("#pvInfo").textContent = msg;
      form.classList.add("hidden");
    };

    form.classList.add("hidden");
    $("#pvInfo").textContent = "Memuat data kegiatan…";

    if (!window.Online.available) {
      stop("Daftar hadir belum aktif", "Pengisian lewat link belum dapat dipakai. Silakan hubungi penyelenggara kegiatan.");
      return;
    }

    const sentKey = "dh_sent_" + routeId;
    const showDone = (nama) => {
      form.classList.add("hidden");
      $("#pvDoneName").textContent = nama ? "Terima kasih, " + nama + "." : "Terima kasih.";
      done.classList.remove("hidden");
    };

    if (modeNotulen) {
      document.title = "Notulen Rapat";
    } else if (peran) {
      $("#pvFields").classList.add("hidden");
      $("#pvRole").classList.remove("hidden");
      $("#pvRoleLabel").textContent = "Tanda tangan sebagai " + PERAN_LABEL[peran];
      $("#pvAgain").textContent = "Ganti tanda tangan";
      document.querySelector("#pvDone .pv-done-sub").textContent = "Tanda tangan ini akan tercetak pada blok pengesahan daftar hadir.";
    }
    window.Online.info(routeId, peran ? { peran: peran, k: token } : null).then((res) => {
      const info = res.info || {};
      const pt = res.penandatangan;
      $("#pvTitle").textContent = info.judul || "Daftar Hadir Kegiatan";
      const meta = [];
      if (info.tanggal) meta.push(fmtLongDate(info.tanggal));
      if (info.waktuMulai || info.waktuSelesai) {
        meta.push(info.zonaWaktu ? waktuLabel(info) : [jam(info.waktuMulai), jam(info.waktuSelesai)].filter(Boolean).join(" s.d. "));
      }
      if (info.mode) meta.push(modeLabel(info.mode));
      if (info.tempat) meta.push(info.tempat);
      $("#pvMeta").textContent = meta.join(" · ");
      $("#pvInfo").textContent = info.agenda ? "Agenda: " + info.agenda : "";
      $("#pvInfo").classList.toggle("hidden", !info.agenda);
      if (res.referensi) {
        referensi = { instansi: res.referensi.instansi || [], bagian: res.referensi.bagian || [] };
      }
      bolehTambahRef = res.bolehTambahReferensi !== false;
      renderPilih($("#pvInstansiSel"), "");
      renderPilih($("#pvBagianSel"), "");
      if (modeNotulen) {
        // link notulensi: hanya isian notulen, tanpa tanda tangan
        if (!pt) { stop(info.judul || "Notulen Rapat", "Link notulensi ini tidak berlaku. Mintalah link terbaru dari penyelenggara."); return; }
        $("#pvNotulen h3").textContent = "Notulen Rapat" + (pt.nama ? " · Notulis: " + pt.nama : "");
        mulaiNotulenNotulis(routeId, token, info, pt);
        return;
      }
      if (peran) {
        if (!pt || !pt.nama) { stop(info.judul || "Daftar Hadir Kegiatan", "Nama " + PERAN_LABEL[peran] + " belum diisi penyelenggara."); return; }
        $("#pvRoleName").textContent = pt.nama;
        $("#pvRoleNip").textContent = pt.nip ? "NIP. " + pt.nip : "";
        if (peran === "notulis") mulaiNotulenNotulis(routeId, token, info, pt);
        if (pt.sudah) { form.classList.add("hidden"); $("#pvDoneName").textContent = pt.nama; $("#pvDone h3").textContent = "Tanda tangan Anda sudah tersimpan"; done.classList.remove("hidden"); return; }
        form.classList.remove("hidden");
        setTimeout(() => {
          if (pvPad) pvPad.destroy();
          pvPad = new window.SignaturePad($("#pvCanvas"));
          pvPad.onChange = () => $("#pvPlaceholder").classList.toggle("hidden", !pvPad.isEmpty);
        }, 30);
        return;
      }
      if (info.status === "Ditutup") {
        stop(info.judul || "Daftar Hadir Kegiatan", "Pengisian daftar hadir untuk kegiatan ini sudah ditutup oleh penyelenggara.");
        return;
      }
      let sent = null;
      try { sent = JSON.parse(localStorage.getItem(sentKey) || "null"); } catch (e) { sent = null; }
      if (sent) { showDone(sent.nama); return; }
      form.classList.remove("hidden");
      setTimeout(() => {
        if (pvPad) pvPad.destroy();
        pvPad = new window.SignaturePad($("#pvCanvas"));
        pvPad.onChange = () => $("#pvPlaceholder").classList.toggle("hidden", !pvPad.isEmpty);
      }, 30);
    }).catch((e) => {
      if (e.code === "TOKEN") stop("Link tidak berlaku", "Link tanda tangan ini tidak berlaku. Mintalah link terbaru dari penyelenggara.");
      else if (e.code === "TIDAK_ADA") stop("Kegiatan tidak ditemukan", "Link ini tidak terhubung ke kegiatan mana pun. Periksa kembali link dari penyelenggara.");
      else stop("Belum dapat memuat kegiatan", e.message + " Muat ulang halaman ini untuk mencoba lagi.");
    });

    $("#pvClear").addEventListener("click", () => {
      if (pvPad) pvPad.clear();
    });

    $("#pvAgain").addEventListener("click", () => {
      try { if (!peran) localStorage.removeItem(sentKey); } catch (e) { /* abaikan */ }
      form.reset();
      form.querySelectorAll("input, button, select").forEach((i) => { i.disabled = false; });
      setPilih($("#pvInstansiSel"), "");
      setPilih($("#pvBagianSel"), "");
      hint($("#pvCariHint"), "Ketuk Cari untuk memakai data dari kehadiran sebelumnya. Tamu tanpa NIP memakai NIK; NIK disimpan tersandi dan tidak dicetak.", "");
      showStatus("", "");
      done.classList.add("hidden");
      form.classList.remove("hidden");
      setTimeout(() => {
        if (pvPad) pvPad.destroy();
        pvPad = new window.SignaturePad($("#pvCanvas"));
        pvPad.onChange = () => $("#pvPlaceholder").classList.toggle("hidden", !pvPad.isEmpty);
        $("#pvPlaceholder").classList.remove("hidden");
      }, 30);
      $("#pvNip").focus();
    });

    const cariPeserta = () => {
      const nip = $("#pvNip").value.trim();
      const jenis = jenisNo($("#pvJenisNo").value);
      const el = $("#pvCariHint");
      if (!nomorSah(jenis, nip)) { hint(el, pesanNomor(jenis), "err"); $("#pvNip").focus(); return; }
      const btn = $("#pvCari");
      btn.disabled = true;
      hint(el, "Mencari…", "");
      window.Online.cari(pvRouteId, nip, false, jenis).then((res) => {
        if (res.ditemukan) {
          isiDariData("pv", res.data);
          hint(el, "Data Anda ditemukan. Periksa, ubah bila ada yang berubah, lalu tanda tangan.", "ok");
        } else {
          hint(el, "Belum ada data untuk nomor ini. Silakan isi lengkap; berikutnya cukup ketuk Cari.", "");
          $("#pvNama").focus();
        }
      }).catch((e) => {
        if (e.code === "DITUTUP") stop($("#pvTitle").textContent, "Pengisian daftar hadir untuk kegiatan ini sudah ditutup oleh penyelenggara.");
        else hint(el, (e.code === "BATAS" ? "" : "Pencarian gagal: ") + e.message, "err");
      }).finally(() => { btn.disabled = false; });
    };
    $("#pvCari").addEventListener("click", cariPeserta);
    $("#pvNip").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); cariPeserta(); } });
    ["#pvInstansiSel", "#pvBagianSel"].forEach((id) => $(id).addEventListener("change", onPilihChange));
    $("#pvJenisNo").addEventListener("change", () => { $("#pvNip").placeholder = CONTOH_NO[jenisNo($("#pvJenisNo").value)]; });

    // Saat banyak peserta mengirim bersamaan, aplikasi mencoba ulang sendiri.
    const pesanCobaUlang = (n, e) => {
      const sebab = e && e.code === "SIBUK" ? "Server sedang ramai" : "Koneksi terputus";
      showStatus(sebab + ", mencoba lagi otomatis (" + n + ")… Jangan tutup halaman ini.", "");
    };

    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      if (peran) {
        if (!pvPad || pvPad.isEmpty) { showStatus("Silakan buat tanda tangan di kotak dulu.", "err"); return; }
        const ctl = form.querySelectorAll("button");
        ctl.forEach((i) => { i.disabled = true; });
        showStatus("Mengirim…", "");
        window.Online.signOfficial(pvRouteId, peran, pvPad.toCompactDataURL(), token, pesanCobaUlang).then(() => {
          showStatus("", "");
          form.classList.add("hidden");
          $("#pvDoneName").textContent = $("#pvRoleName").textContent;
          $("#pvDone h3").textContent = "Tanda tangan Anda sudah tersimpan";
          done.classList.remove("hidden");
        }).catch((e) => {
          ctl.forEach((i) => { i.disabled = false; });
          showStatus("Gagal mengirim: " + e.message, "err");
        });
        return;
      }
      const nama = $("#pvNama").value.trim();
      if (!nama) { showStatus("Nama wajib diisi.", "err"); $("#pvNama").focus(); return; }
      const nomor = $("#pvNip").value.trim();
      if (nomor && !nomorSah(jenisNo($("#pvJenisNo").value), nomor)) { showStatus(pesanNomor(jenisNo($("#pvJenisNo").value)), "err"); $("#pvNip").focus(); return; }
      if (!pvPad || pvPad.isEmpty) { showStatus("Silakan buat tanda tangan di kotak dulu.", "err"); return; }
      const peserta = {
        nama: nama,
        nip: $("#pvNip").value.trim(),
        jenisNomor: $("#pvNip").value.trim() ? jenisNo($("#pvJenisNo").value) : "",
        jabatan: $("#pvJabatan").value.trim(),
        instansi: getPilih($("#pvInstansiSel")),
        bagian: getPilih($("#pvBagianSel"))
      };
      const controls = form.querySelectorAll("input, button, select");
      controls.forEach((i) => { i.disabled = true; });
      showStatus("Mengirim…", "");
      window.Online.submit(pvRouteId, peserta, pvPad.toCompactDataURL(), { onRetry: pesanCobaUlang }).then(() => {
        try { localStorage.setItem(sentKey, JSON.stringify({ nama: nama, at: Date.now() })); } catch (e) { /* abaikan */ }
        showStatus("", "");
        showDone(nama);
      }).catch((e) => {
        controls.forEach((i) => { i.disabled = false; });
        if (e.code === "GANDA") {
          try { localStorage.setItem(sentKey, JSON.stringify({ nama: nama, at: Date.now() })); } catch (x) { /* abaikan */ }
          showStatus(e.message + " Anda tidak perlu mengisi lagi.", "ok");
        } else if (e.code === "DITUTUP") {
          stop($("#pvTitle").textContent, "Pengisian daftar hadir untuk kegiatan ini sudah ditutup oleh penyelenggara.");
        } else {
          showStatus("Gagal mengirim: " + e.message, "err");
        }
      });
    });
  }

  /* ---------- Event binding ---------- */
  function bind() {
    $("#meetingForm").addEventListener("submit", (ev) => { ev.preventDefault(); saveMeeting(); });
    $("#btnResetMeeting").addEventListener("click", saveMeeting);
    $("#btnDeleteMeeting").addEventListener("click", () => deleteMeeting());
    $("#btnArsip").addEventListener("click", openArsip);
    $("#arClose").addEventListener("click", closeArsip);
    $("#arsipModal").addEventListener("click", (ev) => { if (ev.target.id === "arsipModal") closeArsip(); });
    $("#arCari").addEventListener("input", renderArsip);
    $("#arBulan").addEventListener("change", renderArsip);
    $("#arTahun").addEventListener("change", renderArsip);
    $("#btnNewMeeting").addEventListener("click", newMeeting);
    $("#btnSettings").addEventListener("click", () => openSettings());
    $("#btnRefresh").addEventListener("click", () => {
      if (!window.Online.hasAdmin()) { openSettings("Isi Kunci Admin untuk mengambil daftar hadir dari Google Sheet."); return; }
      refreshFromServer(false);
    });
    $("#meetingSelect").addEventListener("change", (ev) => {
      if (ev.target.value === "__arsip__") { ev.target.value = activeId; openArsip(); return; }
      activeId = ev.target.value;
      lastSyncAt = null;
      saveState();
      renderAll();
      startPolling();
    });
    $("#fMode").addEventListener("change", updateModeFields);

    $("#btnShare").addEventListener("click", openShareModal);
    $("#copyLink").addEventListener("click", copyShareLink);
    $("#shareWa").addEventListener("click", shareWhatsApp);
    $("#shareQrDl").addEventListener("click", downloadQR);
    $("#shareClose").addEventListener("click", closeShareModal);
    $("#shareModal").addEventListener("click", (ev) => {
      if (ev.target.id === "shareModal") closeShareModal();
    });

    $("#setSave").addEventListener("click", saveSettings);
    $("#setKeyShow").addEventListener("click", toggleKeyVisibility);
    $("#setClose").addEventListener("click", closeSettings);
    $("#setKey").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); saveSettings(); } });
    $("#settingsModal").addEventListener("click", (ev) => {
      if (ev.target.id === "settingsModal") closeSettings();
    });

    $("#pesertaForm").addEventListener("submit", addPeserta);

    $("#fPimpinan").addEventListener("change", onPejabatSelect);
    $("#fNotulis").addEventListener("change", onPejabatSelect);
    document.querySelectorAll("[data-kelola]").forEach((b) => b.addEventListener("click", () => openPejabatModal(b.dataset.kelola)));
    $("#pjForm").addEventListener("submit", savePejabatForm);
    $("#pjCancel").addEventListener("click", () => resetPejabatForm());
    $("#pjClose").addEventListener("click", closePejabatModal);
    $("#pejabatModal").addEventListener("click", (ev) => { if (ev.target.id === "pejabatModal") closePejabatModal(); });
    ["#pInstansiSel", "#pBagianSel"].forEach((id) => $(id).addEventListener("change", onPilihChange));
    document.querySelectorAll("[data-kelola-ref]").forEach((b) => b.addEventListener("click", () => openRefModal(b.dataset.kelolaRef)));
    $("#rfForm").addEventListener("submit", saveRefForm);
    $("#rfCancel").addEventListener("click", () => resetRefForm());
    $("#rfClose").addEventListener("click", closeRefModal);
    $("#refModal").addEventListener("click", (ev) => { if (ev.target.id === "refModal") closeRefModal(); });
    $("#pCari").addEventListener("click", cariPesertaAdmin);
    $("#pNip").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); cariPesertaAdmin(); } });
    document.querySelectorAll(".pg-thumb").forEach((b) => b.addEventListener("click", () => openSignature("peran:" + b.dataset.peran)));
    document.querySelectorAll("[data-copy-peran]").forEach((b) => b.addEventListener("click", () => {
      copyText(officialUrl(currentMeeting(), b.dataset.copyPeran), "Link tanda tangan " + PERAN_LABEL[b.dataset.copyPeran] + " disalin.");
    }));
    document.querySelectorAll("[data-wa-peran]").forEach((b) => b.addEventListener("click", () => {
      window.open("https://wa.me/?text=" + encodeURIComponent(officialInvite(currentMeeting(), b.dataset.waPeran)), "_blank", "noopener");
    }));
    $("#copyNotulen").addEventListener("click", () => copyText(notulenUrl(currentMeeting()), "Link notulensi disalin."));
    $("#waNotulen").addEventListener("click", () => {
      window.open("https://wa.me/?text=" + encodeURIComponent(notulenInvite(currentMeeting())), "_blank", "noopener");
    });
    $("#btnLinkNotulen").addEventListener("click", salinLinkNotulen);

    $("#sigSave").addEventListener("click", saveSignatureFromModal);
    $("#sigClear").addEventListener("click", () => { if (sigPad) sigPad.clear(); });
    $("#sigCancel").addEventListener("click", closeSignature);
    $("#sigClose").addEventListener("click", closeSignature);
    $("#signatureModal").addEventListener("click", (ev) => {
      if (ev.target.id === "signatureModal") closeSignature();
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape") return;
      if (!$("#signatureModal").classList.contains("hidden")) closeSignature();
      else if (!$("#shareModal").classList.contains("hidden")) closeShareModal();
      else if (!$("#settingsModal").classList.contains("hidden")) closeSettings();
      else if (!$("#pejabatModal").classList.contains("hidden")) closePejabatModal();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && pollTimer) refreshFromServer(true);
    });

    $("#btnExportJSON").addEventListener("click", exportJSON);
    $("#btnExportCSV").addEventListener("click", exportCSV);
    $("#btnExportExcel").addEventListener("click", exportExcel);
    $("#btnExportPDF").addEventListener("click", exportPDF);
    $("#btnExportWord").addEventListener("click", exportWord);
    $("#btnSimpanNotulen").addEventListener("click", () => {
      const m = currentMeeting();
      if (!m.notulen && ntEditor) { m.notulen = ntEditor.isi(); m.notulenUbah = true; }
      simpanNotulenServer(false);
    });
    $("#btnNotulenWord").addEventListener("click", eksporNotulenWord);
    $("#btnNotulenPDF").addEventListener("click", eksporNotulenPDF);
    window.addEventListener("beforeunload", (ev) => {
      const m = currentMeeting();
      if (m && m.notulenUbah && window.Online.hasAdmin()) { saveState(); simpanNotulenServer(true); ev.preventDefault(); ev.returnValue = ""; }
    });
    $("#btnExportZip").addEventListener("click", exportZip);
    $("#btnBackup").addEventListener("click", backupAll);
  }

  /* ---------- Init ---------- */
  function init() {
    loadState();
    window.Online.init();
    const routeId = getRouteMeetingId();

    // Link peserta (?m=...) selalu membuka halaman isian peserta, juga di
    // perangkat penyelenggara (misalnya HP yang dipinjamkan di meja registrasi).
    if (routeId) {
      setupParticipantMode(routeId);
      return;
    }

    ensureMeeting();
    bind();
    renderAll();
    renderSemuaPilih();
    updateSyncChipIdle();
    muatTtdDariIdb().then(() => {
      simpanTertunda = false;
      saveState(); // pindahkan gambar lama dari localStorage ke IndexedDB
      renderTable();
      renderPengesahan();
      if (window.Online.hasAdmin()) {
        syncPejabatFromServer();
        syncReferensiFromServer();
        syncMeetingsFromServer().then(startPolling).catch(() => startPolling());
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

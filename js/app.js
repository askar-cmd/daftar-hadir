/* ============================================================
 * Daftar Hadir Rapat & Kegiatan — Aplikasi Web Statis
 * Ekspor: PDF, Excel (.xlsx), CSV, JSON, ZIP (tanda tangan)
 * Penyimpanan: localStorage + backup manual ke file
 * ============================================================ */
(function () {
  "use strict";

  /* ---------- Konstanta & State ---------- */
  const LS_MEETINGS = "dh_meetings";
  const LS_ACTIVE = "dh_active";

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

  function waktuLabel(m) {
    const a = m.waktuMulai || "";
    const b = m.waktuSelesai || "";
    if (a && b) return a + " – " + b;
    return a || b || "-";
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
  }
  function saveState() {
    try {
      localStorage.setItem(LS_MEETINGS, JSON.stringify(meetings));
      localStorage.setItem(LS_ACTIVE, activeId || "");
    } catch (e) { /* penyimpanan penuh */ }
  }
  function ensureMeeting() {
    if (!meetings.length) {
      const now = new Date();
      const m = {
        id: uid(), judul: "Kegiatan Baru",
        tanggal: toISO(now), waktuMulai: toHM(now), waktuSelesai: "", mode: "Luring",
        linkZoom: "", idRapat: "", passcode: "",
        tempat: "", pimpinan: "", notulis: "", agenda: "",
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
  function renderMeetingSelect() {
    const sel = $("#meetingSelect");
    sel.innerHTML = "";
    meetings.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = m.judul || "(Tanpa judul)";
      sel.appendChild(opt);
    });
    sel.value = activeId;
  }

  function syncFormFromMeeting() {
    const m = currentMeeting();
    if (!m) return;
    $("#fJudul").value = m.judul || "";
    $("#fTanggal").value = m.tanggal || "";
    $("#fWaktuMulai").value = m.waktuMulai || "";
    $("#fWaktuSelesai").value = m.waktuSelesai || "";
    $("#fMode").value = m.mode || "Luring";
    $("#fLinkZoom").value = m.linkZoom || "";
    $("#fIdRapat").value = m.idRapat || "";
    $("#fPasscode").value = m.passcode || "";
    $("#fTempat").value = m.tempat || "";
    $("#fPimpinan").value = m.pimpinan || "";
    $("#fNotulis").value = m.notulis || "";
    $("#fAgenda").value = m.agenda || "";
    updateModeFields();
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
    m.tempat = $("#fTempat").value.trim();
    m.pimpinan = $("#fPimpinan").value.trim();
    m.notulis = $("#fNotulis").value.trim();
    m.agenda = $("#fAgenda").value.trim();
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
      sSpan.textContent = (p.jabatan || "") + (p.instansi ? " · " + p.instansi : "");
      tdNama.appendChild(nSpan);
      tdNama.appendChild(sSpan);

      const tdNip = document.createElement("td");
      tdNip.textContent = p.nip || "-";

      const tdJab = document.createElement("td");
      tdJab.textContent = (p.jabatan || "-") + (p.instansi ? " · " + p.instansi : "");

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
  }

  /* ---------- Aksi Kegiatan ---------- */
  function saveMeeting() {
    readFormIntoMeeting();
    saveState();
    renderMeetingSelect();
    if (window.Online && window.Online.available) window.Online.syncInfo(currentMeeting());
    showToast("Data kegiatan disimpan.", "ok");
  }

  function newMeeting() {
    const now = new Date();
    const prev = activeId;
    const m = {
      id: uid(), judul: "Kegiatan Baru",
      tanggal: toISO(now), waktuMulai: toHM(now), waktuSelesai: "", mode: "Luring",
      linkZoom: "", idRapat: "", passcode: "",
      tempat: "", pimpinan: "", notulis: "", agenda: "",
      peserta: [], createdAt: Date.now()
    };
    meetings.push(m);
    activeId = m.id;
    saveState();
    renderAll();
    if (window.Online && window.Online.available) {
      if (prev) window.Online.unsubscribe(prev);
      setupOrganizerOnline();
    }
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
    m.peserta.push({
      id: uid(),
      nama: nama,
      nip: $("#pNip").value.trim(),
      jabatan: $("#pJabatan").value.trim(),
      instansi: $("#pInstansi").value.trim(),
      ttd: null,
      ttdTs: null
    });
    $("#pNama").value = "";
    $("#pNip").value = "";
    $("#pJabatan").value = "";
    $("#pInstansi").value = "";
    saveState();
    renderTable();
    $("#pNama").focus();
  }

  function removePeserta(id) {
    const m = currentMeeting();
    m.peserta = m.peserta.filter((p) => p.id !== id);
    saveState();
    renderTable();
    showToast("Peserta dihapus.");
  }

  /* ---------- Modal Tanda Tangan ---------- */
  function openSignature(pid) {
    const m = currentMeeting();
    const p = m.peserta.find((x) => x.id === pid);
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

  function saveSignatureFromModal() {
    const m = currentMeeting();
    const p = m.peserta.find((x) => x.id === currentSigParticipant);
    if (!p) return;
    if (!sigPad || sigPad.isEmpty) {
      showToast("Tanda tangan masih kosong — tulis dulu di kotak.", "err");
      return;
    }
    p.ttd = sigPad.toDataURL();
    p.ttdTs = Date.now();
    saveState();
    renderTable();
    closeSignature();
    showToast("Tanda tangan disimpan.", "ok");
  }

  /* ---------- Nama file hasil ekspor ---------- */
  function baseName() {
    const m = currentMeeting();
    const date = (m.tanggal || toISO(new Date())).replace(/-/g, "");
    return sanitize(m.judul) + "_" + date;
  }

  /* ---------- Ekspor JSON ---------- */
  function exportJSON() {
    const m = currentMeeting();
    download(baseName() + ".json", JSON.stringify(m, null, 2), "application/json");
    showToast("JSON diekspor.", "ok");
  }

  /* ---------- Ekspor CSV ---------- */
  function exportCSV() {
    const m = currentMeeting();
    const rows = [["No", "Nama", "NIP", "Jabatan", "Instansi", "Status TTD", "Waktu TTD"]];
    m.peserta.forEach((p, i) => {
      rows.push([
        i + 1, p.nama, p.nip || "-", p.jabatan || "-", p.instansi || "-",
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
    aoa.push(["Pimpinan Rapat", m.pimpinan || "-"]);
    aoa.push(["Notulis", m.notulis || "-"]);
    aoa.push(["Agenda Rapat", m.agenda || "-"]);
    if ((m.mode === "Daring" || m.mode === "Hybrid") && (m.linkZoom || m.idRapat || m.passcode)) {
      aoa.push(["Link Zoom", m.linkZoom || "-"]);
      aoa.push(["ID Rapat", m.idRapat || "-"]);
      aoa.push(["Passcode", m.passcode || "-"]);
    }
    aoa.push([]);
    aoa.push(["No", "Nama", "NIP", "Jabatan", "Instansi", "Tanda Tangan"]);
    m.peserta.forEach((p, i) => {
      aoa.push([i + 1, p.nama, p.nip || "-", p.jabatan || "-", p.instansi || "-", p.ttd ? "Ada (lihat PNG/ZIP)" : "Belum"]);
    });
    aoa.push([]);
    const hadir = m.peserta.filter((p) => p.ttd).length;
    aoa.push(["Rekapitulasi", "Hadir", hadir, "Tidak Hadir / Belum TTD", m.peserta.length - hadir]);

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [
      { wch: 5 }, { wch: 34 }, { wch: 22 }, { wch: 22 }, { wch: 24 }, { wch: 30 }
    ];
    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Daftar Hadir");
    XLSX.writeFile(wb, baseName() + ".xlsx");
    showToast("Excel diekspor.", "ok");
  }

  /* ---------- Ekspor PDF ---------- */
  function exportPDF() {
    const m = currentMeeting();
    if (typeof window.jspdf === "undefined") { showToast("Library PDF belum termuat.", "err"); return; }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF("p", "mm", "a4");
    if (typeof doc.autoTable !== "function") {
      showToast("Lib PDF tabel belum termuat.", "err");
      return;
    }
    const pageW = 210, margin = 14;
    const L = window.APP_LOGOS || {};

    // Kop surat: logo BLU (kiri) & logo Poltekkes (kanan)
    if (L.blu) doc.addImage(L.blu, "PNG", margin, 6, 15, 15);
    if (L.poltekkes) doc.addImage(L.poltekkes, "PNG", pageW - margin - 46, 7.4, 46, 12.2);

    // Nama lembaga & alamat
    doc.setTextColor(11, 61, 145);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text("KEMENTERIAN KESEHATAN REPUBLIK INDONESIA", pageW / 2, 22.8, { align: "center" });
    doc.setFontSize(10);
    doc.text("POLITEKNIK KESEHATAN KEMENKES MAKASSAR", pageW / 2, 26.6, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text("Alamat: Jl. Wijaya Kusuma Raya No. 46 Banta-bantaeng Makassar, 90222", pageW / 2, 30.8, { align: "center" });

    // Header biru
    doc.setFillColor(11, 61, 145);
    doc.rect(0, 34, pageW, 26, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("DAFTAR HADIR KEGIATAN", pageW / 2, 44, { align: "center" });
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(m.judul || "-", pageW / 2, 51, { align: "center" });

    // Info
    doc.setTextColor(28, 39, 51);
    doc.setFontSize(10);
    let y = 64;
    const info = [
      ["Hari / Tanggal", fmtLongDate(m.tanggal)],
      ["Waktu", waktuLabel(m)],
      ["Mode Rapat", modeLabel(m.mode)],
      ["Tempat", m.tempat || "-"],
      ["Pimpinan Rapat", m.pimpinan || "-"],
      ["Notulis", m.notulis || "-"],
      ["Agenda Rapat", m.agenda || "-"]
    ];
    if ((m.mode === "Daring" || m.mode === "Hybrid") && (m.linkZoom || m.idRapat || m.passcode)) {
      info.push(["Link Zoom", m.linkZoom || "-"]);
      info.push(["ID Rapat", m.idRapat || "-"]);
      info.push(["Passcode", m.passcode || "-"]);
    }
    info.forEach(([k, v]) => {
      doc.setFont("helvetica", "bold");
      doc.text(k + " :", margin, y);
      doc.setFont("helvetica", "normal");
      doc.text(String(v), margin + 52, y);
      y += 6;
    });

    const hadir = m.peserta.filter((p) => p.ttd).length;
    y += 3;
    doc.setFont("helvetica", "bold");
    doc.text("Jumlah hadir: " + hadir + " dari " + m.peserta.length + " peserta", margin, y);
    y += 4;

    // Tabel autotable
    doc.autoTable({
      startY: y,
      head: [["No", "Nama", "NIP", "Jabatan / Instansi", "Tanda Tangan"]],
      body: m.peserta.map((p, i) => [
        String(i + 1), p.nama, p.nip || "-",
        (p.jabatan || "-") + (p.instansi ? " (" + p.instansi + ")" : ""),
        p.ttd ? p.ttd : "-"
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 46 },
        2: { cellWidth: 30 },
        3: { cellWidth: 54 },
        4: { cellWidth: 50, halign: "center" }
      },
      styles: { fontSize: 9, cellPadding: 2.5, minCellHeight: 17, valign: "middle", lineColor: [150, 165, 185], lineWidth: 0.1 },
      headStyles: { fillColor: [11, 61, 145], textColor: 255, fontSize: 9, halign: "center" },
      alternateRowStyles: { fillColor: [244, 247, 251] },
      didDrawCell: (data) => {
        if (data.section !== "body" || data.column.index !== 4) return;
        const raw = data.cell.raw;
        if (!raw || raw === "-") return;
        const cw = data.cell.width - 4;
        const ch = data.cell.height - 4;
        const aspect = 2.4; // rasio tipikal area tanda tangan
        let w = ch * aspect, h = ch;
        if (w > cw) { w = cw; h = cw / aspect; }
        const x = data.cell.x + (data.cell.width - w) / 2;
        const yy = data.cell.y + (data.cell.height - h) / 2;
        try { doc.addImage(raw, "PNG", x, yy, w, h); } catch (e) { /* abaikan */ }
      }
    });

    const finalY = doc.lastAutoTable.finalY || y;
    let fy = finalY + 14;
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("Mengetahui,", margin, fy);
    doc.text("Notulis", margin, fy + 34);
    doc.text("(______________________)", margin, fy + 42);
    doc.text("Tanggal: " + fmtLongDate(new Date()), pageW - margin - 10, fy, { align: "right" });

    doc.save(baseName() + ".pdf");
    showToast("PDF diekspor.", "ok");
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
    const payload = { exportedAt: new Date().toISOString(), meetings: meetings };
    download("cadangan_daftar_hadir_" + stamp + ".json", JSON.stringify(payload, null, 2), "application/json");
    showToast("Cadangan penuh diunduh.", "ok");
  }

  /* ---------- Online / Link per kegiatan ---------- */
  function getRouteMeetingId() {
    return new URLSearchParams(location.search).get("m");
  }

  function applyRemoteParticipants(remoteMap) {
    const m = currentMeeting();
    if (!m || !remoteMap) return;
    Object.keys(remoteMap).forEach((k) => {
      const r = remoteMap[k];
      if (!r) return;
      const rid = "remote_" + k;
      if (m.peserta.some((p) => p.id === rid)) return;
      m.peserta.push({
        id: rid,
        nama: r.nama || "",
        nip: r.nip || "",
        jabatan: r.jabatan || "",
        instansi: r.instansi || "",
        ttd: r.ttd || null,
        ttdTs: r.ttdTs || null,
        byParticipant: true
      });
    });
    renderTable();
  }

  function setupOrganizerOnline() {
    const m = currentMeeting();
    if (!m || !window.Online || !window.Online.available) return;
    window.Online.syncInfo(m);
    window.Online.subscribeParticipants(m.id, applyRemoteParticipants);
  }

  function openShareModal() {
    const m = currentMeeting();
    if (!m) return;
    if (!window.Online || !window.Online.available) {
      showToast("Firebase belum dikonfigurasi — isi js/firebase-config.js.", "err");
      return;
    }
    const url = location.origin + location.pathname + "?m=" + m.id;
    $("#shareLink").value = url;
    const qr = $("#shareQR");
    qr.src = "https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=" + encodeURIComponent(url);
    $("#shareModal").classList.remove("hidden");
    $("#shareModal").setAttribute("aria-hidden", "false");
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

  /* ---------- Mode Peserta (buka link ?m=...) ---------- */
  let pvPad = null;
  let pvRouteId = null;

  function setupParticipantMode(routeId) {
    pvRouteId = routeId;
    document.querySelectorAll("main > section").forEach((s) => {
      s.classList.toggle("hidden", s.id !== "participantView");
    });
    const sw = document.querySelector(".meeting-switch");
    if (sw) sw.style.display = "none";

    $("#participantView").classList.remove("hidden");

    const showStatus = (msg, ok) => {
      const s = $("#pvStatus");
      s.textContent = msg;
      s.className = "pv-status " + (ok ? "ok" : "err");
    };

    if (!window.Online || !window.Online.available) {
      $("#pvTitle").textContent = "Kegiatan tidak tersedia";
      $("#pvInfo").innerHTML = "Mode online belum aktif. Hubungi penyelenggara / pastikan Firebase dikonfigurasi.";
      return;
    }

    window.Online.resolveInfo(routeId).then((info) => {
      if (!info || !info.judul) {
        $("#pvTitle").textContent = "Kegiatan tidak ditemukan";
        $("#pvInfo").textContent = "Tidak ada data kegiatan untuk link ini.";
        return;
      }
      $("#pvTitle").textContent = info.judul;
      const modeMap = { Luring: "Luring (Offline)", Daring: "Daring (Online)", Hybrid: "Hybrid (Offline & Online)" };
      let meta = [];
      if (info.tanggal) meta.push(info.tanggal);
      if (info.waktuMulai) meta.push(info.waktuMulai + (info.waktuSelesai ? "–" + info.waktuSelesai : ""));
      if (info.mode) meta.push(modeMap[info.mode] || info.mode);
      if (info.tempat) meta.push(info.tempat);
      $("#pvMeta").textContent = meta.join(" · ");
      $("#pvInfo").innerHTML = info.agenda
        ? "<b>Agenda:</b> " + info.agenda.replace(/\n/g, "<br>")
        : "";
    });

    const canvas = $("#pvCanvas");
    setTimeout(() => {
      pvPad = new window.SignaturePad(canvas);
    }, 30);

    $("#pvClear").addEventListener("click", () => {
      if (pvPad) { pvPad.clear(); $("#pvPlaceholder").classList.remove("hidden"); }
    });

    $("#pvForm").addEventListener("submit", (ev) => {
      ev.preventDefault();
      const nama = $("#pvNama").value.trim();
      if (!nama) { showStatus("Nama wajib diisi.", false); return; }
      if (!pvPad || pvPad.isEmpty) { showStatus("Silakan gambar tanda tangan dulu.", false); return; }
      const payload = {
        nama: nama,
        nip: $("#pvNip").value.trim(),
        jabatan: $("#pvJabatan").value.trim(),
        instansi: $("#pvInstansi").value.trim(),
        ttd: pvPad.toDataURL(),
        ttdTs: Date.now()
      };
      showStatus("Mengirim…", false);
      window.Online.submitSignature(pvRouteId, payload).then(() => {
        showStatus("✓ Terkirim. Terima kasih, " + nama + "!", true);
        $("#pvForm").querySelectorAll("input").forEach((i) => i.disabled = true);
        $("#pvSubmit").disabled = true;
        $("#pvClear").disabled = true;
      }).catch(() => {
        showStatus("Gagal mengirim. Periksa koneksi internet.", false);
      });
    });
  }

  /* ---------- Event binding ---------- */
  function bind() {
    $("#meetingForm").addEventListener("submit", (ev) => { ev.preventDefault(); saveMeeting(); });
    $("#btnResetMeeting").addEventListener("click", saveMeeting);
    $("#btnNewMeeting").addEventListener("click", newMeeting);
    $("#meetingSelect").addEventListener("change", (ev) => {
      const prev = activeId;
      activeId = ev.target.value;
      saveState();
      renderAll();
      if (window.Online && window.Online.available) {
        if (prev) window.Online.unsubscribe(prev);
        setupOrganizerOnline();
      }
    });
    $("#fMode").addEventListener("change", updateModeFields);

    $("#btnShare").addEventListener("click", openShareModal);
    $("#copyLink").addEventListener("click", copyShareLink);
    $("#shareClose").addEventListener("click", closeShareModal);
    $("#shareModal").addEventListener("click", (ev) => {
      if (ev.target.id === "shareModal") closeShareModal();
    });
    $("#pesertaForm").addEventListener("submit", addPeserta);

    $("#sigSave").addEventListener("click", saveSignatureFromModal);
    $("#sigClear").addEventListener("click", () => { if (sigPad) { sigPad.clear(); $("#sigPlaceholder").classList.remove("hidden"); } });
    $("#sigCancel").addEventListener("click", closeSignature);
    $("#sigClose").addEventListener("click", closeSignature);
    $("#signatureModal").addEventListener("click", (ev) => {
      if (ev.target.id === "signatureModal") closeSignature();
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !$("#signatureModal").classList.contains("hidden")) closeSignature();
    });

    $("#btnExportJSON").addEventListener("click", exportJSON);
    $("#btnExportCSV").addEventListener("click", exportCSV);
    $("#btnExportExcel").addEventListener("click", exportExcel);
    $("#btnExportPDF").addEventListener("click", exportPDF);
    $("#btnExportZip").addEventListener("click", exportZip);
    $("#btnBackup").addEventListener("click", backupAll);
  }

  /* ---------- Init ---------- */
  function init() {
    loadState();
    ensureMeeting();
    const okOnline = window.Online ? window.Online.init() : false;
    const routeId = getRouteMeetingId();

    if (routeId && !meetings.some((m) => m.id === routeId)) {
      setupParticipantMode(routeId);
      return;
    }

    bind();
    renderAll();
    if (okOnline) setupOrganizerOnline();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

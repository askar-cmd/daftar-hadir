/**
 * Modul Notulen Rapat: isian notulen dan cetak ke Word/PDF
 * mengikuti format Notulen Rapat Dinas Poltekkes Kemenkes Makassar.
 *
 * Isi notulen (satu per kegiatan):
 *   pembukaan  : paragraf pembukaan
 *   acara      : rangkaian acara (sambutan, paparan), satu baris satu acara
 *   pembahasan : [{ judul, pembicara: [{ nama, komentar }], isi }]
 *                pembicara = siapa menyampaikan apa pada topik itu;
 *                isi = hasil pembahasan lain, satu baris satu butir; baris berawalan "-" menjadi rincian a, b, c
 *   keputusan  : [{ isi, pic, target (YYYY-MM-DD) }]
 *   penutup    : paragraf penutup
 */
(function () {
  "use strict";

  const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const ZONA = ["WITA", "WIB", "WIT"];
  const TEKS_PESERTA = "Lihat Daftar Hadir"; // peserta rapat merujuk ke daftar hadir kegiatan yang sama

  function tgl(iso) {
    const d = new Date(String(iso || "") + "T00:00:00");
    return isNaN(d) ? null : d;
  }
  function tanggalPanjang(iso) {
    const d = tgl(iso);
    return d ? d.getDate() + " " + BULAN[d.getMonth()] + " " + d.getFullYear() : "";
  }
  function hariTanggal(iso) {
    const d = tgl(iso);
    return d ? HARI[d.getDay()] + ", " + tanggalPanjang(iso) : "-";
  }
  function tanggalAngka(iso) {
    const d = tgl(iso);
    if (!d) return "";
    const p = (n) => String(n).padStart(2, "0");
    return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear();
  }
  function jam(t) { return String(t || "").replace(":", "."); }
  function zona(z) { return ZONA.indexOf(z) >= 0 ? z : "WITA"; }

  /** "08.00 S.D 11.30 WITA" sesuai format notulen. */
  function waktuNotulen(m) {
    const a = jam(m.waktuMulai), b = jam(m.waktuSelesai), z = zona(m.zonaWaktu);
    if (a && b) return a + " S.D " + b + " " + z;
    if (a) return a + " " + z + " S.D SELESAI";
    if (b) return "S.D " + b + " " + z;
    return "-";
  }
  function tempatNotulen(m) {
    const t = String(m.tempat || "").trim();
    if (m.mode === "Daring") return t ? t + " (daring)" : "Daring";
    if (m.mode === "Hybrid") return t ? t + " dan daring" : "Luring dan daring";
    return t || "-";
  }

  function topikKosong() { return { judul: "", pembicara: [{ nama: "", komentar: "" }], isi: "" }; }
  function kosong() {
    return { pembukaan: "", acara: "", pembahasan: [topikKosong()], keputusan: [{ isi: "", pic: "", target: "" }], penutup: "",
      pembukaanAuto: false, penutupAuto: false };
  }
  function normal(n) {
    n = n || {};
    const teks = (v) => String(v == null ? "" : v);
    return {
      pembukaan: teks(n.pembukaan),
      acara: teks(n.acara),
      pembahasan: (Array.isArray(n.pembahasan) ? n.pembahasan : []).map((x) => ({
        judul: teks(x && x.judul),
        pembicara: (x && Array.isArray(x.pembicara) ? x.pembicara : []).map((b) => ({ nama: teks(b && b.nama), komentar: teks(b && b.komentar) })),
        isi: teks(x && x.isi)
      })),
      keputusan: (Array.isArray(n.keputusan) ? n.keputusan : []).map((x) => ({ isi: teks(x && x.isi), pic: teks(x && x.pic), target: /^\d{4}-\d{2}-\d{2}$/.test(String(x && x.target)) ? x.target : "" })),
      penutup: teks(n.penutup),
      // true selama kalimat pembuka/penutup masih kalimat otomatis dari data kegiatan
      pembukaanAuto: !!n.pembukaanAuto,
      penutupAuto: !!n.penutupAuto
    };
  }
  /**
   * Selaraskan dengan data kegiatan: kalimat pembuka dan penutup yang belum diubah notulis
   * mengikuti nama pimpinan dan jam rapat terbaru.
   */
  function selaraskan(n, info) {
    n = normal(n);
    if (n.pembukaanAuto) n.pembukaan = kalimatPembuka(info);
    if (n.penutupAuto) n.penutup = kalimatPenutup(info);
    return n;
  }
  /** Notulen baru: kalimat pembuka dan penutup langsung terisi, tetap bisa diubah. */
  function baru(info) {
    const n = kosong();
    n.pembukaan = kalimatPembuka(info);
    n.penutup = kalimatPenutup(info);
    n.pembukaanAuto = true;
    n.penutupAuto = true;
    return n;
  }
  function kalimatPembuka(info) {
    info = info || {};
    const oleh = info.pimpinan ? " oleh " + info.pimpinan : "";
    const pukul = info.waktuMulai ? " pada pukul " + jam(info.waktuMulai) + " " + zona(info.zonaWaktu) : "";
    return "Rapat dibuka" + oleh + pukul + ".";
  }
  function kalimatPenutup(info) {
    info = info || {};
    const oleh = info.pimpinan ? " oleh " + info.pimpinan : "";
    const pukul = info.waktuSelesai ? " pada pukul " + jam(info.waktuSelesai) + " " + zona(info.zonaWaktu) : "";
    return "Rapat ditutup" + oleh + pukul + ".";
  }
  function adaIsi(n) {
    n = normal(n);
    return !!(n.acara.trim() || n.pembahasan.some(topikBerisi) || n.keputusan.some((x) => x.isi.trim()));
  }

  function pembicaraBerisi(b) { return !!(b.nama.trim() || b.komentar.trim()); }
  function topikBerisi(x) { return !!(x.judul.trim() || x.isi.trim() || x.pembicara.some(pembicaraBerisi)); }
  /**
   * Pembicara menjadi butir bernomor: nama tebal, lalu komentarnya.
   * Komentar satu paragraf ditulis di bawah nama; beberapa baris menjadi rincian a, b, c.
   */
  function butirPembicara(b) {
    const k = baris(b.komentar);
    return { teks: b.nama.trim() || "Peserta rapat", tebal: true, rinci: k.length > 1 ? k : [], lanjut: k.length === 1 ? k : [] };
  }

  /** Baris isian menjadi butir: [{ teks, rinci: [teks] }]. Penomoran ketikan pengguna dibuang. */
  function butir(isi) {
    const hasil = [];
    String(isi || "").split(/\r?\n/).forEach((baris) => {
      const t = baris.trim();
      if (!t) return;
      const rinci = /^([-•*]|[a-z][.)])\s+/i.exec(t);
      if (rinci && hasil.length) { hasil[hasil.length - 1].rinci.push(t.slice(rinci[0].length).trim()); return; }
      hasil.push({ teks: t.replace(/^(\d+[.)]|[-•*])\s+/, ""), rinci: [], lanjut: [] });
    });
    return hasil;
  }
  function baris(isi) {
    return String(isi || "").split(/\r?\n/).map((t) => t.trim().replace(/^(\d+[.)]|[-•*])\s+/, "")).filter(Boolean);
  }
  function huruf(i) { return String.fromCharCode(65 + (i % 26)); }

  /** Data yang dicetak, disusun sekali untuk Word dan PDF. */
  function susun(m) {
    const info0 = { pimpinan: m.pimpinan, waktuMulai: m.waktuMulai, waktuSelesai: m.waktuSelesai, zonaWaktu: m.zonaWaktu };
    const n = selaraskan(m.notulen || baru(info0), info0);
    const topik = n.pembahasan.filter(topikBerisi).map((x, i) => ({
      huruf: huruf(i), judul: x.judul.trim() || "Pembahasan",
      butir: x.pembicara.filter(pembicaraBerisi).map(butirPembicara).concat(butir(x.isi))
    }));
    const keputusan = n.keputusan.filter((x) => x.isi.trim()).map((x) => ({
      isi: x.isi.trim(), pic: x.pic.trim() || "-", target: x.target ? tanggalPanjang(x.target) : "-"
    }));
    const info = { pimpinan: m.pimpinan, waktuMulai: m.waktuMulai, waktuSelesai: m.waktuSelesai, zonaWaktu: m.zonaWaktu };
    return {
      identitas: [
        ["HARI/TANGGAL", hariTanggal(m.tanggal)],
        ["TEMPAT", tempatNotulen(m)],
        ["WAKTU", waktuNotulen(m)],
        ["AGENDA", String(m.agenda || "").trim() || (m.judul || "-")],
        ["PIMPINAN RAPAT", m.pimpinan || "-"],
        ["NOTULIS", m.notulis || "-"],
        ["PESERTA RAPAT", TEKS_PESERTA]
      ],
      pembukaan: n.pembukaan.trim() || kalimatPembuka(info),
      acara: baris(n.acara),
      topik: topik,
      keputusan: keputusan,
      penutup: n.penutup.trim() || kalimatPenutup(info),
      tempatTanggal: "MAKASSAR, " + (tanggalAngka(m.tanggal) || "..../..../........"),
      pimpinan: m.pimpinan || "", notulis: m.notulis || ""
    };
  }

  /* =================== Isian (editor) =================== */

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /**
   * Pasang isian notulen ke dalam elemen wadah.
   * opsi.ubah(n) dipanggil setiap kali isian berubah; opsi.saranPIC() memberi daftar nama untuk kolom PIC.
   */
  function pasangEditor(wadah, opsi) {
    opsi = opsi || {};
    let n = kosong();
    const idDaftar = "ntPic" + Math.random().toString(36).slice(2, 8);

    function gambar() {
      const pic = (opsi.saranPIC ? opsi.saranPIC() : []).slice(0, 300);
      wadah.innerHTML =
        '<div class="nt-blok"><label class="nt-label">1. Pembukaan</label>' +
        '<textarea data-f="pembukaan" rows="2" placeholder="mis. Rapat dibuka oleh pimpinan rapat pada pukul 09.00 WITA, dilanjutkan doa.">' + esc(n.pembukaan) + "</textarea></div>" +
        '<div class="nt-blok"><label class="nt-label">2. Sambutan dan Rangkaian Acara</label>' +
        '<small class="nt-hint">Satu baris satu acara, mis. "Sambutan Direktur" atau "Paparan Kepala Pusat Pengembangan Pendidikan".</small>' +
        '<textarea data-f="acara" rows="3">' + esc(n.acara) + "</textarea></div>" +
        '<div class="nt-blok"><label class="nt-label">3. Pembahasan dan Hasil Rapat</label>' +
        '<small class="nt-hint">Satu topik satu kotak. Di bawah topik, isi nama pembicara dan komentar atau masukannya; tambah pembicara sebanyak yang perlu.</small>' +
        '<div class="nt-topik-daftar">' + n.pembahasan.map((t, i) =>
          '<div class="nt-topik" data-i="' + i + '"><div class="nt-topik-head"><span class="nt-huruf">' + huruf(i) + '.</span>' +
          '<input type="text" data-t="judul" placeholder="Judul topik, mis. Persiapan Monev Pembelajaran" value="' + esc(t.judul) + '">' +
          '<button type="button" class="btn btn-ghost btn-sm nt-hapus" data-hapus-topik="' + i + '" title="Hapus topik">🗑</button></div>' +
          '<div class="nt-pbc-daftar">' + t.pembicara.map((b, j) =>
            '<div class="nt-pbc" data-j="' + j + '">' +
            '<div class="nt-pbc-head"><label class="nt-pbc-label">Pembicara ' + (j + 1) + '</label>' +
            '<button type="button" class="btn btn-ghost btn-sm nt-hapus" data-hapus-pbc="' + i + ':' + j + '" title="Hapus pembicara">🗑</button></div>' +
            '<input type="text" data-b="nama" list="' + idDaftar + '" placeholder="Nama pembicara" value="' + esc(b.nama) + '">' +
            '<label class="nt-pbc-label">Komentar/Masukan</label>' +
            '<textarea data-b="komentar" rows="3" placeholder="Komentar atau masukan yang disampaikan; satu baris satu poin">' + esc(b.komentar) + "</textarea></div>").join("") +
          '</div><button type="button" class="btn btn-ghost btn-sm nt-tambah-pbc" data-tambah-pbc="' + i + '">+ Tambah Pembicara</button>' +
          '<label class="nt-pbc-label">Hasil pembahasan lain (bila ada)</label>' +
          '<textarea data-t="isi" rows="2" placeholder="Kesimpulan atau butir lain, satu baris satu butir">' + esc(t.isi) + "</textarea></div>").join("") +
        '</div><button type="button" class="btn btn-ghost btn-sm" data-tambah="topik">+ Tambah Topik</button></div>' +
        '<div class="nt-blok"><label class="nt-label">4. Keputusan Rapat</label>' +
        '<small class="nt-hint">Satu baris satu keputusan, dengan penanggung jawab (PIC) dan tanggal target selesai.</small>' +
        '<div class="nt-kep-daftar">' + n.keputusan.map((k, i) =>
          '<div class="nt-kep" data-i="' + i + '"><span class="nt-no">' + (i + 1) + '.</span>' +
          '<textarea data-k="isi" rows="2" placeholder="Isi keputusan">' + esc(k.isi) + "</textarea>" +
          '<div class="nt-kep-meta"><label>PIC<input type="text" data-k="pic" list="' + idDaftar + '" placeholder="Penanggung jawab" value="' + esc(k.pic) + '"></label>' +
          '<label>Target selesai<input type="date" data-k="target" value="' + esc(k.target) + '"></label>' +
          '<button type="button" class="btn btn-ghost btn-sm nt-hapus" data-hapus-kep="' + i + '" title="Hapus keputusan">🗑</button></div></div>').join("") +
        '</div><button type="button" class="btn btn-ghost btn-sm" data-tambah="keputusan">+ Tambah Keputusan</button>' +
        '<datalist id="' + idDaftar + '">' + pic.map((x) => '<option value="' + esc(x) + '"></option>').join("") + "</datalist></div>" +
        '<div class="nt-blok"><label class="nt-label">5. Penutup</label>' +
        '<textarea data-f="penutup" rows="2" placeholder="mis. Rapat ditutup oleh pimpinan rapat pada pukul 12.00 WITA.">' + esc(n.penutup) + "</textarea></div>";
    }
    function baca() {
      wadah.querySelectorAll("[data-f]").forEach((el) => { n[el.dataset.f] = el.value; });
      wadah.querySelectorAll(".nt-topik").forEach((el) => {
        const t = n.pembahasan[Number(el.dataset.i)];
        if (!t) return;
        t.judul = el.querySelector('[data-t="judul"]').value;
        t.isi = el.querySelector('[data-t="isi"]').value;
        el.querySelectorAll(".nt-pbc").forEach((pe) => {
          const b = t.pembicara[Number(pe.dataset.j)];
          if (!b) return;
          b.nama = pe.querySelector('[data-b="nama"]').value;
          b.komentar = pe.querySelector('[data-b="komentar"]').value;
        });
      });
      wadah.querySelectorAll(".nt-kep").forEach((el) => {
        const k = n.keputusan[Number(el.dataset.i)];
        if (!k) return;
        k.isi = el.querySelector('[data-k="isi"]').value;
        k.pic = el.querySelector('[data-k="pic"]').value;
        k.target = el.querySelector('[data-k="target"]').value;
      });
    }
    const kabari = () => { if (opsi.ubah) opsi.ubah(normal(n)); };
    wadah.addEventListener("input", (ev) => {
      const f = ev.target && ev.target.dataset ? ev.target.dataset.f : "";
      if (f === "pembukaan") n.pembukaanAuto = false;
      if (f === "penutup") n.penutupAuto = false;
      baca(); kabari();
    });
    wadah.addEventListener("click", (ev) => {
      const b = ev.target.closest("button");
      if (!b || !wadah.contains(b)) return;
      baca();
      let fokus = null;
      if (b.dataset.tambah === "topik") n.pembahasan.push(topikKosong());
      else if (b.dataset.tambahPbc != null) {
        const i = Number(b.dataset.tambahPbc);
        n.pembahasan[i].pembicara.push({ nama: "", komentar: "" });
        fokus = () => { const d = wadah.querySelectorAll('.nt-topik[data-i="' + i + '"] .nt-pbc'); return d.length ? d[d.length - 1].querySelector("input") : null; };
      } else if (b.dataset.hapusPbc != null) {
        const [i, j] = b.dataset.hapusPbc.split(":").map(Number);
        const t = n.pembahasan[i], pb = t.pembicara[j];
        if (pembicaraBerisi(pb) && !window.confirm("Hapus pembicara ini?")) return;
        t.pembicara.splice(j, 1);
        if (!t.pembicara.length) t.pembicara.push({ nama: "", komentar: "" });
      }
      else if (b.dataset.tambah === "keputusan") n.keputusan.push({ isi: "", pic: "", target: "" });
      else if (b.dataset.hapusTopik != null) {
        const t = n.pembahasan[Number(b.dataset.hapusTopik)];
        if (topikBerisi(t) && !window.confirm("Hapus topik ini?")) return;
        n.pembahasan.splice(Number(b.dataset.hapusTopik), 1);
      } else if (b.dataset.hapusKep != null) {
        const k = n.keputusan[Number(b.dataset.hapusKep)];
        if (k.isi.trim() && !window.confirm("Hapus keputusan ini?")) return;
        n.keputusan.splice(Number(b.dataset.hapusKep), 1);
      } else return;
      gambar();
      kabari();
      const el = fokus ? fokus() : b.dataset.tambah === "topik" ? wadah.querySelector(".nt-topik:last-child input")
        : b.dataset.tambah === "keputusan" ? wadah.querySelector(".nt-kep:last-child textarea") : null;
      if (el) el.focus();
    });
    return {
      setIsi(isi) {
        n = normal(isi || kosong());
        if (!n.pembahasan.length) n.pembahasan.push(topikKosong());
        n.pembahasan.forEach((t) => { if (!t.pembicara.length) t.pembicara.push({ nama: "", komentar: "" }); });
        if (!n.keputusan.length) n.keputusan.push({ isi: "", pic: "", target: "" });
        gambar();
      },
      isi() { baca(); return normal(n); },
      sedangDiketik() { return wadah.contains(document.activeElement); }
    };
  }

  /* =================== Cetak Word =================== */

  function bytes(dataUrl) {
    const bin = atob(String(dataUrl).split(",")[1] || "");
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }
  /** Ukuran gambar (piksel Word) yang muat di kotak lebar x tinggi mm. */
  function muat(size, maksW, maksH) {
    const s = size || { w: 600, h: 250 };
    let w = maksW, h = maksW * s.h / s.w;
    if (h > maksH) { h = maksH; w = maksH * s.w / s.h; }
    const px = (v) => Math.round(v / 25.4 * 96);
    return { width: px(w), height: px(h) };
  }

  /**
   * Dokumen Word notulen. assets.kop: gambar kop (data URL); ttd: { pimpinan: {data,size}, notulis: {data,size} }.
   */
  function buatWord(D, m, assets, ttd) {
    const s = susun(m);
    ttd = ttd || {};
    const FONT = "Arial", UK = 24; // 12 pt (pilihan Pak Askar, 20 Des 2026)
    const BARIS = { line: 300, lineRule: D.LineRuleType ? D.LineRuleType.AUTO : "auto" }; // sekitar 1,25
    const LEBAR = 8765;
    const r = (t, o) => new D.TextRun(Object.assign({ text: String(t == null ? "" : t), font: FONT, size: UK }, o || {}));
    const tab = () => new D.TextRun({ text: "\t", font: FONT, size: UK });
    const p = (anak, o) => new D.Paragraph(Object.assign({
      children: Array.isArray(anak) ? anak : [anak],
      spacing: Object.assign({ before: 0, after: 0 }, BARIS)
    }, o || {}));
    const rata = D.AlignmentType.JUSTIFIED;
    const gantung = (kiri, gant, anak, o) => p(anak, Object.assign({
      indent: { left: kiri, hanging: gant }, tabStops: [{ type: D.TabStopType.LEFT, position: kiri }], alignment: rata
    }, o || {}));
    const tanpa = { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" };
    const tanpaGaris = { top: tanpa, bottom: tanpa, left: tanpa, right: tanpa, insideHorizontal: tanpa, insideVertical: tanpa };
    const garis = { style: D.BorderStyle.SINGLE, size: 4, color: "000000" };
    const isi = [];

    // ---- Judul ----
    isi.push(p(r("NOTULEN RAPAT DINAS", { bold: true }), { alignment: D.AlignmentType.CENTER }));
    isi.push(p(r("POLTEKKES KEMENKES MAKASSAR", { bold: true }), { alignment: D.AlignmentType.CENTER, spacing: Object.assign({ before: 0, after: 240 }, BARIS) }));

    // ---- Identitas ----
    const kol = [2268, 284, LEBAR - 2268 - 284];
    const selId = (anak, i) => new D.TableCell({ width: { size: kol[i], type: D.WidthType.DXA }, borders: tanpaGaris,
      margins: { top: 0, bottom: 20, left: 0, right: 60 }, children: anak });
    const isiSel = (v) => String(v).split(/\r?\n/).map((b) => p(r(b), { alignment: rata }));
    const barisId = s.identitas.map(([k, v]) => new D.TableRow({ children: [selId([p(r(k, { bold: true }))], 0), selId([p(r(":"))], 1), selId(isiSel(v), 2)] }));
    isi.push(new D.Table({ width: { size: LEBAR, type: D.WidthType.DXA }, columnWidths: kol, layout: D.TableLayoutType.FIXED, borders: tanpaGaris, rows: barisId }));

    // ---- Ringkasan ----
    isi.push(p(r("RINGKASAN HASIL RAPAT :", { bold: true, underline: {} }), { spacing: Object.assign({ before: 240, after: 120 }, BARIS), keepNext: true }));
    const judul = (no, t, o) => gantung(567, 567, [r(no + ".", { bold: true }), tab(), r(t, { bold: true })],
      Object.assign({ keepNext: true, keepLines: true, spacing: Object.assign({ before: 120, after: 0 }, BARIS) }, o || {}));
    const paragraf = (t, o) => p(r(t), Object.assign({ indent: { left: 567 }, alignment: rata }, o || {}));

    isi.push(judul("1", "PEMBUKAAN"));
    s.pembukaan.split(/\r?\n/).filter((x) => x.trim()).forEach((t) => isi.push(paragraf(t.trim())));

    isi.push(judul("2", "SAMBUTAN-SAMBUTAN"));
    if (s.acara.length) s.acara.forEach((t) => isi.push(gantung(867, 300, [r("•"), tab(), r(t)], { indent: { left: 867, hanging: 300 } })));
    else isi.push(paragraf("-"));

    isi.push(judul("3", "MASUKAN/PEMBAHASAN/DISKUSI"));
    if (!s.topik.length) isi.push(paragraf("-"));
    s.topik.forEach((t) => {
      isi.push(p([r(t.huruf + ".", { bold: true }), tab(), r(t.judul, { bold: true })], {
        indent: { left: 907, hanging: 340 }, tabStops: [{ type: D.TabStopType.LEFT, position: 907 }],
        keepNext: true, keepLines: true, alignment: rata, spacing: Object.assign({ before: 60, after: 0 }, BARIS)
      }));
      t.butir.forEach((b, i) => {
        const ikut = b.lanjut.length || b.rinci.length ? { keepNext: true } : {};
        isi.push(gantung(1247, 340, [r((i + 1) + ".", b.tebal ? { bold: true } : {}), tab(), r(b.teks, b.tebal ? { bold: true } : {})], ikut));
        b.lanjut.forEach((x) => isi.push(p(r(x), { indent: { left: 1247 }, alignment: rata })));
        b.rinci.forEach((x, j) => isi.push(gantung(1587, 340, [r(String.fromCharCode(97 + (j % 26)) + "."), tab(), r(x)])));
      });
    });

    isi.push(judul("4", "KEPUTUSAN RAPAT", { spacing: Object.assign({ before: 120, after: 80 }, BARIS) }));
    const kolK = [600, 4065, 1950, 2150]; // kolom target cukup untuk "24 Desember 2026" dalam Arial 12
    const selK = (anak, i, o) => new D.TableCell(Object.assign({
      width: { size: kolK[i], type: D.WidthType.DXA }, verticalAlign: D.VerticalAlign.CENTER,
      margins: { top: 50, bottom: 50, left: 90, right: 90 },
      borders: { top: garis, bottom: garis, left: garis, right: garis }, children: anak
    }, o || {}));
    const tengah = (t, o) => p(r(t, o), { alignment: D.AlignmentType.CENTER });
    const kepala = new D.TableRow({ tableHeader: true, cantSplit: true, children: ["No.", "Keputusan", "Penanggung Jawab*)", "Target Selesai*)"].map((h, i) =>
      selK([tengah(h, { bold: true })], i, { shading: { fill: "D9EFEF", type: D.ShadingType.CLEAR, color: "auto" } })) });
    const daftarK = s.keputusan.length ? s.keputusan : [{ isi: "-", pic: "-", target: "-" }];
    const barisK = daftarK.map((k, i) => new D.TableRow({ cantSplit: true, children: [
      selK([tengah(String(i + 1) + ".")], 0),
      selK(k.isi.split(/\r?\n/).map((b) => p(r(b))), 1),
      selK([tengah(k.pic)], 2),
      selK([tengah(k.target)], 3)
    ] }));
    isi.push(new D.Table({ width: { size: LEBAR, type: D.WidthType.DXA }, columnWidths: kolK, layout: D.TableLayoutType.FIXED, rows: [kepala].concat(barisK) }));
    isi.push(p(r("*) diisi bila perlu", { size: 20, italics: true }), { spacing: { before: 40, after: 0 } }));

    // ---- Penutup + pengesahan, ditahan satu halaman ----
    isi.push(judul("5", "PENUTUP"));
    s.penutup.split(/\r?\n/).filter((x) => x.trim()).forEach((t) => isi.push(paragraf(t.trim(), { keepNext: true, keepLines: true })));
    isi.push(p(r(""), { keepNext: true, spacing: Object.assign({ before: 0, after: 120 }, BARIS) }));
    const blokTtd = (atas, peran, nama) => {
      const anak = atas.map((t) => p(r(t, { bold: true }), { keepNext: true, keepLines: true }));
      if (ttd[peran] && ttd[peran].data) {
        anak.push(p(new D.ImageRun({ type: ttd[peran].type || "png", data: bytes(ttd[peran].data), transformation: muat(ttd[peran].size, 45, 20) }),
          { keepNext: true, spacing: { before: 60, after: 60 } }));
      } else {
        for (let i = 0; i < 4; i++) anak.push(p(r(""), { keepNext: true }));
      }
      anak.push(p(r(nama || "(..................................)", { bold: true, underline: nama ? {} : undefined })));
      return new D.TableCell({ width: { size: LEBAR / 2, type: D.WidthType.DXA }, borders: tanpaGaris, children: anak });
    };
    isi.push(new D.Table({ width: { size: LEBAR, type: D.WidthType.DXA }, columnWidths: [LEBAR / 2, LEBAR / 2], layout: D.TableLayoutType.FIXED, borders: tanpaGaris,
      rows: [new D.TableRow({ cantSplit: true, children: [
        blokTtd(["DISETUJUI OLEH,", "PIMPINAN RAPAT,"], "pimpinan", s.pimpinan),
        blokTtd([s.tempatTanggal, "NOTULIS,"], "notulis", s.notulis)
      ] })] }));

    // ---- Kop di halaman pertama, nomor halaman di semua halaman ----
    const kepalaPertama = assets && assets.kop
      ? new D.Header({ children: [p(new D.ImageRun({ type: "png", data: bytes(assets.kop), transformation: { width: Math.round(6.2 * 96), height: Math.round(6.2 * 96 * (assets.kopH || 389) / (assets.kopW || 1654)) } }), { alignment: D.AlignmentType.CENTER })] })
      : new D.Header({ children: [p(r(""))] });
    const kaki = () => new D.Footer({ children: [p([new D.TextRun({ children: [D.PageNumber.CURRENT], font: FONT, size: 20 })], { alignment: D.AlignmentType.CENTER })] });
    return new D.Document({
      creator: "Daftar Hadir Kegiatan",
      title: "Notulen " + (m.judul || "Rapat"),
      styles: { default: { document: { run: { font: FONT, size: UK } } } },
      sections: [{
        properties: {
          titlePage: true,
          page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1701, right: 1440, header: 454, footer: 454 } }
        },
        headers: { first: kepalaPertama, default: new D.Header({ children: [p(r(""))] }) },
        footers: { first: kaki(), default: kaki() },
        children: isi
      }]
    });
  }

  /* =================== Cetak PDF =================== */

  function buatPDF(jsPDF, m, assets, ttd) {
    const s = susun(m);
    ttd = ttd || {};
    const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4", compress: true });
    // huruf setara Arial (DH Sans, turunan Liberation Sans) bila tersedia; cadangan helvetica
    let HURUF = "helvetica";
    if (assets && assets.fontRegular && assets.fontBold) {
      doc.addFileToVFS("DHSans-Regular.ttf", assets.fontRegular);
      doc.addFont("DHSans-Regular.ttf", "DHSans", "normal");
      doc.addFileToVFS("DHSans-Bold.ttf", assets.fontBold);
      doc.addFont("DHSans-Bold.ttf", "DHSans", "bold");
      HURUF = "DHSans";
    }
    const PW = 210, PH = 297, KIRI = 30, KANAN = 210 - 25.4, ATAS = 20, BAWAH = PH - 20 - 6;
    const LB = KANAN - KIRI;
    const LH = 12 * 1.25 * 0.3528; // tinggi baris 12 pt x 1,25 dalam mm
    let y = ATAS;
    const huruf12 = (tebal) => { doc.setFont(HURUF, tebal ? "bold" : "normal"); doc.setFontSize(12); };
    const halamanBaru = () => { doc.addPage(); y = ATAS; };
    const muatkah = (h) => { if (y + h > BAWAH) halamanBaru(); };

    // kop halaman pertama
    if (assets && assets.kop) {
      const kw = 6.2 * 25.4, kh = kw * (assets.kopH || 389) / (assets.kopW || 1654);
      try { doc.addImage(assets.kop, "PNG", (KIRI + KANAN) / 2 - kw / 2, 8, kw, kh, undefined, "FAST"); } catch (e) { /* abaikan */ }
      y = 8 + kh + 4;
    }

    /** Satu baris rata kiri-kanan: sisa ruang dibagi ke spasi antarkata. */
    function barisRata(b, x, w, yy) {
      const kata = b.split(/ +/).filter(Boolean);
      if (kata.length < 2) { doc.text(b, x, yy); return; }
      const lebarKata = kata.reduce((n, k) => n + doc.getTextWidth(k), 0);
      const sela = (w - lebarKata) / (kata.length - 1);
      if (sela > doc.getTextWidth(" ") * 4) { doc.text(b, x, yy); return; } // baris terlalu renggang: biarkan rata kiri
      let xx = x;
      kata.forEach((k) => { doc.text(k, xx, yy); xx += doc.getTextWidth(k) + sela; });
    }
    /** Tulis paragraf rata kiri-kanan mulai x dengan lebar w; baris terakhir rata kiri. */
    function paragraf(teks, x, w, opsi) {
      opsi = opsi || {};
      huruf12(opsi.tebal);
      const baris = doc.splitTextToSize(String(teks), w);
      baris.forEach((b, i) => {
        muatkah(LH);
        const akhir = i === baris.length - 1;
        if (!akhir && opsi.rata !== false) barisRata(b, x, w, y + LH * 0.75);
        else doc.text(b, x, y + LH * 0.75);
        if (opsi.garisBawah) { const tw = doc.getTextWidth(b); doc.setLineWidth(0.25); doc.line(x, y + LH * 0.82, x + tw, y + LH * 0.82); }
        y += LH;
      });
    }
    /** Butir bergantung: penanda di xp, teks di xt. */
    function gantung(penanda, teks, xp, xt, opsi) {
      opsi = opsi || {};
      huruf12(opsi.tebal);
      const baris = doc.splitTextToSize(String(teks), KANAN - xt);
      muatkah(LH * Math.min(baris.length, opsi.tahan || 1));
      doc.text(penanda, xp, y + LH * 0.75);
      baris.forEach((b, i) => {
        if (i) muatkah(LH);
        if (i < baris.length - 1 && opsi.rata !== false) barisRata(b, xt, KANAN - xt, y + LH * 0.75);
        else doc.text(b, xt, y + LH * 0.75);
        y += LH;
      });
    }
    const judulBagian = (no, t) => { y += 2; muatkah(LH * 3); gantung(no + ".", t, KIRI, KIRI + 10, { tebal: true }); };

    // ---- Judul ----
    huruf12(true);
    doc.text("NOTULEN RAPAT DINAS", (KIRI + KANAN) / 2, y + LH * 0.75, { align: "center" });
    y += LH;
    doc.text("POLTEKKES KEMENKES MAKASSAR", (KIRI + KANAN) / 2, y + LH * 0.75, { align: "center" });
    y += LH + 4;

    // ---- Identitas ----
    const XL = KIRI, XC = KIRI + 40, XI = KIRI + 45, LI = KANAN - XI;
    const barisId = (label, isiBaris) => {
      huruf12(true);
      muatkah(LH);
      doc.text(label, XL, y + LH * 0.75);
      huruf12(false);
      doc.text(":", XC, y + LH * 0.75);
      isiBaris();
    };
    s.identitas.forEach(([k, v]) => barisId(k, () => {
      String(v).split(/\r?\n/).forEach((bagian) => {
        doc.splitTextToSize(bagian, LI).forEach((b) => { muatkah(LH); doc.text(b, XI, y + LH * 0.75); y += LH; });
      });
    }));

    // ---- Ringkasan ----
    y += 4;
    muatkah(LH * 4);
    paragraf("RINGKASAN HASIL RAPAT :", KIRI, LB, { tebal: true, rata: false, garisBawah: true });
    y += 1;

    judulBagian("1", "PEMBUKAAN");
    s.pembukaan.split(/\r?\n/).filter((x) => x.trim()).forEach((t) => paragraf(t.trim(), KIRI + 10, LB - 10));

    judulBagian("2", "SAMBUTAN-SAMBUTAN");
    if (s.acara.length) s.acara.forEach((t) => gantung("•", t, KIRI + 10, KIRI + 15.3));
    else paragraf("-", KIRI + 10, LB - 10);

    judulBagian("3", "MASUKAN/PEMBAHASAN/DISKUSI");
    if (!s.topik.length) paragraf("-", KIRI + 10, LB - 10);
    s.topik.forEach((t) => {
      y += 1;
      muatkah(LH * 3);
      gantung(t.huruf + ".", t.judul, KIRI + 10, KIRI + 16, { tebal: true });
      t.butir.forEach((b, i) => {
        const ikut = b.lanjut.length || b.rinci.length;
        if (ikut) muatkah(LH * 2);
        gantung((i + 1) + ".", b.teks, KIRI + 16, KIRI + 22, { tebal: b.tebal });
        b.lanjut.forEach((x) => paragraf(x, KIRI + 22, KANAN - KIRI - 22));
        b.rinci.forEach((x, j) => gantung(String.fromCharCode(97 + (j % 26)) + ".", x, KIRI + 22, KIRI + 28));
      });
    });

    judulBagian("4", "KEPUTUSAN RAPAT");
    y += 1;
    const daftarK = s.keputusan.length ? s.keputusan : [{ isi: "-", pic: "-", target: "-" }];
    muatkah(LH * 4);
    doc.autoTable({
      startY: y,
      margin: { left: KIRI, right: PW - KANAN, top: ATAS, bottom: PH - BAWAH },
      head: [["No.", "Keputusan", "Penanggung Jawab*)", "Target Selesai*)"]],
      body: daftarK.map((k, i) => [String(i + 1) + ".", k.isi, k.pic, k.target]),
      theme: "grid", rowPageBreak: "avoid", showHead: "everyPage",
      styles: { font: HURUF, fontSize: 12, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.2, cellPadding: { top: 0.9, bottom: 0.9, left: 1.6, right: 1.6 }, valign: "middle", overflow: "linebreak" },
      headStyles: { fontStyle: "bold", fillColor: [217, 239, 239], halign: "center" },
      columnStyles: { 0: { cellWidth: 10.58, halign: "center" }, 1: { cellWidth: 71.71, halign: "left" }, 2: { cellWidth: 34.4, halign: "center" }, 3: { cellWidth: 37.93, halign: "center" } }
    });
    y = doc.lastAutoTable.finalY + 1;
    doc.setFont(HURUF, "normal"); doc.setFontSize(10);
    doc.text("*) diisi bila perlu", KIRI, y + 3.5);
    y += 6;

    // ---- Penutup + pengesahan satu halaman ----
    huruf12(false);
    const barisPenutup = s.penutup.split(/\r?\n/).filter((x) => x.trim())
      .reduce((n, t) => n + doc.splitTextToSize(t.trim(), LB - 10).length, 0);
    // kolom tanda tangan berlebar tetap: nama bergelar panjang turun baris di kolomnya sendiri
    const LK = LB / 2 - 6;
    huruf12(true);
    const barisNama = (nama) => doc.splitTextToSize(nama || "(..................................)", LK);
    const nBaris = Math.max(barisNama(s.pimpinan).length, barisNama(s.notulis).length);
    huruf12(false);
    const tinggiTtd = LH * 2 + 26 + LH * nBaris + 6;
    if (y + 2 + LH * (1 + barisPenutup) + tinggiTtd > BAWAH) halamanBaru();
    judulBagian("5", "PENUTUP");
    s.penutup.split(/\r?\n/).filter((x) => x.trim()).forEach((t) => paragraf(t.trim(), KIRI + 10, LB - 10));
    y += 6;
    const kolom = (x, atas, peran, nama) => {
      let yy = y;
      huruf12(true);
      atas.forEach((t) => { doc.splitTextToSize(t, LK).forEach((b) => { doc.text(b, x, yy + LH * 0.75); yy += LH; }); });
      const g = ttd[peran];
      if (g && g.data) {
        const sz = g.size || { w: 600, h: 250 };
        let w = 45, h = 45 * sz.h / sz.w;
        if (h > 20) { h = 20; w = 20 * sz.w / sz.h; }
        try { doc.addImage(g.data, g.type === "jpg" ? "JPEG" : "PNG", x, yy + 2 + (20 - h) / 2, w, h, undefined, "FAST"); } catch (e) { /* abaikan */ }
      }
      yy += 26;
      huruf12(true);
      barisNama(nama).forEach((b) => {
        doc.text(b, x, yy + LH * 0.75);
        if (nama) { doc.setLineWidth(0.25); doc.line(x, yy + LH * 0.82, x + doc.getTextWidth(b), yy + LH * 0.82); }
        yy += LH;
      });
      return yy;
    };
    const y1 = kolom(KIRI, ["DISETUJUI OLEH,", "PIMPINAN RAPAT,"], "pimpinan", s.pimpinan);
    const y2 = kolom(KIRI + LB / 2, [s.tempatTanggal, "NOTULIS,"], "notulis", s.notulis);
    y = Math.max(y1, y2);

    // nomor halaman
    const jumlah = doc.getNumberOfPages();
    for (let i = 1; i <= jumlah; i++) {
      doc.setPage(i);
      doc.setFont(HURUF, "normal"); doc.setFontSize(10);
      doc.text(String(i), (KIRI + KANAN) / 2, PH - 10, { align: "center" });
    }
    return doc;
  }

  window.Notulen = {
    kosong, normal, baru, selaraskan, adaIsi, kalimatPembuka, kalimatPenutup, butir, susun, pasangEditor, buatWord, buatPDF,
    TEKS_PESERTA
  };
})();

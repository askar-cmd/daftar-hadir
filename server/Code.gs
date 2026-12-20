/**
 * Server Daftar Hadir Kegiatan (Google Apps Script)
 * ------------------------------------------------------------
 * Menyimpan data kegiatan dan daftar hadir peserta ke Google Sheet,
 * dan gambar tanda tangan (PNG) ke folder Google Drive pemilik skrip.
 *
 * Cara pasang singkat (panduan lengkap: server/PANDUAN-PASANG.md):
 *   1. Tempel seluruh isi berkas ini di script.google.com (proyek baru).
 *   2. Jalankan fungsi "setup" sekali, izinkan akses, salin Kunci Admin dari log.
 *   3. Terapkan sebagai Aplikasi Web: Jalankan sebagai "Saya",
 *      Yang memiliki akses "Siapa saja". Salin URL aplikasi web.
 */

var NAMA_SPREADSHEET = 'Daftar Hadir Kegiatan (Data Aplikasi)';
var NAMA_FOLDER = 'Daftar Hadir Kegiatan - Tanda Tangan';
var ZONA_WAKTU = 'Asia/Makassar';

var SHEET_KEGIATAN = 'Kegiatan';
var SHEET_PESERTA = 'Peserta';
var SHEET_PEJABAT = 'Penandatangan';
var SHEET_BASIS = 'Basis Peserta';
var SHEET_REFERENSI = 'Instansi dan Bagian';
var SHEET_NOTULEN = 'Notulen';

var KOLOM_KEGIATAN = ['id', 'judul', 'tanggal', 'waktuMulai', 'waktuSelesai', 'mode', 'tempat',
  'pimpinan', 'notulis', 'agenda', 'linkZoom', 'idRapat', 'passcode', 'status', 'dibuat', 'diubah', 'zonaWaktu',
  'pimpinanNip', 'notulisNip', 'tokenPimpinan', 'tokenNotulis',
  'ttdPimpinanFile', 'ttdPimpinanTs', 'ttdNotulisFile', 'ttdNotulisTs'];
var KOLOM_PESERTA = ['id', 'idKegiatan', 'waktuKirim', 'ts', 'nama', 'nip', 'jabatan', 'instansi',
  'sumber', 'status', 'idFileTTD', 'linkTTD', 'bagian', 'jenisNomor', 'kunciNomor'];

var JUDUL_KOLOM_KEGIATAN = ['ID Kegiatan', 'Nama Kegiatan', 'Tanggal', 'Waktu Mulai', 'Waktu Selesai',
  'Mode', 'Tempat', 'Pimpinan Rapat', 'Notulis', 'Agenda', 'Link Zoom', 'ID Rapat', 'Passcode',
  'Status Pengisian', 'Dibuat', 'Diubah', 'Zona Waktu',
  'NIP Pimpinan Rapat', 'NIP Notulis', 'Token Link Pimpinan', 'Token Link Notulis',
  'ID Berkas TTD Pimpinan', 'Waktu TTD Pimpinan (ms)', 'ID Berkas TTD Notulis', 'Waktu TTD Notulis (ms)'];
var JUDUL_KOLOM_PESERTA = ['ID Peserta', 'ID Kegiatan', 'Waktu Kirim', 'Cap Waktu (ms)', 'Nama',
  'NIP / NIM', 'Jabatan', 'Instansi', 'Sumber', 'Status', 'ID Berkas TTD', 'Link Tanda Tangan', 'Bagian',
  'Jenis Nomor Induk', 'Kunci Nomor (NIK tersandi)'];

var KOLOM_PEJABAT = ['id', 'peran', 'nama', 'nip', 'status', 'diubah'];
var JUDUL_KOLOM_PEJABAT = ['ID', 'Peran', 'Nama', 'NIP', 'Status', 'Diubah'];
var PERAN = { pimpinan: 'Pimpinan', notulis: 'Notulis' };

/** Basis data peserta: satu baris per NIP/NIDN/NIM, diperbarui setiap kali peserta mengisi daftar hadir. */
var KOLOM_BASIS = ['kunci', 'nip', 'nama', 'jabatan', 'instansi', 'bagian', 'diubah', 'jumlahHadir', 'jenisNomor'];
var JUDUL_KOLOM_BASIS = ['Kunci (nomor tanpa spasi; NIK tersandi)', 'NIP / NIDN / NIM', 'Nama', 'Jabatan', 'Instansi', 'Bagian',
  'Terakhir Diperbarui', 'Jumlah Kehadiran', 'Jenis Nomor Induk'];
/** Jenis nomor induk. NIK (tamu) tidak pernah disimpan apa adanya, hanya sandinya. */
var JENIS_NOMOR = ['NIP', 'NIDN', 'NIM', 'NIK'];

/** Daftar pilihan Instansi dan Bagian. */
var KOLOM_REFERENSI = ['id', 'jenis', 'nama', 'status', 'sumber', 'diubah'];
var JUDUL_KOLOM_REFERENSI = ['ID', 'Jenis', 'Nama', 'Status', 'Ditambahkan Oleh', 'Diubah'];
var JENIS_REFERENSI = { instansi: 'Instansi', bagian: 'Bagian' };

/** Notulen rapat: satu baris per kegiatan; isinya JSON yang dipecah ke beberapa kolom (batas sel 50.000 karakter). */
var POTONGAN_NOTULEN = 6;
var PANJANG_POTONGAN = 45000;
var KOLOM_NOTULEN = ['idKegiatan', 'ts', 'diubah', 'oleh', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'];
var JUDUL_KOLOM_NOTULEN = ['ID Kegiatan', 'Versi (ms)', 'Diubah', 'Diubah Oleh',
  'Isi Notulen (JSON) 1', 'Isi 2', 'Isi 3', 'Isi 4', 'Isi 5', 'Isi 6'];

/** Peserta boleh menambah nama Instansi/Bagian baru (keputusan Pak Askar, 20 Des 2026). */
var PESERTA_BOLEH_TAMBAH_REFERENSI = true;

/** Batas pencarian data peserta lewat link kegiatan (mencegah penebakan NIP). */
var BATAS_CARI = 3000;         // pencarian per kegiatan (cukup untuk 2.000 peserta)
var JENDELA_CARI_DETIK = 900;  // dalam 15 menit

var POLA_ID = /^[A-Za-z0-9_-]{4,64}$/;
var BATAS_TTD = 450000; // panjang maksimum data URL tanda tangan (karakter)
var GAMBAR_PER_HALAMAN = 150; // gambar tanda tangan per permintaan daftar peserta
var BATAS_WAKTU_GAMBAR = 20000; // ms; sisanya diambil pada permintaan berikutnya

/* =================== Fungsi yang dijalankan manual =================== */

/** Jalankan SEKALI setelah menempel skrip. Membuat Sheet, folder, dan Kunci Admin. */
function setup() {
  var props = PropertiesService.getScriptProperties();
  var ss = ambilSpreadsheet_(true);
  var folder = ambilFolderInduk_(true);
  var kunci = props.getProperty('ADMIN_KEY');
  if (!kunci) {
    kunci = buatKunci_();
    props.setProperty('ADMIN_KEY', kunci);
  }
  Logger.log('================ PENGATURAN SELESAI ================');
  Logger.log('Spreadsheet data : ' + ss.getUrl());
  Logger.log('Folder tanda tangan : ' + folder.getUrl());
  Logger.log('KUNCI ADMIN (salin dan simpan, jangan dibagikan): ' + kunci);
  Logger.log('Langkah berikutnya: Terapkan > Deployment baru > Aplikasi web.');
}

/** Menampilkan Kunci Admin yang sedang berlaku. */
function tampilkanKunciAdmin() {
  Logger.log('KUNCI ADMIN: ' + PropertiesService.getScriptProperties().getProperty('ADMIN_KEY'));
}

/** Membuat Kunci Admin baru (kunci lama tidak berlaku lagi). */
function gantiKunciAdmin() {
  var kunci = buatKunci_();
  PropertiesService.getScriptProperties().setProperty('ADMIN_KEY', kunci);
  Logger.log('KUNCI ADMIN BARU: ' + kunci);
}

/* =================== Pintu masuk aplikasi web =================== */

function doGet() {
  return balas_({ ok: true, app: 'daftar-hadir', versi: 7 });
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return balas_({ ok: false, error: 'Permintaan tidak dapat dibaca.' });
  }
  // Kirim daftar hadir: gambar tanda tangan disimpan ke Drive SEBELUM antre kunci,
  // supaya waktu antre per peserta singkat saat banyak orang mengirim bersamaan.
  var siap = null;
  if (req.action === 'submit') {
    try { siap = siapkanKirim_(req); } catch (err) {
      return balas_({ ok: false, error: String((err && err.message) || err), code: err && err.code });
    }
  }
  // Permintaan yang hanya membaca tidak perlu antre kunci, supaya peserta yang membuka
  // link dan pemantauan daftar hadir tidak menghambat peserta yang sedang mengirim.
  if (bacaSaja_(req)) {
    try { return balas_(proses_(req)); } catch (err) {
      return balas_({ ok: false, error: String((err && err.message) || err), code: err && err.code });
    }
  }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(28000);
  } catch (err) {
    if (siap && siap.berkas) buangBerkas_(siap.berkas.getId());
    return balas_({ ok: false, error: 'Server sedang ramai, silakan coba lagi.', code: 'SIBUK' });
  }
  try {
    if (siap) req._siap = siap;
    var hasil = proses_(req);
    pastikanLembarTambahan_();
    return balas_(hasil);
  } catch (err) {
    return balas_({ ok: false, error: String((err && err.message) || err), code: err && err.code });
  } finally {
    lock.releaseLock();
  }
}

var AKSI_BACA = ['ping', 'info', 'cari', 'listPeserta', 'listMeetings', 'listPejabat', 'listReferensi', 'getNotulen'];

/**
 * True bila aksi ini aman dijalankan tanpa kunci (hanya membaca).
 * Beberapa aksi baca membuat lembar tambahan bila belum ada; selama lembar itu
 * belum lengkap, aksi tetap dijalankan di dalam kunci.
 */
function bacaSaja_(req) {
  if (AKSI_BACA.indexOf(req.action) < 0) return false;
  if (req.action === 'ping' || req.action === 'listMeetings' || req.action === 'listPeserta') return true;
  try {
    var ss = ambilSpreadsheet_(false);
    return !!(ss.getSheetByName(SHEET_BASIS) && ss.getSheetByName(SHEET_REFERENSI) &&
      ss.getSheetByName(SHEET_PEJABAT) && ss.getSheetByName(SHEET_NOTULEN));
  } catch (e) { return false; }
}

/** Buat lembar tambahan yang belum ada (dijalankan di dalam kunci). */
function pastikanLembarTambahan_() {
  try { sheetBasis_(); sheetReferensi_(); sheetPejabat_(); sheetNotulen_(); } catch (e) { /* belum diatur */ }
}

function proses_(req) {
  switch (req.action) {
    case 'ping': return { ok: true, admin: isAdmin_(req) };
    case 'info': return aksiInfo_(req);
    case 'submit': return aksiKirim_(req);
    case 'saveMeeting': wajibAdmin_(req); return aksiSimpanKegiatan_(req);
    case 'listMeetings': wajibAdmin_(req); return aksiDaftarKegiatan_();
    case 'deleteMeeting': wajibAdmin_(req); return aksiHapusKegiatan_(req);
    case 'listPeserta': wajibAdmin_(req); return aksiDaftarPeserta_(req);
    case 'deletePeserta': wajibAdmin_(req); return aksiHapusPeserta_(req);
    case 'signOfficial': return aksiTtdPengesahan_(req);
    case 'listPejabat': wajibAdmin_(req); return aksiDaftarPejabat_();
    case 'savePejabat': wajibAdmin_(req); return aksiSimpanPejabat_(req);
    case 'deletePejabat': wajibAdmin_(req); return aksiHapusPejabat_(req);
    case 'cari': return aksiCari_(req);
    case 'listReferensi': return aksiDaftarReferensi_();
    case 'saveReferensi': wajibAdmin_(req); return aksiSimpanReferensi_(req);
    case 'deleteReferensi': wajibAdmin_(req); return aksiHapusReferensi_(req);
    case 'getNotulen': return aksiAmbilNotulen_(req);
    case 'saveNotulen': return aksiSimpanNotulen_(req);
    default: throw galat_('Aksi tidak dikenal.');
  }
}

/* =================== Aksi =================== */

/** Info kegiatan untuk peserta (tanpa data peserta lain). */
function aksiInfo_(req) {
  var k = cariKegiatan_(req.id);
  if (!k) throw galat_('Kegiatan tidak ditemukan.', 'TIDAK_ADA');
  var penandatangan = null;
  if (req.peran) {
    var peran = cekTokenPeran_(k, req.peran, req.k);
    penandatangan = {
      peran: peran, nama: k[peran], nip: k[peran + 'Nip'],
      sudah: !!k['ttd' + kapital_(peran) + 'File']
    };
    // notulis mengisi notulen; kalimat pembuka memerlukan nama pimpinan rapat
    if (peran === 'notulis') penandatangan.pimpinan = k.pimpinan || '';
  }
  return {
    ok: true,
    penandatangan: penandatangan,
    referensi: penandatangan ? null : daftarReferensi_(),
    bolehTambahReferensi: PESERTA_BOLEH_TAMBAH_REFERENSI,
    info: {
      id: k.id, judul: k.judul, tanggal: k.tanggal, waktuMulai: k.waktuMulai,
      waktuSelesai: k.waktuSelesai, zonaWaktu: k.zonaWaktu || 'WITA', mode: k.mode, tempat: k.tempat, agenda: k.agenda,
      status: k.status || 'Dibuka'
    }
  };
}

/**
 * Tahap 1 kirim (di luar kunci): periksa isian dan simpan gambar tanda tangan ke Drive.
 * Bila folder kegiatan belum ada, gambar disimpan pada tahap 2 (di dalam kunci).
 */
function siapkanKirim_(req) {
  var admin = isAdmin_(req);
  var k = cariKegiatan_(req.id);
  if (!k) throw galat_('Kegiatan tidak ditemukan.', 'TIDAK_ADA');
  if (!admin && k.status === 'Ditutup') throw galat_('Pengisian daftar hadir sudah ditutup.', 'DITUTUP');
  var p = req.peserta || {};
  var nama = bersih_(p.nama, 120);
  if (!nama) throw galat_('Nama wajib diisi.');
  var ttd = String(req.ttd || '');
  if (ttd.indexOf('data:image/png;base64,') !== 0) throw galat_('Tanda tangan tidak valid.');
  if (ttd.length > BATAS_TTD) throw galat_('Gambar tanda tangan terlalu besar.');
  var siap = { admin: admin, k: k, nama: nama, ttd: ttd, berkas: null };
  var idFolder = PropertiesService.getScriptProperties().getProperty('FOLDER_' + k.id);
  if (idFolder) {
    try {
      var folder = DriveApp.getFolderById(idFolder);
      var namaBerkas = namaBerkas_(nama) + '_' + Utilities.getUuid().slice(0, 6) + '.png';
      siap.berkas = folder.createFile(Utilities.newBlob(Utilities.base64Decode(ttd.split(',')[1]), 'image/png', namaBerkas));
    } catch (e) { siap.berkas = null; }
  }
  return siap;
}

/** Peserta (atau penyelenggara) mengirim daftar hadir + tanda tangan (tahap 2, di dalam kunci). */
function aksiKirim_(req) {
  var siap = req._siap || siapkanKirim_(req);
  var admin = siap.admin;
  var k = siap.k;
  var p = req.peserta || {};
  var nama = siap.nama;
  var ttd = siap.ttd;

  var sheet = ambilSheet_(SHEET_PESERTA);
  var data = bacaBaris_(sheet, KOLOM_PESERTA);
  var pidMinta = admin && POLA_ID.test(String(req.pid || '')) ? String(req.pid) : '';
  var namaKunci = normalNama_(nama);
  var jenisNomor = JENIS_NOMOR.indexOf(p.jenisNomor) >= 0 ? p.jenisNomor : 'NIP';
  var nipKunci = kunciNomor_(jenisNomor, p.nip);
  var nip = jenisNomor === 'NIK' ? '' : bersih_(p.nip, 40);

  var barisLama = null;
  for (var i = 0; i < data.length; i++) {
    var r = data[i];
    if (r.idKegiatan !== k.id || r.status === 'Dihapus') continue;
    if (pidMinta && r.id === pidMinta) { barisLama = r; continue; }
    if (normalNama_(r.nama) === namaKunci) {
      if (siap.berkas) buangBerkas_(siap.berkas.getId());
      throw galat_('Nama "' + nama + '" sudah tercatat hadir pada kegiatan ini.', 'GANDA');
    }
    if (nipKunci && (r.kunciNomor || normalNip_(r.nip)) === nipKunci) {
      if (siap.berkas) buangBerkas_(siap.berkas.getId());
      throw galat_((jenisNomor === 'NIK' ? 'NIK ini' : jenisNomor + ' ' + nip) + ' sudah tercatat hadir pada kegiatan ini.', 'GANDA');
    }
  }

  var pid = barisLama ? barisLama.id : (pidMinta || ('p' + Utilities.getUuid().replace(/-/g, '').slice(0, 16)));
  var nomor = barisLama ? '' : (hitungAktif_(data, k.id) + 1);
  var namaBerkas = (nomor ? pad2_(nomor) + '_' : '') + namaBerkas_(nama) + '_' + pid.slice(-6) + '.png';
  var berkas = siap.berkas;
  if (berkas) {
    try { berkas.setName(namaBerkas); } catch (e) { /* nama berkas tidak penting */ }
  } else {
    berkas = folderKegiatan_(k).createFile(Utilities.newBlob(Utilities.base64Decode(ttd.split(',')[1]), 'image/png', namaBerkas));
  }
  if (barisLama && barisLama.idFileTTD) {
    try { DriveApp.getFileById(barisLama.idFileTTD).setTrashed(true); } catch (e) { /* abaikan */ }
  }

  var sekarang = new Date();
  var obj = {
    id: pid, idKegiatan: k.id,
    waktuKirim: Utilities.formatDate(sekarang, ZONA_WAKTU, 'yyyy-MM-dd HH:mm:ss'),
    ts: String(sekarang.getTime()),
    nama: nama, nip: nip, jabatan: bersih_(p.jabatan, 150), instansi: bersih_(p.instansi, 150),
    sumber: admin ? 'Penyelenggara' : 'Link peserta', status: 'Aktif',
    idFileTTD: berkas.getId(), linkTTD: berkas.getUrl(), bagian: bersih_(p.bagian, 150),
    jenisNomor: nipKunci ? jenisNomor : '', kunciNomor: nipKunci
  };
  pastikanJudulKolom_(sheet, JUDUL_KOLOM_PESERTA);
  if (barisLama) tulisBaris_(sheet, barisLama._baris, KOLOM_PESERTA, obj);
  else tambahBaris_(sheet, KOLOM_PESERTA, obj);
  try {
    simpanBasis_(obj, !barisLama);
    if (admin || PESERTA_BOLEH_TAMBAH_REFERENSI) {
      tambahReferensiBila_('instansi', obj.instansi, admin ? 'Penyelenggara' : 'Peserta');
      tambahReferensiBila_('bagian', obj.bagian, admin ? 'Penyelenggara' : 'Peserta');
    }
  } catch (e) { /* daftar hadir tetap tersimpan walau basis data gagal diperbarui */ }
  return { ok: true, id: pid, ts: Number(obj.ts) };
}

function aksiSimpanKegiatan_(req) {
  var m = req.meeting || {};
  if (!POLA_ID.test(String(m.id || ''))) throw galat_('ID kegiatan tidak valid.');
  var sheet = ambilSheet_(SHEET_KEGIATAN);
  pastikanJudulKolom_(sheet, JUDUL_KOLOM_KEGIATAN);
  var data = bacaBaris_(sheet, KOLOM_KEGIATAN);
  var lama = null;
  for (var i = 0; i < data.length; i++) if (data[i].id === m.id) { lama = data[i]; break; }
  if (lama && lama.status === 'Dihapus') throw galat_('Kegiatan ini sudah dihapus.', 'DIHAPUS');
  var stempel = Utilities.formatDate(new Date(), ZONA_WAKTU, 'yyyy-MM-dd HH:mm:ss');
  var obj = {
    id: m.id,
    judul: bersih_(m.judul, 200), tanggal: bersih_(m.tanggal, 20), waktuMulai: bersih_(m.waktuMulai, 10),
    waktuSelesai: bersih_(m.waktuSelesai, 10), mode: bersih_(m.mode, 20), tempat: bersih_(m.tempat, 200),
    pimpinan: bersih_(m.pimpinan, 150), notulis: bersih_(m.notulis, 150), agenda: bersih_(m.agenda, 3000),
    linkZoom: bersih_(m.linkZoom, 500), idRapat: bersih_(m.idRapat, 60), passcode: bersih_(m.passcode, 60),
    status: m.status === 'Ditutup' ? 'Ditutup' : 'Dibuka',
    dibuat: lama ? lama.dibuat : stempel, diubah: stempel,
    zonaWaktu: ['WITA', 'WIB', 'WIT'].indexOf(m.zonaWaktu) >= 0 ? m.zonaWaktu : 'WITA',
    pimpinanNip: bersih_(m.pimpinanNip, 40), notulisNip: bersih_(m.notulisNip, 40),
    tokenPimpinan: (lama && lama.tokenPimpinan) || buatToken_(),
    tokenNotulis: (lama && lama.tokenNotulis) || buatToken_()
  };
  ['pimpinan', 'notulis'].forEach(function (peran) {
    var K = kapital_(peran);
    var tetap = lama && normalNama_(lama[peran]) === normalNama_(obj[peran]);
    obj['ttd' + K + 'File'] = tetap ? lama['ttd' + K + 'File'] : '';
    obj['ttd' + K + 'Ts'] = tetap ? lama['ttd' + K + 'Ts'] : '';
    // Penandatangan diganti: tanda tangan lama tidak berlaku lagi
    if (lama && !tetap && lama['ttd' + K + 'File']) buangBerkas_(lama['ttd' + K + 'File']);
  });
  if (lama) tulisBaris_(sheet, lama._baris, KOLOM_KEGIATAN, obj);
  else tambahBaris_(sheet, KOLOM_KEGIATAN, obj);
  // siapkan folder tanda tangan sekarang, supaya kiriman peserta tidak perlu membuatnya
  try { folderKegiatan_(obj); } catch (e) { /* dibuat nanti saat ada kiriman */ }
  return { ok: true, tokenPimpinan: obj.tokenPimpinan, tokenNotulis: obj.tokenNotulis };
}

function aksiDaftarKegiatan_() {
  var data = bacaBaris_(ambilSheet_(SHEET_KEGIATAN), KOLOM_KEGIATAN);
  var aktif = [], dihapus = [];
  data.forEach(function (r) {
    delete r._baris;
    if (r.status === 'Dihapus') dihapus.push(r.id); else aktif.push(r);
  });
  return { ok: true, meetings: aktif, dihapus: dihapus };
}

/**
 * Menghapus kegiatan: baris ditandai "Dihapus" di Sheet dan link peserta tidak berlaku lagi.
 * Daftar hadir dan tanda tangan di Drive TIDAK dibuang, jadi masih bisa dipulihkan
 * dengan mengubah kolom "Status Pengisian" kembali menjadi "Dibuka" atau "Ditutup".
 */
function aksiHapusKegiatan_(req) {
  if (!POLA_ID.test(String(req.id || ''))) throw galat_('ID kegiatan tidak valid.');
  var sheet = ambilSheet_(SHEET_KEGIATAN);
  var data = bacaBaris_(sheet, KOLOM_KEGIATAN);
  for (var i = 0; i < data.length; i++) {
    if (data[i].id === req.id) {
      data[i].status = 'Dihapus';
      data[i].diubah = Utilities.formatDate(new Date(), ZONA_WAKTU, 'yyyy-MM-dd HH:mm:ss');
      tulisBaris_(sheet, data[i]._baris, KOLOM_KEGIATAN, data[i]);
      return { ok: true };
    }
  }
  return { ok: true, tidakAda: true };
}

/** Daftar peserta aktif. Gambar TTD hanya dikirim untuk ID yang belum dimiliki aplikasi. */
function aksiDaftarPeserta_(req) {
  var sudahAda = {};
  (req.known || []).forEach(function (x) { sudahAda[x] = true; });
  var data = bacaBaris_(ambilSheet_(SHEET_PESERTA), KOLOM_PESERTA);
  var hasil = [];
  var mulai = new Date().getTime();
  var jumlahGambar = 0, lagi = false;
  data.forEach(function (r) {
    if (r.idKegiatan !== req.id || r.status !== 'Aktif') return;
    var item = {
      id: r.id, nama: r.nama, nip: r.nip, jabatan: r.jabatan, instansi: r.instansi, bagian: r.bagian,
      jenisNomor: r.jenisNomor || (r.nip ? 'NIP' : ''),
      sumber: r.sumber, waktuKirim: r.waktuKirim, ts: Number(r.ts) || null
    };
    var kunciCache = r.id + '@' + r.ts;
    var waktuHabis = jumlahGambar >= GAMBAR_PER_HALAMAN || new Date().getTime() - mulai > BATAS_WAKTU_GAMBAR;
    if (!sudahAda[kunciCache] && r.idFileTTD && waktuHabis) {
      lagi = true; // gambar ini diambil pada permintaan berikutnya
    } else if (!sudahAda[kunciCache] && r.idFileTTD) {
      jumlahGambar++;
      try {
        item.ttd = 'data:image/png;base64,' +
          Utilities.base64Encode(DriveApp.getFileById(r.idFileTTD).getBlob().getBytes());
      } catch (e) { item.ttdHilang = true; }
    }
    hasil.push(item);
  });
  var pengesahan = {};
  var k = cariKegiatan_(req.id);
  if (k) {
    ['pimpinan', 'notulis'].forEach(function (peran) {
      var K = kapital_(peran), fid = k['ttd' + K + 'File'], ts = k['ttd' + K + 'Ts'];
      var item = { ts: Number(ts) || null };
      if (fid && !sudahAda[peran + '@' + ts]) {
        try {
          item.ttd = 'data:image/png;base64,' + Utilities.base64Encode(DriveApp.getFileById(fid).getBlob().getBytes());
        } catch (e) { item.ts = null; }
      }
      if (!fid) item.ts = null;
      pengesahan[peran] = item;
    });
  }
  var notulen = null;
  try {
    var bn = cariNotulen_(req.id);
    if (bn && !sudahAda['notulen@' + bn.ts]) notulen = { ts: Number(bn.ts), isi: isiNotulen_(bn), oleh: bn.oleh, diubah: bn.diubah };
  } catch (e) { /* lembar notulen belum ada */ }
  return { ok: true, peserta: hasil, pengesahan: pengesahan, lagi: lagi, notulen: notulen };
}

function aksiHapusPeserta_(req) {
  var sheet = ambilSheet_(SHEET_PESERTA);
  var data = bacaBaris_(sheet, KOLOM_PESERTA);
  for (var i = 0; i < data.length; i++) {
    var r = data[i];
    if (r.id === req.pid && r.idKegiatan === req.id) {
      r.status = 'Dihapus';
      tulisBaris_(sheet, r._baris, KOLOM_PESERTA, r);
      if (r.idFileTTD) {
        try { DriveApp.getFileById(r.idFileTTD).setTrashed(true); } catch (e) { /* abaikan */ }
      }
      return { ok: true };
    }
  }
  return { ok: true, tidakAda: true };
}

/** Tanda tangan Pimpinan Rapat / Notulis lewat link khusus (atau oleh penyelenggara). */
function aksiTtdPengesahan_(req) {
  var k = cariKegiatan_(req.id);
  if (!k) throw galat_('Kegiatan tidak ditemukan.', 'TIDAK_ADA');
  var peran = isAdmin_(req) ? cekPeran_(req.peran) : cekTokenPeran_(k, req.peran, req.k);
  if (!k[peran]) throw galat_('Nama ' + (peran === 'pimpinan' ? 'Pimpinan Rapat' : 'Notulis') + ' belum diisi penyelenggara.');
  var ttd = String(req.ttd || '');
  if (ttd.indexOf('data:image/png;base64,') !== 0) throw galat_('Tanda tangan tidak valid.');
  if (ttd.length > BATAS_TTD) throw galat_('Gambar tanda tangan terlalu besar.');
  var K = kapital_(peran);
  var folder = folderKegiatan_(k);
  var nama = '00_TTD_' + (peran === 'pimpinan' ? 'Pimpinan_Rapat_' : 'Notulis_') + namaBerkas_(k[peran]) + '.png';
  var berkas = folder.createFile(Utilities.newBlob(Utilities.base64Decode(ttd.split(',')[1]), 'image/png', nama));
  if (k['ttd' + K + 'File']) buangBerkas_(k['ttd' + K + 'File']);
  var ts = String(new Date().getTime());
  k['ttd' + K + 'File'] = berkas.getId();
  k['ttd' + K + 'Ts'] = ts;
  var sheet = ambilSheet_(SHEET_KEGIATAN);
  pastikanJudulKolom_(sheet, JUDUL_KOLOM_KEGIATAN);
  tulisBaris_(sheet, k._baris, KOLOM_KEGIATAN, k);
  return { ok: true, ts: Number(ts) };
}

/* =================== Daftar Pimpinan Rapat & Notulis =================== */

/* =================== Notulen rapat =================== */

function sheetNotulen_() {
  var ss = ambilSpreadsheet_(false);
  var sheet = ss.getSheetByName(SHEET_NOTULEN);
  if (!sheet) siapkanSheet_(sheet = ss.insertSheet(), SHEET_NOTULEN, JUDUL_KOLOM_NOTULEN);
  return sheet;
}
function cariNotulen_(idKegiatan) {
  var ss = ambilSpreadsheet_(false);
  var sheet = ss.getSheetByName(SHEET_NOTULEN);
  if (!sheet) return null;
  var data = bacaBaris_(sheet, KOLOM_NOTULEN);
  for (var i = 0; i < data.length; i++) if (data[i].idKegiatan === idKegiatan) return data[i];
  return null;
}
function isiNotulen_(baris) {
  var json = '';
  for (var i = 1; i <= POTONGAN_NOTULEN; i++) json += baris['d' + i] || '';
  try { return JSON.parse(json); } catch (e) { return null; }
}
/** Penyelenggara (Kunci Admin) atau Notulis (link tanda tangan Notulis) yang boleh membuka notulen. */
function aksesNotulen_(req) {
  var k = cariKegiatan_(req.id);
  if (!k) throw galat_('Kegiatan tidak ditemukan.', 'TIDAK_ADA');
  if (isAdmin_(req)) return { k: k, oleh: 'Penyelenggara' };
  cekTokenPeran_(k, 'notulis', req.k);
  return { k: k, oleh: 'Notulis' };
}
function aksiAmbilNotulen_(req) {
  aksesNotulen_(req);
  var b = cariNotulen_(req.id);
  if (!b) return { ok: true, notulen: null };
  return { ok: true, notulen: { ts: Number(b.ts), isi: isiNotulen_(b), oleh: b.oleh, diubah: b.diubah } };
}
function teksNotulen_(v, maks) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').slice(0, maks || 20000);
}
/** Rapikan isi notulen kiriman supaya bentuk dan panjangnya terkendali. */
function bersihkanNotulen_(n) {
  n = n || {};
  var tanggal = function (v) { v = String(v || ''); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; };
  return {
    pembukaan: teksNotulen_(n.pembukaan, 10000),
    acara: teksNotulen_(n.acara, 10000),
    pembahasan: (Array.isArray(n.pembahasan) ? n.pembahasan : []).slice(0, 40).map(function (x) {
      x = x || {};
      return {
        judul: teksNotulen_(x.judul, 300),
        pembicara: (Array.isArray(x.pembicara) ? x.pembicara : []).slice(0, 100).map(function (b) {
          b = b || {};
          return { nama: teksNotulen_(b.nama, 300), komentar: teksNotulen_(b.komentar, 20000) };
        }),
        isi: teksNotulen_(x.isi, 30000)
      };
    }),
    keputusan: (Array.isArray(n.keputusan) ? n.keputusan : []).slice(0, 200).map(function (x) {
      x = x || {};
      return { isi: teksNotulen_(x.isi, 3000), pic: teksNotulen_(x.pic, 300), target: tanggal(x.target) };
    }),
    penutup: teksNotulen_(n.penutup, 5000),
    pembukaanAuto: n.pembukaanAuto === true,
    penutupAuto: n.penutupAuto === true
  };
}
/**
 * Simpan notulen. req.versi = versi yang terakhir dimuat pengirim; bila notulen di server sudah
 * lebih baru (diubah orang lain), simpan ditolak dengan kode KONFLIK beserta isi terbaru.
 */
function aksiSimpanNotulen_(req) {
  var akses = aksesNotulen_(req);
  var isi = bersihkanNotulen_(req.notulen);
  var json = JSON.stringify(isi);
  if (json.length > POTONGAN_NOTULEN * PANJANG_POTONGAN) throw galat_('Notulen terlalu panjang untuk disimpan.');
  var sheet = sheetNotulen_();
  var data = bacaBaris_(sheet, KOLOM_NOTULEN);
  var lama = null;
  for (var i = 0; i < data.length; i++) if (data[i].idKegiatan === akses.k.id) { lama = data[i]; break; }
  if (lama && String(req.versi || '') !== String(lama.ts)) {
    return { ok: false, code: 'KONFLIK', error: 'Notulen sudah diubah di perangkat lain.',
      notulen: { ts: Number(lama.ts), isi: isiNotulen_(lama), oleh: lama.oleh, diubah: lama.diubah } };
  }
  var sekarang = new Date();
  var ts = sekarang.getTime();
  if (lama && Number(lama.ts) >= ts) ts = Number(lama.ts) + 1;
  var obj = { idKegiatan: akses.k.id, ts: String(ts), diubah: Utilities.formatDate(sekarang, ZONA_WAKTU, 'yyyy-MM-dd HH:mm:ss'), oleh: akses.oleh };
  for (var j = 1; j <= POTONGAN_NOTULEN; j++) obj['d' + j] = json.slice((j - 1) * PANJANG_POTONGAN, j * PANJANG_POTONGAN);
  if (lama) tulisBaris_(sheet, lama._baris, KOLOM_NOTULEN, obj);
  else tambahBaris_(sheet, KOLOM_NOTULEN, obj);
  return { ok: true, ts: ts };
}

function sheetPejabat_() {
  var ss = ambilSpreadsheet_(false);
  var sheet = ss.getSheetByName(SHEET_PEJABAT);
  if (!sheet) siapkanSheet_(sheet = ss.insertSheet(), SHEET_PEJABAT, JUDUL_KOLOM_PEJABAT);
  return sheet;
}
function aksiDaftarPejabat_() {
  var data = bacaBaris_(sheetPejabat_(), KOLOM_PEJABAT).filter(function (r) { return r.status !== 'Dihapus'; });
  return { ok: true, pejabat: data.map(function (r) { return { id: r.id, peran: r.peran, nama: r.nama, nip: r.nip }; }) };
}
function aksiSimpanPejabat_(req) {
  var it = req.item || {};
  if (!POLA_ID.test(String(it.id || ''))) throw galat_('ID tidak valid.');
  var peran = it.peran === 'Notulis' ? 'Notulis' : 'Pimpinan';
  var nama = bersih_(it.nama, 150);
  if (!nama) throw galat_('Nama wajib diisi.');
  var sheet = sheetPejabat_();
  var data = bacaBaris_(sheet, KOLOM_PEJABAT);
  var obj = { id: it.id, peran: peran, nama: nama, nip: bersih_(it.nip, 40), status: 'Aktif',
    diubah: Utilities.formatDate(new Date(), ZONA_WAKTU, 'yyyy-MM-dd HH:mm:ss') };
  for (var i = 0; i < data.length; i++) {
    if (data[i].id === it.id) { tulisBaris_(sheet, data[i]._baris, KOLOM_PEJABAT, obj); return { ok: true }; }
  }
  tambahBaris_(sheet, KOLOM_PEJABAT, obj);
  return { ok: true };
}
function aksiHapusPejabat_(req) {
  var sheet = sheetPejabat_();
  var data = bacaBaris_(sheet, KOLOM_PEJABAT);
  for (var i = 0; i < data.length; i++) {
    if (data[i].id === req.id) {
      data[i].status = 'Dihapus';
      tulisBaris_(sheet, data[i]._baris, KOLOM_PEJABAT, data[i]);
    }
  }
  return { ok: true };
}

/* =================== Basis data peserta (kunci NIP/NIDN/NIM) =================== */

/**
 * Mencari data peserta dari kehadiran sebelumnya.
 * Hanya lewat kegiatan yang ada dan masih dibuka, hanya mengembalikan nama, jabatan,
 * instansi, dan bagian, serta dibatasi jumlahnya per kegiatan.
 */
function aksiCari_(req) {
  var admin = isAdmin_(req);
  var k = cariKegiatan_(req.id);
  if (!k) throw galat_('Kegiatan tidak ditemukan.', 'TIDAK_ADA');
  if (!admin && k.status === 'Ditutup') throw galat_('Pengisian daftar hadir sudah ditutup.', 'DITUTUP');
  var jenis = JENIS_NOMOR.indexOf(req.jenis) >= 0 ? req.jenis : 'NIP';
  var kunci = kunciNomor_(jenis, req.nip);
  if (!kunci) {
    throw galat_(jenis === 'NIK' ? 'NIK harus 16 angka.' : 'Tulis ' + jenis + ' dengan benar (angka/huruf, minimal 5 karakter).');
  }
  if (!admin) {
    var cache = CacheService.getScriptCache();
    var ck = 'cari_' + k.id;
    var n = Number(cache.get(ck) || 0) + 1;
    if (n > BATAS_CARI) throw galat_('Terlalu banyak pencarian. Silakan isi data secara manual.', 'BATAS');
    cache.put(ck, String(n), JENDELA_CARI_DETIK);
  }
  var ss = ambilSpreadsheet_(false);
  var sheet = ss.getSheetByName(SHEET_BASIS);
  if (!sheet) return { ok: true, ditemukan: false };
  var data = bacaBaris_(sheet, KOLOM_BASIS);
  for (var i = 0; i < data.length; i++) {
    if (data[i].kunci === kunci) {
      var r = data[i];
      return { ok: true, ditemukan: true, data: { nama: r.nama, jabatan: r.jabatan, instansi: r.instansi, bagian: r.bagian } };
    }
  }
  return { ok: true, ditemukan: false };
}

function sheetBasis_() {
  var ss = ambilSpreadsheet_(false);
  var sheet = ss.getSheetByName(SHEET_BASIS);
  if (!sheet) siapkanSheet_(sheet = ss.insertSheet(), SHEET_BASIS, JUDUL_KOLOM_BASIS);
  return sheet;
}

/** Menambah atau memperbarui data peserta di basis data (hanya bila NIP/NIDN/NIM diisi). */
function simpanBasis_(p, hadirBaru) {
  var kunci = p.kunciNomor;
  if (!kunci) return;
  var sheet = sheetBasis_();
  pastikanJudulKolom_(sheet, JUDUL_KOLOM_BASIS);
  var data = bacaBaris_(sheet, KOLOM_BASIS);
  var obj = { kunci: kunci, nip: p.jenisNomor === 'NIK' ? '(NIK tersandi)' : p.nip, nama: p.nama, jabatan: p.jabatan,
    instansi: p.instansi, bagian: p.bagian, jenisNomor: p.jenisNomor,
    diubah: Utilities.formatDate(new Date(), ZONA_WAKTU, 'yyyy-MM-dd HH:mm:ss'), jumlahHadir: '1' };
  for (var i = 0; i < data.length; i++) {
    if (data[i].kunci === kunci) {
      obj.jumlahHadir = String((Number(data[i].jumlahHadir) || 0) + (hadirBaru ? 1 : 0));
      tulisBaris_(sheet, data[i]._baris, KOLOM_BASIS, obj);
      return;
    }
  }
  tambahBaris_(sheet, KOLOM_BASIS, obj);
}

/* =================== Daftar Instansi dan Bagian =================== */

function sheetReferensi_() {
  var ss = ambilSpreadsheet_(false);
  var sheet = ss.getSheetByName(SHEET_REFERENSI);
  if (!sheet) siapkanSheet_(sheet = ss.insertSheet(), SHEET_REFERENSI, JUDUL_KOLOM_REFERENSI);
  return sheet;
}
function daftarReferensi_() {
  var hasil = { instansi: [], bagian: [] };
  var ss = ambilSpreadsheet_(false);
  var sheet = ss.getSheetByName(SHEET_REFERENSI);
  if (!sheet) return hasil;
  bacaBaris_(sheet, KOLOM_REFERENSI).forEach(function (r) {
    if (r.status === 'Dihapus') return;
    var jenis = r.jenis === 'Bagian' ? 'bagian' : 'instansi';
    hasil[jenis].push({ id: r.id, nama: r.nama });
  });
  ['instansi', 'bagian'].forEach(function (j) {
    hasil[j].sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); });
  });
  return hasil;
}
function aksiDaftarReferensi_() {
  return { ok: true, referensi: daftarReferensi_(), bolehTambahReferensi: PESERTA_BOLEH_TAMBAH_REFERENSI };
}
function jenisReferensi_(j) {
  if (!JENIS_REFERENSI[j]) throw galat_('Jenis daftar tidak dikenal.');
  return j;
}
/** Menambah nama baru ke daftar bila belum ada (dipakai saat daftar hadir dikirim). */
function tambahReferensiBila_(jenis, nama, sumber) {
  nama = bersih_(nama, 150);
  if (!nama) return;
  var sheet = sheetReferensi_();
  var data = bacaBaris_(sheet, KOLOM_REFERENSI);
  var kunci = normalNama_(nama);
  for (var i = 0; i < data.length; i++) {
    if (data[i].jenis === JENIS_REFERENSI[jenis] && normalNama_(data[i].nama) === kunci) {
      if (data[i].status === 'Dihapus' && sumber === 'Penyelenggara') {
        data[i].status = 'Aktif';
        tulisBaris_(sheet, data[i]._baris, KOLOM_REFERENSI, data[i]);
      }
      return;
    }
  }
  tambahBaris_(sheet, KOLOM_REFERENSI, {
    id: 'r' + Utilities.getUuid().replace(/-/g, '').slice(0, 12), jenis: JENIS_REFERENSI[jenis], nama: nama,
    status: 'Aktif', sumber: sumber, diubah: Utilities.formatDate(new Date(), ZONA_WAKTU, 'yyyy-MM-dd HH:mm:ss')
  });
}
function aksiSimpanReferensi_(req) {
  var it = req.item || {};
  var jenis = jenisReferensi_(it.jenis);
  var nama = bersih_(it.nama, 150);
  if (!nama) throw galat_('Nama wajib diisi.');
  var sheet = sheetReferensi_();
  var data = bacaBaris_(sheet, KOLOM_REFERENSI);
  var kunci = normalNama_(nama);
  for (var i = 0; i < data.length; i++) {
    var r = data[i];
    if (r.id !== it.id && r.status !== 'Dihapus' && r.jenis === JENIS_REFERENSI[jenis] && normalNama_(r.nama) === kunci) {
      throw galat_('"' + nama + '" sudah ada di daftar ' + JENIS_REFERENSI[jenis] + '.', 'GANDA');
    }
  }
  var waktu = Utilities.formatDate(new Date(), ZONA_WAKTU, 'yyyy-MM-dd HH:mm:ss');
  if (it.id && POLA_ID.test(String(it.id))) {
    for (var j = 0; j < data.length; j++) {
      if (data[j].id === it.id) {
        data[j].nama = nama; data[j].jenis = JENIS_REFERENSI[jenis]; data[j].status = 'Aktif'; data[j].diubah = waktu;
        tulisBaris_(sheet, data[j]._baris, KOLOM_REFERENSI, data[j]);
        return { ok: true, id: it.id };
      }
    }
  }
  var id = it.id && POLA_ID.test(String(it.id)) ? String(it.id) : 'r' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  tambahBaris_(sheet, KOLOM_REFERENSI, { id: id, jenis: JENIS_REFERENSI[jenis], nama: nama, status: 'Aktif',
    sumber: 'Penyelenggara', diubah: waktu });
  return { ok: true, id: id };
}
function aksiHapusReferensi_(req) {
  var sheet = sheetReferensi_();
  var data = bacaBaris_(sheet, KOLOM_REFERENSI);
  for (var i = 0; i < data.length; i++) {
    if (data[i].id === req.id) {
      data[i].status = 'Dihapus';
      tulisBaris_(sheet, data[i]._baris, KOLOM_REFERENSI, data[i]);
    }
  }
  return { ok: true };
}

/* =================== Pembantu: hak akses =================== */

function cekPeran_(peran) {
  if (peran !== 'pimpinan' && peran !== 'notulis') throw galat_('Peran tidak dikenal.');
  return peran;
}
/** Link tanda tangan Pimpinan/Notulis hanya berlaku dengan token kegiatan yang benar. */
function cekTokenPeran_(k, peran, token) {
  cekPeran_(peran);
  var benar = k['token' + kapital_(peran)];
  if (!benar || String(token || '') !== benar) throw galat_('Link tanda tangan ini tidak berlaku.', 'TOKEN');
  return peran;
}

function isAdmin_(req) {
  var kunci = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  return !!kunci && String(req.adminKey || '') === kunci;
}
function wajibAdmin_(req) {
  if (!isAdmin_(req)) throw galat_('Kunci admin salah atau belum diisi.', 'BUKAN_ADMIN');
}

/* =================== Pembantu: Sheet & Drive =================== */

function ambilSpreadsheet_(bolehBuat) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { if (!bolehBuat) throw e; }
  }
  if (!bolehBuat) throw galat_('Server belum diatur. Jalankan fungsi setup terlebih dahulu.');
  var ss = SpreadsheetApp.create(NAMA_SPREADSHEET);
  siapkanSheet_(ss.getSheets()[0], SHEET_KEGIATAN, JUDUL_KOLOM_KEGIATAN);
  siapkanSheet_(ss.insertSheet(), SHEET_PESERTA, JUDUL_KOLOM_PESERTA);
  props.setProperty('SPREADSHEET_ID', ss.getId());
  return ss;
}

function siapkanSheet_(sheet, nama, judul) {
  sheet.setName(nama);
  sheet.getRange(1, 1, 1, judul.length).setValues([judul])
    .setFontWeight('bold').setBackground('#0b3d91').setFontColor('#ffffff');
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, sheet.getMaxRows(), judul.length).setNumberFormat('@');
}

/** Menambahkan judul kolom baru (mis. Zona Waktu) pada Sheet lama tanpa mengubah data. */
function pastikanJudulKolom_(sheet, judul) {
  var ada = sheet.getRange(1, 1, 1, judul.length).getDisplayValues()[0];
  for (var c = 0; c < judul.length; c++) {
    if (!ada[c]) {
      sheet.getRange(1, c + 1).setValue(judul[c]).setFontWeight('bold')
        .setBackground('#0b3d91').setFontColor('#ffffff');
      sheet.getRange(1, c + 1, sheet.getMaxRows(), 1).setNumberFormat('@');
    }
  }
}

function ambilSheet_(nama) {
  var sheet = ambilSpreadsheet_(false).getSheetByName(nama);
  if (!sheet) throw galat_('Lembar "' + nama + '" tidak ditemukan di Spreadsheet.');
  return sheet;
}

function ambilFolderInduk_(bolehBuat) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('FOLDER_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { if (!bolehBuat) throw e; }
  }
  if (!bolehBuat) throw galat_('Folder tanda tangan belum diatur. Jalankan fungsi setup.');
  var folder = DriveApp.createFolder(NAMA_FOLDER);
  props.setProperty('FOLDER_ID', folder.getId());
  return folder;
}

function folderKegiatan_(k) {
  var props = PropertiesService.getScriptProperties();
  var kunci = 'FOLDER_' + k.id;
  var id = props.getProperty(kunci);
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* buat ulang */ }
  }
  var nama = (k.tanggal ? k.tanggal + ' ' : '') + (k.judul || 'Kegiatan') + ' (' + k.id + ')';
  var folder = ambilFolderInduk_(false).createFolder(nama.slice(0, 180));
  props.setProperty(kunci, folder.getId());
  return folder;
}

/** Membaca semua baris data menjadi objek, mengikuti urutan kolom tetap. */
function bacaBaris_(sheet, kolom) {
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var nilai = sheet.getRange(2, 1, last - 1, kolom.length).getDisplayValues();
  var hasil = [];
  for (var i = 0; i < nilai.length; i++) {
    if (!nilai[i][0]) continue;
    var o = { _baris: i + 2 };
    for (var c = 0; c < kolom.length; c++) o[kolom[c]] = String(nilai[i][c]);
    hasil.push(o);
  }
  return hasil;
}

function keBaris_(kolom, obj) {
  return kolom.map(function (c) { return obj[c] == null ? '' : String(obj[c]); });
}
function tambahBaris_(sheet, kolom, obj) {
  tulisBaris_(sheet, sheet.getLastRow() + 1, kolom, obj);
}
function tulisBaris_(sheet, baris, kolom, obj) {
  var rng = sheet.getRange(baris, 1, 1, kolom.length);
  rng.setNumberFormat('@');
  rng.setValues([keBaris_(kolom, obj)]);
}

/** Kegiatan yang masih berlaku (yang ditandai "Dihapus" dianggap tidak ada). */
function cariKegiatan_(id) {
  if (!POLA_ID.test(String(id || ''))) return null;
  var data = bacaBaris_(ambilSheet_(SHEET_KEGIATAN), KOLOM_KEGIATAN);
  for (var i = 0; i < data.length; i++) if (data[i].id === id) return data[i].status === 'Dihapus' ? null : data[i];
  return null;
}

function hitungAktif_(data, idKegiatan) {
  var n = 0;
  data.forEach(function (r) { if (r.idKegiatan === idKegiatan && r.status === 'Aktif') n++; });
  return n;
}

/* =================== Pembantu: umum =================== */

function balas_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function galat_(pesan, kode) {
  var e = new Error(pesan);
  if (kode) e.code = kode;
  return e;
}
function bersih_(s, maks) {
  var t = String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  // Cegah teks yang dibaca Sheet sebagai rumus
  if (/^[=+\-@]/.test(t)) t = "'" + t;
  return t.slice(0, maks || 200);
}
function normalNama_(s) {
  return String(s || '').toLowerCase().replace(/^'/, '').replace(/[^a-z0-9\u00c0-\u024f]+/g, ' ').trim();
}
/**
 * Kunci pencarian nomor induk. NIP/NIDN/NIM: huruf dan angka saja.
 * NIK: disandikan SHA-256 dengan garam rahasia skrip, jadi NIK tidak tersimpan di Sheet.
 * Mengembalikan '' bila nomor tidak sah.
 */
function kunciNomor_(jenis, nomor) {
  if (jenis === 'NIK') {
    var nik = String(nomor || '').replace(/\D/g, '');
    if (nik.length !== 16) return '';
    var props = PropertiesService.getScriptProperties();
    var garam = props.getProperty('GARAM_NIK');
    if (!garam) { garam = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('GARAM_NIK', garam); }
    var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, garam + ':' + nik, Utilities.Charset.UTF_8);
    return 'NIK-' + bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('').slice(0, 40);
  }
  var k = normalNip_(nomor);
  return /^[0-9A-Z]{5,30}$/.test(k) ? k : '';
}
function normalNip_(s) {
  return String(s || '').toUpperCase().replace(/^'/, '').replace(/[^0-9A-Z]/g, '');
}
function namaBerkas_(s) {
  return String(s || 'peserta').replace(/[\\\/:*?"<>|']+/g, '').replace(/\s+/g, '_').slice(0, 60) || 'peserta';
}
function pad2_(n) { return (n < 10 ? '0' : '') + n; }
function kapital_(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function buatToken_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 20); }
function buangBerkas_(id) {
  try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* abaikan */ }
}
function buatKunci_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 12).toUpperCase();
}

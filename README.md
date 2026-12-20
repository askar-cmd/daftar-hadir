# 📋 Daftar Hadir Rapat & Kegiatan

Aplikasi web statis untuk **daftar hadir rapat/kegiatan** dengan **tanda tangan digital**
di layar sentuh ponsel. Dapat ekspor ke **PDF**, **Excel (.xlsx)**, **CSV**, **JSON**,
dan **ZIP foto tanda tangan**. Tidak butuh server/database — semua berjalan di browser.

---

## ✨ Fitur

- 📝 **Data kegiatan**: judul, tanggal, waktu, tempat, notulen/penyelenggara.
- 👥 **Peserta**: tambah nama, NIP, jabatan, instansi.
- ✍️ **Tanda tangan digital** di layar sentuh (canvas) — mendukung sentuh, stylus, dan tetikus.
- 💾 **Simpan otomatis** di browser (`localStorage`) + **cadangan penuh** ke file.
- 📤 **Ekspor**:
  - **PDF** — dokumen Daftar Hadir dengan foto tanda tangan ter-embed.
  - **Excel (.xlsx)** — lembar data Daftar Hadir Kegiatan.
  - **CSV** — data kehadiran (untuk rekapitulasi).
  - **JSON** — data mentah kegiatan.
  - **ZIP** — semua foto tanda tangan (PNG) per peserta.

---

## 🚀 Cara Menjalankan

Tidak perlu install apa pun. Buka `index.html` di browser (ponsel/desktop):

- **Dari folder lokal / Google Drive**: klik dua kali `index.html` (atau buka via
  browser → Ctrl/Cmd+O).
- **Online (GitHub Pages)**: setelah dipush ke GitHub, buka
  `https://<username>.github.io/daftar-hadir/`.

> 💡 Untuk hasil terbaik, buka di **ponsel** (layar sentuh) supaya tanda tangan
> bisa digambar langsung.

---

## 📁 Struktur Folder

```
daftar-hadir/
├── index.html              # Halaman utama
├── css/style.css           # Gaya/tampilan
├── js/
│   ├── signature.js        # Modul tanda tangan (canvas touch)
│   └── app.js              # Logika utama & ekspor
├── lib/                    # Pustaka lokal (offline-ready)
│   ├── jszip.min.js        # ZIP
│   ├── xlsx.full.min.js    # Excel
│   ├── jspdf.umd.min.js    # PDF
│   └── jspdf.plugin.autotable.min.js
└── README.md
```

---

## 📥 Cara Menyimpan ke Google Drive

Data aplikasi **tersimpan otomatis di browser** (localStorage). Untuk memindahkan/
mencadangkan ke Google Drive:

1. Buka aplikasi → bagian **3. Ekspor & Cadangan**.
2. Klik **Cadangan Penuh** → unduh file `.json` (berisi semua kegiatan).
3. Pindahkan file `.json` tersebut ke folder Google Drive Anda (mis.
   `G:\My Drive\daftar-hadir\hasil`).
4. Saat berpindah perangkat, buka file cadangan tersebut untuk memulihkan data.

Hasil ekspor (PDF/Excel/CSV/JSON/ZIP) juga turun ke folder **Unduhan** perangkat —
pindahkan ke folder Google Drive pilihan Anda.

---

## 🔧 Pengaturan GitHub

1. Buat repo publik `daftar-hadir` di GitHub.
2. Push folder aplikasi ke repo (`main`).
3. Aktifkan **GitHub Pages** (Settings → Pages → `Deploy from a branch` →
   `main` → `/root` → Save).
4. Aplikasi online di `https://<username>.github.io/daftar-hadir/`.

---

## 🛠️ Catatan Teknis

- **Tanpa server**: semua data diproses di perangkat; tidak ada data terkirim ke server lain.
- **Ekspor Excel** menampilkan status tanda tangan (Ada/Belum); **foto aslinya** ada di
  ekspor PDF dan ZIP.
- **Dukungan browser**: Chrome/Edge/Firefox/Safari terbaru (butuh dukungan
  Pointer Events + Canvas).

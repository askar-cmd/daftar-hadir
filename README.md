# 📋 Daftar Hadir Rapat & Kegiatan

Aplikasi web untuk **daftar hadir rapat/kegiatan** Poltekkes Kemenkes Makassar dengan
**tanda tangan digital** di layar sentuh. Penyelenggara membuat kegiatan, lalu mengirim
**link** (atau kode QR) ke peserta. Peserta mengisi data dan tanda tangan **di HP
masing-masing**, dan hasilnya tersimpan di **Google Sheet** serta **Google Drive**
penyelenggara.

Aplikasi online: `https://askar-cmd.github.io/daftar-hadir/`

---

## ✨ Fitur

- 📝 **Data kegiatan**: nama kegiatan, tanggal, waktu, mode (luring/daring/hybrid),
  tempat, pimpinan rapat, notulis, agenda, info Zoom.
- 🔗 **Link untuk peserta**: satu link unik per kegiatan, bisa dikirim lewat
  WhatsApp, disalin, atau ditampilkan sebagai **kode QR**.
- 📱 **Isi sendiri di HP**: peserta mengisi NIP/NIDN/NIM, nama, jabatan, instansi, bagian, dan
  **tanda tangan dengan jari/stylus**.
- 🪪 **Nomor induk**: NIP, NIDN, NIM, atau NIK untuk tamu. NIK disimpan tersandi (SHA-256) dan tidak pernah
  ditampilkan atau dicetak. PDF tidak memuat nomor induk peserta.
- 🔍 **Tombol Cari**: peserta yang pernah hadir cukup mengetik NIP/NIDN/NIM lalu Cari; nama, jabatan,
  instansi, dan bagian terisi dari kehadiran sebelumnya dan tetap bisa diubah.
- 🏢 **Instansi dan Bagian**: dipilih dari daftar; penyelenggara dan peserta bisa menambah nama baru.
- ☁️ **Tersimpan di Google**: setiap peserta menjadi satu baris di Google Sheet,
  gambar tanda tangan (PNG) tersimpan di folder Drive per kegiatan.
- 🔄 **Pantau langsung**: daftar peserta di layar penyelenggara diperbarui otomatis.
- 🚫 **Anti isian ganda**: nama atau NIP/NIDN/NIM yang sama tidak bisa mengisi dua kali pada kegiatan yang sama.
- 🗂️ **Arsip Rapat**: pilihan kegiatan memuat 5 rapat terakhir; rapat lain dibuka lewat Arsip Rapat
  (cari, saring per bulan dan tahun, buka, cetak PDF, atau hapus).
- 🗑️ **Hapus kegiatan**: link peserta langsung tidak berlaku; data di Sheet dan tanda tangan di Drive
  tetap disimpan sehingga bisa dipulihkan.
- 🕘 **Zona waktu**: WITA, WIB, atau WIT tercetak di link peserta dan PDF.
- 🖋️ **Pengesahan**: daftar Pimpinan Rapat dan Notulis (nama + NIP) untuk dipilih, link tanda tangan
  khusus masing-masing, dan blok tanda tangan otomatis di PDF.
- 🔒 **Tutup pengisian**: penyelenggara bisa menutup link setelah kegiatan selesai.
- 💻 **Bisa di banyak perangkat**: penyelenggara bisa membuka data kegiatan di
  perangkat lain dengan Kunci Admin yang sama.
- ✍️ Penyelenggara tetap bisa menambah peserta dan meminta tanda tangan langsung di
  perangkatnya.
- 📤 **Ekspor**: PDF berkop resmi (dengan tanda tangan), **Word (.docx)** dengan isi dan tata letak
  yang sama dan bisa diedit, Excel, CSV, JSON, ZIP tanda tangan, dan cadangan penuh.
- 🗒️ **Notulen rapat**: notulis mengisi pembukaan, rangkaian acara, pembahasan per topik (nama pembicara dan komentar/masukannya), keputusan
  dengan penanggung jawab (PIC) dan target selesai, serta penutup. Bisa diisi di aplikasi penyelenggara
  atau dari HP notulis lewat link tanda tangan Notulis; tersimpan otomatis di lembar `Notulen`.
  Dicetak ke Word dan PDF dengan format Notulen Rapat Dinas (kop, Arial 12, tabel keputusan,
  pengesahan Pimpinan Rapat dan Notulis).
- 👥 **Sampai 2.000 peserta per kegiatan**: lihat bagian Kapasitas di bawah.

---

## 🚀 Pemasangan

1. **Server Google Sheet** (sekali saja): ikuti
   [server/PANDUAN-PASANG.md](server/PANDUAN-PASANG.md). Hasilnya URL Aplikasi web
   dan Kunci Admin.
2. Isi URL tersebut di `js/config.js` (`SERVER_URL`).
3. Buka aplikasi, klik **⚙ Pengaturan**, isi **Kunci Admin**.

Tanpa server, aplikasi tetap bisa dipakai di satu perangkat (peserta menandatangani
di perangkat penyelenggara), tetapi link untuk peserta belum bisa dibuat.

---

## 📁 Struktur Folder

```
daftar-hadir/
├── index.html              # Halaman utama (penyelenggara & peserta)
├── css/style.css           # Tampilan
├── js/
│   ├── config.js           # Alamat server Google Apps Script
│   ├── online.js           # Penghubung ke server
│   ├── signature.js        # Kanvas tanda tangan (sentuh, stylus, tetikus)
│   ├── logos.js            # Logo untuk kop PDF
│   ├── notulen.js          # Isian notulen dan cetak notulen (Word/PDF)
│   └── app.js              # Logika utama & ekspor
├── server/
│   ├── Code.gs             # Skrip server (Google Apps Script)
│   └── PANDUAN-PASANG.md   # Panduan pemasangan server
├── lib/                    # Pustaka lokal (ZIP, Excel, PDF, kode QR)
└── img/                    # Logo
```

---

## 🛠️ Catatan Teknis

- **Data**: lembar `Kegiatan`, `Peserta`, `Penandatangan`, `Basis Peserta`, `Instansi dan Bagian`, dan `Notulen` di spreadsheet
  *Daftar Hadir Kegiatan (Data Aplikasi)*; tanda tangan di folder
  *Daftar Hadir Kegiatan - Tanda Tangan*, satu subfolder per kegiatan.
- **Keamanan**: peserta hanya bisa membaca judul dan jadwal kegiatan serta mengirim
  daftar hadir. Melihat, mengubah, dan menghapus data memerlukan **Kunci Admin**, yang
  hanya tersimpan di perangkat penyelenggara (tidak ditulis di kode).
- **Pencarian NIP** hanya berjalan lewat link kegiatan yang masih dibuka, hanya mengembalikan nama,
  jabatan, instansi, dan bagian, dan dibatasi 3.000 pencarian per kegiatan per 15 menit.
- **Kegiatan yang dihapus** ditandai `Dihapus` di Sheet; tanda tangannya tetap di Drive.
- **Peserta yang dihapus** ditandai `Dihapus` di Sheet dan berkas tanda tangannya
  dipindah ke Sampah Drive (bisa dipulihkan 30 hari).
- **PDF** memakai kop naskah dinas dan huruf "DH Sans" (turunan Liberation Sans, ukuran setara Arial,
  lisensi SIL OFL 1.1, lihat `lib/fonts/`).
- **Word** dibuat dengan pustaka `docx` (lisensi MIT, `lib/docx.min.js`) yang baru dimuat saat
  tombol Word pertama kali diklik.
- **Kode QR** dibuat langsung di perangkat (pustaka `qrcode-generator`, lisensi MIT).
- **Dukungan browser**: Chrome/Edge/Firefox/Safari terbaru.

---

## 👥 Kapasitas (diuji sampai 2.000 peserta)

- **Peserta mengirim bersamaan**: penyimpanan ke Sheet dilayani satu per satu supaya nomor urut dan
  pencegahan isian ganda tetap benar. Gambar tanda tangan disimpan ke Drive sebelum antre, dan
  membuka link atau memantau daftar tidak ikut antre. Bila server sedang ramai atau sinyal putus,
  aplikasi peserta mencoba ulang sendiri sampai 5 kali (sekitar 1 menit) dengan pesan
  "mencoba lagi otomatis". Kiriman yang sebenarnya sudah masuk tidak tercatat dua kali.
- **Perkiraan kecepatan**: puluhan peserta per menit, tergantung ukuran Sheet. Untuk ribuan peserta,
  pengisian yang menyebar (misalnya selama registrasi 30 sampai 60 menit) aman; ribuan orang
  dalam 2 sampai 3 menit yang sama bisa membuat sebagian peserta perlu menekan Kirim lagi.
- **Layar penyelenggara**: gambar tanda tangan diambil bertahap 150 per permintaan; pemantauan
  otomatis setiap 15 detik, atau 30 detik bila peserta lebih dari 300.
- **Penyimpanan di perangkat**: gambar tanda tangan disimpan di IndexedDB browser (bukan
  localStorage yang hanya sekitar 5 MB), sehingga 2.000 tanda tangan muat.
- **PDF dan Word 2.000 baris**: tanda tangan dikecilkan otomatis saat ekspor. Hasil uji 2.000 peserta:
  126 halaman, PDF sekitar 12 MB, Word sekitar 11 MB. PDF selesai dalam hitungan detik; Word bisa
  memerlukan setengah sampai satu menit.


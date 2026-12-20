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
- 📱 **Isi sendiri di HP**: peserta mengisi nama, NIP/NIM, jabatan, instansi, dan
  **tanda tangan dengan jari/stylus**.
- ☁️ **Tersimpan di Google**: setiap peserta menjadi satu baris di Google Sheet,
  gambar tanda tangan (PNG) tersimpan di folder Drive per kegiatan.
- 🔄 **Pantau langsung**: daftar peserta di layar penyelenggara diperbarui otomatis.
- 🚫 **Anti isian ganda**: nama yang sama tidak bisa mengisi dua kali pada kegiatan yang sama.
- 🕘 **Zona waktu**: WITA, WIB, atau WIT tercetak di link peserta dan PDF.
- 🖋️ **Pengesahan**: daftar Pimpinan Rapat dan Notulis (nama + NIP) untuk dipilih, link tanda tangan
  khusus masing-masing, dan blok tanda tangan otomatis di PDF.
- 🔒 **Tutup pengisian**: penyelenggara bisa menutup link setelah kegiatan selesai.
- 💻 **Bisa di banyak perangkat**: penyelenggara bisa membuka data kegiatan di
  perangkat lain dengan Kunci Admin yang sama.
- ✍️ Penyelenggara tetap bisa menambah peserta dan meminta tanda tangan langsung di
  perangkatnya.
- 📤 **Ekspor**: PDF berkop resmi (dengan tanda tangan), Excel, CSV, JSON, ZIP tanda tangan,
  dan cadangan penuh.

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
│   └── app.js              # Logika utama & ekspor
├── server/
│   ├── Code.gs             # Skrip server (Google Apps Script)
│   └── PANDUAN-PASANG.md   # Panduan pemasangan server
├── lib/                    # Pustaka lokal (ZIP, Excel, PDF, kode QR)
└── img/                    # Logo
```

---

## 🛠️ Catatan Teknis

- **Data**: lembar `Kegiatan` dan `Peserta` di spreadsheet
  *Daftar Hadir Kegiatan (Data Aplikasi)*; tanda tangan di folder
  *Daftar Hadir Kegiatan - Tanda Tangan*, satu subfolder per kegiatan.
- **Keamanan**: peserta hanya bisa membaca judul dan jadwal kegiatan serta mengirim
  daftar hadir. Melihat, mengubah, dan menghapus data memerlukan **Kunci Admin**, yang
  hanya tersimpan di perangkat penyelenggara (tidak ditulis di kode).
- **Peserta yang dihapus** ditandai `Dihapus` di Sheet dan berkas tanda tangannya
  dipindah ke Sampah Drive (bisa dipulihkan 30 hari).
- **PDF** memakai kop naskah dinas dan huruf "DH Sans" (turunan Liberation Sans, ukuran setara Arial,
  lisensi SIL OFL 1.1, lihat `lib/fonts/`).
- **Kode QR** dibuat langsung di perangkat (pustaka `qrcode-generator`, lisensi MIT).
- **Dukungan browser**: Chrome/Edge/Firefox/Safari terbaru.

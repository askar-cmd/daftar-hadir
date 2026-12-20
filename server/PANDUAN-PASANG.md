# Panduan Memasang Server Google Sheet

Panduan ini dikerjakan **satu kali saja**. Setelah selesai, setiap peserta yang
mengisi daftar hadir lewat link akan tercatat sebagai satu baris di Google Sheet,
dan gambar tanda tangannya tersimpan di folder Google Drive Anda.

Waktu yang dibutuhkan sekitar 10 menit. Kerjakan di komputer atau laptop, bukan di HP.

---

## Langkah 1. Buat proyek skrip baru

1. Buka **https://script.google.com** dan masuk dengan akun Google Anda.
2. Klik tombol **Proyek baru** (kiri atas).
3. Klik tulisan **Proyek tanpa judul** di bagian atas, ganti menjadi
   `Server Daftar Hadir`, lalu klik **Ganti nama**.

## Langkah 2. Tempel skrip

1. Di editor, ada berkas bernama **Kode.gs** (atau **Code.gs**) yang berisi
   `function myFunction() { }`. Hapus seluruh isinya.
2. Buka berkas `server/Code.gs` dari repositori ini, salin **seluruh** isinya,
   lalu tempel ke editor.
3. Klik ikon **Simpan** (gambar disket) atau tekan `Ctrl + S`.

## Langkah 3. Jalankan fungsi `setup` sekali

1. Di bagian atas editor, ada kotak pilihan fungsi. Pilih **setup**.
2. Klik **Jalankan**.
3. Akan muncul jendela **Otorisasi diperlukan**. Klik **Tinjau izin**, pilih akun
   Google Anda.
4. Bila muncul tulisan *Google belum memverifikasi aplikasi ini*, klik
   **Lanjutan**, lalu **Buka Server Daftar Hadir (tidak aman)**. Ini wajar karena
   skrip ini buatan Anda sendiri, bukan aplikasi pihak lain.
5. Klik **Izinkan**. Skrip meminta izin mengelola Spreadsheet dan Drive Anda,
   karena ia perlu membuat Sheet data dan folder tanda tangan.
6. Tunggu sampai **Log eksekusi** di bagian bawah menampilkan
   `PENGATURAN SELESAI`. Di situ tertulis:
   - alamat **Spreadsheet data**,
   - alamat **Folder tanda tangan**,
   - **KUNCI ADMIN** (12 huruf dan angka).
7. **Salin dan simpan KUNCI ADMIN** di tempat aman. Kunci ini hanya untuk
   penyelenggara; jangan dikirim ke peserta.

> Spreadsheet dan folder dibuat di **Drive Saya**. Keduanya boleh dipindahkan ke
> folder lain di Drive Anda; skrip tetap mengenalinya.

## Langkah 4. Terapkan sebagai Aplikasi Web

1. Klik tombol biru **Terapkan** (kanan atas), lalu **Deployment baru**.
2. Klik ikon roda gigi di samping **Pilih jenis**, lalu pilih **Aplikasi web**.
3. Isi:
   - **Deskripsi**: `Daftar Hadir v1`
   - **Jalankan sebagai**: **Saya** (alamat email Anda)
   - **Yang memiliki akses**: **Siapa saja**
4. Klik **Terapkan**.
5. Salin **URL Aplikasi web** (berakhiran `/exec`).

> Pilihan **Siapa saja** diperlukan agar peserta bisa mengisi tanpa masuk akun
> Google. Peserta tetap tidak bisa membuka Sheet Anda; mereka hanya bisa mengirim
> daftar hadir. Bila pilihan **Siapa saja** tidak tersedia di akun institusi,
> pakai akun Gmail pribadi untuk langkah 1 sampai 4.

## Langkah 5. Sambungkan ke aplikasi

1. Isi URL Aplikasi web ke berkas `js/config.js` pada bagian `SERVER_URL`
   (atau kirim URL tersebut ke Claude untuk dipasangkan).
2. Buka aplikasi daftar hadir, klik **⚙ Pengaturan**, tempel **KUNCI ADMIN**,
   lalu klik **Simpan & Uji Sambungan**. Bila muncul
   **Tersambung sebagai penyelenggara**, pemasangan selesai.

---

## Cara memakai

1. Isi **Data Kegiatan**, lalu klik **🔗 Buat Link untuk Peserta**.
2. Kirim link lewat tombol **Kirim lewat WhatsApp**, salin link, atau tampilkan
   **kode QR** di layar ruang rapat.
3. Peserta membuka link di HP, mengisi nama dan data lain, membuat tanda tangan
   dengan jari, lalu menekan **Kirim**.
4. Daftar peserta di aplikasi penyelenggara diperbarui otomatis setiap 15 detik
   (atau tekan **⟳ Perbarui**).
5. Setelah kegiatan selesai, hilangkan centang **Terima isian peserta lewat link**,
   lalu simpan, supaya link tidak bisa diisi lagi.
6. Pilih **Pimpinan Rapat** dan **Notulis** dari daftar (tombol **Kelola** untuk menambah nama dan NIP).
   Di jendela link, kirim **link tanda tangan pengesahan** kepada Pimpinan Rapat dan Notulis,
   atau ketuk kotak tanda tangan di bagian **Tanda Tangan Pengesahan** untuk menandatangani di perangkat penyelenggara.
7. Ekspor **PDF Daftar Hadir** untuk arsip resmi.
8. Rapat lama dibuka lewat **🗂 Arsip Rapat** (bisa dicari dan disaring per bulan dan tahun).

Peserta yang pernah hadir cukup mengetik NIP/NIDN/NIM lalu menekan **Cari**. Datanya diambil dari
lembar **Basis Peserta**, yang diperbarui otomatis setiap kali peserta mengisi daftar hadir dengan nomor induk.
Daftar pilihan Instansi dan Bagian ada di lembar **Instansi dan Bagian**.

## Memulihkan kegiatan yang terhapus

Kegiatan yang dihapus dari aplikasi tidak dibuang. Di Google Sheet, buka lembar **Kegiatan**, cari
baris kegiatannya, lalu ubah kolom **Status Pengisian** dari `Dihapus` menjadi `Dibuka` (atau `Ditutup`).
Setelah itu tekan **⟳ Perbarui** atau muat ulang aplikasi. Tanda tangan di Drive tidak pernah ikut dihapus.

## Memperbarui skrip (bila aplikasi mendapat fitur baru)

Sheet, folder, dan Kunci Admin tetap sama; cukup ganti isi skrip dan terbitkan versi baru.

1. Buka editor skrip **Server Daftar Hadir** di script.google.com.
2. Hapus seluruh isi **Kode.gs**, tempel isi terbaru `server/Code.gs`, lalu tekan `Ctrl + S`.
3. Klik **Terapkan > Kelola deployment**, klik ikon **pensil** pada deployment yang ada.
4. Di kotak **Versi**, pilih **Versi baru**, lalu klik **Terapkan**.
5. URL aplikasi web **tidak berubah**, jadi tidak perlu mengubah apa pun di aplikasi.
6. Untuk memastikan, buka URL aplikasi web di browser. Tulisan `"versi":7` (atau lebih baru)
   berarti skrip terbaru sudah berjalan.

Jangan membuat "Deployment baru", karena itu menghasilkan URL lain.

## Bila ada masalah

| Gejala | Penyebab dan solusi |
|---|---|
| "Kunci Admin salah" | Jalankan fungsi `tampilkanKunciAdmin` di editor skrip, lalu salin ulang kuncinya. |
| Kunci admin tersebar | Jalankan fungsi `gantiKunciAdmin`, lalu isi kunci baru di Pengaturan aplikasi. |
| Peserta melihat "Kegiatan tidak ditemukan" | Penyelenggara belum menekan **Simpan** atau **Buat Link** setelah membuat kegiatan. |
| Setelah skrip diubah, perubahan tidak berlaku | Klik **Terapkan > Kelola deployment**, ikon pensil, pilih **Versi baru**, lalu **Terapkan**. URL tetap sama. |

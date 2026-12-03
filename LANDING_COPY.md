# LesKita — Draft Copy Landing Page

Status: draft v1, sudah terpasang di `src/app/page.tsx`.
Semua teks di bawah ini persis dengan yang tampil di halaman `/`.
Bagian yang bertanda **[dari database]** diambil dari tabel `plans`, bukan teks statis.

Halaman & slug:
- `/` — landing page
- `/login` — masuk guru & admin
- `/ortu` — portal orang tua
- `/parent` — redirect ke `/ortu`

Tiap kartu fitur (bagian 4) punya mockup UI kecil di atas judulnya, dan ada mockup menu aplikasi di bagian 6.

---

## 1. Header

Logo: `logo-horizontal.svg`

Menu (desktop):
- Fitur
- Cara kerja
- Harga
- FAQ

Tombol:
- Portal Orang Tua
- Masuk →

---

## 2. Hero

Badge:
> Untuk lembaga les & guru privat

Headline:
> Kelola les tanpa ribet, **tagihan rapi.**

Subheadline:
> Jadwal, absensi, tagihan, dan laporan belajar dalam satu dashboard.
> Rekapnya otomatis, orang tua bisa cek sendiri kapan saja.

Tombol:
- **Masuk ke Dashboard →**
- Lihat fitur

Poin kepercayaan:
- Berbasis web, tanpa instal
- Data tiap lembaga terpisah
- Invoice PDF & WhatsApp

Mockup dashboard (teks di dalam gambar):
- Dashboard guru
- Sesi minggu ini — **8** — 2 sesi hari ini
- Belum dibayar — **3** — 1 jatuh tempo besok
- Jadwal hari ini
  - 15.30 — Rani · Matematika — Kelas A
  - 17.00 — Bagas · Fisika — Online
- Tagihan Oktober siap dikirim — 4 invoice · unduh PDF atau kirim WA
- Orang tua terima tagihan

---

## 3. Bagian masalah

Judul:
> Kalau ini terasa familiar, waktunya pindah

Sub:
> Tiga hal ini yang paling sering bikin administrasi les jalan di tempat.

Kartu 1:
> **Rekap di buku dan Excel**
> Presensi dan pembayaran dicatat di tempat berbeda, lalu dijumlah manual tiap akhir bulan.

Kartu 2:
> **Tagihan tenggelam di chat**
> Ingat-tagihan lewat WhatsApp pribadi. Ada yang terlewat, ada yang lupa dicatat.

Kartu 3:
> **Orang tua tanya terus**
> Jadwal, sisa tagihan, dan progres anak ditanyakan satu per satu ke guru.

---

## 4. Fitur

Label: FITUR

Judul:
> Semua yang dipakai setiap hari, ada di satu tempat

Sub:
> Bukan puluhan menu yang jarang dibuka. Hanya yang benar-benar dipakai untuk menjalankan les.

1. **Jadwal yang tidak bentrok**
   Kelola sesi per kelas atau per siswa. Atur jadwal berulang mingguan sekali, sesi berikutnya dibuat otomatis.
2. **Absensi sekali klik**
   Tandai hadir, absen berbayar, atau absen bebas biaya. Jumlah pertemuan langsung terhitung.
3. **Tagihan otomatis**
   Nominal dihitung dari sesi atau tarif bulanan siswa. Jatuh tempo dan status bayar terpantau.
4. **Invoice PDF & WhatsApp**
   Setiap tagihan bisa diunduh sebagai invoice atau dikirim ke wali lewat tautan WhatsApp.
5. **Laporan belajar**
   Catat materi, progres, PR, dan nilai. Publish ke orang tua saat sudah siap dibaca.
6. **Portal orang tua**
   Orang tua cek tagihan dan laporan anak sendiri lewat halaman portal, tanpa perlu chat guru.

Baris tambahan:
- Data tiap lembaga terpisah
- Kelola guru & paket
- Riwayat perubahan data
- Arsip siswa & kelas

---

## 5. Cara kerja

Label: CARA KERJA

Judul:
> Mulai tanpa pindah aplikasi

Sub:
> Tidak ada instalasi dan tidak ada data lama yang harus diimpor dulu.

Langkah 1:
> **Masuk ke workspace**
> Admin membuatkan akun untuk lembaga Anda. Login, dan workspace langsung siap dipakai.

Langkah 2:
> **Isi siswa & jadwal**
> Tambahkan siswa, kelas, dan jadwal rutin. Tarif dan jatuh tempo diatur sekali saja.

Langkah 3:
> **Jalankan harian**
> Absen sesi, kirim tagihan, publish laporan. Semua rekap terbentuk tanpa hitung manual.

---

## 6. Menu aplikasi

Label: MENU

Judul:
> Menu yang mengikuti cara kerja les

Sub:
> Tidak perlu menghafal istilah baru. Susunannya sama dengan urutan kerja harian: jadwal, absen, tagih, lapor.

Grup menu (kartu kanan):
1. **Rutinitas harian** — Dashboard · Jadwal · Absensi
   Buka hari ini, lihat sesi yang harus jalan, lalu absen selesai mengajar.
2. **Data belajar** — Siswa · Kelas · Laporan
   Semua riwayat siswa, anggota kelas, dan laporan tersimpan di satu tempat.
3. **Uang masuk** — Tagihan · Invoice
   Tagihan terbentuk dari data sesi dan tarif, bukan dari hitungan ulang.
4. **Pengaturan** — Profil · Workspace · Paket
   Atur tarif default, jatuh tempo, dan identitas lembaga sekali saja.

Mockup jendela aplikasi (kiri):
- Sidebar: Dashboard (aktif) · Siswa · Jadwal · Absensi · Kelas · Tagihan · Laporan · Pengaturan
- Konten: pencarian siswa, notifikasi, 3 kartu statistik (Siswa aktif, Sesi hari ini, Belum bayar), tabel "Tagihan terbaru" dengan status Lunas / Belum

## 7. Perbandingan

Label: PERBANDINGAN

Judul:
> Beda cara kerja, beda hasil akhir bulan

Kolom kiri — **Cara lama**:
- Presensi di buku, rekap ulang di Excel
- Tagihan bergantung pada ingatan
- Laporan disusun manual tiap siswa
- Cari data harus buka banyak file
- Pemasukan dihitung ulang akhir bulan

Kolom kanan — **Dengan LesKita**:
- Presensi tersimpan per sesi
- Tagihan terbentuk dari sesi dan tarif
- Laporan tersimpan rapi per siswa
- Cari data dalam satu dashboard
- Rekap langsung dari data yang sama

---

## 8. Harga

Label: HARGA

Judul:
> Bayar sesuai ukuran lembaga

Sub:
> Batas siswa dan fitur tiap paket mengikuti kebutuhan lembaga. Aktivasinya lewat admin.

**[dari database]** Nama paket, harga, dan batas siswa diambil dari tabel `plans`.
Baris fitur tiap kartu:
- Maksimal {student_limit} siswa *(selalu tampil)*
- Jadwal, absensi, tagihan *(selalu tampil)*
- Notifikasi WhatsApp *(tampil aktif jika `features.whatsapp` = true)*
- Custom branding *(tampil aktif jika `features.branding` = true)*

Label harga:
- Harga 0 → **Gratis**
- Harga > 0 → **Rp X.XXX / bulan**

Tombol kartu:
> Masuk untuk memilih

Badge pada kartu kedua (jika ada lebih dari satu paket):
> Cocok untuk memulai

Catatan bawah:
> Aktivasi paket dilakukan oleh admin lembaga melalui dashboard.

Kartu fallback (jika belum ada paket di database):
> **Paket menyesuaikan lembaga Anda**
> Admin menyiapkan paket dan batas siswa sesuai jumlah murid. Hubungi admin untuk aktivasi.
> Tombol: Masuk ke Dashboard →

---

## 9. FAQ

Label: FAQ

Judul:
> Pertanyaan yang sering muncul

1. **Apakah aplikasinya perlu diinstal?**
   Tidak. LesKita berjalan di browser, baik di laptop maupun HP. Cukup buka alamatnya lalu login.
2. **Bagaimana cara mendapatkan akun?**
   Akun dibuatkan oleh admin lembaga. Setelah itu guru dan pengelola masuk lewat halaman Masuk yang sama.
3. **Admin dan guru masuk lewat pintu yang sama?**
   Ya. Satu halaman masuk untuk semua. Setelah login, dashboard menyesuaikan peran akun: admin melihat konsol lembaga, guru melihat workspace kelas.
4. **Bagaimana orang tua memeriksa tagihan?**
   Orang tua membuka portal orang tua lalu memasukkan email wali yang terdaftar di data siswa. Tagihan dan laporan yang sudah dipublish langsung tampil.
5. **Apakah data tiap lembaga tercampur?**
   Tidak. Setiap lembaga punya ruang data sendiri, dan aturan akses di database membatasi siapa yang boleh membaca atau mengubah data.
6. **Bisakah tagihan dikirim lewat WhatsApp?**
   Bisa. Setiap tagihan punya tautan WhatsApp berisi pesan siap kirim untuk wali, dan invoice-nya bisa diunduh sebagai PDF.

---

## 10. CTA penutup

Judul:
> Siap rapikan administrasi les Anda?

Sub:
> Mulai dari satu workspace, satu dashboard. Tanpa pindah aplikasi, tanpa rekap ulang.

Tombol:
- **Masuk ke Dashboard →**
- Saya orang tua

---

## 11. Footer

Tagline:
> Aplikasi manajemen lembaga les: jadwal, absensi, tagihan, dan laporan belajar dalam satu dashboard.

Kolom **Produk**: Fitur · Cara kerja · Harga
Kolom **Akses**: Masuk guru & admin · Portal orang tua
Kolom **Bantuan**: FAQ · Lupa password

Bawah:
> © {tahun} LesKita. Semua hak dilindungi.
> Dibuat untuk lembaga les di Indonesia.

---

## 12. Alternatif headline (untuk uji A/B)

1. Tagihan les rapi, jadwal tidak bentrok.
2. Satu dashboard untuk semua urusan les.
3. Berhenti rekap manual. Mulai ajar saja.
4. Les makin rapi tanpa nambah kerjaan.

## 13. Yang sengaja tidak dipakai

Supaya bisa ditambahkan kalau datanya sudah ada:

- **Testimoni pelanggan** — belum ada kutipan asli. Jangan pakai nama/nomor palsu.
- **Jumlah pengguna** ("dipercaya 100+ lembaga") — belum ada angka yang bisa dibuktikan.
- **Rating bintang** — belum ada sumber ulasan.
- **Logo klien / sekolah** — belum ada izin pemakaian.
- **Hitungan penghematan waktu** ("hemat 5 jam/minggu") — belum diukur.

Kalau salah satu di atas sudah tersedia datanya, kirim isinya dan saya masukkan ke section yang sesuai.

## 14. Catatan kecil yang masih terbuka

- Tombol **"Hubungi Admin"** di halaman `/login` masih mengarah ke `#` (belum ada kontak).
- Panel kiri `/login` masih menulis **"Dipercaya oleh 100+ lembaga"** — kalau belum terverifikasi, sebaiknya diganti.

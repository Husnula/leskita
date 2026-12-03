# LesKita — Draft Copy Landing Page

Status: draft v2. Posisi produk: **aplikasi untuk guru les privat** (privat personal dan kelompok kecil 2–3 murid), bukan untuk lembaga.
Bagian bertanda **[dari database]** diambil dari tabel `plans`.

Halaman & slug:
- `/` — landing page
- `/login` — masuk guru
- `/ortu` — portal orang tua
- `/parent` — redirect ke `/ortu`

Link kontak (dipakai semua tombol "Coba gratis", "Pilih paket", dan "Hubungi Admin"):
`https://wa.me/62XXXXXXXXXX?text=Halo%2C%20saya%20mau%20coba%20gratis%20LesKita`

Istilah yang dihindari: "lembaga", "workspace", "publish". Pakai "guru", "akun", "bagikan".

---

## 1. Header

Logo: `logo-horizontal.svg`

Menu (desktop): Fitur · Cara kerja · Harga · FAQ

Tombol:
- Portal Orang Tua (teks)
- Masuk (outline)
- **Coba Gratis** (hijau, tombol utama)

---

## 2. Hero

Badge:
> Untuk guru les privat

Headline:
> Kelola les tanpa ribet, **tagihan rapi.**

Subheadline:
> Jadwal, absensi, tagihan, dan laporan belajar murid privat Anda dalam satu dashboard.
> Rekapnya otomatis, orang tua bisa cek sendiri kapan saja.

Tombol:
- **Coba gratis 7 hari →**
- Lihat fitur

Teks kecil di bawah tombol:
> Gratis 7 hari, maksimal 5 siswa. Tanpa biaya awal.

Poin kepercayaan (satu baris, `flex flex-wrap`):
- Berbasis web, tanpa instal
- Data murid Anda terpisah dari guru lain
- Invoice PDF & WhatsApp

Mockup dashboard (teks di dalam gambar):
- Dashboard guru
- Sesi minggu ini — **8** — 2 sesi hari ini
- Belum dibayar — **3** — 1 jatuh tempo besok
- Jadwal hari ini
  - 15.30 — Rani · Matematika — Privat
  - 17.00 — Bagas & Nadia · Fisika — Kelompok
- Tagihan Oktober siap dikirim — 4 invoice · unduh PDF atau kirim WA
- Orang tua terima tagihan

Catatan UI: lingkaran hijau kosong di pojok kanan atas mockup diisi inisial atau dihapus.

---

## 3. Bagian masalah

Label: MASALAH

Judul:
> Kalau ini terasa familiar, saatnya dirapikan

Sub:
> Tiga hal ini yang paling sering bikin administrasi les jalan di tempat.

Kartu 1:
> **Rekap di buku dan Excel**
> Presensi dan pembayaran dicatat di tempat berbeda, lalu dijumlah manual tiap akhir bulan.

Kartu 2:
> **Tagihan tenggelam di chat**
> Menagih lewat WhatsApp pribadi. Ada yang terlewat, ada yang lupa dicatat.

Kartu 3:
> **Orang tua tanya terus**
> Jadwal, sisa tagihan, dan progres anak ditanyakan satu per satu ke guru.

---

## 4. Fitur

Label: FITUR

Judul:
> Semua yang dipakai setiap hari, ada di satu tempat

Sub:
> Bukan puluhan menu yang jarang dibuka. Hanya yang benar-benar dipakai untuk mengajar les.

1. **Jadwal berulang otomatis**
   Atur jadwal mingguan sekali, untuk murid privat maupun kelas kelompok kecil. Sesi berikutnya dibuat otomatis.
   *(Kalau nanti ada deteksi jadwal bentrok, judul boleh kembali ke "Jadwal yang tidak bentrok".)*
2. **Absensi sekali klik**
   Tandai hadir atau absen, lalu tentukan apakah sesi itu tetap ditagih. Jumlah pertemuan langsung terhitung.
   Mockup: label tombol "Hadir / Izin / Absen", bukan "H / A / B".
3. **Tagihan otomatis**
   Nominal dihitung dari sesi atau tarif bulanan, diatur per murid. Jatuh tempo dan status bayar terpantau.
4. **Invoice PDF & WhatsApp**
   Setiap tagihan bisa diunduh sebagai invoice atau dikirim ke orang tua lewat tautan WhatsApp.
5. **Laporan belajar**
   Catat materi, progres, PR, dan nilai. Bagikan ke orang tua saat sudah siap dibaca.
6. **Portal orang tua**
   Orang tua cek tagihan dan laporan anak sendiri lewat halaman portal, tanpa perlu chat guru.

Baris tambahan:
- Privat & kelas kelompok kecil
- Data murid terpisah per guru
- Riwayat perubahan data
- Arsip siswa & kelas

Catatan UI: tinggi mockup tiap kartu sama (`h-44 overflow-hidden`) dengan gradient fade di bawah.

---

## 5. Cara kerja

Label: CARA KERJA

Judul:
> Mulai tanpa pindah aplikasi

Sub:
> Tidak perlu instal, tidak perlu impor data lama.

Langkah 1:
> **Hubungi kami**
> Kirim pesan WhatsApp, kami siapkan akun Anda. Login, lalu langsung pakai.

Langkah 2:
> **Isi siswa & jadwal**
> Tambahkan siswa, kelas, dan jadwal rutin. Tarif dan jatuh tempo diatur sekali saja.

Langkah 3:
> **Jalankan harian**
> Absen sesi, kirim tagihan, bagikan laporan. Semua rekap terbentuk tanpa hitung manual.

---

## 6. Menu aplikasi

Label: MENU

Judul:
> Menu yang mengikuti cara kerja les

Sub:
> Menu disusun mengikuti kerja harian: jadwal, absen, tagih, lapor.

Grup menu (kartu kanan), disesuaikan dengan sidebar aplikasi yang sebenarnya:
1. **Rutinitas harian** — Home · Jadwal · Absensi
   Buka hari ini, lihat sesi yang harus jalan, lalu absen selesai mengajar.
2. **Data belajar** — Siswa · Kelas · Laporan
   Semua riwayat siswa, anggota kelas, dan laporan tersimpan di satu tempat.
3. **Uang masuk** — Tagihan & invoice
   Tagihan terbentuk dari data sesi dan tarif, bukan dari hitungan ulang.
4. **Akun** — Profil · Tarif default · Template WhatsApp
   Atur tarif, jatuh tempo, dan petunjuk pembayaran sekali saja.

Mockup jendela aplikasi (kiri), urutan sidebar harus sama dengan aplikasi:
- Sidebar: Home (aktif) · Siswa · Kelas · Jadwal · Absensi · Laporan · Tagihan · Akun
- Label di bawah logo: "Panel Guru"
- Konten: pencarian siswa, notifikasi, 3 kartu statistik (Siswa aktif, Sesi hari ini, Belum bayar), tabel "Tagihan terbaru" dengan status Lunas / Belum

Catatan UI: label abu-abu "HOME · JADWAL · ABSENSI" naikkan ke `text-slate-600`.

---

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
> Coba gratis dulu, bayar kalau cocok

Sub:
> Seminggu pertama gratis untuk beberapa siswa. Setelah itu pilih paket sesuai jumlah siswa Anda.

**[dari database]** Nama paket, harga, dan batas siswa diambil dari tabel `plans` (kolom `monthly_price`, `student_limit`, `features`).

Tata letak: dua kartu berdampingan (`grid gap-6 sm:grid-cols-2 max-w-3xl mx-auto`). Paket Enterprise tidak ditampilkan di landing.

Baris fitur tiap kartu:
- Maksimal {student_limit} siswa *(selalu tampil)*
- Jadwal, absensi, tagihan *(selalu tampil)*
- Aktif {features.trial_days} hari *(tampil jika `features.trial_days` ada)*
- Pengingat WhatsApp otomatis *(tampil aktif jika `features.whatsapp` = true)*
- Custom branding *(tampil aktif jika `features.branding` = true)*

Label harga:
- `monthly_price` = 0 dan ada `trial_days` → **Gratis** / {trial_days} hari
- `monthly_price` = 0 tanpa `trial_days` → **Gratis**
- `monthly_price` > 0 → **Rp X.XXX / bulan**

Tombol kartu:
- Paket coba: **Mulai coba gratis**
- Paket berbayar: **Pilih paket ini**
- Keduanya ke link WhatsApp di atas.

Badge kartu pertama (paket coba):
> Mulai dari sini

Catatan bawah:
> Aktivasi paket lewat WhatsApp dengan tim LesKita.

Kartu fallback (jika belum ada paket di database):
> **Mulai dengan masa coba gratis**
> Kami siapkan akun Anda dan batas siswa sesuai kebutuhan. Hubungi kami lewat WhatsApp.
> Tombol: Coba gratis 7 hari →

---

## 9. FAQ

Label: FAQ

Judul:
> Pertanyaan yang sering muncul

1. **Apakah aplikasinya perlu diinstal?**
   Tidak. LesKita berjalan di browser, baik di laptop maupun HP. Cukup buka alamatnya lalu login.
2. **Bagaimana cara mendapatkan akun?**
   Hubungi kami lewat WhatsApp. Kami siapkan akun Anda, lalu Anda masuk lewat halaman Masuk.
3. **Apa yang terjadi setelah masa coba 7 hari habis?**
   Data Anda tetap tersimpan. Untuk menambah data baru, pilih paket yang sesuai.
   *(Konfirmasi dulu: ini mengasumsikan akun jadi mode baca saja setelah trial. Sesuaikan dengan perilaku aplikasi.)*
4. **Apakah bisa untuk les kelompok?**
   Bisa. Selain murid privat, Anda bisa membuat kelas kelompok kecil, misalnya 2–3 murid, dengan tarif diatur per murid.
5. **Bagaimana orang tua memeriksa tagihan?**
   Orang tua membuka portal orang tua lalu memasukkan email wali yang terdaftar di data siswa. Tagihan dan laporan yang sudah dibagikan langsung tampil.
6. **Apakah data murid saya bercampur dengan guru lain?**
   Tidak. Setiap guru punya ruang data sendiri, dan aturan akses di database membatasi siapa yang boleh membaca atau mengubah data.
7. **Bisakah tagihan dikirim lewat WhatsApp?**
   Bisa. Setiap tagihan punya tautan WhatsApp berisi pesan siap kirim untuk orang tua, dan invoice-nya bisa diunduh sebagai PDF.

Pertanyaan lama "Admin dan guru masuk lewat pintu yang sama?" dihapus. Itu urusan internal, tidak relevan bagi calon pelanggan.

---

## 10. CTA penutup

Judul:
> Siap rapikan administrasi les Anda?

Sub:
> Coba seminggu gratis dengan beberapa siswa. Tanpa pindah aplikasi, tanpa rekap ulang.

Tombol:
- **Coba gratis 7 hari →**
- Saya orang tua

---

## 11. Footer

Tagline:
> Aplikasi manajemen les privat: jadwal, absensi, tagihan, dan laporan belajar dalam satu dashboard.

Kolom **Produk**: Fitur · Cara kerja · Harga
Kolom **Akses**: Masuk guru · Portal orang tua
Kolom **Bantuan**: FAQ · Hubungi kami · Lupa password

Bawah:
> © {tahun} LesKita. Semua hak dilindungi.
> Dibuat untuk guru les privat di Indonesia.

---

## 12. Alternatif headline (untuk uji A/B)

1. Tagihan les rapi, jadwal tidak bentrok.
2. Satu dashboard untuk semua urusan les.
3. Berhenti rekap manual. Mulai ajar saja.
4. Les makin rapi tanpa nambah kerjaan.

## 13. Yang sengaja tidak dipakai

Supaya bisa ditambahkan kalau datanya sudah ada:

- **Testimoni pelanggan** — belum ada kutipan asli. Jangan pakai nama/nomor palsu.
- **Jumlah pengguna** ("dipercaya 100+ guru") — belum ada angka yang bisa dibuktikan.
- **Rating bintang** — belum ada sumber ulasan.
- **Logo klien / sekolah** — belum ada izin pemakaian.
- **Hitungan penghematan waktu** ("hemat 5 jam/minggu") — belum diukur.

## 14. Catatan yang masih terbuka

- `/login`: tombol **"Hubungi Admin"** masih ke `#`. Arahkan ke link WhatsApp di atas dan ganti teksnya jadi "Hubungi kami".
- `/login`: panel kiri masih menulis **"Dipercaya oleh 100+ lembaga"**. Hapus, ganti "Jadwal, tagihan, dan laporan les dalam satu tempat."
- Label bahasa Inggris di dalam aplikasi: **"Teacher Panel"** → "Panel Guru", **"Main Menu"** → "Menu", tombol **"Parent"** di header → "Portal Orang Tua".
- Sidebar mockup di landing harus sama dengan sidebar aplikasi: Home, Siswa, Kelas, Jadwal, Absensi, Laporan, Tagihan, Akun.
- Halaman Siswa kosong hanya bilang "Tidak ada data". Ganti dengan ajakan: "Belum ada siswa. Tambahkan siswa pertama Anda" plus tombol Tambah Siswa.

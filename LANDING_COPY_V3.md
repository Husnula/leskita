# LesKita - Draft Copy Landing Page (v3)

Status: draft v3 (disesuaikan dengan fitur aplikasi terbaru).
Posisi produk: **aplikasi untuk guru les privat** (privat personal dan kelompok kecil), bukan untuk lembaga.
Istilah yang dihindari: "lembaga", "workspace", "publish". Pakai "guru", "akun", "bagikan".

Halaman & slug:
- `/` : landing page
- `/login` : masuk guru
- `/ortu` : portal orang tua
- `/parent` : redirect ke `/ortu`

Link kontak WhatsApp (`WHATSAPP_URL`):
`https://wa.me/{NEXT_PUBLIC_WHATSAPP_NUMBER}?text=Halo%2C%20saya%20mau%20coba%20gratis%20LesKita`

---

## 1. Header

Logo: `logo-horizontal.svg`

Menu (desktop): Fitur · Cara kerja · Harga · FAQ

Tombol:
- Portal Orang Tua (teks, `/ortu`)
- Masuk (outline, `/login`)
- **Coba Gratis** (hijau, tombol utama -> `WHATSAPP_URL`)

---

## 2. Hero

Badge:
> Untuk guru les privat

Headline:
> Kelola les tanpa ribet, **tagihan rapi.**

Subheadline:
> Jadwal, absensi, tarif, tagihan, dan laporan belajar murid privat Anda dalam satu dashboard.
> Absen sesi langsung terhitung ke tagihan, orang tua bisa cek sendiri kapan saja.

Tombol:
- **Coba gratis 7 hari** -> `WHATSAPP_URL`
- Lihat fitur (`#fitur`)

Teks kecil di bawah tombol:
> Gratis 7 hari, maksimal 5 siswa. Tanpa biaya awal.

Poin kepercayaan (satu baris, `flex flex-wrap`):
- Berbasis web, tanpa instal
- Data murid Anda terpisah dari guru lain
- Invoice PDF & WhatsApp

Mockup dashboard (kanan):
- Header: `LesKita` / `Dashboard guru` + inisial `HS`
- Kartu ringkas:
  - `Sesi minggu ini` : **8** (`2 sesi hari ini`)
  - `Belum dibayar` : **3** (`1 jatuh tempo besok`)
- `Jadwal hari ini`:
  - `15.30` : `Rani · Matematika` (`Privat`)
  - `17.00` : `Bagas & Nadia · Fisika` (`Kelompok`)
- Bar bawah: `Tagihan Oktober siap dikirim` (`4 invoice · unduh PDF atau kirim WA`)
- Pill melayang: `Orang tua terima tagihan`

---

## 3. Bagian Masalah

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

1. **Jadwal anti bentrok & berulang**
   Atur jadwal tetap mingguan sekali, untuk murid privat maupun kelas kelompok. Pertemuan otomatis dibuat, bentrok jam langsung terdeteksi, dan di HP tampil rapi per hari.
2. **Absensi langsung jadi tagihan**
   Klik Hadir atau Absen (Tagih/Gratis). Sesi otomatis selesai siap isi laporan, dan murid bertarif per sesi langsung masuk ke daftar Tagihan tanpa buat manual.
3. **Template tarif & patungan grup**
   Simpan tarif bulanan atau per sesi sekali saja, lalu pilih saat tambah siswa. Mendukung tarif per anak maupun patungan dibagi rata untuk kelas kelompok.
4. **Invoice PDF & WhatsApp**
   Tagihan bulanan bisa di-generate sekaligus. Setiap tagihan punya tautan kirim WhatsApp siap pakai dan invoice/kwitansi PDF terpisah.
5. **Laporan belajar**
   Catat materi, progres, PR, dan nilai dari sesi yang sudah selesai. Bagikan ke orang tua saat siap dibaca.
6. **Portal orang tua**
   Orang tua cek tagihan, status bayar, jadwal, dan laporan anak sendiri lewat `/ortu`, tanpa perlu chat guru satu per satu.

Baris tambahan:
- Privat & kelas kelompok
- Tampilan jadwal HP ala kalender harian
- Data murid terpisah per guru
- Riwayat perubahan data

---

## 5. Cara Kerja

Label: CARA KERJA

Judul:
> Mulai tanpa pindah aplikasi

Sub:
> Tidak perlu instal, tidak perlu impor data lama.

Langkah 1:
> **Hubungi kami**
> Kirim pesan WhatsApp, kami siapkan akun Anda. Login, lalu langsung pakai.

Langkah 2:
> **Atur tarif, siswa & jadwal**
> Simpan template tarif, tambahkan murid atau kelas kelompok, lalu pasang jadwal tetap mingguan.

Langkah 3:
> **Absen & kirim tagihan**
> Tandai hadir selesai mengajar. Tagihan per sesi terhitung otomatis, tinggal kirim via WhatsApp atau unduh PDF.

---

## 6. Menu Aplikasi

Label: MENU

Judul:
> Menu yang mengikuti cara kerja les

Sub:
> Menu disusun mengikuti kerja harian: atur tarif, jadwalkan, absen, tagih, lapor.

Sidebar mockup (kiri) sesuai aplikasi terbaru (9 menu):
- `Home` (aktif) · `Siswa` · `Kelas` · `Jadwal` · `Absensi` · `Tarif` · `Laporan` · `Tagihan` · `Akun`
- Label di bawah logo: `Panel Guru`

Empat grup menu (kanan):
1. **Rutinitas harian** (`Home · Jadwal · Absensi`)
   Buka hari ini, lihat agenda harian di HP atau pekan ini di desktop, lalu absen selesai mengajar.
2. **Data belajar** (`Siswa · Kelas · Laporan`)
   Kelola murid privat, anggota kelas kelompok, kuota siswa, dan laporan belajar dalam satu tempat.
3. **Tarif & tagihan** (`Tarif · Tagihan`)
   Simpan template tarif per sesi atau bulanan. Tagihan terbentuk otomatis dari absensi dan jatuh tempo.
4. **Akun** (`Profil · Pembayaran · Template WA`)
   Atur petunjuk transfer, tanggal jatuh tempo default, dan template pesan WhatsApp sekali saja.

---

## 7. Perbandingan

Label: PERBANDINGAN

Judul:
> Beda cara kerja, beda hasil akhir bulan

Kolom kiri (Cara lama):
- Presensi di buku, rekap ulang di Excel
- Tagihan bergantung pada ingatan
- Laporan disusun manual tiap siswa
- Cari data harus buka banyak file
- Pemasukan dihitung ulang akhir bulan

Kolom kanan (Dengan LesKita):
- Presensi tersimpan per sesi & langsung masuk tagihan
- Jadwal tetap otomatis & cegah bentrok jam
- Laporan tersimpan rapi per siswa
- Cari data dalam satu dashboard
- Rekap langsung dari data yang sama

---

## 8. Harga

Label: HARGA

Judul:
> Coba gratis dulu, bayar kalau cocok

Sub:
> Seminggu pertama gratis untuk beberapa siswa. Setelah itu pilih paket sesuai jumlah siswa aktif Anda.

Kartu 1 (**Coba Gratis** — badge `Mulai dari sini`):
- Harga: **Gratis** / 7 hari
- Fitur:
  - Maksimal 5 siswa aktif
  - Jadwal, absensi, dan tagihan
  - Laporan belajar & portal orang tua
  - Aktif 7 hari
- Tombol: **Mulai coba gratis** -> `WHATSAPP_URL`

Kartu 2 (**Pro**):
- Harga: **Rp 9.000** / bulan
- Fitur:
  - Maksimal 30 siswa aktif
  - Jadwal, absensi, dan tagihan
  - Invoice PDF & kirim via WhatsApp
  - Laporan belajar & portal orang tua
  - Aktif penuh selama berlangganan
- Tombol: **Pilih paket ini** -> `WHATSAPP_URL`

Catatan bawah:
> Aktivasi paket lewat WhatsApp dengan tim LesKita.
> Siswa aktif lebih dari 30? Tambah kuota **Rp 3.000 / bulan per 10 siswa**. Hubungi kami

---

## 9. FAQ

Label: FAQ

Judul:
> Pertanyaan yang sering muncul

1. **Apakah aplikasinya perlu diinstal?**
   Tidak. LesKita berjalan di browser, baik di laptop maupun HP. Cukup buka alamatnya lalu login.
2. **Bagaimana cara mendapatkan akun?**
   Hubungi kami lewat WhatsApp. Kami siapkan akun Anda, lalu Anda masuk lewat halaman Masuk.
3. **Apa yang terjadi setelah masa coba 7 hari atau langganan habis?**
   Data Anda tetap tersimpan dan tetap bisa dilihat. Akun masuk ke mode baca saja sampai paket diaktifkan kembali lewat tim LesKita.
4. **Apakah bisa untuk les kelompok dan tarif patungan?**
   Bisa. Anda dapat membuat kelas kelompok, lalu memilih tarif per anak atau patungan (nominal dibagi rata ke anggota aktif kelas).
5. **Apakah absensi langsung terhitung ke tagihan?**
   Ya. Untuk murid bertarif per sesi, menandai Hadir atau Absen (Tagih) langsung memperbarui tagihan bulan berjalan di menu Tagihan. Untuk murid bulanan, gunakan tombol Auto-Generate.
6. **Bagaimana orang tua memeriksa tagihan dan laporan?**
   Orang tua membuka portal orang tua (`/ortu`) lalu memasukkan email wali yang terdaftar di data siswa. Tagihan dan laporan yang sudah dibagikan langsung tampil.
7. **Apakah data murid saya bercampur dengan guru lain?**
   Tidak. Setiap guru punya ruang data sendiri, dan aturan akses di database membatasi siapa yang boleh membaca atau mengubah data.

---

## 10. CTA Penutup

Judul:
> Siap rapikan administrasi les Anda?

Sub:
> Coba seminggu gratis dengan beberapa siswa. Tanpa pindah aplikasi, tanpa rekap ulang.

Tombol:
- **Coba gratis 7 hari** -> `WHATSAPP_URL`
- Saya orang tua -> `/ortu`

---

## 11. Footer

Tagline:
> Aplikasi manajemen les privat: jadwal, absensi, tarif, tagihan, dan laporan belajar dalam satu dashboard.

Kolom **Produk**: Fitur · Cara kerja · Harga
Kolom **Akses**: Masuk guru · Portal orang tua
Kolom **Bantuan**: FAQ · Hubungi kami · Lupa password

Bawah:
> © {tahun} LesKita. Semua hak dilindungi.
> Dibuat untuk guru les privat di Indonesia.

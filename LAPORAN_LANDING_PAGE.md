# Laporan Pembaruan Landing Page & Aplikasi LesKita

Tanggal: 2026-12-02  
Sumber copy: `LANDING_COPY_V2.md`  
Target domain: `https://leskita.web.id`

---

## 1. Ringkasan Tugas

Pembaruan dilakukan untuk menyelaraskan landing page, halaman login, dan label di dalam aplikasi dengan posisi produk **LesKita sebagai aplikasi manajemen les untuk guru les privat** (privat personal dan kelompok kecil 2-3 murid), menggantikan istilah "lembaga", "workspace", dan "publish" menjadi "guru", "akun", dan "bagikan".

---

## 2. Daftar Perubahan yang Diterapkan

### A. Konstanta Kontak WhatsApp
- **Dibuat:** `src/lib/constants.ts`
  - Mengekspor `WHATSAPP_URL` dari `process.env.NEXT_PUBLIC_WHATSAPP_NUMBER` dengan pesan awal URL-encoded `"Halo, saya mau coba gratis LesKita"`.
- **Dihapus:** `src/components/landing/contact.ts` (digantikan oleh `WHATSAPP_URL`).

### B. Komponen Landing (`src/components/landing/`)
- `SiteHeader.tsx`: tombol utama hijau `Coba Gratis` diarahkan ke `WHATSAPP_URL`, `Masuk` (outline) ke `/login`, `Portal Orang Tua` (teks) ke `/ortu`.
- `Hero.tsx`: CTA `Coba gratis 7 hari` diarahkan ke `WHATSAPP_URL`, badge `Untuk guru les privat`, poin kepercayaan satu baris, mockup jadwal Rani (`Privat`) dan Bagas & Nadia (`Kelompok`), serta inisial `HS` pada avatar pojok kanan atas mockup.
- `PainSection.tsx`: label `MASALAH`, judul, subjudul `text-balance`, dan kartu `Tagihan tenggelam di chat`.
- `Features.tsx`: 6 kartu fitur + baris tambahan sesuai `LANDING_COPY_V2.md`, seluruh mockup memakai tinggi seragam (`h-44 overflow-hidden`) dengan gradient fade di bawah, dan mockup absensi memakai label `Hadir / Izin / Absen`.
- `HowItWorks.tsx`: langkah 1 `Hubungi kami`, langkah 2 `Isi siswa & jadwal`, langkah 3 `Jalankan harian`.
- `ProductShowcase.tsx`: sidebar mockup disamakan dengan aplikasi (`Home`, `Siswa`, `Kelas`, `Jadwal`, `Absensi`, `Laporan`, `Tagihan`, `Akun`), label `Panel Guru`, dan 4 grup menu sesuai copy v2.
- `Comparison.tsx`: menambahkan `text-balance` pada `h2`.
- `Pricing.tsx`:
  - Query ke tabel `plans` difilter `.eq("status", "ACTIVE")`, diurutkan `monthly_price` naik, dan mengecualikan paket `Enterprise`.
  - Tata letak 2 kartu berdampingan (`grid gap-6 sm:grid-cols-2 max-w-3xl mx-auto`).
  - Label harga: `Gratis` + `/ {trial_days} hari` untuk paket gratis dengan `features.trial_days`, dan `Rp X.XXX / bulan` (`formatRupiah`) untuk paket berbayar.
  - Badge `Mulai dari sini` dan tombol hijau penuh `Mulai coba gratis` pada paket gratis; tombol outline `Pilih paket ini` pada paket berbayar (keduanya ke `WHATSAPP_URL`).
  - Menangani error fetch atau data kosong dengan `FallbackPricingCard` (`Mulai dengan masa coba gratis` + tombol `Coba gratis 7 hari`).
  - Catatan bawah menggunakan `text-sm text-slate-600`.
- `FAQ.tsx`: 7 pertanyaan sesuai copy v2 (pertanyaan internal `Admin dan guru masuk lewat pintu yang sama?` dihapus), tetap mengekspor `faqs` `{ q, a }` untuk JSON-LD di `page.tsx`, pertanyaan `text-base`, jawaban `text-sm`, dan `h2` dengan `text-balance`.
- `FinalCTA.tsx`: judul dan subjudul `text-balance`, tombol `Coba gratis 7 hari` ke `WHATSAPP_URL`, dan `Saya orang tua` ke `/ortu`.
- `SiteFooter.tsx`: tagline guru les privat, kolom `Produk` / `Akses` (`Masuk guru`, `Portal orang tua`) / `Bantuan` (`FAQ`, `Hubungi kami` ke `WHATSAPP_URL`, `Lupa password`), dan teks bawah `text-sm text-slate-600`.

### C. Halaman Login, Root Layout & Dashboard
- `src/app/layout.tsx`: memastikan `<html lang="id">`.
- `src/app/login/page.tsx`: mengganti `Kelola lembaga les Anda...` menjadi `Kelola les privat Anda...`, mengganti `Dipercaya oleh 100+ lembaga` dengan `Jadwal, tagihan, dan laporan les dalam satu tempat.`, dan mengubah `Hubungi Admin` (`href="#"`) menjadi `Hubungi kami` ke `WHATSAPP_URL`.
- `src/app/dashboard/layout.tsx`: mengganti `TEACHER PANEL` menjadi `PANEL GURU`, `Main Menu` menjadi `Menu`, dan tombol header `Parent` menjadi `Portal Orang Tua`.
- `src/app/dashboard/page.tsx`: mengganti badge `Teacher Panel` menjadi `Panel Guru`.
- `src/app/dashboard/students/page.tsx`: memisahkan empty state menjadi dua kondisi (belum ada siswa + tombol `Tambah Siswa`, vs hasil pencarian/filter kosong).

---

## 3. Temuan Investigasi & Catatan Terbuka

1. **Penegakan Trial & Mode Baca Saja (`tenants.status = 'TRIAL'` / `trial_end < now()`):**
   - Belum ditegakkan di `src/lib/supabase/middleware.ts` maupun di policy RLS (`supabase/schema.sql` dan migrasi).
   - `src/app/api/cron/suspend-trials/route.ts` sudah mengubah `TRIAL` menjadi `SUSPENDED` saat `trial_end < now()`, tetapi pembatasan tulis (read-only) untuk akun `SUSPENDED` belum diterapkan.
2. **Alur Pendaftaran Mandiri:**
   - Tidak ada halaman registrasi publik, tetapi `src/app/dashboard/layout.tsx` masih memiliki fallback yang otomatis membuat baris `tenants` dan `profiles` jika user yang login belum memiliki profil.
3. **Kemunculan Kata `"lembaga"` yang Masih Tersisa di `src/`:**
   - `src/app/page.tsx` (baris 17, 31: metadata & JSON-LD)
   - `src/app/layout.tsx` (baris 9, 13: metadata root)
   - `src/app/dashboard/settings/page.tsx` (baris 95, 131, 133: subjudul & label input)
   - `src/app/dashboard/admin/page.tsx` (baris 91: `Total Lembaga`)
   - `src/app/dashboard/admin/teachers/page.tsx` (baris 184: `Manajemen Guru & Lembaga`)
4. **Konfigurasi Sebelum Rilis:**
   - Pastikan `NEXT_PUBLIC_WHATSAPP_NUMBER` diisi di `.env.local` dan environment deployment.
   - Pastikan di tabel `plans` Supabase hanya paket `Coba Gratis` dan `Pro` yang berstatus `ACTIVE` (selain `Enterprise`).

---

## 4. Hasil Verifikasi

- `npx tsc --noEmit`: lulus tanpa error.
- `npm run build`: kompilasi TypeScript dan Next.js production build (26 route) sukses.

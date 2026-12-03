# Cara pasang (Next.js App Router)

1. Salin ke `src/app/`:
   - `icon.svg`
   - `favicon.ico`
   - `apple-icon.png`
   - `opengraph-image.png`
   - `twitter-image.png`
   Next.js otomatis membuat tag favicon, og:image, dan twitter:image dari nama-nama file ini.
2. Salin ke `public/`:
   - `site.webmanifest`, `icon-192.png`, `icon-512.png`
3. Ganti isi metadata di `src/app/layout.tsx` dengan `snippet-layout.tsx`
   (gabungkan dengan metadata yang sudah ada kalau ada).
4. Hapus `src/app/favicon.ico` bawaan Next.js kalau masih ada (diganti file baru).
5. Deploy, lalu cek link preview di:
   - https://cards-dev.twitter.com/validator (atau tempel link di X/WhatsApp)
   - Facebook Sharing Debugger (untuk menyegarkan cache preview)

Catatan: file `logo-icon.svg`, `logo-horizontal.svg`, `logo-horizontal-white.svg` (dan PNG-nya)
dipakai di UI, misalnya menggantikan kotak "L" di halaman login. Versi putih untuk latar hijau gelap.

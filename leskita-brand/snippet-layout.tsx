// src/app/layout.tsx  (Next.js App Router)
// Taruh file di folder src/app/ :
//   icon.svg, favicon.ico, apple-icon.png, opengraph-image.png, twitter-image.png
// Next.js otomatis membuat tag <link> dan <meta og/twitter> dari nama file itu.
// Metadata di bawah melengkapi judul, deskripsi, dan URL dasar.

import type { Metadata } from "next";

export const metadata: Metadata = {
  metadataBase: new URL("https://leskita.pages.dev"),
  title: {
    default: "LesKita - Aplikasi Manajemen Lembaga Les",
    template: "%s | LesKita",
  },
  description:
    "Kelola jadwal, absensi, dan tagihan siswa lembaga les Anda dalam satu dashboard. Lebih rapi, lebih cepat, lebih profesional.",
  applicationName: "LesKita",
  manifest: "/site.webmanifest",
  openGraph: {
    type: "website",
    siteName: "LesKita",
    locale: "id_ID",
    title: "LesKita - Kelola les tanpa ribet, tagihan rapi",
    description:
      "Jadwal, absensi, dan tagihan siswa dalam satu dashboard.",
  },
  twitter: {
    card: "summary_large_image",
    title: "LesKita - Kelola les tanpa ribet, tagihan rapi",
    description:
      "Jadwal, absensi, dan tagihan siswa dalam satu dashboard.",
  },
};

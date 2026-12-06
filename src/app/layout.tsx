import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { UiFeedbackProvider } from "@/components/UiFeedback";
import { PwaProvider } from "@/components/PwaProvider";

export const viewport: Viewport = {
  themeColor: "#16a34a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://leskita.web.id"),
  title: {
    default: "LesKita - Aplikasi Manajemen Guru Les Privat",
    template: "%s | LesKita",
  },
  description:
    "Aplikasi manajemen les untuk guru privat: jadwal, absensi, tagihan otomatis, invoice PDF, laporan belajar, dan portal orang tua dalam satu dashboard. Coba gratis 7 hari.",
  applicationName: "LesKita",
  manifest: "/site.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "LesKita",
  },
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@latest/dist/tabler-icons.min.css" /></head>
      <body className="antialiased font-sans bg-surface text-ink">
        <ErrorBoundary>
          <UiFeedbackProvider>
            <PwaProvider>{children}</PwaProvider>
          </UiFeedbackProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}

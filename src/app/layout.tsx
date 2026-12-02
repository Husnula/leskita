import type { Metadata } from "next";
import "./globals.css";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { UiFeedbackProvider } from "@/components/UiFeedback";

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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@latest/dist/tabler-icons.min.css" /></head>
      <body className="antialiased font-sans bg-surface text-ink">
        <ErrorBoundary>
          <UiFeedbackProvider>{children}</UiFeedbackProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}

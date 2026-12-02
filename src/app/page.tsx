import type { Metadata } from "next";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { Hero } from "@/components/landing/Hero";
import { PainSection } from "@/components/landing/PainSection";
import { Features } from "@/components/landing/Features";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { ProductShowcase } from "@/components/landing/ProductShowcase";
import { Comparison } from "@/components/landing/Comparison";
import { Pricing } from "@/components/landing/Pricing";
import { FAQ, faqs } from "@/components/landing/FAQ";
import { FinalCTA } from "@/components/landing/FinalCTA";
import { SiteFooter } from "@/components/landing/SiteFooter";

const SITE_URL = "https://leskita.web.id";
const META_DESCRIPTION =
  "Aplikasi manajemen les untuk guru privat: jadwal, absensi, tagihan otomatis, invoice PDF, laporan belajar, dan portal orang tua dalam satu dashboard. Coba gratis 7 hari.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "LesKita - Kelola les tanpa ribet, tagihan rapi",
  description: META_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "LesKita",
    locale: "id_ID",
    title: "LesKita - Kelola les tanpa ribet, tagihan rapi",
    description: META_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "LesKita - Kelola les tanpa ribet, tagihan rapi",
    description: META_DESCRIPTION,
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "LesKita",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: SITE_URL,
      description: META_DESCRIPTION,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "IDR",
        description: "Coba gratis 7 hari, maksimal 5 siswa",
      },
    },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map((faq) => ({
        "@type": "Question",
        name: faq.q,
        acceptedAnswer: { "@type": "Answer", text: faq.a },
      })),
    },
  ],
};

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <SiteHeader />
      <main>
        <Hero />
        <PainSection />
        <Features />
        <HowItWorks />
        <ProductShowcase />
        <Comparison />
        <Pricing />
        <FAQ />
        <FinalCTA />
      </main>
      <SiteFooter />
    </div>
  );
}

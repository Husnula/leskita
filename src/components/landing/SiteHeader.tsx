import Link from "next/link";
import { WHATSAPP_URL } from "@/lib/constants";
import { PwaInstallButton } from "@/components/PwaProvider";

const navItems = [
  { href: "#fitur", label: "Fitur" },
  { href: "#cara-kerja", label: "Cara kerja" },
  { href: "#harga", label: "Harga" },
  { href: "#faq", label: "FAQ" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-4 md:px-6">
        <Link href="/" className="flex min-w-0 shrink items-center gap-2.5">
          <img src="/logo-horizontal.svg" alt="LesKita" className="h-7 w-auto sm:h-8" />
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-slate-600 transition-colors hover:text-brand-600"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <PwaInstallButton variant="pill" />
          <Link
            href="/ortu"
            className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition-colors hover:text-brand-700 md:block"
          >
            Portal Orang Tua
          </Link>
          <Link
            href="/login"
            className="whitespace-nowrap rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-300 hover:text-brand-700 sm:px-4 sm:py-2 sm:text-sm"
          >
            Masuk
          </Link>
          <a
            href={WHATSAPP_URL}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-brand-500/30 transition-colors hover:bg-brand-700 sm:px-4 sm:py-2 sm:text-sm"
          >
            Coba Gratis
            <i className="ti ti-arrow-right hidden text-base sm:block" />
          </a>
        </div>
      </div>
    </header>
  );
}

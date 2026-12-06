import Link from "next/link";
import { WHATSAPP_URL } from "@/lib/constants";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-100 bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-6">
        <div className="flex flex-col gap-10 md:flex-row md:justify-between">
          <div className="max-w-xs">
            <img src="/logo-horizontal.svg" alt="LesKita" className="h-8 w-auto" />
            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              Aplikasi manajemen les privat: jadwal, absensi, tarif, tagihan, dan laporan belajar dalam satu dashboard.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-slate-600">Produk</div>
              <ul className="mt-3 space-y-2 text-sm font-medium text-slate-600">
                <li><a href="#fitur" className="hover:text-brand-700">Fitur</a></li>
                <li><a href="#cara-kerja" className="hover:text-brand-700">Cara kerja</a></li>
                <li><a href="#harga" className="hover:text-brand-700">Harga</a></li>
              </ul>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-slate-600">Akses</div>
              <ul className="mt-3 space-y-2 text-sm font-medium text-slate-600">
                <li><Link href="/login" className="hover:text-brand-700">Masuk guru</Link></li>
                <li><Link href="/ortu" className="hover:text-brand-700">Portal orang tua (kode LK-)</Link></li>
              </ul>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-slate-600">Bantuan</div>
              <ul className="mt-3 space-y-2 text-sm font-medium text-slate-600">
                <li><a href="#faq" className="hover:text-brand-700">FAQ</a></li>
                <li><a href={WHATSAPP_URL} className="hover:text-brand-700">Hubungi kami</a></li>
                <li><Link href="/forgot" className="hover:text-brand-700">Lupa password</Link></li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-slate-200 pt-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} LesKita. Semua hak dilindungi.</span>
          <span>Dibuat untuk guru les privat di Indonesia.</span>
        </div>
      </div>
    </footer>
  );
}

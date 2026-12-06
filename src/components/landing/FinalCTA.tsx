"use client";

import Link from "next/link";
import { WHATSAPP_URL } from "@/lib/constants";

export function FinalCTA() {
  return (
    <section className="bg-white pb-16 md:pb-24">
      <div className="mx-auto max-w-7xl px-4 md:px-6">
        <div className="relative overflow-hidden rounded-[2rem] bg-brand-900 px-6 py-14 text-center md:px-12">
          <div aria-hidden className="absolute -left-16 -top-16 h-56 w-56 rounded-full bg-brand-500/30 blur-3xl" />
          <div aria-hidden className="absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-brand-400/20 blur-3xl" />

          <div className="relative mx-auto max-w-2xl">
            <h2 className="text-balance text-2xl font-extrabold tracking-tight text-white md:text-4xl">
              Siap rapikan administrasi les Anda?
            </h2>
            <p className="mt-4 text-balance text-brand-100">
              Coba seminggu gratis dengan beberapa siswa. Tanpa pindah aplikasi, tanpa rekap ulang. Setiap mapel bisa dipilih mode bayar: ARREAR (di akhir) atau PREPAID (paket pertemuan).
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <a
                href={WHATSAPP_URL}
                className="flex items-center justify-center gap-2 rounded-xl bg-white px-7 py-3.5 text-base font-bold text-brand-800 transition-transform hover:-translate-y-0.5"
              >
                Coba gratis 7 hari
                <i className="ti ti-arrow-right text-lg" />
              </a>
              <Link
                href="/ortu"
                className="flex items-center justify-center gap-2 rounded-xl border border-white/25 px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-white/10"
              >
                Saya orang tua
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

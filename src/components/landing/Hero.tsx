import { WHATSAPP_URL } from "@/lib/constants";

const trustItems = [
  "Bisa langsung di browser atau dipasang ke HP (PWA)",
  "Data murid Anda terpisah dari guru lain",
  "Invoice PDF & WhatsApp",
];

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-brand-50/70 via-white to-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, #22c55e33 1px, transparent 0)",
          backgroundSize: "22px 22px",
        }}
      />
      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 py-16 md:px-6 md:py-24 lg:grid-cols-2">
        <div className="text-center lg:text-left">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-4 py-1.5 text-xs font-bold text-brand-700 shadow-sm">
            <i className="ti ti-school text-base" />
            Untuk guru les privat
          </span>

          <h1 className="mt-6 text-balance text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-900 md:text-5xl lg:text-6xl">
            Kelola les tanpa ribet,{" "}
            <span className="text-brand-600">tagihan rapi.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-balance text-base leading-relaxed text-slate-600 md:text-lg lg:mx-0">
            Jadwal, absensi, tarif, tagihan, dan laporan belajar murid privat Anda dalam satu dashboard.
            Absen sesi langsung terhitung ke tagihan, orang tua bisa cek sendiri kapan saja.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <a
              href={WHATSAPP_URL}
              className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-7 py-3.5 text-base font-bold text-white shadow-lg shadow-brand-500/25 transition-all hover:-translate-y-0.5 hover:bg-brand-700"
            >
              Coba gratis 7 hari
              <i className="ti ti-arrow-right text-lg" />
            </a>
            <a
              href="#fitur"
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-7 py-3.5 text-base font-semibold text-slate-700 transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:text-brand-700"
            >
              Lihat fitur
            </a>
          </div>

          <p className="mt-3 text-sm font-medium text-slate-600">
            Gratis 7 hari, maksimal 5 siswa. Tanpa biaya awal.
          </p>

          <ul className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm font-medium text-slate-600 lg:justify-start">
            {trustItems.map((item) => (
              <li key={item} className="flex items-center gap-1.5">
                <i className="ti ti-check text-brand-600" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto w-full lg:max-w-md">
          <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-brand-200/40 blur-2xl" />
          <div className="rounded-[2rem] border border-slate-200 bg-white p-3 shadow-2xl shadow-slate-900/10">
            <div className="rounded-[1.6rem] bg-surface p-5">
              {/* Bar aplikasi */}
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <img src="/logo-icon.svg" alt="" className="h-7 w-7 rounded-lg" />
                  <div>
                    <div className="text-sm font-bold leading-none text-slate-900">LesKita</div>
                    <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                      Dashboard guru
                    </div>
                  </div>
                </div>
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-[10px] font-bold text-brand-700">
                  HS
                </div>
              </div>

              {/* Ringkasan */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-100 bg-white p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                    Sesi minggu ini
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-slate-900">8</div>
                  <div className="mt-0.5 text-[11px] font-medium text-brand-600">2 sesi hari ini</div>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-white p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                    Status tagihan
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-slate-900">2 Lunas</div>
                  <div className="mt-0.5 text-[11px] font-medium text-success-600">1 Parsial</div>
                </div>
              </div>

              {/* Jadwal */}
              <div className="mt-3 rounded-2xl border border-slate-100 bg-white p-3.5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    Jadwal hari ini
                  </span>
                  <i className="ti ti-calendar-event text-slate-400" />
                </div>
                <div className="space-y-2.5">
                  {[
                    { time: "15.30", name: "Rani · Matematika", type: "Privat" },
                    { time: "17.00", name: "Bagas & Nadia · Fisika", type: "Kelompok" },
                  ].map((row) => (
                    <div key={row.time} className="flex items-center gap-3">
                      <span className="w-11 shrink-0 rounded-lg bg-brand-50 py-1 text-center text-[11px] font-bold text-brand-700">
                        {row.time}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-800">{row.name}</div>
                        <div className="text-[10px] text-slate-600">{row.type}</div>
                      </div>
                      <i className="ti ti-circle-check ml-auto text-brand-500" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Tagihan */}
              <div className="mt-3 flex items-center gap-3 rounded-2xl bg-brand-600 p-3.5 text-white">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                  <i className="ti ti-file-invoice text-lg" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold">Tagihan Oktober siap dikirim</div>
                  <div className="text-[10px] text-brand-100">4 invoice · unduh PDF atau kirim WA</div>
                </div>
                <i className="ti ti-arrow-right ml-auto" />
              </div>

              <div className="absolute -bottom-4 -left-4 hidden rounded-2xl border border-slate-100 bg-white px-3.5 py-2.5 shadow-xl md:flex md:items-center md:gap-2">
                <i className="ti ti-brand-whatsapp text-lg text-brand-600" />
                <span className="text-xs font-semibold text-slate-700">Orang tua terima tagihan</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

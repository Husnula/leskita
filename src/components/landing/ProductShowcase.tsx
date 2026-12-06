const menuGroups = [
  {
    icon: "ti-layout-dashboard",
    title: "Rutinitas harian",
    items: "Home · Jadwal · Absensi",
    text: "Buka hari ini, lihat agenda harian di HP atau pekan ini di desktop, lalu absen selesai mengajar.",
  },
  {
    icon: "ti-users",
    title: "Data belajar",
    items: "Siswa · Kelas · Laporan",
    text: "Kelola murid privat, anggota kelas kelompok, kuota siswa, dan laporan belajar dalam satu tempat.",
  },
  {
    icon: "ti-receipt-2",
    title: "Tarif & tagihan",
    items: "Tarif · Tagihan",
    text: "Simpan template tarif per sesi atau bulanan. Tagihan terbentuk otomatis dari absensi dan jatuh tempo.",
  },
  {
    icon: "ti-user-circle",
    title: "Akun",
    items: "Profil · Pembayaran · Template WA",
    text: "Atur petunjuk transfer, tanggal jatuh tempo default, dan template pesan WhatsApp sekali saja.",
  },
];

const menu = [
  { icon: "ti-layout-dashboard", label: "Home", active: true },
  { icon: "ti-users", label: "Siswa" },
  { icon: "ti-chalkboard", label: "Kelas" },
  { icon: "ti-calendar-event", label: "Jadwal" },
  { icon: "ti-user-check", label: "Absensi" },
  { icon: "ti-tag", label: "Tarif" },
  { icon: "ti-report-analytics", label: "Laporan" },
  { icon: "ti-receipt-2", label: "Tagihan" },
  { icon: "ti-user-circle", label: "Akun" },
];

export function ProductShowcase() {
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-6 md:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          {/* Mockup aplikasi */}
          <div className="order-2 lg:order-1">
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10">
              <div className="flex items-center gap-1.5 border-b border-slate-100 bg-surface px-3 py-2">
                <span className="h-2 w-2 rounded-full bg-slate-300" />
                <span className="h-2 w-2 rounded-full bg-slate-200" />
                <span className="h-2 w-2 rounded-full bg-slate-200" />
                <span className="ml-2 text-[10px] font-medium text-slate-600">leskita.web.id/dashboard</span>
              </div>

              <div className="flex">
                {/* Sidebar */}
                <aside className="hidden w-36 shrink-0 bg-slate-900 p-3 sm:block">
                  <div className="mb-4 flex items-center gap-1.5">
                    <img src="/logo-icon.svg" alt="" className="h-5 w-5 rounded" />
                    <div>
                      <div className="text-[11px] font-bold leading-none text-white">LesKita</div>
                      <div className="mt-0.5 text-[8px] font-semibold uppercase tracking-wide text-slate-400">
                        Panel Guru
                      </div>
                    </div>
                  </div>
                  <div className="mb-2 text-[8px] font-bold uppercase tracking-widest text-slate-400">Menu</div>
                  <div className="space-y-0.5">
                    {menu.map((item) => (
                      <div
                        key={item.label}
                        className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[9px] font-medium ${
                          item.active ? "bg-slate-700 text-white" : "text-slate-300"
                        }`}
                      >
                        <i className={`ti ${item.icon} text-[10px]`} />
                        {item.label}
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex items-center gap-1.5 border-t border-slate-700 pt-2">
                    <div className="h-4 w-4 rounded-full bg-brand-500/30" />
                    <div>
                      <div className="text-[8px] font-semibold text-white">Akun saya</div>
                      <div className="text-[7px] text-slate-400">Guru</div>
                    </div>
                  </div>
                </aside>

                {/* Konten */}
                <div className="min-w-0 flex-1 bg-surface p-3 sm:p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <div className="flex h-6 flex-1 items-center gap-1.5 rounded-lg border border-slate-100 bg-white px-2">
                      <i className="ti ti-search text-[10px] text-slate-400" />
                      <span className="text-[8px] text-slate-600">Cari siswa...</span>
                    </div>
                    <div className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-100 bg-white">
                      <i className="ti ti-bell text-[10px] text-slate-600" />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: "Siswa aktif", value: "24", tone: "text-slate-900" },
                      { label: "Sesi hari ini", value: "3", tone: "text-slate-900" },
                      { label: "Belum bayar", value: "2", tone: "text-warning-600" },
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-lg border border-slate-100 bg-white p-2">
                        <div className="text-[7px] font-bold uppercase tracking-wide text-slate-600">
                          {stat.label}
                        </div>
                        <div className={`mt-0.5 text-base font-extrabold ${stat.tone}`}>{stat.value}</div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-2 overflow-hidden rounded-lg border border-slate-100 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-100 px-2 py-1.5">
                      <span className="text-[8px] font-bold uppercase tracking-wide text-slate-600">
                        Tagihan terbaru
                      </span>
                      <span className="text-[8px] font-semibold text-brand-600">Lihat semua</span>
                    </div>
                    {[
                      { name: "Rani", amount: "Rp 450.000", status: "Lunas", paid: true },
                      { name: "Bagas", amount: "Rp 600.000", status: "Belum", paid: false },
                      { name: "Nadia", amount: "Rp 450.000", status: "Lunas", paid: true },
                    ].map((row) => (
                      <div key={row.name} className="flex items-center gap-2 border-b border-slate-50 px-2 py-1.5 last:border-0">
                        <div className="flex h-4 w-4 items-center justify-center rounded-full bg-brand-100 text-[7px] font-bold text-brand-700">
                          {row.name[0]}
                        </div>
                        <span className="text-[9px] font-semibold text-slate-700">{row.name}</span>
                        <span className="ml-auto text-[9px] font-bold text-slate-800">{row.amount}</span>
                        <span
                          className={`w-9 text-right text-[7px] font-bold ${row.paid ? "text-brand-600" : "text-warning-600"}`}
                        >
                          {row.status}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-2 rounded-lg border border-slate-100 bg-white p-2">
                    <div className="text-[8px] font-bold uppercase tracking-wide text-slate-600">Sesi hari ini</div>
                    <div className="mt-1 space-y-1">
                      {[
                        { time: "15.30", name: "Rani · Matematika" },
                        { time: "17.00", name: "Bagas & Nadia · Fisika" },
                      ].map((row) => (
                        <div key={row.time} className="flex items-center gap-1.5">
                          <span className="rounded bg-brand-50 px-1 py-0.5 text-[7px] font-bold text-brand-700">
                            {row.time}
                          </span>
                          <span className="truncate text-[8px] font-medium text-slate-600">{row.name}</span>
                          <i className="ti ti-circle-check ml-auto text-[9px] text-brand-500" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Penjelasan menu */}
          <div className="order-1 lg:order-2">
            <span className="text-xs font-bold uppercase tracking-widest text-brand-600">Menu</span>
            <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-slate-900 md:text-4xl">
              Menu yang mengikuti cara kerja les
            </h2>
            <p className="mt-3 text-balance text-slate-600">
              Menu disusun mengikuti kerja harian: atur tarif, jadwalkan, absen, tagih, lapor.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {menuGroups.map((group) => (
                <div key={group.title} className="rounded-2xl border border-slate-100 bg-surface p-4">
                  <div className="flex items-center gap-2">
                    <i className={`ti ${group.icon} text-lg text-brand-600`} />
                    <h3 className="text-sm font-bold text-slate-900">{group.title}</h3>
                  </div>
                  <div className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    {group.items}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{group.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

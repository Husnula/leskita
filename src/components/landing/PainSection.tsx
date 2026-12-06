const pains = [
  {
    icon: "ti-notebook",
    title: "Rekap di buku dan Excel",
    text: "Presensi dan pembayaran dicatat di tempat berbeda, lalu dijumlah manual tiap akhir bulan. Tidak terlihat status per-mapel.",
  },
  {
    icon: "ti-messages",
    title: "Tagihan tenggelam di chat",
    text: "Menagih lewat WhatsApp pribadi. Ada yang terlewat, ada yang lupa dicatat, dan tidak ada kwitansi terpisah per pembayaran.",
  },
  {
    icon: "ti-help-circle",
    title: "Orang tua tanya terus",
    text: "Jadwal, sisa tagihan, dan progres anak ditanyakan satu per satu ke guru. Portal orang tua sudah hadir untuk mengatasi ini.",
  },
];

export function PainSection() {
  return (
    <section className="border-y border-slate-100 bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-6 md:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-brand-600">Masalah</span>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            Kalau ini terasa familiar, saatnya dirapikan
          </h2>
          <p className="mt-3 text-balance text-slate-600">
            Tiga hal ini yang paling sering bikin administrasi les jalan di tempat.
          </p>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {pains.map((pain) => (
            <div
              key={pain.title}
              className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-danger-50 text-danger-500">
                <i className={`ti ${pain.icon} text-xl`} />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">{pain.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{pain.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

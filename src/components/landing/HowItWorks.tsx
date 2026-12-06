const steps = [
  {
    icon: "ti-brand-whatsapp",
    title: "Hubungi kami",
    text: "Kirim pesan WhatsApp, kami siapkan akun Anda. Login, lalu langsung pakai.",
  },
  {
    icon: "ti-users",
    title: "Atur tarif, siswa & jadwal",
    text: "Simpan template tarif, tambahkan murid atau kelas kelompok, lalu pasang jadwal tetap mingguan.",
  },
  {
    icon: "ti-circle-check",
    title: "Absen & kirim tagihan",
    text: "Tandai hadir selesai mengajar. Tagihan per sesi terhitung otomatis, tinggal kirim via WhatsApp atau unduh PDF.",
  },
];

export function HowItWorks() {
  return (
    <section id="cara-kerja" className="scroll-mt-20 border-y border-slate-100 bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-6 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-brand-600">Cara kerja</span>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-slate-900 md:text-4xl">
            Mulai tanpa pindah aplikasi
          </h2>
          <p className="mt-3 text-balance text-slate-600">
            Tidak perlu instal, tidak perlu impor data lama.
          </p>
        </div>

        <div className="relative mt-12 grid gap-4 md:grid-cols-3">
          {steps.map((step, index) => (
            <div key={step.title} className="relative rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-md shadow-brand-500/25">
                  <i className={`ti ${step.icon} text-xl`} />
                </div>
                <span className="text-4xl font-black text-slate-100">0{index + 1}</span>
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{step.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

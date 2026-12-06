const before = [
  "Presensi di buku, rekap ulang di Excel",
  "Tagihan bergantung pada ingatan",
  "Laporan disusun manual tiap siswa",
  "Cari data harus buka banyak file",
  "Pemasukan dihitung ulang akhir bulan",
];

const after = [
  "Presensi tersimpan per sesi & langsung masuk tagihan",
  "Jadwal tetap otomatis & cegah bentrok jam",
  "Laporan tersimpan rapi per siswa",
  "Cari data dalam satu dashboard",
  "Rekap langsung dari data yang sama",
];

export function Comparison() {
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-5xl px-4 py-16 md:px-6 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-brand-600">Perbandingan</span>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-slate-900 md:text-4xl">
            Beda cara kerja, beda hasil akhir bulan
          </h2>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-slate-100 bg-surface p-6">
            <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-400">
              <i className="ti ti-notebook" />
              Cara lama
            </div>
            <ul className="mt-5 space-y-3.5">
              {before.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-slate-600">
                  <i className="ti ti-x mt-0.5 text-base text-slate-300" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl border-2 border-brand-500 bg-white p-6 shadow-lg shadow-brand-500/10">
            <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-brand-700">
              <img src="/logo-icon.svg" alt="" className="h-5 w-5 rounded" />
              Dengan LesKita
            </div>
            <ul className="mt-5 space-y-3.5">
              {after.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm font-medium text-slate-700">
                  <i className="ti ti-check mt-0.5 text-base text-brand-600" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

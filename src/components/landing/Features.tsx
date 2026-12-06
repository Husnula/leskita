import type { ReactNode } from "react";

/* Potongan UI kecil untuk tiap kartu fitur */

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-44 overflow-hidden rounded-2xl border border-slate-100 bg-gradient-to-br from-brand-50/80 via-white to-white p-3">
      {children}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-white to-transparent" />
    </div>
  );
}

function MiniHeader({ title, action }: { title: string; action?: string }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600">{title}</span>
      {action && <span className="text-[10px] font-semibold text-brand-600">{action}</span>}
    </div>
  );
}

function JadwalMock() {
  const days = [
    { d: "Sen", n: 3 },
    { d: "Sel", n: 4 },
    { d: "Rab", n: 5, active: true },
    { d: "Kam", n: 6 },
    { d: "Jum", n: 7 },
  ];
  return (
    <Frame>
      <MiniHeader title="Jadwal minggu ini" action="Anti bentrok" />
      <div className="grid grid-cols-5 gap-1">
        {days.map((day) => (
          <div
            key={day.d}
            className={`rounded-lg py-1 text-center ${
              day.active ? "bg-brand-600 text-white" : "border border-slate-100 bg-white text-slate-600"
            }`}
          >
            <div className="text-[8px] font-semibold uppercase">{day.d}</div>
            <div className="text-[11px] font-bold">{day.n}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 space-y-1.5">
        {[
          { time: "15.30", name: "Rani · Matematika", tag: "Privat" },
          { time: "17.00", name: "Bagas & Nadia · Fisika", tag: "Kelompok" },
        ].map((row) => (
          <div key={row.time} className="flex items-center gap-2 rounded-lg border border-slate-100 bg-white p-1.5">
            <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[9px] font-bold text-brand-700">{row.time}</span>
            <div className="min-w-0">
              <div className="truncate text-[10px] font-semibold text-slate-700">{row.name}</div>
              <div className="text-[8px] text-slate-600">{row.tag}</div>
            </div>
            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-500" />
          </div>
        ))}
      </div>
    </Frame>
  );
}

function AbsensiMock() {
  const rows = [
    { name: "Rani", active: "Hadir" },
    { name: "Bagas", active: "Izin" },
  ];
  return (
    <Frame>
      <MiniHeader title="Absensi · Sesi 15.30" action="Masuk Tagihan" />
      <div className="space-y-1.5">
        {rows.map((row) => (
          <div key={row.name} className="rounded-xl border border-slate-100 bg-white p-1.5">
            <div className="flex items-center gap-2">
              <div className="flex h-4 w-4 items-center justify-center rounded-full bg-brand-100 text-[7px] font-bold text-brand-700">
                {row.name[0]}
              </div>
              <span className="text-[10px] font-semibold text-slate-700">{row.name}</span>
            </div>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {["Hadir", "Izin", "Absen"].map((chip) => {
                const active = chip === row.active;
                return (
                  <span
                    key={chip}
                    className={`rounded py-0.5 text-center text-[8px] font-bold ${
                      active ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {chip}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function TarifMock() {
  const rows = [
    { name: "Privat SMA", type: "Bulanan", amount: "Rp 400.000", note: "Per anak" },
    { name: "Grup 3 Anak", type: "Bulanan", amount: "Rp 600.000", note: "Patungan ÷ 3" },
    { name: "Privat SD", type: "Per sesi", amount: "Rp 75.000", note: "Otomatis dari absen" },
  ];
  return (
    <Frame>
      <MiniHeader title="Template tarif" action="Duplikat" />
      <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100 bg-white">
        {rows.map((row) => (
          <div key={row.name} className="flex items-center gap-2 px-2 py-1.5">
            <div className="min-w-0">
              <div className="truncate text-[10px] font-semibold text-slate-700">{row.name}</div>
              <div className="text-[8px] text-slate-600">{row.type} · {row.note}</div>
            </div>
            <div className="ml-auto text-right">
              <div className="text-[10px] font-bold text-slate-800">{row.amount}</div>
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

function InvoiceMock() {
  return (
    <Frame>
      <div className="mx-auto w-4/5 rounded-xl border border-slate-100 bg-white p-2.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-[8px] font-black uppercase tracking-wide text-slate-600">Invoice</span>
          <img src="/logo-icon.svg" alt="" className="h-3.5 w-3.5 rounded" />
        </div>
        <div className="mt-1 text-[10px] font-bold text-slate-800">INV-202610-004</div>
        <div className="mt-2 space-y-1">
          <div className="h-1.5 w-full rounded bg-slate-100" />
          <div className="h-1.5 w-3/4 rounded bg-slate-100" />
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5">
          <span className="text-[8px] font-semibold text-slate-600">Total</span>
          <span className="text-[10px] font-bold text-slate-800">Rp 450.000</span>
        </div>
      </div>
      <div className="mt-2 flex gap-1.5">
        <span className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-100 bg-white py-1.5 text-[9px] font-semibold text-slate-600">
          <i className="ti ti-download text-[11px]" />
          PDF
        </span>
        <span className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-brand-600 py-1.5 text-[9px] font-bold text-white">
          <i className="ti ti-brand-whatsapp text-[11px]" />
          Kirim WA
        </span>
      </div>
    </Frame>
  );
}

function LaporanMock() {
  return (
    <Frame>
      <MiniHeader title="Laporan · Rani" action="Bagikan" />
      <div className="rounded-xl border border-slate-100 bg-white p-2.5">
        <div className="text-[9px] font-semibold text-slate-600">Materi</div>
        <div className="text-[10px] font-semibold text-slate-700">Persamaan linear dua variabel</div>
        <div className="mt-2 flex items-center justify-between text-[8px] font-semibold text-slate-600">
          <span>Progres</span>
          <span className="text-brand-600">70%</span>
        </div>
        <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100">
          <div className="h-1.5 w-[70%] rounded-full bg-brand-500" />
        </div>
        <div className="mt-2 flex items-center gap-1.5">
          <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[8px] font-bold text-brand-700">Nilai 8.5</span>
          <span className="rounded bg-slate-50 px-1.5 py-0.5 text-[8px] font-semibold text-slate-600">PR hal. 42</span>
        </div>
      </div>
    </Frame>
  );
}

function PortalMock() {
  return (
    <Frame>
      <div className="mx-auto w-4/5 rounded-xl border border-slate-100 bg-white p-2.5 shadow-sm">
        <div className="flex items-center gap-1.5">
          <img src="/logo-icon.svg" alt="" className="h-4 w-4 rounded" />
          <span className="text-[9px] font-bold text-slate-700">Portal Orang Tua</span>
          <span className="ml-auto rounded-full bg-brand-50 px-1.5 py-0.5 text-[7px] font-bold text-brand-700">
            /ortu
          </span>
        </div>
        <div className="mt-2 rounded-lg bg-surface p-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-semibold text-slate-600">Tagihan Oktober</span>
            <span className="rounded bg-brand-50 px-1 py-0.5 text-[7px] font-bold text-brand-700">Lunas</span>
          </div>
          <div className="mt-0.5 text-[10px] font-bold text-slate-800">Rp 450.000</div>
        </div>
        <div className="mt-1.5 rounded-lg bg-surface p-1.5">
          <div className="text-[8px] font-semibold text-slate-600">Laporan terbaru</div>
          <div className="mt-1 flex items-center gap-1">
            <div className="h-1 w-full rounded bg-slate-200">
              <div className="h-1 w-3/4 rounded bg-brand-500" />
            </div>
            <span className="text-[7px] font-bold text-brand-600">70%</span>
          </div>
        </div>
      </div>
    </Frame>
  );
}

const features: { icon: string; title: string; text: string; mock: ReactNode }[] = [
  {
    icon: "ti-calendar-event",
    title: "Jadwal anti bentrok & berulang",
    text: "Atur jadwal tetap mingguan sekali, untuk murid privat maupun kelas kelompok. Pertemuan otomatis dibuat, bentrok jam langsung terdeteksi, dan di HP tampil rapi per hari.",
    mock: <JadwalMock />,
  },
  {
    icon: "ti-user-check",
    title: "Absensi langsung jadi tagihan",
    text: "Klik Hadir atau Absen (Tagih/Gratis). Sesi otomatis selesai siap isi laporan, dan murid bertarif per sesi langsung masuk ke daftar Tagihan tanpa buat manual.",
    mock: <AbsensiMock />,
  },
  {
    icon: "ti-tag",
    title: "Template tarif & patungan grup",
    text: "Simpan tarif bulanan atau per sesi sekali saja, lalu pilih saat tambah siswa. Mendukung tarif per anak maupun patungan dibagi rata untuk kelas kelompok.",
    mock: <TarifMock />,
  },
  {
    icon: "ti-file-invoice",
    title: "Invoice PDF & WhatsApp",
    text: "Tagihan bulanan bisa di-generate sekaligus. Setiap tagihan punya tautan kirim WhatsApp siap pakai dan invoice atau kwitansi PDF terpisah.",
    mock: <InvoiceMock />,
  },
  {
    icon: "ti-report-analytics",
    title: "Laporan belajar",
    text: "Catat materi, progres, PR, dan nilai dari sesi yang sudah selesai. Bagikan ke orang tua saat siap dibaca.",
    mock: <LaporanMock />,
  },
  {
    icon: "ti-device-mobile",
    title: "Portal orang tua",
    text: "Orang tua cek tagihan, status bayar, jadwal, dan laporan anak sendiri lewat /ortu, tanpa perlu chat guru satu per satu.",
    mock: <PortalMock />,
  },
];

const extras = [
  "Privat & kelas kelompok",
  "Tampilan jadwal HP ala kalender harian",
  "Bisa dipasang ke layar utama HP & desktop (PWA)",
  "Data murid terpisah per guru",
  "Riwayat perubahan data",
];

export function Features() {
  return (
    <section id="fitur" className="scroll-mt-20 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-6 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-brand-600">Fitur</span>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-slate-900 md:text-4xl">
            Semua yang dipakai setiap hari, ada di satu tempat
          </h2>
          <p className="mt-3 text-balance text-slate-600">
            Bukan puluhan menu yang jarang dibuka. Hanya yang benar-benar dipakai untuk mengajar les.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <article
              key={feature.title}
              className="group rounded-3xl border border-slate-100 bg-white p-3 pb-6 shadow-sm transition-all hover:-translate-y-1 hover:border-brand-200 hover:shadow-lg hover:shadow-brand-500/5"
            >
              {feature.mock}
              <div className="px-3 pt-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                    <i className={`ti ${feature.icon} text-base`} />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{feature.title}</h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{feature.text}</p>
              </div>
            </article>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-2xl border border-slate-100 bg-surface px-5 py-4">
          {extras.map((item) => (
            <span key={item} className="flex items-center gap-2 text-sm font-medium text-slate-600">
              <i className="ti ti-check text-brand-600" />
              {item}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

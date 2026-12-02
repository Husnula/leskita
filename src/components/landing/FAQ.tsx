export const faqs = [
  {
    q: "Apakah aplikasinya perlu diinstal?",
    a: "Tidak. LesKita berjalan di browser, baik di laptop maupun HP. Cukup buka alamatnya lalu login.",
  },
  {
    q: "Bagaimana cara mendapatkan akun?",
    a: "Hubungi kami lewat WhatsApp. Kami siapkan akun Anda, lalu Anda masuk lewat halaman Masuk.",
  },
  {
    q: "Apa yang terjadi setelah masa coba 7 hari habis?",
    a: "Data Anda tetap tersimpan. Untuk menambah data baru, pilih paket yang sesuai.",
  },
  {
    q: "Apakah bisa untuk les kelompok?",
    a: "Bisa. Selain murid privat, Anda bisa membuat kelas kelompok kecil, misalnya 2-3 murid, dengan tarif diatur per murid.",
  },
  {
    q: "Bagaimana orang tua memeriksa tagihan?",
    a: "Orang tua membuka portal orang tua lalu memasukkan email wali yang terdaftar di data siswa. Tagihan dan laporan yang sudah dibagikan langsung tampil.",
  },
  {
    q: "Apakah data murid saya bercampur dengan guru lain?",
    a: "Tidak. Setiap guru punya ruang data sendiri, dan aturan akses di database membatasi siapa yang boleh membaca atau mengubah data.",
  },
  {
    q: "Bisakah tagihan dikirim lewat WhatsApp?",
    a: "Bisa. Setiap tagihan punya tautan WhatsApp berisi pesan siap kirim untuk orang tua, dan invoice-nya bisa diunduh sebagai PDF.",
  },
];

export function FAQ() {
  return (
    <section id="faq" className="scroll-mt-20 bg-white">
      <div className="mx-auto max-w-3xl px-4 py-16 md:px-6 md:py-24">
        <div className="text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-brand-600">FAQ</span>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-slate-900 md:text-4xl">
            Pertanyaan yang sering muncul
          </h2>
        </div>

        <div className="mt-10 space-y-3">
          {faqs.map((faq) => (
            <details
              key={faq.q}
              className="group rounded-2xl border border-slate-100 bg-surface px-5 py-4 transition-colors open:bg-white open:shadow-sm"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-bold text-slate-800 marker:hidden [&::-webkit-details-marker]:hidden">
                {faq.q}
                <i className="ti ti-plus text-lg text-slate-500 transition-transform group-open:rotate-45" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{faq.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

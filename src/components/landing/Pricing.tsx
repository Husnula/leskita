"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { formatRupiah } from "@/lib/format";
import { WHATSAPP_URL } from "@/lib/constants";

type PlanFeatures = {
  whatsapp?: boolean;
  branding?: boolean;
  trial_days?: number;
  hidden?: boolean;
  package?: boolean;
};

type Plan = {
  id: string;
  name: string;
  monthly_price: number;
  student_limit: number;
  status: string;
  features: PlanFeatures | null;
};

function FallbackPricingCard() {
  return (
    <div className="mx-auto mt-12 max-w-xl rounded-3xl border border-slate-100 bg-white p-8 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <i className="ti ti-package text-2xl" />
      </div>
      <h3 className="mt-4 text-lg font-bold text-slate-900">Mulai dengan masa coba gratis</h3>
      <p className="mt-2 text-balance text-sm leading-relaxed text-slate-600">
        Kami siapkan akun Anda dan batas siswa sesuai kebutuhan. Hubungi kami lewat WhatsApp.
      </p>
      <a
        href={WHATSAPP_URL}
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-700"
      >
        Coba gratis 7 hari
        <i className="ti ti-arrow-right text-base" />
      </a>
    </div>
  );
}

const DEFAULT_TRIAL_PLAN: Plan = {
  id: "default-trial",
  name: "Coba Gratis",
  monthly_price: 0,
  student_limit: 5,
  status: "ACTIVE",
  features: { trial_days: 7 },
};

export function Pricing() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;
    supabase
      .from("plans")
      .select("id, name, monthly_price, student_limit, status, features")
      .eq("status", "ACTIVE")
      .order("monthly_price", { ascending: true })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setHasError(true);
          setPlans([]);
        } else if (data) {
          const filtered = (data as Plan[]).filter(
            (plan) =>
              !plan.name.toLowerCase().includes("enterprise") &&
              plan.features?.hidden !== true
          );
          const hasFreePlan = filtered.some((p) => Number(p.monthly_price) === 0);
          setPlans(hasFreePlan ? filtered : [DEFAULT_TRIAL_PLAN, ...filtered]);
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section id="harga" className="scroll-mt-20 border-y border-slate-100 bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-6 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-brand-600">Harga</span>
          <h2 className="mt-3 text-balance text-2xl font-bold tracking-tight text-slate-900 md:text-4xl">
            Coba gratis dulu, bayar kalau cocok
          </h2>
          <p className="mt-3 text-balance text-slate-600">
            Seminggu pertama gratis untuk beberapa siswa. Setelah itu pilih paket sesuai jumlah siswa Anda.
          </p>
        </div>

        {loading ? (
          <div className="mx-auto mt-12 grid max-w-3xl gap-6 sm:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className="h-80 animate-pulse rounded-3xl border border-slate-100 bg-white" />
            ))}
          </div>
        ) : hasError || plans.length === 0 ? (
          <FallbackPricingCard />
        ) : (
          <div className="mx-auto mt-12 grid max-w-3xl gap-6 sm:grid-cols-2">
            {plans.map((plan) => {
              const price = Number(plan.monthly_price) || 0;
              const trialDays = plan.features?.trial_days;
              const isFree = price === 0;

              const featureRows = isFree
                ? [
                    `Maksimal ${plan.student_limit} siswa`,
                    "Jadwal, absensi, dan tagihan per mapel",
                    "Mode bayar: ARREAR atau PREPAID (paket)",
                    "Laporan belajar & portal orang tua",
                    `Aktif ${trialDays || 7} hari`,
                  ]
                : [
                    `Maksimal ${plan.student_limit} siswa`,
                    "Jadwal, absensi, dan tagihan per mapel",
                    "Invoice PDF & kirim via WhatsApp",
                    "Laporan belajar & portal orang tua",
                    "Aktif penuh selama berlangganan",
                    ...(plan.features?.whatsapp ? ["Pengingat WhatsApp otomatis"] : []),
                    ...(plan.features?.branding ? ["Custom branding"] : []),
                    ...(plan.features?.package ? ["Paket pertemuan per mapel"] : []),
                  ];

              return (
                <div
                  key={plan.id}
                  className={`flex flex-col rounded-3xl bg-white p-7 shadow-sm ${
                    isFree ? "border-2 border-brand-500 shadow-lg shadow-brand-500/10" : "border border-slate-100"
                  }`}
                >
                  {isFree && (
                    <span className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
                      <i className="ti ti-sparkles text-xs" />
                      Mulai dari sini
                    </span>
                  )}

                  <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>

                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold tracking-tight text-slate-900">
                      {isFree ? "Gratis" : formatRupiah(price)}
                    </span>
                    {isFree && trialDays && (
                      <span className="text-sm font-semibold text-slate-600">/ {trialDays} hari</span>
                    )}
                    {!isFree && <span className="text-sm font-semibold text-slate-600">/ bulan</span>}
                  </div>

                  <ul className="mt-6 flex flex-1 flex-col gap-3.5">
                    {featureRows.map((label) => (
                      <li
                        key={label}
                        className="flex items-start gap-2.5 text-sm font-medium text-slate-700"
                      >
                        <i className="ti ti-check mt-0.5 text-base text-brand-600" />
                        {label}
                      </li>
                    ))}
                  </ul>

                  <a
                    href={WHATSAPP_URL}
                    className={`mt-7 flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-colors ${
                      isFree
                        ? "bg-brand-600 text-white hover:bg-brand-700"
                        : "border border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:text-brand-700"
                    }`}
                  >
                    {isFree ? "Mulai coba gratis" : "Pilih paket ini"}
                  </a>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-8 space-y-1.5 text-center text-sm text-slate-600">
          <p className="font-medium">Aktivasi paket lewat WhatsApp dengan tim LesKita.</p>
          <p>
            Siswa aktif lebih dari 30? Tambah kuota{" "}
            <strong className="font-semibold text-slate-800">Rp 3.000 / bulan per 10 siswa</strong>.{" "}
            <a href={WHATSAPP_URL} className="font-semibold text-brand-700 underline-offset-2 hover:underline">
              Hubungi kami
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { WHATSAPP_URL } from "@/lib/constants";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      router.push("/dashboard");
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col md:flex-row font-sans">

      {/* Left Panel - Branding & Visuals */}
      <div className="hidden md:flex md:w-1/2 bg-brand-900 relative overflow-hidden items-center justify-center p-12">
        {/* Decorative elements */}
        <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-brand-600 rounded-full mix-blend-multiply filter blur-3xl opacity-50 animate-blob"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-brand-400 rounded-full mix-blend-multiply filter blur-3xl opacity-50 animate-blob animation-delay-2000"></div>
        
        <div className="relative z-10 text-white max-w-lg">
          <div className="mb-8">
            <img src="/logo-horizontal-white.svg" alt="LesKita" className="h-12 w-auto" />
          </div>
          <h1 className="text-4xl lg:text-5xl font-bold leading-tight mb-6">
            Kelola les privat Anda dengan lebih <span className="text-brand-300">profesional.</span>
          </h1>
          <p className="text-brand-200 text-lg leading-relaxed mb-8">
            Platform lengkap untuk manajemen jadwal, tagihan, dan absensi siswa dalam satu tempat yang terintegrasi.
          </p>

          <p className="text-sm font-medium text-brand-200">
            Jadwal, tagihan, dan laporan les dalam satu tempat.
          </p>
        </div>
      </div>

      {/* Right Panel - Login Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md animate-fade-in-up">
          
          {/* Mobile Logo */}
          <div className="md:hidden flex items-center justify-center gap-3 mb-8">
            <img src="/logo-horizontal.svg" alt="LesKita" className="h-9 w-auto" />
          </div>

          <div className="mb-10 text-center md:text-left">
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Selamat datang kembali</h2>
            <p className="text-slate-500">Masukkan kredensial Anda untuk mengakses dashboard.</p>
          </div>

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-danger-50 border border-danger-500/20 flex items-start gap-3">
              <i className="ti ti-alert-circle text-danger-500 mt-0.5"></i>
              <p className="text-sm font-medium text-danger-600">{error}</p>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">Alamat Email</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <i className="ti ti-mail text-slate-400 text-lg"></i>
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all shadow-sm"
                  placeholder="nama@email.com"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-slate-700">Password</label>
                <a href="/forgot" className="text-sm font-medium text-brand-600 hover:text-brand-700 transition-colors">
                  Lupa password?
                </a>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <i className="ti ti-lock text-slate-400 text-lg"></i>
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all shadow-sm"
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white rounded-xl text-sm font-semibold shadow-lg shadow-brand-500/30 transition-all focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed mt-2"
            >
              {loading ? (
                <i className="ti ti-loader-2 animate-spin text-lg"></i>
              ) : (
                <>
                  Masuk ke Dashboard
                  <i className="ti ti-arrow-right text-lg"></i>
                </>
              )}
            </button>
          </form>

          <p className="mt-8 text-center text-sm text-slate-500 font-medium">
            Belum punya akun?{" "}
            <a href={WHATSAPP_URL} className="text-brand-600 hover:text-brand-700 font-semibold transition-colors">
              Hubungi kami
            </a>
          </p>

          <div className="mt-6 flex items-center justify-center gap-4 text-xs font-semibold text-slate-400">
            <Link href="/" className="hover:text-brand-600 transition-colors">Beranda</Link>
            <span className="w-1 h-1 rounded-full bg-slate-300" />
            <Link href="/ortu" className="hover:text-brand-600 transition-colors">Portal Orang Tua</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

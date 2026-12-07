"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useFeedback } from "@/components/UiFeedback";

type PwaPlatform = "ios" | "android" | "desktop";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaContextValue {
  isInstalled: boolean;
  canPrompt: boolean;
  triggerInstall: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function detectPlatform(): PwaPlatform {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return "ios";
  }
  if (/android/i.test(ua)) return "android";
  return "desktop";
}

const PLATFORM_GUIDES: Record<
  PwaPlatform,
  { title: string; intro: string; steps: Array<{ text: string; icon: string }> }
> = {
  ios: {
    title: "Pasang LesKita di iPhone / iPad",
    intro: "Pasang LesKita di layar utama agar bisa dibuka cepat seperti aplikasi:",
    steps: [
      { icon: "ti-share", text: "Buka halaman ini di browser Safari, lalu ketuk tombol Bagikan (Share) pada bilah menu." },
      { icon: "ti-square-plus", text: "Gulir ke bawah dan pilih \"Tambah ke Layar Utama\" (Add to Home Screen)." },
      { icon: "ti-check", text: "Ketuk \"Tambah\" di pojok kanan atas untuk menyelesaikan." },
    ],
  },
  android: {
    title: "Pasang LesKita di Android",
    intro: "Pasang LesKita sebagai aplikasi di ponsel atau tablet Android Anda:",
    steps: [
      { icon: "ti-dots-vertical", text: "Ketuk menu Titik Tiga di pojok kanan atas browser Google Chrome." },
      { icon: "ti-device-mobile-down", text: "Pilih \"Instal aplikasi\" atau \"Tambahkan ke Layar Utama\"." },
      { icon: "ti-check", text: "Ketuk konfirmasi \"Instal\". Ikon LesKita akan muncul di layar utama Anda." },
    ],
  },
  desktop: {
    title: "Pasang LesKita di Komputer",
    intro: "Pasang LesKita sebagai aplikasi desktop untuk akses lebih cepat:",
    steps: [
      { icon: "ti-app-window", text: "Buka halaman ini di Google Chrome atau Microsoft Edge." },
      { icon: "ti-download", text: "Klik ikon Pasang (Install) di sisi kanan bilah alamat browser." },
      { icon: "ti-check", text: "Klik \"Instal\" untuk menambahkan LesKita ke aplikasi komputer Anda." },
    ],
  },
};

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useFeedback();
  const [isInstalled, setIsInstalled] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [guidePlatform, setGuidePlatform] = useState<PwaPlatform | null>(null);

  useEffect(() => {
    setIsInstalled(detectStandalone());

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          if (reg.waiting) {
            reg.waiting.postMessage({ type: "SKIP_WAITING" });
          }
          reg.addEventListener("updatefound", () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener("statechange", () => {
              if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                newWorker.postMessage({ type: "SKIP_WAITING" });
              }
            });
          });
        })
        .catch(() => {
          // Abaikan kegagalan SW pada mode yang tidak mendukung.
        });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
      toast("Aplikasi LesKita berhasil dipasang!", "success");
    };

    const media = window.matchMedia("(display-mode: standalone)");
    const onDisplayChange = () => setIsInstalled(detectStandalone());

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    media.addEventListener?.("change", onDisplayChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      media.removeEventListener?.("change", onDisplayChange);
    };
  }, [toast]);

  const triggerInstall = useCallback(async () => {
    if (detectStandalone()) {
      setIsInstalled(true);
      toast("Aplikasi LesKita sudah terpasang.", "info");
      return;
    }

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        setDeferredPrompt(null);
        if (choice?.outcome === "accepted") {
          setIsInstalled(true);
          toast("Terima kasih telah memasang aplikasi LesKita!", "success");
        }
        return;
      } catch {
        // Fallback ke panduan manual jika prompt native gagal.
      }
    }

    setGuidePlatform(detectPlatform());
  }, [deferredPrompt, toast]);

  const guide = guidePlatform ? PLATFORM_GUIDES[guidePlatform] : null;

  return (
    <PwaContext.Provider value={{ isInstalled, canPrompt: Boolean(deferredPrompt), triggerInstall }}>
      {children}

      {guide && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in-up"
          onClick={() => setGuidePlatform(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white border border-slate-100 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <img src="/logo-icon.svg" alt="LesKita" className="w-10 h-10 rounded-xl shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">{guide.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Akses lebih cepat dari layar utama</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuidePlatform(null)}
                aria-label="Tutup panduan pasang aplikasi"
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 flex items-center justify-center shrink-0"
              >
                <i className="ti ti-x text-lg" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">{guide.intro}</p>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                {guide.steps.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-brand-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <div className="flex-1 text-sm text-slate-700 leading-relaxed flex items-start gap-2">
                      <span>{step.text}</span>
                      <i className={`ti ${step.icon} text-brand-600 text-base shrink-0 mt-0.5`} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setGuidePlatform(null)}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}

export function PwaInstallButton({
  variant = "pill",
  className = "",
  label = "Pasang App",
}: {
  variant?: "pill" | "icon";
  className?: string;
  label?: string;
}) {
  const ctx = useContext(PwaContext);
  if (!ctx || ctx.isInstalled) return null;

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={ctx.triggerInstall}
        title="Pasang aplikasi LesKita"
        aria-label="Pasang aplikasi LesKita"
        className={`w-9 h-9 rounded-full border border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 flex items-center justify-center transition-colors ${className}`}
      >
        <i className="ti ti-download text-base" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={ctx.triggerInstall}
      title="Pasang aplikasi LesKita"
      aria-label="Pasang aplikasi LesKita"
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-brand-200 bg-brand-50 px-2 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-100 transition-colors sm:px-3 ${className}`}
    >
      <i className="ti ti-download text-base" />
      {/* Teks disembunyikan di mobile: header hanya menampilkan ikon agar tidak meluber */}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

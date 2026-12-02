"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

type ToastType = "success" | "error" | "info";
type ToastItem = { id: number; message: string; type: ToastType };

type ConfirmOptions = {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

type ConfirmState = ConfirmOptions & { resolve: (ok: boolean) => void };

type FeedbackContextValue = {
  toast: (message: string, type?: ToastType) => void;
  confirm: (opts: ConfirmOptions | string) => Promise<boolean>;
};

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error("useFeedback must be used inside UiFeedbackProvider");
  return ctx;
}

export function UiFeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((message: string, type: ToastType = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => dismiss(id), 4500);
  }, [dismiss]);

  const confirm = useCallback((opts: ConfirmOptions | string) => {
    const normalized: ConfirmOptions = typeof opts === "string" ? { message: opts, danger: true } : opts;
    return new Promise<boolean>((resolve) => {
      setConfirmState({ ...normalized, resolve });
    });
  }, []);

  const handleConfirmClose = useCallback((result: boolean) => {
    setConfirmState((prev) => {
      if (prev) prev.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!confirmState) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleConfirmClose(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmState, handleConfirmClose]);

  const toastStyle: Record<ToastType, { wrap: string; icon: string }> = {
    success: { wrap: "bg-white border-success-200 text-slate-800", icon: "ti-circle-check text-success-600" },
    error: { wrap: "bg-white border-danger-200 text-slate-800", icon: "ti-alert-circle text-danger-600" },
    info: { wrap: "bg-white border-brand-200 text-slate-800", icon: "ti-info-circle text-brand-600" },
  };

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}

      {/* Toast Stack */}
      <div className="fixed top-4 right-4 z-[90] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 px-4 py-3.5 rounded-2xl border shadow-lg animate-fade-in-up ${toastStyle[t.type].wrap}`}
          >
            <i className={`ti ${toastStyle[t.type].icon} text-xl shrink-0 mt-0.5`} />
            <p className="text-sm font-medium flex-1 leading-snug">{t.message}</p>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="text-slate-400 hover:text-slate-600 transition-colors"
              aria-label="Tutup notifikasi"
            >
              <i className="ti ti-x text-base" />
            </button>
          </div>
        ))}
      </div>

      {/* Confirm Dialog */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in-up"
          onClick={() => handleConfirmClose(false)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-sm overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${confirmState.danger ? "bg-danger-50 text-danger-600" : "bg-brand-50 text-brand-600"}`}>
                  <i className={`ti ${confirmState.danger ? "ti-alert-triangle" : "ti-help-circle"} text-xl`} />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {confirmState.title || (confirmState.danger ? "Konfirmasi Hapus" : "Konfirmasi")}
                </h3>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">{confirmState.message}</p>
            </div>
            <div className="flex justify-end gap-2.5 px-6 py-4 border-t border-slate-100 bg-slate-50/50">
              <button
                type="button"
                onClick={() => handleConfirmClose(false)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
              >
                {confirmState.cancelLabel || "Batal"}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmClose(true)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold text-white shadow-sm transition-colors ${
                  confirmState.danger
                    ? "bg-danger-600 hover:bg-danger-700"
                    : "bg-brand-600 hover:bg-brand-700"
                }`}
              >
                {confirmState.confirmLabel || (confirmState.danger ? "Ya, Hapus" : "Lanjutkan")}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}

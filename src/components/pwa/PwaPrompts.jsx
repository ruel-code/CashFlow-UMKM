import React, { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { CheckCircle2, Download, RefreshCw, X } from 'lucide-react';

const INSTALL_DISMISSED_KEY = 'cashflow_install_prompt_dismissed';

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export function PwaPrompts() {
  const { needRefresh, offlineReady, updateServiceWorker } = useRegisterSW();
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showInstall, setShowInstall] = useState(false);
  const [showOfflineReady, setShowOfflineReady] = useState(false);

  useEffect(() => {
    if (isStandalone() || localStorage.getItem(INSTALL_DISMISSED_KEY) === 'true') return;

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
      setShowInstall(true);
    };
    const handleInstalled = () => {
      setDeferredPrompt(null);
      setShowInstall(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  useEffect(() => {
    if (!offlineReady) return undefined;
    setShowOfflineReady(true);
    const timer = setTimeout(() => setShowOfflineReady(false), 4000);
    return () => clearTimeout(timer);
  }, [offlineReady]);

  const dismissInstall = () => {
    localStorage.setItem(INSTALL_DISMISSED_KEY, 'true');
    setShowInstall(false);
    setDeferredPrompt(null);
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    setShowInstall(false);
  };

  if (needRefresh) {
    return (
      <div className="fixed bottom-24 right-4 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-emerald-200 bg-white p-4 shadow-xl lg:bottom-6 lg:right-6">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <RefreshCw className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">Pembaruan tersedia</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Versi baru CashFlow UMKM sudah siap. Perbarui sekarang untuk mendapatkan perbaikan terbaru.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => updateServiceWorker(true)}
                className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                Perbarui
              </button>
              <button
                type="button"
                onClick={() => updateServiceWorker(false)}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100"
              >
                Nanti
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (showInstall && deferredPrompt) {
    return (
      <div className="fixed bottom-24 right-4 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl lg:bottom-6 lg:right-6">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Download className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">Pasang CashFlow UMKM</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Akses buku kas lebih cepat langsung dari layar utama perangkat Anda.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={handleInstall}
                className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                Pasang
              </button>
              <button
                type="button"
                onClick={dismissInstall}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100"
              >
                Nanti
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissInstall}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Tutup"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (showOfflineReady) {
    return (
      <div className="fixed bottom-24 right-4 z-50 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 shadow-xl lg:bottom-6 lg:right-6">
        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        Aplikasi siap digunakan tanpa koneksi internet.
      </div>
    );
  }

  return null;
}

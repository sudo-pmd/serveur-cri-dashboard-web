'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { QrCode, Smartphone, X } from 'lucide-react';

interface QrModalProps {
  open: boolean;
  onClose: () => void;
}

/** Modale centrée : QR Code généré dynamiquement vers l'URL courante (window.location.href). */
export function QrModal({ open, onClose }: QrModalProps) {
  const [url, setUrl] = useState('');

  useEffect(() => {
    if (open) setUrl(window.location.href);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="qr-wrap"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
        >
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="QR Code mobile"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/95 p-6 text-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07),0_28px_70px_-16px_rgba(0,0,0,0.95)] backdrop-blur-xl"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-sky-500/15 blur-3xl"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fenêtre QR Code"
              className="absolute right-3.5 top-3.5 z-10 grid h-9 w-9 place-items-center rounded-xl border border-slate-800 bg-slate-900/80 text-slate-300 transition-colors hover:border-sky-400/40 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative">
              <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-sky-400/30 bg-sky-500/10 text-sky-300">
                <QrCode className="h-5 w-5" />
              </span>
              <h2 className="mt-3 text-lg font-bold tracking-tight text-slate-50">
                Ouvrir sur mobile
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Scannez ce QR Code avec l’appareil photo du téléphone pour ouvrir la page courante
                en direct pendant la soutenance.
              </p>

              <div className="mx-auto mt-5 w-fit rounded-2xl bg-white p-3 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.75)]">
                {url ? (
                  <QRCodeSVG
                    value={url}
                    size={208}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#050912"
                    aria-label={`QR Code vers ${url}`}
                  />
                ) : (
                  <div className="h-52 w-52 animate-pulse rounded-xl bg-slate-200" />
                )}
              </div>

              <p className="num mt-4 break-all rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-[11px] leading-relaxed text-slate-300">
                {url || '…'}
              </p>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                <Smartphone className="h-3.5 w-3.5" />
                Le QR Code suit la page affichée (adresse complète).
              </p>

              <button
                type="button"
                onClick={onClose}
                className="mt-4 w-full rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-sky-500/40 hover:bg-slate-800"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  BookOpen,
  Clock,
  Menu,
  QrCode,
  Radar,
  ShieldAlert,
  Volume2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { TelemetryProvider, useTelemetry } from '@/hooks/useTelemetry';
import { JuryDrawer } from '@/components/JuryDrawer';
import { QrModal } from '@/components/QrModal';
import { cn } from '@/lib/cn';
import { ESP32_STALE_MS, PC_STALE_MS } from '@/lib/constants';
import { fmt, formatAge, parseDate, soundTimestamp } from '@/lib/format';

interface NavItem {
  href: string;
  label: string;
  short: string;
  tab: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Supervision',
    short: 'Vue d’ensemble hybride',
    tab: 'Supervision',
    icon: Activity,
  },
  {
    href: '/prediction',
    label: 'Prédiction & RUL',
    short: 'Maintenance prédictive',
    tab: 'Prédiction',
    icon: Clock,
  },
  {
    href: '/acoustique',
    label: 'Acoustique ESP32',
    short: 'Capteur sonore en direct',
    tab: 'Acoustique',
    icon: Volume2,
  },
  {
    href: '/cybersecurite',
    label: 'Cybersécurité',
    short: 'Intrusions & incidents',
    tab: 'Cybersécurité',
    icon: ShieldAlert,
  },
  {
    href: '/benchmark',
    label: 'Benchmark',
    short: 'Modèles & méthodologie',
    tab: 'Benchmark',
    icon: BarChart3,
  },
];

function isActivePath(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarContent({
  scope,
  onNavigate,
}: {
  scope: 'desktop' | 'mobile';
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { pcOnline, current, now, latestSound, espOnline } = useTelemetry();

  const pcTs = parseDate(current?.updated_at);
  const pcAge = pcTs !== null ? Math.max(0, (now - pcTs) / 1000) : null;
  const soundTs = soundTimestamp(latestSound);
  const soundAge = soundTs !== null ? Math.max(0, (now - soundTs) / 1000) : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto px-5 py-6">
      {/* Identité officielle du projet */}
      <Link href="/" onClick={onNavigate} className="flex items-start gap-3">
        <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-sky-400/30 bg-gradient-to-br from-sky-500/25 via-slate-900 to-violet-500/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_8px_24px_-8px_rgba(56,189,248,0.5)]">
          <Radar className="h-5 w-5 text-sky-300" />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-bold leading-snug tracking-tight text-slate-50">
            Un serveur sous surveillance
          </span>
          <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">
            Supervision Prédictive &amp; Sécurité — Serveur CRI
          </span>
        </span>
      </Link>

      {/* État temps réel des deux sources */}
      <div className="space-y-3 rounded-2xl border border-slate-800/80 bg-slate-950/50 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
          Sources temps réel
        </p>

        <div className="flex items-start gap-2.5">
          <span className="relative mt-1 flex h-2 w-2 shrink-0">
            {pcOnline && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={cn(
                'relative inline-flex h-2 w-2 rounded-full',
                pcOnline ? 'bg-emerald-400' : 'bg-amber-400',
              )}
            />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-200">PC MATLAB</p>
              <span
                className={cn(
                  'text-[10px] font-semibold uppercase tracking-[0.1em]',
                  pcOnline ? 'text-emerald-300' : 'text-amber-300',
                )}
              >
                {pcOnline ? 'En ligne' : 'Hors ligne'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
              {pcOnline
                ? 'UPSERT etat_courant_cri · lu toutes les 1,2 s'
                : 'En attente du lancement MATLAB'}
            </p>
            {!pcOnline && current && pcAge !== null && (
              <p className="num mt-0.5 text-[10px] text-slate-500">
                Dernière synchro il y a {formatAge(pcAge)}
              </p>
            )}
          </div>
        </div>

        <div className="h-px bg-slate-800/70" />

        <div className="flex items-start gap-2.5">
          <span className="relative mt-1 flex h-2 w-2 shrink-0">
            {espOnline && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
            )}
            <span
              className={cn(
                'relative inline-flex h-2 w-2 rounded-full',
                espOnline ? 'bg-violet-400' : 'bg-slate-500',
              )}
            />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-200">ESP32 · KY-037</p>
              <span
                className={cn(
                  'text-[10px] font-semibold uppercase tracking-[0.1em]',
                  espOnline ? 'text-violet-300' : 'text-slate-400',
                )}
              >
                {espOnline ? 'En direct' : 'Hors ligne'}
              </span>
            </div>
            <p className="num mt-0.5 text-[11px] leading-snug text-slate-400">
              {latestSound
                ? `${fmt(latestSound.son_db, 1)} dB · ${latestSound.statut ?? '—'}`
                : 'Aucune mesure reçue'}
            </p>
            {espOnline && soundAge !== null && (
              <p className="num mt-0.5 text-[10px] text-slate-500">
                il y a {formatAge(soundAge)} · cadence 2 s
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex flex-col gap-1" aria-label="Navigation principale">
        {NAV_ITEMS.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
                active
                  ? 'text-slate-50'
                  : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100',
              )}
            >
              {active && (
                <motion.span
                  layoutId={`nav-glow-${scope}`}
                  className="absolute inset-0 rounded-xl border border-sky-400/25 bg-gradient-to-r from-sky-500/15 via-slate-800/60 to-transparent shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                  transition={{ type: 'spring', stiffness: 400, damping: 34 }}
                />
              )}
              <span
                className={cn(
                  'relative grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition-colors',
                  active
                    ? 'border-sky-400/30 bg-sky-500/15 text-sky-300'
                    : 'border-slate-800 bg-slate-900/60 text-slate-400 group-hover:text-slate-200',
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="relative min-w-0 flex-1">
                <span className="block font-medium leading-tight">{item.label}</span>
                <span
                  className={cn(
                    'mt-0.5 block truncate text-[11px]',
                    active ? 'text-slate-400' : 'text-slate-500',
                  )}
                >
                  {item.short}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-1.5 pt-2 text-[10px] leading-relaxed text-slate-500">
        <p className="num">
          PC &lt; {PC_STALE_MS / 1000} s · ESP32 &lt; {ESP32_STALE_MS / 1000} s · état 1,2 s
        </p>
        <p>Next.js · Supabase Realtime · MATLAB · ESP32</p>
      </div>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { pcOnline, now, current, latestSound } = useTelemetry();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [juryOpen, setJuryOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const pcTs = parseDate(current?.updated_at);
  const pcAge = pcTs !== null ? Math.max(0, (now - pcTs) / 1000) : null;

  // Fermer tous les panneaux à chaque changement de page.
  useEffect(() => {
    setDrawerOpen(false);
    setJuryOpen(false);
    setQrOpen(false);
  }, [pathname]);

  // Verrouiller le fond + fermeture par Échap dès qu'un panneau est ouvert.
  useEffect(() => {
    const anyOpen = drawerOpen || juryOpen || qrOpen;
    if (!anyOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        setJuryOpen(false);
        setQrOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen, juryOpen, qrOpen]);

  const headerButton =
    'inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400/40 hover:bg-sky-500/10 hover:text-sky-200';
  const mobileIconButton =
    'grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-800 bg-slate-900/70 text-slate-200 transition-colors hover:border-sky-400/40 hover:text-white';

  return (
    <div className="min-h-screen">
      {/* Barre latérale fixe (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[280px] flex-col border-r border-slate-800/70 bg-[#050912]/85 backdrop-blur-xl lg:flex">
        <SidebarContent scope="desktop" />
      </aside>

      {/* En-tête mobile */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-800/70 bg-[#050912]/85 px-3 py-2.5 backdrop-blur-xl lg:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Ouvrir le menu de navigation"
            aria-expanded={drawerOpen}
            className={mobileIconButton}
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/" className="flex min-w-0 flex-1 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-sky-400/30 bg-gradient-to-br from-sky-500/25 via-slate-900 to-violet-500/20">
              <Radar className="h-4 w-4 text-sky-300" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[12px] font-bold leading-tight tracking-tight text-slate-50">
                Un serveur sous surveillance
              </span>
              <span className="block truncate text-[9px] leading-tight text-slate-400">
                Supervision Prédictive &amp; Sécurité — Serveur CRI
              </span>
            </span>
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setJuryOpen(true)}
            aria-label="Ouvrir le mode jury"
            title="Mode Jury"
            className={mobileIconButton}
          >
            <BookOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            aria-label="Afficher le QR Code mobile"
            title="QR Code mobile"
            className={mobileIconButton}
          >
            <QrCode className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Tiroir mobile (navigation + sources) */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            key="nav-drawer-wrap"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 lg:hidden"
          >
            <div
              className="absolute inset-0 bg-black/65 backdrop-blur-sm"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: -330 }}
              animate={{ x: 0 }}
              exit={{ x: -330 }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              className="absolute inset-y-0 left-0 w-[300px] max-w-[86vw] border-r border-slate-800/80 bg-[#070C17]/95 shadow-[24px_0_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
              aria-label="Menu de navigation"
            >
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fermer le menu"
                className="absolute right-3 top-4 z-10 grid h-9 w-9 place-items-center rounded-xl border border-slate-800 bg-slate-900/80 text-slate-300 transition-colors hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
              <SidebarContent scope="mobile" onNavigate={() => setDrawerOpen(false)} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Contenu principal */}
      <main className="lg:pl-[280px]">
        {/* Barre supérieure desktop : état + actions globales */}
        <div className="sticky top-0 z-30 hidden border-b border-slate-800/60 bg-[#050912]/80 backdrop-blur-xl lg:block">
          <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 px-8 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative flex h-2 w-2 shrink-0">
                {pcOnline && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={cn(
                    'relative inline-flex h-2 w-2 rounded-full',
                    pcOnline ? 'bg-emerald-400' : 'bg-amber-400',
                  )}
                />
              </span>
              <span
                className={cn(
                  'text-[11px] font-semibold uppercase tracking-[0.12em]',
                  pcOnline ? 'text-emerald-300' : 'text-amber-300',
                )}
              >
                {pcOnline ? 'PC MATLAB EN LIGNE' : 'PC MATLAB HORS LIGNE'}
              </span>
              {pcAge !== null && (
                <span className="num text-[10px] text-slate-500">
                  {pcOnline
                    ? `maj il y a ${formatAge(pcAge)}`
                    : `dernière synchro il y a ${formatAge(pcAge)}`}
                </span>
              )}
              {latestSound && (
                <span className="num hidden text-[10px] text-violet-300/90 xl:inline">
                  · son {fmt(latestSound.son_db, 1)} dB
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => setJuryOpen(true)} className={headerButton}>
                <BookOpen className="h-4 w-4" />
                Mode Jury
              </button>
              <button type="button" onClick={() => setQrOpen(true)} className={headerButton}>
                <QrCode className="h-4 w-4" />
                QR Code Mobile
              </button>
            </div>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[1440px] px-4 py-5 pb-28 sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Barre de navigation inférieure fixe (mobile) */}
      <nav
        aria-label="Navigation mobile"
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-800/80 bg-[#050912]/95 backdrop-blur-xl lg:hidden"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-w-0 flex-col items-center gap-1 px-1 py-2 text-[9.5px] font-medium leading-none transition-colors',
                  active ? 'text-sky-300' : 'text-slate-500 hover:text-slate-300',
                )}
              >
                {active && (
                  <span className="absolute left-1/2 top-0 h-0.5 w-8 -translate-x-1/2 rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.8)]" />
                )}
                <Icon className="h-[18px] w-[18px]" />
                <span className="truncate">{item.tab}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Panneaux globaux accessibles depuis toutes les pages */}
      <JuryDrawer open={juryOpen} onClose={() => setJuryOpen(false)} />
      <QrModal open={qrOpen} onClose={() => setQrOpen(false)} />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <TelemetryProvider>
      <Shell>{children}</Shell>
    </TelemetryProvider>
  );
}

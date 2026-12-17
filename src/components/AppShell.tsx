'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  HelpCircle,
  Loader2,
  Menu,
  QrCode,
  Radar,
  Server,
  ShieldAlert,
  Volume2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { TelemetryProvider, useTelemetry } from '@/hooks/useTelemetry';
import { HelpDrawer } from '@/components/HelpDrawer';
import { QrModal } from '@/components/QrModal';
import { cn } from '@/lib/cn';
import { snapshotTime } from '@/lib/derive';
import {
  formatClock,
  formatDate,
  formatRelativeDayClock,
  parseDate,
  relativeDayLabel,
} from '@/lib/format';

interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Supervision',
    short: 'Vue d’ensemble',
    icon: Activity,
  },
  {
    href: '/serveur',
    label: 'Serveur CRI',
    short: 'Le serveur en direct',
    icon: Server,
  },
  {
    href: '/prediction',
    label: 'Prédiction & RUL',
    short: 'Maintenance prédictive',
    icon: Clock,
  },
  {
    href: '/acoustique',
    label: 'Acoustique ESP32',
    short: 'Capteur sonore',
    icon: Volume2,
  },
  {
    href: '/cybersecurite',
    label: 'Cybersécurité',
    short: 'Intrusions & incidents',
    icon: ShieldAlert,
  },
  {
    href: '/benchmark',
    label: 'Benchmark',
    short: 'Modèles & méthodologie',
    icon: BarChart3,
  },
];

function isActivePath(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/* ------------------------------------------------------------------ */
/* Pilotage MATLAB : Live BDD ↔ CSV calé sur l'heure                  */
/* ------------------------------------------------------------------ */

function ModeBar({ compact = false }: { compact?: boolean }) {
  const {
    dataMode,
    setDataMode,
    esp32Live,
    setEsp32Live,
    tempsRelatifLabel,
    serverConnected,
    commandError,
    commandPending,
    modeOverride,
    snapshot,
    latestLive,
    liveOnline,
    liveLoading,
    now,
  } = useTelemetry();

  const isRejeu = dataMode === 'rejeu_reel';
  const replayTs = snapshotTime(snapshot);
  const liveTs = parseDate(latestLive?.created_at);

  const replayClock =
    replayTs !== null
      ? formatRelativeDayClock(replayTs, now)
      : tempsRelatifLabel ?? 'calé sur l’heure';
  const replayTitle =
    replayTs !== null
      ? `Relevé CSV du ${formatDate(replayTs)} à ${formatClock(replayTs)} — ${relativeDayLabel(replayTs, now)}${
          tempsRelatifLabel ? ` · ${tempsRelatifLabel}` : ''
        }`
      : 'Relevé CSV calé sur l’heure';

  const liveClock =
    liveTs !== null
      ? formatRelativeDayClock(liveTs, now)
      : liveLoading
        ? 'chargement…'
        : 'aucune mesure';
  const liveTitle =
    liveTs !== null
      ? `Dernière mesure live du ${formatDate(liveTs)} à ${formatClock(liveTs)} — ${relativeDayLabel(liveTs, now)}`
      : 'Aucune mesure dans mesures_serveur_live_cri pour le moment';

  const timeBadge = isRejeu ? `CSV · ${replayClock}` : `Live · ${liveClock}`;
  const timeTitle = isRejeu ? replayTitle : liveTitle;

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', compact && 'gap-1')}>
      <div
        className="inline-flex items-center rounded-full border border-slate-800/80 bg-slate-900/80 p-0.5"
        role="group"
        aria-label="Mode des données"
      >
        <button
          type="button"
          onClick={() => void setDataMode('direct')}
          aria-pressed={!isRejeu}
          className={cn(
            'rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] transition-colors',
            !isRejeu
              ? 'bg-sky-500/25 text-sky-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
              : 'text-slate-400 hover:text-slate-200',
          )}
        >
          Live BDD
        </button>
        <button
          type="button"
          onClick={() => void setDataMode('rejeu_reel')}
          aria-pressed={isRejeu}
          className={cn(
            'rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] transition-colors',
            isRejeu
              ? 'bg-violet-500/25 text-violet-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
              : 'text-slate-400 hover:text-slate-200',
          )}
        >
          CSV calé sur l’heure
        </button>
      </div>

      <span
        className={cn(
          'num inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-medium',
          isRejeu
            ? serverConnected
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            : liveTs !== null && liveOnline
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-sky-500/30 bg-sky-500/10 text-sky-200',
        )}
        title={timeTitle}
      >
        {timeBadge}
      </span>

      <button
        type="button"
        onClick={() => void setEsp32Live(!esp32Live)}
        disabled={!isRejeu}
        aria-pressed={esp32Live}
        title={
          isRejeu
            ? 'Activer ou couper la trame sonore ESP32 dans le rejeu CSV'
            : 'Disponible en mode CSV calé sur l’heure'
        }
        className={cn(
          'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] transition-colors',
          esp32Live
            ? 'border-violet-400/50 bg-violet-500/20 text-violet-100'
            : 'border-slate-800 bg-slate-900/70 text-slate-500',
          !isRejeu && 'cursor-not-allowed opacity-60',
        )}
      >
        <Volume2 className="h-3 w-3" />
        ESP32 {esp32Live ? 'Live' : 'Off'}
      </button>

      {commandPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" aria-label="Commande en cours" />}
      {modeOverride && (
        <span
          title={`Bascule locale uniquement : ${commandError ?? 'MATLAB n’a pas confirmé le mode.'}`}
          className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200"
        >
          <AlertTriangle className="h-3 w-3" />
          Bascule locale
        </span>
      )}
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full min-h-0 flex-col gap-6 overflow-y-auto px-5 py-6">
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
                  layoutId="nav-glow"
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

      <div className="mt-auto space-y-1 pt-2 text-[10px] leading-relaxed text-slate-500">
        <p>CRI · École Polytechnique de Thiès (EPT)</p>
        <p>Next.js · Supabase · MATLAB · ESP32</p>
      </div>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  // Fermer tous les panneaux à chaque changement de page.
  useEffect(() => {
    setDrawerOpen(false);
    setHelpOpen(false);
    setQrOpen(false);
  }, [pathname]);

  // Verrouiller le fond + fermeture par Échap dès qu'un panneau est ouvert.
  useEffect(() => {
    const anyOpen = drawerOpen || helpOpen || qrOpen;
    if (!anyOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        setHelpOpen(false);
        setQrOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen, helpOpen, qrOpen]);

  const topBarButton =
    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-400 transition-colors hover:bg-slate-800/60 hover:text-slate-100';
  const mobileIconButton =
    'grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-800 bg-slate-900/70 text-slate-300 transition-colors hover:border-sky-400/40 hover:text-white';

  return (
    <div className="min-h-screen">
      {/* Barre latérale fixe (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[280px] flex-col border-r border-slate-800/70 bg-[#050912]/85 backdrop-blur-xl lg:flex">
        <SidebarContent />
      </aside>

      {/* En-tête mobile */}
      <header className="sticky top-0 z-30 border-b border-slate-800/70 bg-[#050912]/85 backdrop-blur-xl lg:hidden">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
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
              onClick={() => setHelpOpen(true)}
              aria-label="Ouvrir l’aide"
              title="Aide"
              className={mobileIconButton}
            >
              <HelpCircle className="h-4 w-4" />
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
        </div>
        <div className="border-t border-slate-800/50 px-3 py-1.5">
          <ModeBar compact />
        </div>
      </header>

      {/* Tiroir mobile (navigation) */}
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
              <SidebarContent onNavigate={() => setDrawerOpen(false)} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Contenu principal */}
      <main className="lg:pl-[280px]">
        {/* Barre supérieure desktop : pilotage du mode + actions discrètes */}
        <div className="sticky top-0 z-30 hidden border-b border-slate-800/40 bg-[#050912]/70 backdrop-blur-xl lg:block">
          <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-8 py-2">
            <ModeBar />
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setHelpOpen(true)} className={topBarButton}>
                <HelpCircle className="h-3.5 w-3.5" />
                Aide
              </button>
              <span className="h-4 w-px bg-slate-800" aria-hidden="true" />
              <button type="button" onClick={() => setQrOpen(true)} className={topBarButton}>
                <QrCode className="h-3.5 w-3.5" />
                QR Code Mobile
              </button>
            </div>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[1440px] px-4 py-5 pb-10 sm:px-6 lg:px-8 lg:py-8">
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

      {/* Panneaux globaux accessibles depuis toutes les pages */}
      <HelpDrawer open={helpOpen} onClose={() => setHelpOpen(false)} />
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

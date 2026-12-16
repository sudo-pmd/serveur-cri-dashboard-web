'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Clock,
  HelpCircle,
  Menu,
  QrCode,
  Radar,
  ShieldAlert,
  Volume2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { TelemetryProvider } from '@/hooks/useTelemetry';
import { HelpDrawer } from '@/components/HelpDrawer';
import { QrModal } from '@/components/QrModal';
import { cn } from '@/lib/cn';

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
        {/* Barre supérieure desktop : actions discrètes */}
        <div className="sticky top-0 z-30 hidden border-b border-slate-800/40 bg-[#050912]/70 backdrop-blur-xl lg:block">
          <div className="mx-auto flex w-full max-w-[1440px] items-center justify-end gap-1 px-8 py-2">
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

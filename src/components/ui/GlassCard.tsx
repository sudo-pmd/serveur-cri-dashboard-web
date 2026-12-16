'use client';

import type { ReactNode } from 'react';
import { motion, type Variants } from 'framer-motion';
import { cn } from '@/lib/cn';

export const staggerContainer: Variants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.05, delayChildren: 0.02 },
  },
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] },
  },
};

/** Conteneur qui fait apparaître ses enfants en cascade (staggerChildren: 0.05). */
export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={staggerContainer} initial="hidden" animate="show">
      {children}
    </motion.div>
  );
}

const GLASS_BASE =
  'relative h-full overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/75 backdrop-blur-xl shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07),0_18px_40px_-12px_rgba(0,0,0,0.85)]';

const GLASS_HOVER =
  'transition-all duration-300 hover:-translate-y-1 hover:border-sky-500/40 hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07),0_22px_45px_-12px_rgba(56,189,248,0.18)]';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}

/**
 * Carte en verre dépoli du NOC.
 * L'animation Framer (opacity/y) est portée par l'enveloppe ; les classes de survol
 * (translation, bordure, ombre) sont portées par la carte interne pour ne pas être
 * écrasées par le `transform` inline de Framer Motion.
 */
export function GlassCard({ children, className, interactive = true }: GlassCardProps) {
  return (
    <motion.div variants={fadeUp} className="h-full">
      <div className={cn(GLASS_BASE, interactive && GLASS_HOVER, className)}>{children}</div>
    </motion.div>
  );
}

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  right?: ReactNode;
  className?: string;
}

export function CardHeader({ title, subtitle, icon, right, className }: CardHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && (
          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-700/70 bg-slate-800/60 text-slate-300">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-slate-100">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

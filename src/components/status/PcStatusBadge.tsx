'use client';

import { useTelemetry } from '@/hooks/useTelemetry';
import { cn } from '@/lib/cn';
import { formatAge, formatClock, parseDate } from '@/lib/format';

interface PcStatusBadgeProps {
  size?: 'md' | 'sm';
}

/**
 * Badge d'état du PC MATLAB :
 * en ligne si Date.now() − updated_at < 6 000 ms, sinon hors ligne avec le temps écoulé.
 */
export function PcStatusBadge({ size = 'md' }: PcStatusBadgeProps) {
  const { pcOnline, current, now } = useTelemetry();
  const ts = parseDate(current?.updated_at);
  const age = ts !== null ? Math.max(0, (now - ts) / 1000) : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-full border px-3.5 py-2 backdrop-blur-md transition-colors duration-300',
        pcOnline
          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 shadow-[0_0_26px_-6px_rgba(16,185,129,0.5)]'
          : 'border-amber-500/40 bg-amber-500/[0.08] text-amber-200 shadow-[0_0_22px_-8px_rgba(245,158,11,0.35)]',
      )}
    >
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        {pcOnline && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        )}
        <span
          className={cn(
            'relative inline-flex h-2.5 w-2.5 rounded-full',
            pcOnline ? 'bg-emerald-400' : 'bg-amber-400',
          )}
        />
      </span>
      <span
        className={cn(
          'font-semibold uppercase tracking-[0.1em]',
          size === 'sm' ? 'text-[10px]' : 'text-[11px] sm:text-xs',
        )}
      >
        {pcOnline ? 'PC MATLAB EN LIGNE' : 'PC MATLAB HORS LIGNE'}
      </span>
      {ts !== null && size === 'md' && (
        <span className="num text-[10px] font-medium text-slate-400 sm:text-[11px]">
          {pcOnline
            ? `synchronisé à ${formatClock(ts)}`
            : age !== null
              ? `dernière synchro il y a ${formatAge(age)}`
              : ''}
        </span>
      )}
      {ts === null && !pcOnline && size === 'md' && (
        <span className="text-[10px] font-medium text-slate-400 sm:text-[11px]">
          aucune synchronisation reçue
        </span>
      )}
    </div>
  );
}

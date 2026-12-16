'use client';

import { cn } from '@/lib/cn';
import { SOUND_ACTIVE_DB, SOUND_ALERT_DB, VU_MAX_DB, VU_MIN_DB } from '@/lib/constants';
import { clamp, fmt } from '@/lib/format';

const SEGMENTS = 60;
const SPAN = VU_MAX_DB - VU_MIN_DB;
const TICKS = [35, 45, 55, 60, 70, 80, 95];

const LIT_STYLES = {
  emerald: 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.55)]',
  amber: 'bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.6)]',
  ruby: 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.7)]',
} as const;

interface VuMeterProps {
  value: number | null | undefined;
  peak: number | null | undefined;
}

function tickLeft(db: number): number {
  return clamp(((db - VU_MIN_DB) / SPAN) * 100, 2, 98);
}

/** Vu-mètre segmenté de 35 à 95 dB avec indicateur de crête. */
export function VuMeter({ value, peak }: VuMeterProps) {
  const db = typeof value === 'number' && Number.isFinite(value) ? value : null;
  const peakDb = Math.max(
    peak ?? VU_MIN_DB,
    db ?? VU_MIN_DB,
    VU_MIN_DB,
  );
  const peakLeft = clamp(((peakDb - VU_MIN_DB) / SPAN) * 100, 8, 92);

  return (
    <div className="w-full">
      <div className="relative pt-7">
        {/* Indicateur de crête */}
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 transition-[left] duration-500 ease-out"
          style={{ left: `${peakLeft}%` }}
        >
          <div className="flex flex-col items-center">
            <span className="num whitespace-nowrap rounded-md border border-slate-700 bg-slate-950/95 px-1.5 py-0.5 text-[10px] font-semibold text-slate-100 shadow-[0_4px_12px_rgba(0,0,0,0.5)]">
              Crête {fmt(peakDb, 1)} dB
            </span>
            <span className="mt-0.5 h-2.5 w-px bg-slate-400" />
            <span className="h-1.5 w-1.5 rotate-45 bg-slate-300" />
          </div>
        </div>

        {/* Barre segmentée */}
        <div
          role="meter"
          aria-label="Niveau sonore en décibels"
          aria-valuemin={VU_MIN_DB}
          aria-valuemax={VU_MAX_DB}
          aria-valuenow={db !== null ? Math.round(db * 10) / 10 : undefined}
          className="flex h-10 items-stretch gap-px sm:h-12 sm:gap-[3px]"
        >
          {Array.from({ length: SEGMENTS }, (_, i) => {
            const segDb = VU_MIN_DB + ((i + 0.5) / SEGMENTS) * SPAN;
            const lit = db !== null && db >= segDb;
            const zone: keyof typeof LIT_STYLES =
              segDb >= SOUND_ALERT_DB ? 'ruby' : segDb >= SOUND_ACTIVE_DB ? 'amber' : 'emerald';
            return (
              <span
                key={i}
                className={cn(
                  'min-w-0 flex-1 rounded-[2px] transition-[background-color,box-shadow,opacity] duration-300',
                  lit ? LIT_STYLES[zone] : 'bg-slate-800/80',
                )}
              />
            );
          })}
        </div>

        {/* Graduations */}
        <div className="relative mt-2 h-4">
          {TICKS.map((tick) => (
            <span
              key={tick}
              className={cn(
                'num absolute top-0 -translate-x-1/2 text-[10px]',
                tick === SOUND_ALERT_DB
                  ? 'font-semibold text-rose-300'
                  : tick === SOUND_ACTIVE_DB
                    ? 'font-semibold text-amber-300'
                    : 'text-slate-500',
              )}
              style={{ left: `${tickLeft(tick)}%` }}
            >
              {tick}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

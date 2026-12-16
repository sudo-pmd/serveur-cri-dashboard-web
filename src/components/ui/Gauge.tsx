'use client';

import { cn } from '@/lib/cn';
import { clamp } from '@/lib/format';
import { santeColor } from '@/lib/theme';

interface GaugeProps {
  value: number | null | undefined;
  size?: number;
  stroke?: number;
  label?: string;
  sublabel?: string;
  className?: string;
}

/** Jauge circulaire SVG animée (transition fluide de stroke-dashoffset). */
export function Gauge({ value, size = 220, stroke = 16, label, sublabel, className }: GaugeProps) {
  const hasValue = typeof value === 'number' && Number.isFinite(value);
  const pct = clamp(hasValue ? (value as number) : 0, 0, 100);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct / 100);
  const color = santeColor(pct);
  const big = size >= 180;
  const medium = size >= 110;
  const valueSize = big ? 'text-5xl' : medium ? 'text-2xl' : 'text-[13px]';
  const unitSize = big ? 'text-lg' : medium ? 'text-sm' : 'text-[9px]';

  return (
    <div
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Indice de santé ${Math.round(pct)} pour cent`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(30,41,59,0.9)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition:
              'stroke-dashoffset 900ms cubic-bezier(0.22, 1, 0.36, 1), stroke 400ms ease',
            filter: `drop-shadow(0 0 6px ${color}66)`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
        <div className="flex items-baseline gap-0.5">
          <span
            className={cn('num font-semibold leading-none tracking-tight', valueSize)}
            style={{ color: medium ? color : '#F8FAFC' }}
          >
            {hasValue ? Math.round(pct) : '—'}
          </span>
          <span className={cn('num font-medium text-slate-400', unitSize)}>%</span>
        </div>
        {label && (
          <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
            {label}
          </p>
        )}
        {sublabel && <p className="mt-1 text-xs text-slate-500">{sublabel}</p>}
      </div>
    </div>
  );
}

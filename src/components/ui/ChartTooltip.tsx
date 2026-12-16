'use client';

import { cn } from '@/lib/cn';

export interface TooltipEntry {
  name?: string | number;
  value?: number | string | Array<number | string> | null;
  color?: string;
  dataKey?: string | number;
  payload?: unknown;
  [key: string]: unknown;
}

export interface TipRow {
  label: string;
  value: string;
  color?: string;
}

interface ChartTipProps {
  active?: boolean;
  payload?: ReadonlyArray<TooltipEntry>;
  label?: string | number;
  render?: (entries: ReadonlyArray<TooltipEntry>, label?: string | number) => TipRow[];
  formatLabel?: (label: string | number) => string;
}

function defaultRows(entries: ReadonlyArray<TooltipEntry>): TipRow[] {
  const rows: TipRow[] = [];
  for (const entry of entries) {
    if (entry.value === null || entry.value === undefined) continue;
    rows.push({
      label: String(entry.name ?? entry.dataKey ?? ''),
      value: typeof entry.value === 'number' ? String(entry.value) : String(entry.value),
      color: entry.color,
    });
  }
  return rows;
}

/** Infobulle Recharts personnalisée, cohérente avec le design du NOC. */
export function ChartTip({ active, payload, label, render, formatLabel }: ChartTipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const rows = render ? render(payload, label) : defaultRows(payload);
  if (rows.length === 0) return null;

  return (
    <div className="min-w-[150px] rounded-xl border border-slate-700/80 bg-slate-950/95 px-3 py-2 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.85)] backdrop-blur-md">
      {label !== undefined && label !== null && String(label).length > 0 && (
        <p className="num mb-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">
          {formatLabel ? formatLabel(label) : String(label)}
        </p>
      )}
      <div className="space-y-1">
        {rows.map((row, index) => (
          <div
            key={`${row.label}-${index}`}
            className="flex items-center justify-between gap-4 text-xs"
          >
            <span className="flex items-center gap-1.5 text-slate-400">
              {row.color && (
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: row.color }}
                />
              )}
              {row.label}
            </span>
            <span className={cn('num font-medium text-slate-100')}>{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

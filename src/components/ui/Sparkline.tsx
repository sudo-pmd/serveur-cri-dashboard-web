'use client';

import { useId } from 'react';
import { cn } from '@/lib/cn';

interface SparklineProps {
  data: Array<number | null | undefined>;
  color: string;
  width?: number;
  height?: number;
  className?: string;
}

/** Mini-courbe SVG des derniers points d'une métrique. */
export function Sparkline({ data, color, width = 96, height = 36, className }: SparklineProps) {
  const rawId = useId();
  const gradientId = `spark-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const values = data.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (values.length === 0) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={cn('opacity-60', className)}
        aria-hidden="true"
      >
        <line
          x1="3"
          y1={height - 6}
          x2={width - 3}
          y2={height - 6}
          stroke="rgba(100,116,139,0.5)"
          strokeWidth="1.5"
          strokeDasharray="3 4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const series = values.length === 1 ? [values[0], values[0]] : values;
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const padX = 3;
  const padY = 5;
  const stepX = (width - padX * 2) / (series.length - 1);
  const coords = series.map((v, i) => ({
    x: padX + i * stepX,
    y: padY + (1 - (v - min) / span) * (height - padY * 2),
  }));
  const line = coords
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`,
    )
    .join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];
  const area = `${line} L ${last.x.toFixed(2)} ${height} L ${first.x.toFixed(2)} ${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('overflow-visible', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.4" fill={color} stroke="#0B1220" strokeWidth="1.5" />
    </svg>
  );
}

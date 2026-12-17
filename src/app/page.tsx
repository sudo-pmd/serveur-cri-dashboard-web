'use client';

import { useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  Clock,
  Cpu,
  RefreshCw,
  Thermometer,
  Volume2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartTip, type TipRow } from '@/components/ui/ChartTooltip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Gauge } from '@/components/ui/Gauge';
import { CardHeader, GlassCard, Stagger } from '@/components/ui/GlassCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { Sparkline } from '@/components/ui/Sparkline';
import { StatusPill } from '@/components/ui/StatusPill';
import { PcStatusBadge } from '@/components/status/PcStatusBadge';
import { ServerChassis } from '@/components/ServerChassis';
import { useTelemetry } from '@/hooks/useTelemetry';
import { cn } from '@/lib/cn';
import {
  OVERVIEW_TABLE_ROWS,
  SOUND_ACTIVE_DB,
  SPARKLINE_POINTS,
  TEMP_CRITICAL_C,
} from '@/lib/constants';
import { isStableRulValue, rulValues, rulTone } from '@/lib/derive';
import {
  fmt,
  fmtInt,
  fmtSigned,
  formatAge,
  formatClock,
  soundTimestamp,
} from '@/lib/format';
import {
  HEX,
  TONE_TEXT,
  etatLabel,
  etatTone,
  isNum,
  santeTone,
  scenarioLabel,
  scenarioTone,
  tempTone,
  type Tone,
} from '@/lib/theme';
import type { MetricsFields } from '@/lib/types';

interface MahalDatum {
  id: number;
  label: string;
  score: number | null;
  seuil: number | null;
}

interface DualDatum {
  ts: number;
  label: string;
  temp: number | null;
  son: number | null;
}

interface KpiCardProps {
  title: string;
  value: ReactNode;
  unit?: string;
  sub: ReactNode;
  icon: ReactNode;
  accent: Tone;
  badge: ReactNode;
  valueClassName?: string;
  children?: ReactNode;
}

function KpiCard({
  title,
  value,
  unit,
  sub,
  icon,
  accent,
  badge,
  valueClassName,
  children,
}: KpiCardProps) {
  return (
    <GlassCard className="flex flex-col p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-60"
        style={{
          background: `linear-gradient(90deg, transparent, ${HEX[accent]}, transparent)`,
        }}
      />
      <div className="flex items-center justify-between gap-2">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border"
          style={{
            borderColor: `${HEX[accent]}45`,
            backgroundColor: `${HEX[accent]}14`,
            color: HEX[accent],
          }}
        >
          {icon}
        </span>
        {badge}
      </div>
      <p className="mt-2.5 text-[10.5px] font-semibold uppercase leading-snug tracking-[0.12em] text-slate-400">
        {title}
      </p>
      <p
        className={cn(
          'num mt-1.5 text-[24px] font-semibold leading-none tracking-tight text-slate-50 xl:text-[26px]',
          valueClassName,
        )}
      >
        {value}
        {unit && <span className="ml-1 text-[13px] font-medium text-slate-400">{unit}</span>}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-snug text-slate-400">
        {sub}
      </div>
      {children && <div className="mt-auto pt-3">{children}</div>}
    </GlassCard>
  );
}

export default function OverviewPage() {
  const {
    snapshot,
    history,
    sounds,
    latestSound,
    espOnline,
    loading,
    error,
    tableMissing,
    pcOnline,
    autoRefresh,
    setAutoRefresh,
    refreshing,
    refresh,
    now,
  } = useTelemetry();

  const row: MetricsFields | null = snapshot?.row ?? null;
  const at = snapshot?.at ?? null;

  const mahalData = useMemo<MahalDatum[]>(
    () =>
      history.slice(-60).map((r) => ({
        id: r.id,
        label: formatClock(r.created_at),
        score: r.score_mahal,
        seuil: r.seuil_mahal,
      })),
    [history],
  );

  const dualData = useMemo<DualDatum[]>(() => {
    const map = new Map<number, DualDatum>();
    for (const r of history.slice(-60)) {
      const ts = Date.parse(r.created_at);
      if (!Number.isFinite(ts) || !isNum(r.temp_c)) continue;
      map.set(ts, { ts, label: formatClock(ts), temp: r.temp_c, son: null });
    }
    for (const s of sounds.slice(-60)) {
      const ts = soundTimestamp(s);
      if (ts === null || !isNum(s.son_db)) continue;
      const existing = map.get(ts);
      if (existing) {
        existing.son = s.son_db;
      } else {
        map.set(ts, { ts, label: formatClock(ts), temp: null, son: s.son_db });
      }
    }
    return [...map.values()].sort((a, b) => a.ts - b.ts);
  }, [history, sounds]);

  const seuilRef = row && isNum(row.seuil_mahal) ? row.seuil_mahal : null;
  const mahalMax = useMemo(() => {
    const values = mahalData
      .map((d) => (isNum(d.score) ? d.score : 0))
      .concat(seuilRef !== null ? [seuilRef * 1.25] : []);
    return Math.max(...values, 1);
  }, [mahalData, seuilRef]);

  const tempValues = dualData.map((d) => d.temp).filter(isNum);
  const sonValues = dualData.map((d) => d.son).filter(isNum);
  const tempDomain: [number, number] =
    tempValues.length > 0
      ? [Math.floor(Math.min(...tempValues) - 2), Math.ceil(Math.max(...tempValues) + 2)]
      : [30, 70];
  const sonDomain: [number, number] =
    sonValues.length > 0
      ? [Math.max(0, Math.floor(Math.min(...sonValues) - 4)), Math.ceil(Math.max(...sonValues) + 4)]
      : [30, 95];

  const sparkPower = history.slice(-SPARKLINE_POINTS).map((r) => r.puissance_w);
  const sparkTemp = history.slice(-SPARKLINE_POINTS).map((r) => r.temp_c);
  const sparkSound = sounds.slice(-SPARKLINE_POINTS).map((s) => s.son_db);

  const rawRul = history.slice(-SPARKLINE_POINTS).map((r) => rulValues(r).globale);
  const positiveRul = rawRul.filter((v): v is number => isNum(v) && v >= 0);
  const stableFloor = Math.max(60, ...positiveRul) * 1.15;
  const sparkRul = rawRul.map((v) => (!isNum(v) ? null : v < 0 ? stableFloor : v));

  const rul = rulValues(row);
  const rulStable = isStableRulValue(rul.globale);

  const liveDb = latestSound?.son_db ?? row?.son_db ?? null;
  const soundTs = soundTimestamp(latestSound);
  const soundAge = soundTs !== null ? Math.max(0, (now - soundTs) / 1000) : null;
  const sonStatut = latestSound?.statut ?? null;

  const showLoading = loading && !row;
  const showEmpty = !loading && !row;

  const tableRows = [...history].slice(-OVERVIEW_TABLE_ROWS).reverse();

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Supervision hybride · Serveur CRI"
        title="Un serveur sous surveillance"
        description="Détecter les anomalies et prévoir la panne du serveur du CRI à partir de ses signaux : télémétrie MATLAB, acoustique ESP32 et cybersécurité."
        actions={
          <>
            {row && (
              <span
                className={cn(
                  'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[11px] font-semibold uppercase tracking-[0.1em]',
                  row.etat_code === 2
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                    : row.etat_code === 1
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
                )}
              >
                <span className="relative inline-flex h-1.5 w-1.5 shrink-0">
                  {row.etat_code === 2 && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  )}
                  <span
                    className={cn(
                      'relative inline-flex h-1.5 w-1.5 rounded-full',
                      row.etat_code === 2
                        ? 'bg-rose-400'
                        : row.etat_code === 1
                          ? 'bg-amber-400'
                          : 'bg-emerald-400',
                    )}
                  />
                </span>
                Scénario · {scenarioLabel(row.scenario)}
              </span>
            )}
            <div className="inline-flex h-10 items-center gap-1 rounded-full border border-slate-800/80 bg-slate-900/70 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={refresh}
                title="Rafraîchir maintenant"
                aria-label="Rafraîchir maintenant"
                className="grid h-8 w-8 place-items-center rounded-full text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
              </button>
              <button
                type="button"
                onClick={() => setAutoRefresh(!autoRefresh)}
                aria-pressed={autoRefresh}
                title="Activer ou désactiver le rafraîchissement automatique"
                className={cn(
                  'num inline-flex h-8 items-center rounded-full border px-3.5 text-[10px] font-semibold uppercase tracking-[0.1em] transition-colors',
                  autoRefresh
                    ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200',
                )}
              >
                Auto 1,2 s · {autoRefresh ? 'ON' : 'OFF'}
              </button>
            </div>
          </>
        }
      />

      <PcStatusBadge />

      {error && !tableMissing && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/[0.07] px-4 py-3 text-xs text-rose-200">
          <span>
            Erreur de lecture Supabase : <span className="num">{error}</span>
          </span>
          <button
            type="button"
            onClick={refresh}
            className="rounded-lg border border-rose-400/40 px-2.5 py-1 font-semibold text-rose-100 transition-colors hover:bg-rose-500/20"
          >
            Réessayer
          </button>
        </div>
      )}

      {showLoading && (
        <GlassCard interactive={false} className="p-10">
          <div className="flex flex-col items-center justify-center gap-3 text-center">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
            <p className="text-sm text-slate-300">Connexion à Supabase et chargement du flux…</p>
            <p className="text-xs text-slate-500">
              Lecture de etat_courant_cri, surveillance_serveur_cri et mesures_son_cri
            </p>
          </div>
        </GlassCard>
      )}

      {showEmpty && <EmptyState tableMissing={tableMissing} />}

      {row && (
        <>
          {/* Bannière dynamique : état système, scénario, cause probable */}
          <Stagger>
            <GlassCard
              interactive={false}
              className={cn('p-0', row.etat_code === 2 && 'animate-critical-border')}
            >
              {(() => {
                const tone = etatTone(row.etat_code);
                const color = HEX[tone];
                const critical = row.etat_code === 2;
                const stateText = etatLabel(row.etat_code, row.etat_texte).toUpperCase();
                return (
                  <>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-1.5"
                      style={{
                        background: `linear-gradient(180deg, ${color}, ${color}22)`,
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full opacity-20 blur-3xl"
                      style={{ backgroundColor: color }}
                    />
                    <div className="relative flex flex-col gap-4 p-5 pl-6 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex items-start gap-3.5">
                        <span
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border"
                          style={{
                            borderColor: `${color}55`,
                            backgroundColor: `${color}1a`,
                            color,
                          }}
                        >
                          <BrainCircuit className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                            État système · diagnostic MATLAB
                            {!pcOnline && ' · dernier état connu'}
                          </p>
                          <p
                            className={cn(
                              'mt-1 text-2xl font-bold tracking-tight sm:text-3xl',
                              TONE_TEXT[tone],
                            )}
                          >
                            {stateText}
                          </p>
                          <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-slate-300">
                            <span className="text-slate-500">Cause probable : </span>
                            {row.cause_probable?.trim() ||
                              'Aucun diagnostic textuel transmis pour ce relevé.'}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-col lg:items-end">
                        <StatusPill tone={scenarioTone(row.scenario)} dot pulse={critical}>
                          Scénario · {scenarioLabel(row.scenario)}
                        </StatusPill>
                        {at && (
                          <span className="num text-[10px] text-slate-500">
                            Mise à jour {formatClock(at)}
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                );
              })()}
            </GlassCard>
          </Stagger>

          {/* 5 cartes KPI */}
          <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {/* 1. Puissance + CPU */}
            <KpiCard
              title="Puissance"
              value={fmt(row.puissance_w, 1)}
              unit="W"
              icon={<Cpu className="h-4 w-4" />}
              accent="cyan"
              badge={<StatusPill tone="cyan">CSV REJEU</StatusPill>}
              sub={<span className="num">CPU : {fmt(row.cpu_ghz, 2)} GHz</span>}
            >
              <Sparkline data={sparkPower} color={HEX.cyan} width={150} height={30} className="w-full" />
            </KpiCard>

            {/* 2. Température + ventilateur */}
            <KpiCard
              title="Température"
              value={fmt(row.temp_c, 1)}
              unit="°C"
              icon={<Thermometer className="h-4 w-4" />}
              accent={tempTone(row.temp_c) === 'emerald' ? 'cyan' : tempTone(row.temp_c)}
              badge={<StatusPill tone="cyan">CSV REJEU</StatusPill>}
              sub={
                <>
                  <span className="num">Ventilateur : {fmtInt(row.vent_pct)} %</span>
                  <span className="text-slate-600">·</span>
                  <span
                    className={cn(
                      'num font-medium',
                      isNum(row.pente_temp) && row.pente_temp > 0.2
                        ? 'text-amber-300'
                        : 'text-slate-300',
                    )}
                  >
                    {fmtSigned(row.pente_temp, 2)} °C/min
                  </span>
                </>
              }
            >
              <Sparkline
                data={sparkTemp}
                color={tempTone(row.temp_c) === 'ruby' ? HEX.ruby : HEX.amber}
                width={150}
                height={30}
                className="w-full"
              />
            </KpiCard>

            {/* 3. Niveau sonore ESP32 */}
            <div className="sm:col-span-2 lg:col-span-1">
              <KpiCard
                title="Son ESP32"
                value={fmt(liveDb, 1)}
                unit="dB"
                icon={<Volume2 className="h-4 w-4" />}
                accent="violet"
                badge={
                  <StatusPill tone="violet" dot pulse={espOnline}>
                    ESP32 LIVE
                  </StatusPill>
                }
                sub={
                  <>
                    <span>Statut :</span>
                    <span
                      className={cn(
                        'num font-medium',
                        sonStatut === 'ALERTE'
                          ? 'text-rose-300'
                          : sonStatut === 'ACTIF'
                            ? 'text-amber-300'
                            : 'text-emerald-300',
                      )}
                    >
                      {sonStatut ?? '—'}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="num">
                      {latestSound && espOnline && soundAge !== null
                        ? `micro il y a ${formatAge(soundAge)}`
                        : 'dernier relevé micro'}
                    </span>
                  </>
                }
              >
                <Sparkline data={sparkSound} color={HEX.violet} width={150} height={30} className="w-full" />
              </KpiCard>
            </div>

            {/* 4. Indice de santé */}
            <KpiCard
              title="Indice de santé"
              value={fmtInt(row.indice_sante)}
              unit="%"
              icon={<Activity className="h-4 w-4" />}
              accent={santeTone(row.indice_sante)}
              valueClassName={cn(
                santeTone(row.indice_sante) === 'emerald' && 'text-emerald-300',
                santeTone(row.indice_sante) === 'amber' && 'text-amber-300',
                santeTone(row.indice_sante) === 'ruby' && 'text-rose-300',
              )}
              badge={<StatusPill tone="cyan">CSV REJEU</StatusPill>}
              sub={
                <span className="num">
                  Mahalanobis {fmt(row.score_mahal, 2)} / seuil {fmt(row.seuil_mahal, 2)}
                </span>
              }
            >
              <div className="flex justify-end">
                <Gauge value={row.indice_sante} size={52} stroke={5} />
              </div>
            </KpiCard>

            {/* 5. RUL globale minimale */}
            <KpiCard
              title="RUL globale"
              value={
                rulStable ? (
                  <span className="text-emerald-300">Stable</span>
                ) : (
                  <span className={TONE_TEXT[rulTone(rul.globale)]}>{fmtInt(rul.globale)}</span>
                )
              }
              unit={rulStable ? '> 24 h' : 'min'}
              icon={<Clock className="h-4 w-4" />}
              accent={rulTone(rul.globale)}
              badge={<StatusPill tone="cyan">CSV REJEU</StatusPill>}
              sub={
                <>
                  <span className="min-w-0 truncate">
                    Critique : <span className="text-slate-300">{row.composant_critique ?? '—'}</span>
                  </span>
                  {!rulStable && isNum(row.rul_bas) && isNum(row.rul_haut) && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span className="num">
                        [{fmtInt(row.rul_bas)} – {fmtInt(row.rul_haut)}]
                      </span>
                    </>
                  )}
                </>
              }
            >
              <Sparkline
                data={sparkRul}
                color={rulStable ? HEX.emerald : HEX.ruby}
                width={150}
                height={30}
                className="w-full"
              />
            </KpiCard>
          </Stagger>

          {/* Aperçu du châssis serveur — Le serveur en direct */}
          <Stagger>
            <ServerChassis variant="compact" />
          </Stagger>

          {/* 2 graphiques principaux */}
          <Stagger className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Mahalanobis */}
            <GlassCard className="flex flex-col p-5">
              <CardHeader
                icon={<Activity className="h-4 w-4 text-sky-300" />}
                title="Score de Mahalanobis"
                subtitle="Écart global des 7 canaux par rapport à la référence saine (fenêtre 30 min)"
                right={
                  <>
                    <span className="num text-lg font-semibold text-slate-100">
                      {fmt(row.score_mahal, 2)}
                    </span>
                    {seuilRef !== null && isNum(row.score_mahal) && (
                      <StatusPill tone={row.score_mahal > seuilRef ? 'ruby' : 'emerald'} dot>
                        {row.score_mahal > seuilRef ? 'Seuil dépassé' : 'Sous le seuil'}
                      </StatusPill>
                    )}
                  </>
                }
              />

              <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HEX.cyan }} />
                  Score de Mahalanobis
                </span>
                {seuilRef !== null && (
                  <span className="flex items-center gap-1.5">
                    <span
                      className="h-0.5 w-4 rounded-full"
                      style={{
                        backgroundImage: `repeating-linear-gradient(90deg, ${HEX.ruby} 0 4px, transparent 4px 7px)`,
                      }}
                    />
                    Seuil d’alarme · {fmt(seuilRef, 2)}
                  </span>
                )}
              </div>

              <div className="mt-3 h-[270px] w-full">
                {mahalData.some((d) => isNum(d.score)) ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={mahalData} margin={{ top: 10, right: 12, bottom: 0, left: -16 }}>
                      <defs>
                        <linearGradient id="mahalFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={HEX.cyan} stopOpacity={0.45} />
                          <stop offset="100%" stopColor={HEX.cyan} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(148,163,184,0.10)"
                        vertical={false}
                      />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={48} />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        width={46}
                        domain={[0, Math.ceil(mahalMax * 1.18 * 10) / 10]}
                      />
                      <Tooltip
                        cursor={{ stroke: 'rgba(148,163,184,0.25)' }}
                        content={
                          <ChartTip
                            render={(entries) => {
                              const d = entries[0]?.payload as MahalDatum | undefined;
                              if (!d) return [];
                              const tipRows: TipRow[] = [];
                              if (isNum(d.score)) {
                                tipRows.push({
                                  label: 'Mahalanobis',
                                  value: fmt(d.score, 2),
                                  color: HEX.cyan,
                                });
                              }
                              if (isNum(d.seuil)) {
                                tipRows.push({
                                  label: 'Seuil',
                                  value: fmt(d.seuil, 2),
                                  color: HEX.ruby,
                                });
                              }
                              return tipRows;
                            }}
                          />
                        }
                      />
                      {seuilRef !== null && (
                        <ReferenceLine
                          y={seuilRef}
                          stroke={HEX.ruby}
                          strokeDasharray="6 5"
                          strokeWidth={1.5}
                          label={{
                            value: `Seuil ${fmt(seuilRef, 2)}`,
                            position: 'insideTopRight',
                            fill: '#FDA4AF',
                            fontSize: 10,
                          }}
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="score"
                        name="Score de Mahalanobis"
                        stroke={HEX.cyan}
                        strokeWidth={2}
                        fill="url(#mahalFill)"
                        dot={false}
                        activeDot={{ r: 4, fill: HEX.cyan, stroke: '#0B1220', strokeWidth: 2 }}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="grid h-full place-items-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">
                    Aucun score de Mahalanobis transmis pour le moment.
                  </div>
                )}
              </div>
            </GlassCard>

            {/* Température vs bruit */}
            <GlassCard className="flex flex-col p-5">
              <CardHeader
                icon={<Volume2 className="h-4 w-4 text-violet-300" />}
                title="Température serveur vs niveau sonore ESP32"
                subtitle="Double axe : température du serveur (gauche) et niveau sonore de la salle (droite)"
              />

              <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HEX.amber }} />
                  Température [CSV] (°C)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HEX.violet }} />
                  Niveau sonore ESP32 (dB)
                </span>
                <span className="num ml-auto text-slate-500">
                  Seuil activité {SOUND_ACTIVE_DB} dB · critique {TEMP_CRITICAL_C} °C
                </span>
              </div>

              <div className="mt-3 h-[270px] w-full">
                {dualData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={dualData} margin={{ top: 10, right: 0, bottom: 0, left: -16 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(148,163,184,0.10)"
                        vertical={false}
                      />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={44} />
                      <YAxis
                        yAxisId="temp"
                        tickLine={false}
                        axisLine={false}
                        width={46}
                        domain={tempDomain}
                        tickFormatter={(value: number) => `${value}°`}
                      />
                      <YAxis
                        yAxisId="son"
                        orientation="right"
                        tickLine={false}
                        axisLine={false}
                        width={40}
                        domain={sonDomain}
                        tickFormatter={(value: number) => `${value}`}
                      />
                      <Tooltip
                        cursor={{ stroke: 'rgba(148,163,184,0.25)' }}
                        content={
                          <ChartTip
                            render={(entries) => {
                              const d = entries[0]?.payload as DualDatum | undefined;
                              if (!d) return [];
                              const tipRows: TipRow[] = [];
                              if (isNum(d.temp)) {
                                tipRows.push({
                                  label: 'Température [CSV]',
                                  value: `${fmt(d.temp, 1)} °C`,
                                  color: HEX.amber,
                                });
                              }
                              if (isNum(d.son)) {
                                tipRows.push({
                                  label: 'Niveau sonore ESP32',
                                  value: `${fmt(d.son, 1)} dB`,
                                  color: HEX.violet,
                                });
                              }
                              return tipRows;
                            }}
                          />
                        }
                      />
                      <Line
                        yAxisId="temp"
                        type="monotone"
                        dataKey="temp"
                        name="Température stockage"
                        stroke={HEX.amber}
                        strokeWidth={2}
                        dot={false}
                        connectNulls
                        activeDot={{ r: 4, fill: HEX.amber, stroke: '#0B1220', strokeWidth: 2 }}
                        isAnimationActive={false}
                      />
                      <Line
                        yAxisId="son"
                        type="monotone"
                        dataKey="son"
                        name="Niveau sonore ESP32"
                        stroke={HEX.violet}
                        strokeWidth={2}
                        dot={false}
                        connectNulls
                        activeDot={{ r: 4, fill: HEX.violet, stroke: '#0B1220', strokeWidth: 2 }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="grid h-full place-items-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">
                    En attente des mesures de température et de bruit.
                  </div>
                )}
              </div>
            </GlassCard>
          </Stagger>

          {/* Tableau des 8 derniers points archivés */}
          <Stagger>
            <GlassCard className="p-0" interactive={false}>
              <div className="p-5 pb-4">
                <CardHeader
                  icon={<Clock className="h-4 w-4 text-slate-300" />}
                  title="Derniers points archivés"
                  subtitle={`Les ${OVERVIEW_TABLE_ROWS} derniers points de surveillance_serveur_cri (échantillonnage 5 s + alertes), du plus récent au plus ancien`}
                  right={
                    <Link
                      href="/prediction"
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-sky-400/30 hover:text-sky-200"
                    >
                      Analyse prédictive
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  }
                />
              </div>
              {tableRows.length === 0 ? (
                <p className="px-5 pb-5 text-xs text-slate-500">
                  Aucun point d’historique disponible pour le moment.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-y border-slate-800/80 bg-slate-950/40 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                        <th className="px-5 py-2.5 font-semibold">Heure</th>
                        <th className="px-3 py-2.5 font-semibold">État</th>
                        <th className="px-3 py-2.5 font-semibold">Scénario</th>
                        <th className="px-3 py-2.5 text-right font-semibold">CPU (GHz)</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Temp. (°C)</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Puiss. (W)</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Son (dB)</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Mahalanobis</th>
                        <th className="px-5 py-2.5 text-right font-semibold">RUL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tableRows.map((r) => {
                        const rowTone = etatTone(r.etat_code);
                        const rowRul = rulValues(r).globale;
                        const rowStable = isStableRulValue(rowRul);
                        const mahalOver =
                          isNum(r.score_mahal) &&
                          isNum(r.seuil_mahal) &&
                          r.score_mahal > r.seuil_mahal;
                        return (
                          <tr
                            key={r.id}
                            className="border-b border-slate-800/50 transition-colors last:border-0 hover:bg-slate-800/30"
                          >
                            <td className="num whitespace-nowrap px-5 py-3 text-slate-300">
                              {formatClock(r.created_at)}
                            </td>
                            <td className="px-3 py-3">
                              <StatusPill tone={rowTone} dot>
                                {etatLabel(r.etat_code, r.etat_texte)}
                              </StatusPill>
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={cn(
                                  'num whitespace-nowrap text-[11px] font-medium',
                                  TONE_TEXT[scenarioTone(r.scenario)],
                                )}
                              >
                                {r.scenario ?? '—'}
                              </span>
                            </td>
                            <td className="num px-3 py-3 text-right text-slate-300">
                              {fmt(r.cpu_ghz, 2)}
                            </td>
                            <td
                              className={cn(
                                'num px-3 py-3 text-right',
                                isNum(r.temp_c) && r.temp_c >= 55 ? 'text-amber-300' : 'text-slate-300',
                              )}
                            >
                              {fmt(r.temp_c, 1)}
                            </td>
                            <td className="num px-3 py-3 text-right text-slate-300">
                              {fmt(r.puissance_w, 1)}
                            </td>
                            <td className="num px-3 py-3 text-right text-violet-200">
                              {fmt(r.son_db, 1)}
                            </td>
                            <td
                              className={cn(
                                'num px-3 py-3 text-right font-medium',
                                mahalOver ? 'text-rose-300' : 'text-sky-300',
                              )}
                            >
                              {fmt(r.score_mahal, 2)}
                            </td>
                            <td className="num whitespace-nowrap px-5 py-3 text-right">
                              {rowStable ? (
                                <span className="text-emerald-300">Stable</span>
                              ) : (
                                <span className="text-rose-300">{fmtInt(rowRul)} min</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </GlassCard>
          </Stagger>
        </>
      )}
    </div>
  );
}

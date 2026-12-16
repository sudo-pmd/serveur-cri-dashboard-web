'use client';

import { useMemo } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Clock,
  Flame,
  HardDrive,
  Info,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { ChartTip, type TipRow } from '@/components/ui/ChartTooltip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Gauge } from '@/components/ui/Gauge';
import { CardHeader, GlassCard, Stagger } from '@/components/ui/GlassCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusPill } from '@/components/ui/StatusPill';
import { PcStatusBadge } from '@/components/status/PcStatusBadge';
import { useSound, useTelemetry } from '@/hooks/useTelemetry';
import { cn } from '@/lib/cn';
import {
  DISK_ALERT_FREE_PCT,
  DISK_TOTAL_GO,
  TEMP_CRITICAL_C,
} from '@/lib/constants';
import { buildRecommendations, isStableRul, type Priority } from '@/lib/derive';
import { clamp, fmt, fmtInt, fmtSigned, formatClock, formatMinutes } from '@/lib/format';
import { buildThermalProjection, type ProjectionPoint } from '@/lib/projection';
import {
  HEX,
  etatLabel,
  etatTone,
  isNum,
  santeTone,
  type Tone,
} from '@/lib/theme';

const PRIORITY_META: Record<
  Priority,
  { box: string; chip: string; icon: LucideIcon; label: string }
> = {
  critique: {
    box: 'border-rose-500/30 bg-rose-500/[0.07]',
    chip: 'text-rose-300',
    icon: ShieldAlert,
    label: 'Critique',
  },
  haute: {
    box: 'border-amber-500/30 bg-amber-500/[0.06]',
    chip: 'text-amber-300',
    icon: Flame,
    label: 'Haute',
  },
  moyenne: {
    box: 'border-sky-500/25 bg-sky-500/[0.05]',
    chip: 'text-sky-300',
    icon: Info,
    label: 'Moyenne',
  },
  info: {
    box: 'border-emerald-500/25 bg-emerald-500/[0.05]',
    chip: 'text-emerald-300',
    icon: ShieldCheck,
    label: 'Info',
  },
};

function santeLabel(value: number | null | undefined): string {
  if (!isNum(value)) return 'Indéterminé';
  if (value >= 70) return 'Serveur sain';
  if (value >= 40) return 'À surveiller';
  return 'État dégradé';
}

interface ResourceRow {
  name: string;
  detail: string;
  value: string;
  sub: string;
  threshold: string;
  tone: Tone;
  state: string;
}

export default function PredictionPage() {
  const { rows, latest, loading, tableMissing } = useTelemetry();
  const { latestSound } = useSound();

  const projection = useMemo(() => buildThermalProjection(rows), [rows]);

  const recommendations = useMemo(
    () =>
      latest ? buildRecommendations(latest, latestSound?.son_db ?? null) : [],
    [latest, latestSound],
  );

  const stable = isStableRul(latest);
  const temp = latest?.temp_c ?? null;
  const margin = isNum(temp) ? TEMP_CRITICAL_C - temp : null;
  const disk = latest?.disk_go ?? null;
  const diskPct = isNum(disk) ? (disk / DISK_TOTAL_GO) * 100 : null;
  const vent = latest?.vent_pct ?? null;

  const resourceRows: ResourceRow[] = [];
  if (latest) {
    // Stockage
    let diskRow: Pick<ResourceRow, 'tone' | 'state'>;
    if (diskPct === null) diskRow = { tone: 'slate', state: 'Inconnu' };
    else if (diskPct < 5) diskRow = { tone: 'ruby', state: 'Critique' };
    else if (diskPct < DISK_ALERT_FREE_PCT) diskRow = { tone: 'amber', state: 'Alerte préventive' };
    else diskRow = { tone: 'emerald', state: 'Sain' };
    resourceRows.push({
      name: 'Stockage disque',
      detail: 'Mémoire de stockage du serveur',
      value: `${fmt(disk, 1)} Go`,
      sub: `libres · ${fmt(diskPct, 1)} % de ${DISK_TOTAL_GO} Go`,
      threshold: `< ${DISK_ALERT_FREE_PCT} % libre (< ${(DISK_TOTAL_GO * DISK_ALERT_FREE_PCT) / 100} Go)`,
      ...diskRow,
    });

    // Marge thermique
    let thermRow: Pick<ResourceRow, 'tone' | 'state'>;
    if (margin === null) thermRow = { tone: 'slate', state: 'Inconnu' };
    else if (margin <= 0) thermRow = { tone: 'ruby', state: 'Seuil dépassé' };
    else if (margin < 15) thermRow = { tone: 'ruby', state: 'Marge critique' };
    else if (margin < 25) thermRow = { tone: 'amber', state: 'Marge réduite' };
    else thermRow = { tone: 'emerald', state: 'Marge confortable' };
    resourceRows.push({
      name: 'Marge thermique',
      detail: `Température actuelle : ${fmt(temp, 1)} °C`,
      value: `${fmt(margin, 1)} °C`,
      sub: `avant le seuil critique de ${TEMP_CRITICAL_C} °C`,
      threshold: `${TEMP_CRITICAL_C} °C (critique)`,
      ...thermRow,
    });

    // Ventilateur
    let fanRow: Pick<ResourceRow, 'tone' | 'state'>;
    if (!isNum(vent)) fanRow = { tone: 'slate', state: 'Inconnu' };
    else if (isNum(temp) && temp >= 55 && vent < 60)
      fanRow = { tone: temp >= TEMP_CRITICAL_C ? 'ruby' : 'amber', state: 'Ventilation insuffisante' };
    else if (vent >= 90) fanRow = { tone: 'amber', state: 'Proche saturation' };
    else fanRow = { tone: 'emerald', state: 'Régime nominal' };
    resourceRows.push({
      name: 'Régime ventilateur',
      detail: 'Refroidissement actif du châssis',
      value: `${fmtInt(vent)} %`,
      sub: 'de la vitesse maximale',
      threshold: '≥ 60 % si T ≥ 55 °C · ≤ 90 % nominal',
      ...fanRow,
    });
  }

  const projTone: Tone =
    projection.status === 'critique'
      ? 'ruby'
      : projection.status === 'derive'
        ? 'amber'
        : projection.status === 'stable'
          ? 'emerald'
          : 'slate';
  const projLabel =
    projection.status === 'critique'
      ? 'Seuil critique atteint'
      : projection.status === 'derive'
        ? 'Dérive thermique détectée'
        : projection.status === 'stable'
          ? 'Aucun franchissement projeté'
          : 'Historique insuffisant';
  const projColor =
    projection.status === 'derive' || projection.status === 'critique' ? HEX.ruby : HEX.emerald;
  const minX = projection.data.length > 0 ? Math.floor(projection.data[0].x) : -10;
  const maxX = Math.ceil(projection.horizonX);

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Maintenance prédictive"
        title="Prédiction & durée de vie résiduelle"
        description="Estimation de la santé du serveur, projection de la dérive thermique jusqu’au seuil critique de 65 °C et recommandations pour l’administrateur du CRI."
        actions={
          <>
            {latest && (
              <StatusPill tone={etatTone(latest.etat_code)} dot pulse={latest.etat_code === 2}>
                {etatLabel(latest.etat_code, latest.etat_texte)}
              </StatusPill>
            )}
          </>
        }
      />

      <PcStatusBadge size="sm" />

      {loading && !latest && (
        <GlassCard interactive={false} className="p-10">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
            <p className="text-sm text-slate-300">Chargement des calculs prédictifs…</p>
          </div>
        </GlassCard>
      )}

      {!loading && !latest && <EmptyState tableMissing={tableMissing} />}

      {latest && (
        <>
          <Stagger className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Indice de santé */}
            <GlassCard className="flex flex-col items-center p-6 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Indice de santé global
              </p>
              <div className="mt-5">
                <Gauge value={latest.indice_sante} size={220} stroke={16} label="Santé serveur" />
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <StatusPill tone={etatTone(latest.etat_code)} dot pulse={latest.etat_code === 2}>
                  {etatLabel(latest.etat_code, latest.etat_texte)}
                </StatusPill>
                <StatusPill tone={santeTone(latest.indice_sante)}>
                  {santeLabel(latest.indice_sante)}
                </StatusPill>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                Score de Mahalanobis{' '}
                <span className="num font-medium text-sky-300">
                  {fmt(latest.score_mahal, 2)}
                </span>{' '}
                pour un seuil de{' '}
                <span className="num text-slate-300">{fmt(latest.seuil_mahal, 2)}</span>.
              </p>
            </GlassCard>

            {/* RUL */}
            <GlassCard className="flex flex-col p-6">
              <CardHeader
                icon={<Clock className="h-4 w-4 text-slate-300" />}
                title="Durée de vie résiduelle estimée"
                subtitle="RUL — Remaining Useful Life avant panne thermique"
              />

              {stable ? (
                <div className="mt-6">
                  <p className="num text-3xl font-semibold leading-tight text-emerald-300 sm:text-4xl">
                    Stable (&gt; 24 h)
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
                    La température est stable : aucune défaillance thermique n’est projetée dans
                    les 24 prochaines heures.
                  </p>
                  <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    RUL : Stable (&gt; 24 h)
                  </div>
                </div>
              ) : (
                <div className="mt-6">
                  <p className="num text-5xl font-semibold leading-none tracking-tight text-rose-300">
                    {fmtInt(latest.rul_min)}
                    <span className="ml-2 text-lg font-medium text-rose-200/70">min</span>
                  </p>
                  <p className="num mt-2 text-sm text-slate-400">
                    ≈ {formatMinutes(latest.rul_min)} avant le seuil critique de{' '}
                    {TEMP_CRITICAL_C} °C
                  </p>

                  {isNum(latest.rul_bas) &&
                    isNum(latest.rul_haut) &&
                    isNum(latest.rul_min) &&
                    latest.rul_haut > latest.rul_bas && (
                      <div className="mt-5">
                        <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-slate-500">
                          <span>Borne basse</span>
                          <span>Estimation</span>
                          <span>Borne haute</span>
                        </div>
                        <div className="relative mt-2 h-2 rounded-full bg-gradient-to-r from-rose-500/80 via-rose-400/70 to-amber-400/70">
                          <span
                            className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.75)] transition-[left] duration-700"
                            style={{
                              left: `${clamp(
                                ((latest.rul_min - latest.rul_bas) /
                                  (latest.rul_haut - latest.rul_bas)) *
                                  100,
                                0,
                                100,
                              )}%`,
                            }}
                          />
                        </div>
                        <div className="num mt-2.5 flex items-center justify-between text-xs">
                          <span className="text-rose-300">{fmtInt(latest.rul_bas)} min</span>
                          <span className="font-semibold text-slate-100">
                            {fmtInt(latest.rul_min)} min
                          </span>
                          <span className="text-amber-300">{fmtInt(latest.rul_haut)} min</span>
                        </div>
                        <p className="mt-3 text-xs leading-relaxed text-slate-400">
                          Fourchette de confiance à 95 % de l’estimation RUL.
                        </p>
                      </div>
                    )}
                </div>
              )}

              <div className="mt-auto grid grid-cols-2 gap-3 border-t border-slate-800/70 pt-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Pente thermique
                  </p>
                  <p className="num mt-1 text-sm font-medium text-slate-200">
                    {fmtSigned(latest.pente_temp, 2)} °C/min
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Température actuelle
                  </p>
                  <p className="num mt-1 text-sm font-medium text-slate-200">
                    {fmt(temp, 1)} °C
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Scénario actif
                  </p>
                  <p className="num mt-1 text-sm font-medium text-slate-200">
                    {latest.scenario ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Relevé du
                  </p>
                  <p className="num mt-1 text-sm font-medium text-slate-200">
                    {formatClock(latest.created_at)}
                  </p>
                </div>
              </div>
            </GlassCard>

            {/* Recommandations */}
            <GlassCard className="flex flex-col p-6">
              <CardHeader
                icon={<ShieldCheck className="h-4 w-4 text-emerald-300" />}
                title="Recommandations opérationnelles"
                subtitle="Actions prioritaires pour l’administrateur du CRI"
                right={
                  <span className="num text-[10px] text-slate-500">
                    {recommendations.length} action{recommendations.length > 1 ? 's' : ''}
                  </span>
                }
              />
              <ul className="mt-4 space-y-2.5">
                {recommendations.map((rec) => {
                  const meta = PRIORITY_META[rec.priority];
                  const Icon = meta.icon;
                  return (
                    <li
                      key={rec.title}
                      className={cn('rounded-xl border p-3.5', meta.box)}
                    >
                      <div className="flex items-start gap-2.5">
                        <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', meta.chip)} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[13px] font-semibold leading-snug text-slate-100">
                              {rec.title}
                            </p>
                            <span
                              className={cn(
                                'text-[9px] font-semibold uppercase tracking-[0.14em]',
                                meta.chip,
                              )}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-400">
                            {rec.detail}
                          </p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </GlassCard>
          </Stagger>

          {/* Projection thermique */}
          <Stagger>
            <GlassCard className="p-5 sm:p-6">
              <CardHeader
                icon={<TrendingUp className="h-4 w-4 text-amber-300" />}
                title={`Projection thermique jusqu’au seuil critique (${TEMP_CRITICAL_C} °C)`}
                subtitle={`Historique temp_c, régression linéaire glissante sur ${projection.windowCount || 45} relevés et intervalle de confiance à 95 % — axe en minutes relatives à maintenant`}
                right={<StatusPill tone={projTone} dot pulse={projTone === 'ruby'}>{projLabel}</StatusPill>}
              />

              <div className="mt-3 flex flex-wrap items-start gap-x-2 gap-y-1 text-xs">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <p className="text-slate-300">{projection.note}</p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HEX.amber }} />
                  Température mesurée [CSV]
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-0.5 w-4 rounded-full"
                    style={{
                      backgroundImage: `repeating-linear-gradient(90deg, ${projColor} 0 4px, transparent 4px 7px)`,
                    }}
                  />
                  Projection linéaire
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-4 rounded-sm"
                    style={{ backgroundColor: 'rgba(245,158,11,0.22)' }}
                  />
                  Intervalle d’incertitude 95 %
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-0.5 w-4 rounded-full"
                    style={{
                      backgroundImage: `repeating-linear-gradient(90deg, ${HEX.ruby} 0 4px, transparent 4px 7px)`,
                    }}
                  />
                  Seuil critique {TEMP_CRITICAL_C} °C
                </span>
              </div>

              <div className="mt-3 h-[320px] w-full">
                {projection.data.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={projection.data}
                      margin={{ top: 12, right: 16, bottom: 4, left: -14 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(148,163,184,0.10)"
                        vertical={false}
                      />
                      <XAxis
                        type="number"
                        dataKey="x"
                        domain={[minX, maxX]}
                        tickLine={false}
                        axisLine={false}
                        tickCount={7}
                        tickFormatter={(value: number) =>
                          Math.abs(value) < 0.001 ? '0' : `${value > 0 ? '+' : ''}${Math.round(value)}`
                        }
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        width={46}
                        domain={projection.yDomain}
                        tickFormatter={(value: number) => `${value}°`}
                      />
                      <Tooltip
                        cursor={{ stroke: 'rgba(148,163,184,0.25)' }}
                        content={
                          <ChartTip
                            formatLabel={(label) => {
                              const x = Number(label);
                              if (!Number.isFinite(x)) return String(label);
                              if (Math.abs(x) < 0.05) return 'Maintenant (T0)';
                              return x < 0
                                ? `Il y a ${Math.abs(x).toFixed(0)} min`
                                : `Projection +${x.toFixed(0)} min`;
                            }}
                            render={(entries) => {
                              const d = entries[0]?.payload as ProjectionPoint | undefined;
                              if (!d) return [];
                              const tipRows: TipRow[] = [];
                              if (isNum(d.temp)) {
                                tipRows.push({
                                  label: 'Température mesurée',
                                  value: `${fmt(d.temp, 1)} °C`,
                                  color: HEX.amber,
                                });
                              }
                              if (isNum(d.proj)) {
                                tipRows.push({
                                  label: 'Projection linéaire',
                                  value: `${fmt(d.proj, 1)} °C`,
                                  color: projColor,
                                });
                              }
                              if (isNum(d.low) && isNum(d.high)) {
                                tipRows.push({
                                  label: 'Intervalle 95 %',
                                  value: `${fmt(d.low, 1)} – ${fmt(d.high, 1)} °C`,
                                  color: 'rgba(245,158,11,0.7)',
                                });
                              }
                              return tipRows;
                            }}
                          />
                        }
                      />
                      <ReferenceLine
                        y={TEMP_CRITICAL_C}
                        stroke={HEX.ruby}
                        strokeDasharray="6 5"
                        strokeWidth={1.5}
                        label={{
                          value: `Seuil critique ${TEMP_CRITICAL_C} °C`,
                          position: 'insideTopRight',
                          fill: '#FDA4AF',
                          fontSize: 10,
                        }}
                      />
                      <ReferenceLine
                        x={0}
                        stroke="rgba(148,163,184,0.4)"
                        strokeDasharray="2 4"
                        label={{
                          value: 'Maintenant',
                          position: 'insideTopLeft',
                          fill: '#94A3B8',
                          fontSize: 10,
                        }}
                      />
                      {/* Bande d'incertitude : aire supérieure puis masque sous la borne basse */}
                      <Area
                        type="monotone"
                        dataKey="high"
                        stroke="none"
                        fill={HEX.amber}
                        fillOpacity={0.16}
                        isAnimationActive={false}
                        connectNulls={false}
                        activeDot={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="low"
                        stroke="none"
                        fill="#0B1120"
                        fillOpacity={1}
                        isAnimationActive={false}
                        connectNulls={false}
                        activeDot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="high"
                        stroke={HEX.amber}
                        strokeOpacity={0.35}
                        strokeWidth={1}
                        strokeDasharray="3 3"
                        dot={false}
                        activeDot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="low"
                        stroke={HEX.amber}
                        strokeOpacity={0.35}
                        strokeWidth={1}
                        strokeDasharray="3 3"
                        dot={false}
                        activeDot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="temp"
                        name="Température mesurée"
                        stroke={HEX.amber}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4, fill: HEX.amber, stroke: '#0B1220', strokeWidth: 2 }}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="proj"
                        name="Projection"
                        stroke={projColor}
                        strokeWidth={2}
                        strokeDasharray="7 5"
                        dot={false}
                        activeDot={{ r: 4, fill: projColor, stroke: '#0B1220', strokeWidth: 2 }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="grid h-full place-items-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">
                    En attente des mesures de température.
                  </div>
                )}
              </div>
            </GlassCard>
          </Stagger>

          {/* Seuils matériels et ressources */}
          <Stagger>
            <GlassCard className="p-0" interactive={false}>
              <div className="p-5 pb-4 sm:px-6 sm:pt-6">
                <CardHeader
                  icon={<HardDrive className="h-4 w-4 text-slate-300" />}
                  title="Seuils matériels et ressources"
                  subtitle="État du stockage, marge thermique avant 65 °C et régime du ventilateur"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-y border-slate-800/80 bg-slate-950/40 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                      <th className="px-5 py-2.5 font-semibold sm:px-6">Ressource</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Valeur actuelle</th>
                      <th className="px-3 py-2.5 font-semibold">Seuil / repère</th>
                      <th className="px-5 py-2.5 text-right font-semibold sm:px-6">État</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resourceRows.map((row) => (
                      <tr
                        key={row.name}
                        className="border-b border-slate-800/50 last:border-0 hover:bg-slate-800/30"
                      >
                        <td className="px-5 py-3.5 sm:px-6">
                          <p className="text-[13px] font-semibold text-slate-100">{row.name}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">{row.detail}</p>
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          <p className="num text-sm font-semibold text-slate-100">{row.value}</p>
                          <p className="num mt-0.5 text-[10px] text-slate-500">{row.sub}</p>
                        </td>
                        <td className="num px-3 py-3.5 text-[11px] text-slate-400">
                          {row.threshold}
                        </td>
                        <td className="px-5 py-3.5 text-right sm:px-6">
                          <StatusPill tone={row.tone} dot pulse={row.tone === 'ruby'}>
                            {row.state}
                          </StatusPill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-start gap-2 border-t border-slate-800/70 px-5 py-3.5 text-[11px] leading-relaxed text-slate-500 sm:px-6">
                <Thermometer className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <p>
                  Seuils appliqués : température critique {TEMP_CRITICAL_C} °C · stockage
                  préventif sous {DISK_ALERT_FREE_PCT} % libre ({DISK_TOTAL_GO} Go de capacité de
                  référence) · ventilation insuffisante sous 60 % lorsque la température dépasse
                  55 °C.
                </p>
              </div>
            </GlassCard>
          </Stagger>
        </>
      )}
    </div>
  );
}

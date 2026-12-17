'use client';

import { useMemo, type ReactNode } from 'react';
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
  Info,
  Layers,
  Server,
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
import { Sparkline } from '@/components/ui/Sparkline';
import { StatusPill } from '@/components/ui/StatusPill';
import { useTelemetry } from '@/hooks/useTelemetry';
import { cn } from '@/lib/cn';
import {
  DISK_ALERT_FREE_PCT,
  DISK_TOTAL_GO,
  SSH_ALERT_PER_MIN,
  SSH_WARN_PER_MIN,
  SWAP_ALERT_MO,
  SWAP_WARN_MO,
  TEMP_CRITICAL_C,
} from '@/lib/constants';
import {
  buildRecommendations,
  diskFreePct,
  isStableRulValue,
  rulTone,
  rulValues,
  sshLabel,
  sshTone,
  swapLabel,
  swapTone,
  type Priority,
} from '@/lib/derive';
import { clamp, fmt, fmtInt, fmtSigned, formatMinutes } from '@/lib/format';
import { buildThermalProjection, type ProjectionPoint } from '@/lib/projection';
import {
  HEX,
  TONE_TEXT,
  etatLabel,
  etatTone,
  isNum,
  santeTone,
  scenarioLabel,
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

interface RulCardProps {
  title: string;
  subtitle: string;
  icon: ReactNode;
  accent: Tone;
  rul: number | null;
  bas: number | null;
  haut: number | null;
  extraBadge?: ReactNode;
  details: Array<{ label: string; value: string; tone?: Tone }>;
  note: string;
  spark: Array<number | null | undefined>;
  sparkColor: string;
}

function RulCard({
  title,
  subtitle,
  icon,
  accent,
  rul,
  bas,
  haut,
  extraBadge,
  details,
  note,
  spark,
  sparkColor,
}: RulCardProps) {
  const stable = isStableRulValue(rul);
  const tone = rulTone(rul);
  const hasRange = !stable && isNum(rul) && isNum(bas) && isNum(haut) && haut > bas;

  return (
    <GlassCard className="flex flex-col p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-60"
        style={{ background: `linear-gradient(90deg, transparent, ${HEX[accent]}, transparent)` }}
      />
      <CardHeader
        icon={icon}
        title={title}
        subtitle={subtitle}
        right={
          <>
            {extraBadge}
            <StatusPill tone="cyan">CSV REJEU</StatusPill>
          </>
        }
      />

      <div className="mt-4 flex flex-wrap items-end gap-x-3 gap-y-2">
        {stable ? (
          <p className="num text-[26px] font-semibold leading-none text-emerald-300">
            Stable <span className="text-sm font-medium text-emerald-200/70">(&gt; 24 h)</span>
          </p>
        ) : (
          <p
            className={cn(
              'num text-[38px] font-semibold leading-none tracking-tight',
              TONE_TEXT[tone],
            )}
          >
            {fmtInt(rul)}
            <span className="ml-2 text-base font-medium text-slate-400">min</span>
          </p>
        )}
        <StatusPill tone={tone} dot pulse={tone === 'ruby'}>
          {stable ? 'Stable' : (rul as number) <= 30 ? 'Critique' : 'Dégradation'}
        </StatusPill>
      </div>

      {hasRange && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-slate-500">
            <span>Borne basse</span>
            <span>Estimation</span>
            <span>Borne haute</span>
          </div>
          <div className="relative mt-2 h-2 rounded-full bg-gradient-to-r from-rose-500/80 via-rose-400/70 to-amber-400/70">
            <span
              className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.75)] transition-[left] duration-700"
              style={{
                left: `${clamp((((rul as number) - (bas as number)) / ((haut as number) - (bas as number))) * 100, 0, 100)}%`,
              }}
            />
          </div>
          <div className="num mt-2 flex items-center justify-between text-[11px]">
            <span className="text-rose-300">{fmtInt(bas)} min</span>
            <span className="font-semibold text-slate-100">
              {fmtInt(rul)} min · ≈ {formatMinutes(rul)}
            </span>
            <span className="text-amber-300">{fmtInt(haut)} min</span>
          </div>
        </div>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-slate-800/70 pt-4">
        {details.map((d) => (
          <div key={d.label} className="min-w-0">
            <dt className="text-[10px] uppercase tracking-[0.13em] text-slate-500">{d.label}</dt>
            <dd
              className={cn(
                'num mt-1 break-words text-xs font-medium',
                d.tone ? TONE_TEXT[d.tone] : 'text-slate-200',
              )}
            >
              {d.value}
            </dd>
          </div>
        ))}
      </dl>

      <p className="mt-4 text-xs leading-relaxed text-slate-400">{note}</p>

      <div className="mt-auto pt-4">
        <Sparkline data={spark} color={sparkColor} width={220} height={34} className="w-full" />
      </div>
    </GlassCard>
  );
}

export default function PredictionPage() {
  const { snapshot, history, loading, tableMissing } = useTelemetry();
  const row = snapshot?.row ?? null;
  const at = snapshot?.at ?? null;

  const projection = useMemo(() => buildThermalProjection(history), [history]);

  const recommendations = useMemo(() => (row ? buildRecommendations(row) : []), [row]);

  const rul = rulValues(row);
  const rulStable = isStableRulValue(rul.globale);

  const temp = row?.temp_c ?? null;
  const margin = isNum(temp) ? TEMP_CRITICAL_C - temp : null;
  const disk = row?.disk_go ?? null;
  const diskPct = diskFreePct(disk, row);
  const diskRef = isNum(row?.disk_ref_go) && (row?.disk_ref_go as number) > 0 ? (row?.disk_ref_go as number) : DISK_TOTAL_GO;
  const vent = row?.vent_pct ?? null;
  const swap = row?.ram_swap_mo ?? null;
  const ssh = row?.ssh_echec_min ?? null;

  const sparkTemp = history.slice(-20).map((r) => r.temp_c);
  const sparkDisk = history.slice(-20).map((r) => r.disk_go);
  const sparkSwap = history.slice(-20).map((r) => r.ram_swap_mo);

  const resourceRows: ResourceRow[] = [];
  if (row) {
    // Stockage
    let diskRow: Pick<ResourceRow, 'tone' | 'state'>;
    if (diskPct === null) diskRow = { tone: 'slate', state: 'Inconnu' };
    else if (diskPct < 5) diskRow = { tone: 'ruby', state: 'Critique' };
    else if (diskPct < DISK_ALERT_FREE_PCT) diskRow = { tone: 'amber', state: 'Alerte préventive' };
    else diskRow = { tone: 'emerald', state: 'Sain' };
    resourceRows.push({
      name: 'Stockage disque',
      detail: 'Espace libre du datastore',
      value: `${fmt(disk, 1)} Go`,
      sub: `libres · ${fmt(diskPct, 1)} % de ${fmt(diskRef, 0)} Go`,
      threshold: `< ${DISK_ALERT_FREE_PCT} % libre (< ${fmtInt((diskRef * DISK_ALERT_FREE_PCT) / 100)} Go)`,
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

    // Mémoire & swap
    resourceRows.push({
      name: 'Mémoire & swap',
      detail: 'Pression sur la mémoire virtuelle',
      value: `${fmtInt(swap)} Mo`,
      sub: 'de swap utilisé',
      threshold: `≥ ${fmtInt(SWAP_WARN_MO)} Mo (vigilance) · ≥ ${fmtInt(SWAP_ALERT_MO)} Mo (alerte)`,
      tone: swapTone(swap),
      state: swapLabel(swap),
    });

    // Force brute SSH
    resourceRows.push({
      name: 'Échecs SSH',
      detail: 'Échecs d’authentification par minute (logs système)',
      value: `${fmtInt(ssh)} /min`,
      sub: 'tentatives échouées',
      threshold: `≥ ${SSH_WARN_PER_MIN} /min vigilance · ≥ ${SSH_ALERT_PER_MIN} /min alerte`,
      tone: sshTone(ssh),
      state: sshLabel(ssh),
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

  const freePctNow = diskFreePct(row?.disk_go, row);

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Maintenance prédictive"
        title="Prédiction & durée de vie résiduelle"
        description="Estimation de la santé du serveur, RUL par composant, projection de la dérive thermique jusqu’au seuil critique de 65 °C et recommandations pour l’administrateur du CRI."
        actions={
          row && (
            <StatusPill tone={etatTone(row.etat_code)} dot pulse={row.etat_code === 2}>
              {etatLabel(row.etat_code, row.etat_texte)}
            </StatusPill>
          )
        }
      />

      {loading && !row && (
        <GlassCard interactive={false} className="p-10">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
            <p className="text-sm text-slate-300">Chargement des calculs prédictifs…</p>
          </div>
        </GlassCard>
      )}

      {!loading && !row && <EmptyState tableMissing={tableMissing} />}

      {row && (
        <>
          <Stagger className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Indice de santé */}
            <GlassCard className="flex flex-col items-center p-6 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Indice de santé global
              </p>
              <div className="mt-5">
                <Gauge value={row.indice_sante} size={220} stroke={16} label="Santé serveur" />
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <StatusPill tone={etatTone(row.etat_code)} dot pulse={row.etat_code === 2}>
                  {etatLabel(row.etat_code, row.etat_texte)}
                </StatusPill>
                <StatusPill tone={santeTone(row.indice_sante)}>
                  {santeLabel(row.indice_sante)}
                </StatusPill>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                Score de Mahalanobis{' '}
                <span className="num font-medium text-sky-300">{fmt(row.score_mahal, 2)}</span> pour
                un seuil de <span className="num text-slate-300">{fmt(row.seuil_mahal, 2)}</span>.
              </p>
            </GlassCard>

            {/* RUL globale minimale */}
            <GlassCard className="flex flex-col p-6">
              <CardHeader
                icon={<Clock className="h-4 w-4 text-slate-300" />}
                title="RUL globale minimale"
                subtitle="Minimum des durées de vie résiduelles par composant"
              />

              {rulStable ? (
                <div className="mt-6">
                  <p className="num text-3xl font-semibold leading-tight text-emerald-300 sm:text-4xl">
                    Stable (&gt; 24 h)
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
                    Aucune défaillance projetée dans les 24 prochaines heures sur les composants
                    surveillés (thermique, stockage, mémoire).
                  </p>
                </div>
              ) : (
                <div className="mt-6">
                  <p className={cn('num text-5xl font-semibold leading-none tracking-tight', TONE_TEXT[rulTone(rul.globale)])}>
                    {fmtInt(rul.globale)}
                    <span className="ml-2 text-lg font-medium text-slate-400">min</span>
                  </p>
                  <p className="num mt-2 text-sm text-slate-400">
                    ≈ {formatMinutes(rul.globale)} avant la panne estimée
                  </p>
                </div>
              )}

              <div className="mt-5 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
                <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                  Composant critique
                </p>
                <p className="mt-1 text-sm font-semibold leading-snug text-slate-100">
                  {row.composant_critique?.trim() || 'Aucun (Nominal)'}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {row.cause_probable?.trim() || 'Diagnostic MATLAB non transmis.'}
                </p>
              </div>

              <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-slate-800/70 pt-4">
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Pente thermique
                  </dt>
                  <dd className="num mt-1 text-sm font-medium text-slate-200">
                    {fmtSigned(row.pente_temp, 2)} °C/min
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Température actuelle
                  </dt>
                  <dd className="num mt-1 text-sm font-medium text-slate-200">
                    {fmt(temp, 1)} °C
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Scénario actif
                  </dt>
                  <dd className="mt-1 truncate text-sm font-medium text-slate-200">
                    {scenarioLabel(row.scenario)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Dernier relevé
                  </dt>
                  <dd className="num mt-1 text-sm font-medium text-slate-200">
                    {at ? new Date(at).toLocaleTimeString('fr-FR') : '—'}
                  </dd>
                </div>
              </dl>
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
                    <li key={rec.title} className={cn('rounded-xl border p-3.5', meta.box)}>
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

          {/* 3 cartes RUL par composant */}
          <Stagger className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <RulCard
              title="Système thermique"
              subtitle="Température de stockage → seuil critique 65 °C"
              icon={<Thermometer className="h-4 w-4 text-amber-300" />}
              accent="amber"
              rul={rul.thermique}
              bas={row.rul_bas ?? null}
              haut={row.rul_haut ?? null}
              details={[
                { label: 'Température', value: `${fmt(temp, 1)} °C`, tone: isNum(temp) && temp >= 60 ? 'ruby' : isNum(temp) && temp >= 55 ? 'amber' : 'emerald' },
                { label: 'Seuil critique', value: `${TEMP_CRITICAL_C} °C` },
                { label: 'Pente', value: `${fmtSigned(row.pente_temp, 2)} °C/min` },
                { label: 'Ventilateur', value: `${fmtInt(vent)} %` },
              ]}
              note={
                isStableRulValue(rul.thermique)
                  ? 'Température stable : aucune défaillance thermique projetée au-delà de 24 h.'
                  : `Franchissement de ${TEMP_CRITICAL_C} °C estimé dans ${formatMinutes(rul.thermique)}, fourchette [${fmtInt(row.rul_bas)} – ${fmtInt(row.rul_haut)}] min.`
              }
              spark={sparkTemp}
              sparkColor={HEX.amber}
            />

            <RulCard
              title="Espace stockage Datastore"
              subtitle="Espace libre disque → alerte préventive sous 10 %"
              icon={<Server className="h-4 w-4 text-emerald-300" />}
              accent="emerald"
              rul={rul.stockage}
              bas={null}
              haut={null}
              extraBadge={
                freePctNow !== null && freePctNow < DISK_ALERT_FREE_PCT ? (
                  <StatusPill tone="amber" dot pulse>
                    Alerte préventive
                  </StatusPill>
                ) : null
              }
              details={[
                {
                  label: 'Espace libre',
                  value: `${fmt(disk, 1)} Go`,
                  tone: freePctNow !== null && freePctNow < DISK_ALERT_FREE_PCT ? 'amber' : 'emerald',
                },
                { label: 'Capacité de référence', value: `${fmt(diskRef, 0)} Go` },
                {
                  label: 'Espace libre (%)',
                  value: `${fmt(diskPct, 1)} %`,
                  tone: freePctNow !== null && freePctNow < DISK_ALERT_FREE_PCT ? 'amber' : 'emerald',
                },
                { label: 'Seuil préventif', value: `< ${DISK_ALERT_FREE_PCT} % libre` },
              ]}
              note={
                freePctNow !== null && freePctNow < DISK_ALERT_FREE_PCT
                  ? `Espace libre sous le seuil préventif de ${DISK_ALERT_FREE_PCT} % (${fmt(disk, 0)} Go ≃ ${fmt(diskPct, 1)} % du datastore) : purger les journaux anciens et archiver les données froides.`
                  : 'Espace disque au-dessus du seuil préventif de 10 % : aucune action requise.'
              }
              spark={sparkDisk}
              sparkColor={HEX.emerald}
            />

            <RulCard
              title="Mémoire & Swap"
              subtitle="Swap utilisé et pression mémoire"
              icon={<Layers className="h-4 w-4 text-violet-300" />}
              accent="violet"
              rul={rul.memoire}
              bas={null}
              haut={null}
              details={[
                { label: 'Swap utilisé', value: `${fmtInt(swap)} Mo`, tone: swapTone(swap) },
                { label: 'Seuil vigilance', value: `${fmtInt(SWAP_WARN_MO)} Mo` },
                { label: 'Seuil alerte', value: `${fmtInt(SWAP_ALERT_MO)} Mo` },
                { label: 'État', value: swapLabel(swap), tone: swapTone(swap) },
              ]}
              note={
                isNum(swap) && swap >= SWAP_WARN_MO
                  ? 'Swap élevé : identifier les processus les plus consommateurs et vérifier les fuites mémoire.'
                  : 'Mémoire vive et swap stables : aucune pression mémoire détectée.'
              }
              spark={sparkSwap}
              sparkColor={HEX.violet}
            />
          </Stagger>

          {/* Projection thermique */}
          <Stagger>
            <GlassCard className="p-5 sm:p-6">
              <CardHeader
                icon={<TrendingUp className="h-4 w-4 text-amber-300" />}
                title={`Projection thermique jusqu’au seuil critique (${TEMP_CRITICAL_C} °C)`}
                subtitle={`Historique temp_c, régression linéaire glissante sur ${projection.windowCount || 45} relevés et intervalle de confiance à 95 % — axe en minutes relatives à maintenant`}
                right={
                  <StatusPill tone={projTone} dot pulse={projTone === 'ruby'}>
                    {projLabel}
                  </StatusPill>
                }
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
                      <ReferenceLine x={0} stroke="rgba(148,163,184,0.4)" strokeDasharray="2 4" />
                      <Area
                        type="monotone"
                        dataKey="high"
                        stroke="none"
                        fill="rgba(245,158,11,0.16)"
                        isAnimationActive={false}
                        activeDot={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="low"
                        stroke="none"
                        fill="#0b1220"
                        fillOpacity={1}
                        isAnimationActive={false}
                        activeDot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="proj"
                        name="Projection linéaire"
                        stroke={projColor}
                        strokeWidth={2}
                        strokeDasharray="6 5"
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="temp"
                        name="Température mesurée"
                        stroke={HEX.amber}
                        strokeWidth={2}
                        dot={false}
                        connectNulls
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="grid h-full place-items-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">
                    En attente des mesures de température pour projeter la dérive.
                  </div>
                )}
              </div>

              <div className="mt-2 grid grid-cols-2 gap-3 border-t border-slate-800/70 pt-4 sm:grid-cols-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Pente estimée
                  </p>
                  <p className="num mt-1 text-sm font-medium text-slate-200">
                    {fmtSigned(projection.slope, 3)} °C/min
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Température T0
                  </p>
                  <p className="num mt-1 text-sm font-medium text-slate-200">
                    {fmt(projection.nowTemp, 1)} °C
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Seuil critique
                  </p>
                  <p className="num mt-1 text-sm font-medium text-slate-200">
                    {TEMP_CRITICAL_C} °C
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    Franchissement projeté
                  </p>
                  <p className="num mt-1 text-sm font-medium text-slate-200">
                    {projection.minutesToCritical !== null
                      ? formatMinutes(projection.minutesToCritical)
                      : 'Non projeté'}
                  </p>
                </div>
              </div>
            </GlassCard>
          </Stagger>

          {/* Seuils opérationnels */}
          <Stagger>
            <GlassCard interactive={false} className="p-0">
              <div className="p-5 pb-4">
                <CardHeader
                  icon={<Layers className="h-4 w-4 text-sky-300" />}
                  title="Seuils opérationnels & état des ressources"
                  subtitle="Vue consolidée des seuils surveillés par MATLAB et la couche cybersécurité"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead>
                    <tr className="border-y border-slate-800/80 bg-slate-950/40 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                      <th className="px-5 py-2.5 font-semibold">Ressource</th>
                      <th className="px-4 py-2.5 font-semibold">Valeur actuelle</th>
                      <th className="px-4 py-2.5 font-semibold">Seuil &amp; repère</th>
                      <th className="px-5 py-2.5 font-semibold">État</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resourceRows.map((r) => (
                      <tr
                        key={r.name}
                        className="border-b border-slate-800/50 transition-colors last:border-0 hover:bg-slate-800/30"
                      >
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-100">{r.name}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">{r.detail}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="num text-slate-100">{r.value}</p>
                          <p className="num mt-0.5 text-[11px] text-slate-500">{r.sub}</p>
                        </td>
                        <td className="num px-4 py-3 text-slate-400">{r.threshold}</td>
                        <td className="px-5 py-3">
                          <StatusPill tone={r.tone} dot>
                            {r.state}
                          </StatusPill>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-slate-800/70 px-5 py-3 text-[11px] leading-relaxed text-slate-500">
                Seuils de référence : T_crit = 65 °C · stockage libre &lt; 10 % · swap ≥{' '}
                {fmtInt(SWAP_WARN_MO)} Mo · SSH ≥ {SSH_WARN_PER_MIN}/min (vigilance) et ≥{' '}
                {SSH_ALERT_PER_MIN}/min (alerte).
              </p>
            </GlassCard>
          </Stagger>
        </>
      )}
    </div>
  );
}

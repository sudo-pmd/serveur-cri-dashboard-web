'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  Clock,
  Crosshair,
  Database,
  FlaskConical,
  Gauge as GaugeIcon,
  History,
  Info,
  RefreshCcw,
  Server,
  Thermometer,
  Volume2,
} from 'lucide-react';
import { ServerChassis } from '@/components/ServerChassis';
import { ChartTip, type TipRow } from '@/components/ui/ChartTooltip';
import { CardHeader, GlassCard, Stagger } from '@/components/ui/GlassCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusPill } from '@/components/ui/StatusPill';
import { useTelemetry } from '@/hooks/useTelemetry';
import { cn } from '@/lib/cn';
import { SCENARIO_COMMANDS } from '@/lib/constants';
import { chassisOf, isStableRulValue, rulTone, rulValues, snapshotTime } from '@/lib/derive';
import {
  fmt,
  fmtInt,
  formatAge,
  formatClock,
  formatDate,
  formatDateTimeFull,
  parseDate,
  relativeDayLabel,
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
  type Tone,
} from '@/lib/theme';
import type { MetricsFields, SurveillanceRow } from '@/lib/types';

interface InspectConfig {
  label: string;
  metric: keyof SurveillanceRow;
  unit: string;
  color: string;
  source: 'history' | 'sound';
  healthy?: number;
  healthyLabel?: string;
  note: string;
  link: { href: string; label: string };
}

const DEFAULT_INSPECT: InspectConfig = {
  label: 'Bouton Power',
  metric: 'etat_code',
  unit: '',
  color: HEX.emerald,
  source: 'history',
  note: 'Code d’état global produit par MATLAB : 0 normal, 1 vigilance, 2 alerte critique.',
  link: { href: '/prediction', label: 'Analyse prédictive' },
};

const INSPECT: Record<string, InspectConfig> = {
  power: {
    ...DEFAULT_INSPECT,
  },
  sante: {
    label: 'Indice de santé',
    metric: 'indice_sante',
    unit: '%',
    color: HEX.emerald,
    source: 'history',
    healthy: 70,
    healthyLabel: 'Seuil sain 70 %',
    note: 'Indice de santé global (0–100 %) calculé chaque seconde par MATLAB.',
    link: { href: '/prediction', label: 'Prédiction & RUL' },
  },
  reseau: {
    label: 'Trafic réseau entrant',
    metric: 'net_mbps',
    unit: 'Mbit/s',
    color: HEX.cyan,
    source: 'history',
    note: 'Débit entrant net_mbps ; un pic anormal évoque une saturation DDoS.',
    link: { href: '/cybersecurite', label: 'Cybersécurité' },
  },
  uid: {
    label: 'Échecs SSH par minute',
    metric: 'ssh_echec_min',
    unit: '/min',
    color: HEX.ruby,
    source: 'history',
    healthy: 5,
    healthyLabel: 'Vigilance 5 /min',
    note: 'Tentatives d’authentification SSH échouées ; au-delà de 10/min, force brute probable.',
    link: { href: '/cybersecurite', label: 'Cybersécurité' },
  },
  fan: {
    label: 'Régime ventilateur',
    metric: 'vent_pct',
    unit: '%',
    color: HEX.cyan,
    source: 'history',
    note: 'Sonde unique Ventilateur_max_pct pilotant les rotors V2, V3 et V4.',
    link: { href: '/acoustique', label: 'Acoustique ESP32' },
  },
  cpu1: {
    label: 'Température CPU 1',
    metric: 'temp_cpu1_c' as keyof SurveillanceRow,
    unit: '°C',
    color: HEX.cyan,
    source: 'history',
    healthy: 55,
    healthyLabel: 'Seuil 55 °C',
    note: 'Sonde temp_cpu1_c (capteurs_chassis). Affiche « — » si absente de l’export.',
    link: { href: '/prediction', label: 'Prédiction & RUL' },
  },
  cpu2: {
    label: 'Température CPU 2',
    metric: 'temp_cpu2_c' as keyof SurveillanceRow,
    unit: '°C',
    color: HEX.cyan,
    source: 'history',
    note: 'Sonde temp_cpu2_c — colonne 100 % NaN dans l’export réel, affichée « — ».',
    link: { href: '/prediction', label: 'Prédiction & RUL' },
  },
  dimm: {
    label: 'Swap utilisé',
    metric: 'ram_swap_mo',
    unit: 'Mo',
    color: HEX.violet,
    source: 'history',
    healthy: 1024,
    healthyLabel: 'Vigilance 1 024 Mo',
    note: 'Mémoire virtuelle swap ; le remplissage des barrettes suit ram_pct.',
    link: { href: '/prediction', label: 'Prédiction & RUL' },
  },
  processeur: {
    label: 'Charge processeur',
    metric: 'cpu_ghz',
    unit: 'GHz',
    color: HEX.cyan,
    source: 'history',
    note: 'Fréquence CPU mesurée (0–6 GHz), jamais un pourcentage inventé.',
    link: { href: '/cybersecurite', label: 'Cybersécurité' },
  },
  puissance: {
    label: 'Puissance consommée',
    metric: 'puissance_w',
    unit: 'W',
    color: HEX.amber,
    source: 'history',
    note: 'Puissance reconstituée depuis l’énergie cumulée : P = E_Wh × 180.',
    link: { href: '/prediction', label: 'Prédiction & RUL' },
  },
  alim1: {
    label: 'Puissance consommée',
    metric: 'puissance_w',
    unit: 'W',
    color: HEX.amber,
    source: 'history',
    note: 'Alimentation 1 : puissance individuelle Alim1_W non mesurée par la sonde actuelle.',
    link: { href: '/prediction', label: 'Prédiction & RUL' },
  },
  alim2: {
    label: 'Puissance consommée',
    metric: 'puissance_w',
    unit: 'W',
    color: HEX.amber,
    source: 'history',
    note: 'Alimentation 2 : puissance individuelle Alim2_W non mesurée par la sonde actuelle.',
    link: { href: '/prediction', label: 'Prédiction & RUL' },
  },
  micro: {
    label: 'Niveau sonore — Micro ESP32',
    metric: 'son_db',
    unit: 'dB',
    color: HEX.violet,
    source: 'sound',
    healthy: 49,
    healthyLabel: 'Activité 49 dB',
    note: 'Flux mesures_son_cri (une mesure toutes les 2 s), indépendant du PC MATLAB.',
    link: { href: '/acoustique', label: 'Acoustique ESP32' },
  },
};

function inspectFor(part: string | null): InspectConfig {
  if (!part) return DEFAULT_INSPECT;
  if (part.startsWith('baie')) {
    return {
      label: 'Espace libre du datastore',
      metric: 'disk_go',
      unit: 'Go',
      color: HEX.emerald,
      source: 'history',
      note: 'Indicateur agrégé du contrôleur stockage : pas de sonde SMART individuelle par baie.',
      link: { href: '/prediction', label: 'Prédiction & RUL' },
    };
  }
  return INSPECT[part] ?? DEFAULT_INSPECT;
}

function MiniKpi({
  title,
  value,
  unit,
  sub,
  icon,
  tone,
}: {
  title: string;
  value: string;
  unit?: string;
  sub: ReactNode;
  icon: ReactNode;
  tone: Tone;
}) {
  const color = HEX[tone];
  return (
    <GlassCard className="flex flex-col p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-60"
        style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }}
      />
      <div className="flex items-center justify-between gap-2">
        <span
          className="grid h-7 w-7 place-items-center rounded-lg border"
          style={{ borderColor: `${color}45`, backgroundColor: `${color}14`, color }}
        >
          {icon}
        </span>
      </div>
      <p className="mt-2 text-[10px] font-semibold uppercase leading-snug tracking-[0.12em] text-slate-400">
        {title}
      </p>
      <p className={cn('num mt-1 text-xl font-semibold leading-none tracking-tight', TONE_TEXT[tone])}>
        {value}
        {unit && <span className="ml-1 text-[11px] font-medium text-slate-400">{unit}</span>}
      </p>
      <div className="mt-1.5 text-[11px] leading-snug text-slate-400">{sub}</div>
    </GlassCard>
  );
}

interface ChartDatum {
  label: string;
  value: number | null;
}

export default function ServeurPage() {
  const {
    snapshot,
    history,
    sounds,
    latestSound,
    serverConnected: etatServerConnected,
    dataMode,
    tempsRelatifLabel,
    setScenario,
    syncNow,
    commandPending,
    espOnline,
    now,
    liveRows,
    latestLive,
    liveLoading,
    liveError,
    liveTableMissing,
    liveOnline,
    modeOverride,
  } = useTelemetry();

  const [selected, setSelected] = useState<string>('power');
  const isRejeu = dataMode === 'rejeu_reel';
  const replayTs = snapshotTime(snapshot);
  const liveTs = parseDate(latestLive?.created_at);
  const row: MetricsFields | null = isRejeu ? (snapshot?.row ?? null) : (latestLive ?? null);
  const connected = isRejeu ? etatServerConnected : Boolean(latestLive);
  const serverConnected = connected;
  const activeRows = isRejeu ? history : liveRows;
  const chassis = connected ? chassisOf(row) : {};
  const displayTs = isRejeu ? replayTs : liveTs;
  const disconnectedLabel = isRejeu ? 'Serveur déconnecté' : 'Aucune mesure live';
  const elapsedLabel =
    displayTs !== null
      ? now >= displayTs
        ? `il y a ${formatAge((now - displayTs) / 1000)}`
        : `dans ${formatAge((displayTs - now) / 1000)}`
      : '—';

  const details: Array<{ label: string; value: string }> = isRejeu
    ? [
        { label: 'Date du relevé', value: formatDate(displayTs) },
        { label: 'Heure du relevé', value: formatClock(displayTs) },
        { label: 'Par rapport à aujourd’hui', value: relativeDayLabel(displayTs, now) },
        { label: 'Recul', value: elapsedLabel },
        { label: 'Libellé MATLAB', value: tempsRelatifLabel ?? 'Non fourni' },
        {
          label: 'Temps simulé CSV',
          value: isNum(row?.t_sim_min) ? `${fmt(row?.t_sim_min, 2)} min` : '—',
        },
        { label: 'Heure PC (pc_timestamp)', value: row?.pc_timestamp?.trim() || '—' },
        { label: 'Dernière écriture BDD', value: formatDateTimeFull(snapshot?.at) },
        { label: 'Source', value: 'etat_courant_cri' },
      ]
    : [
        { label: 'Dernière mesure live', value: liveTs !== null ? formatDate(liveTs) : '—' },
        { label: 'Heure', value: liveTs !== null ? formatClock(liveTs) : '—' },
        {
          label: 'Par rapport à aujourd’hui',
          value: liveTs !== null ? relativeDayLabel(liveTs, now) : 'Aucune mesure',
        },
        { label: 'Recul', value: elapsedLabel },
        { label: 'Mesures live reçues', value: `${liveRows.length}` },
        {
          label: 'État live',
          value: latestLive
            ? etatLabel(latestLive.etat_code, latestLive.etat_texte)
            : liveLoading
              ? 'Chargement…'
              : liveTableMissing
                ? 'Table introuvable'
                : 'Aucune mesure live',
        },
        {
          label: 'Dernière écriture live',
          value: liveTs !== null ? formatDateTimeFull(latestLive?.created_at) : '—',
        },
        { label: 'Source', value: 'mesures_serveur_live_cri' },
      ];

  const cfg = inspectFor(selected);
  const rul = rulValues(row);
  const rulStable = isStableRulValue(rul.globale);
  const soundDb = latestSound?.son_db ?? null;

  const chartData = useMemo<ChartDatum[]>(() => {
    if (cfg.source === 'sound') {
      return sounds.slice(-40).map((s) => ({
        label: s.heure ?? (s.cree_le ? formatClock(s.cree_le) : '—'),
        value: s.son_db,
      }));
    }
    const chassisKey = cfg.metric as string;
    return activeRows.slice(-40).map((r) => {
      let value: number | null = null;
      if (chassisKey === 'temp_cpu1_c' || chassisKey === 'temp_cpu2_c') {
        const extra = r.capteurs_chassis?.[chassisKey as 'temp_cpu1_c' | 'temp_cpu2_c'];
        value = isNum(extra) ? extra : null;
      } else {
        const raw = r[cfg.metric];
        value = typeof raw === 'number' ? raw : null;
      }
      return { label: formatClock(r.created_at), value };
    });
  }, [cfg, activeRows, sounds]);

  const hasData = chartData.some((d) => isNum(d.value));

  const telemetryRows: Array<{ label: string; value: string }> = [
    {
      label: 'Uptime',
      value: isNum(chassis.uptime_h) ? `${fmt(chassis.uptime_h, 1)} h` : '—',
    },
    {
      label: 'VM allumées / total',
      value:
        isNum(chassis.vm_allumees) && isNum(chassis.vm_total)
          ? `${fmtInt(chassis.vm_allumees)} / ${fmtInt(chassis.vm_total)}`
          : '—',
    },
    { label: 'vCPU actifs', value: isNum(chassis.vcpu_actifs) ? fmtInt(chassis.vcpu_actifs) : '—' },
    {
      label: 'RAM utilisée & %',
      value:
        isNum(chassis.ram_utilisee_go) || isNum(chassis.ram_pct)
          ? `${fmt(chassis.ram_utilisee_go, 1)} Go · ${fmt(chassis.ram_pct, 1)} %`
          : '—',
    },
    {
      label: 'Latence disque max',
      value: isNum(chassis.disque_latence_max_ms) ? `${fmt(chassis.disque_latence_max_ms, 1)} ms` : '—',
    },
    {
      label: 'Paquets perdus',
      value: isNum(chassis.reseau_paquets_perdus) ? fmtInt(chassis.reseau_paquets_perdus) : '—',
    },
    { label: 'Alarmes', value: isNum(chassis.alarmes) ? fmtInt(chassis.alarmes) : '—' },
    {
      label: 'Échecs SSH / min',
      value: serverConnected ? `${fmtInt(row?.ssh_echec_min)} /min` : '—',
    },
  ];

  const alerts = useMemo(
    () =>
      [...activeRows]
        .reverse()
        .filter((r) => r.etat_code !== 0 || r.etat_code === null)
        .slice(0, 4),
    [activeRows],
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Le serveur en direct · Vue physique & capteurs"
        title="Serveur CRI"
        description="Ce qui se passe physiquement sur le serveur du CRI, sans lire de courbe : ventilateurs, flux d’air, baies disque, CPU, mémoire et module Micro ESP32. En mode CSV calé sur l’heure, la date et l’heure du relevé rejoué sont affichées par rapport à aujourd’hui ; en mode Live BDD, les dernières mesures live s’affichent dès leur publication."
      />

      {/* Détails du relevé : date/heure et écart avec aujourd'hui, ou état Live BDD */}
      <Stagger>
        <GlassCard interactive={false} className="p-4 sm:p-5">
          <CardHeader
            icon={<Clock className="h-4 w-4 text-sky-300" />}
            title={`Détails · ${isRejeu ? 'CSV calé sur l’heure' : 'Live BDD'}`}
            subtitle={
              isRejeu
                ? 'Heure et date du relevé rejoué, comparées à la date d’aujourd’hui.'
                : 'Dernières mesures publiées par MATLAB dans mesures_serveur_live_cri.'
            }
            right={
              <StatusPill
                tone={
                  isRejeu
                    ? connected
                      ? 'emerald'
                      : 'amber'
                    : latestLive
                      ? liveOnline
                        ? 'emerald'
                        : 'amber'
                      : 'cyan'
                }
                dot
                pulse={isRejeu ? connected : liveOnline}
              >
                {isRejeu
                  ? connected
                    ? 'Serveur connecté'
                    : 'Serveur hors ligne'
                  : latestLive
                    ? liveOnline
                      ? 'Mesure live fraîche'
                      : 'Dernière mesure live'
                    : liveLoading
                      ? 'Chargement…'
                      : 'Aucune mesure live'}
              </StatusPill>
            }
          />
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
            {details.map((item) => (
              <div key={item.label} className="min-w-0">
                <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">{item.label}</dt>
                <dd className="num mt-0.5 break-words text-xs font-medium text-slate-200">{item.value}</dd>
              </div>
            ))}
          </dl>

          {modeOverride && (
            <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-100/90">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              Bascule locale : la commande MATLAB (commande_serveur_cri) n’est pas disponible. Le mode choisi s’applique dans l’interface ; MATLAB n’a pas reçu la demande.
            </p>
          )}

          {!isRejeu && liveRows.length === 0 && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/[0.05] px-3.5 py-3 text-xs">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
              <div className="min-w-0">
                <p className="font-semibold text-sky-100">
                  {liveLoading
                    ? 'Chargement des mesures live…'
                    : liveTableMissing
                      ? 'Table mesures_serveur_live_cri introuvable'
                      : liveError
                        ? 'Lecture des mesures live impossible'
                        : 'Aucune mesure live pour le moment'}
                </p>
                <p className="mt-1 leading-relaxed text-slate-400">
                  {liveError && !liveTableMissing
                    ? `Supabase a répondu : ${liveError}`
                    : 'Le mode Live BDD reste accessible : dès que MATLAB publie une mesure live, elle s’affiche ici et sur le châssis.'}
                </p>
              </div>
            </div>
          )}
        </GlassCard>
      </Stagger>

      {/* 5 mini-KPI */}
      <Stagger className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MiniKpi
          title="Indice de santé"
          value={serverConnected ? fmtInt(row?.indice_sante) : '—'}
          unit="%"
          tone={serverConnected && isNum(row?.indice_sante) ? santeTone(row?.indice_sante) : 'slate'}
          icon={<GaugeIcon className="h-4 w-4" />}
          sub={
            <span className="num">
              {serverConnected ? `CPU ${fmt(row?.cpu_ghz, 2)} GHz · ${fmt(row?.temp_c, 1)} °C` : disconnectedLabel}
            </span>
          }
        />
        <MiniKpi
          title="Mahalanobis / seuil"
          value={serverConnected ? fmt(row?.score_mahal, 2) : '—'}
          tone={
            serverConnected && isNum(row?.score_mahal) && isNum(row?.seuil_mahal)
              ? row.score_mahal > row.seuil_mahal
                ? 'ruby'
                : 'emerald'
              : 'slate'
          }
          icon={<Activity className="h-4 w-4" />}
          sub={<span className="num">Seuil {serverConnected ? fmt(row?.seuil_mahal, 2) : '—'}</span>}
        />
        <MiniKpi
          title="RUL globale"
          value={serverConnected ? (rulStable ? 'Stable' : fmtInt(rul.globale)) : '—'}
          unit={serverConnected && !rulStable ? 'min' : serverConnected ? '> 24 h' : undefined}
          tone={serverConnected ? rulTone(rul.globale) : 'slate'}
          icon={<Clock className="h-4 w-4" />}
          sub={<span>Critique : {serverConnected ? row?.composant_critique ?? '—' : '—'}</span>}
        />
        <MiniKpi
          title="Temp. stockage"
          value={serverConnected ? fmt(row?.temp_c, 1) : '—'}
          unit="°C"
          tone={
            serverConnected && isNum(row?.temp_c)
              ? row.temp_c >= 58
                ? 'ruby'
                : row.temp_c >= 50
                  ? 'amber'
                  : 'emerald'
              : 'slate'
          }
          icon={<Thermometer className="h-4 w-4" />}
          sub={
            <span className="num">
              {serverConnected ? `Ventilateur ${fmtInt(row?.vent_pct)} %` : disconnectedLabel}
            </span>
          }
        />
        <MiniKpi
          title="Bruit ESP32"
          value={fmt(soundDb, 1)}
          unit="dB"
          tone={isNum(soundDb) ? (soundDb >= 60 ? 'ruby' : soundDb >= 49 ? 'amber' : 'emerald') : 'slate'}
          icon={<Volume2 className="h-4 w-4" />}
          sub={
            <span>
              {latestSound?.statut ?? '—'} · {espOnline ? 'capteur actif' : 'dernier relevé'}
            </span>
          }
        />
      </Stagger>

      {/* Châssis pleine largeur */}
      <Stagger>
        <ServerChassis variant="full" selected={selected} onSelect={setSelected} />
      </Stagger>

      {/* Barre des scénarios */}
      <Stagger>
        <GlassCard interactive={false} className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-violet-300" />
              <div>
                <p className="text-xs font-semibold text-slate-100">Scénarios de démonstration</p>
                <p className="text-[11px] text-slate-500">
                  {isRejeu
                    ? 'Choisissez un scénario à injecter dans le rejeu CSV calé sur l’heure.'
                    : 'Passez en mode CSV calé sur l’heure pour injecter un scénario.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={!isRejeu || commandPending}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors',
                isRejeu
                  ? 'border-violet-400/50 bg-violet-500/15 text-violet-100 hover:bg-violet-500/25'
                  : 'cursor-not-allowed border-slate-800 bg-slate-900/60 text-slate-500',
              )}
              title={isRejeu ? 'Demander à MATLAB de recaler le rejeu sur l’heure courante' : 'Disponible en mode CSV calé sur l’heure'}
            >
              <RefreshCcw className="h-3.5 w-3.5" />
              Recaler sur l’heure
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {SCENARIO_COMMANDS.map((sc) => {
              const active = (row?.scenario ?? '').toLowerCase() === sc.key;
              return (
                <button
                  key={sc.key}
                  type="button"
                  disabled={!isRejeu || commandPending}
                  onClick={() => void setScenario(sc.key)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors',
                    active
                      ? 'border-violet-400/60 bg-violet-500/20 text-violet-100'
                      : isRejeu
                        ? 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-violet-400/40 hover:text-white'
                        : 'cursor-not-allowed border-slate-800/80 bg-slate-900/40 text-slate-600',
                  )}
                >
                  {sc.label}
                </button>
              );
            })}
            {isRejeu && tempsRelatifLabel && (
              <span className="num ml-auto self-center text-[11px] text-slate-500">{tempsRelatifLabel}</span>
            )}
          </div>
        </GlassCard>
      </Stagger>

      {/* Grille 2 colonnes : inspection + télémétrie */}
      <Stagger className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Panneau d'inspection */}
        <GlassCard interactive={false} className="flex flex-col p-5">
          <CardHeader
            icon={<Crosshair className="h-4 w-4 text-sky-300" />}
            title={`Inspection · ${cfg.label}`}
            subtitle={cfg.note}
            right={
              <Link
                href={cfg.link.href}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-sky-400/30 hover:text-sky-200"
              >
                {cfg.link.label}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />

          <div className="mt-4 h-[230px] w-full">
            {hasData ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 12, bottom: 0, left: -14 }}>
                  <defs>
                    <linearGradient id="inspectFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={cfg.color} stopOpacity={0.4} />
                      <stop offset="100%" stopColor={cfg.color} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.10)" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={40} />
                  <YAxis tickLine={false} axisLine={false} width={46} />
                  <Tooltip
                    cursor={{ stroke: 'rgba(148,163,184,0.25)' }}
                    content={
                      <ChartTip
                        render={(entries) => {
                          const d = entries[0]?.payload as ChartDatum | undefined;
                          if (!d || !isNum(d.value)) return [];
                          const rows: TipRow[] = [
                            { label: cfg.label, value: `${fmt(d.value, 1)} ${cfg.unit}`, color: cfg.color },
                          ];
                          return rows;
                        }}
                      />
                    }
                  />
                  {isNum(cfg.healthy) && (
                    <ReferenceLine
                      y={cfg.healthy}
                      stroke={HEX.ruby}
                      strokeDasharray="6 5"
                      strokeWidth={1.4}
                      label={{
                        value: cfg.healthyLabel ?? '',
                        position: 'insideTopRight',
                        fill: '#FDA4AF',
                        fontSize: 10,
                      }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="value"
                    name={cfg.label}
                    stroke={cfg.color}
                    strokeWidth={2}
                    fill="url(#inspectFill)"
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center rounded-xl border border-dashed border-slate-800 px-5 text-center text-xs text-slate-500">
                {cfg.source === 'sound'
                  ? 'Aucune mesure acoustique disponible pour le moment.'
                  : isRejeu
                    ? 'Aucun relevé disponible pour ce composant.'
                    : 'Aucune mesure live pour le moment.'}
              </div>
            )}
          </div>

          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-800/70 pt-3 text-[11px] text-slate-500">
            <span>
              {isRejeu ? 'Relevé CSV : ' : 'Dernière mesure live : '}
              <span className="num text-slate-300">
                {displayTs !== null
                  ? `${relativeDayLabel(displayTs, now)} · ${formatDate(displayTs)} à ${formatClock(displayTs)}`
                  : '—'}
              </span>
            </span>
            <span className="flex flex-wrap items-center gap-2">
              Liens :
              <Link href="/prediction" className="text-sky-300 hover:underline">Prédiction</Link>
              <Link href="/acoustique" className="text-sky-300 hover:underline">Acoustique</Link>
              <Link href="/cybersecurite" className="text-sky-300 hover:underline">Cybersécurité</Link>
            </span>
          </div>
        </GlassCard>

        {/* Télémétrie détaillée + diagnostic + journal */}
        <div className="flex flex-col gap-4">
          <GlassCard interactive={false} className="p-5">
            <CardHeader
              icon={<Server className="h-4 w-4 text-emerald-300" />}
              title="Télémétrie détaillée (capteurs_chassis)"
              subtitle={
                serverConnected
                  ? 'Capteurs détaillés publiés par MATLAB'
                  : isRejeu
                    ? 'Serveur déconnecté : capteurs du châssis non mesurés'
                    : 'Live BDD : aucune mesure live pour le moment'
              }
              right={
                <StatusPill tone={serverConnected ? 'emerald' : 'amber'} dot>
                  {serverConnected
                    ? etatLabel(row?.etat_code, row?.etat_texte)
                    : isRejeu
                      ? 'Déconnecté'
                      : 'Aucune mesure'}
                </StatusPill>
              }
            />
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-4">
              {telemetryRows.map((item) => (
                <div key={item.label} className="min-w-0">
                  <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500">{item.label}</dt>
                  <dd className="num mt-0.5 break-words text-xs font-medium text-slate-200">{item.value}</dd>
                </div>
              ))}
            </dl>
          </GlassCard>

          <GlassCard interactive={false} className="p-5">
            <CardHeader
              icon={<Info className="h-4 w-4 text-amber-300" />}
              title="Diagnostic causal actif"
              right={
                row && (
                  <StatusPill tone={scenarioTone(row.scenario)} dot pulse={row.etat_code === 2}>
                    {scenarioLabel(row.scenario)}
                  </StatusPill>
                )
              }
            />
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              {serverConnected
                ? row?.cause_probable?.trim() || 'Aucun diagnostic textuel transmis pour ce relevé.'
                : isRejeu
                  ? 'MATLAB ne reçoit plus le serveur : le châssis passe en veille grise, le Micro ESP32 continue de mesurer la salle.'
                  : 'Le mode Live BDD est actif : aucune mesure live n’a encore été publiée par MATLAB dans mesures_serveur_live_cri.'}
            </p>
          </GlassCard>

          <GlassCard interactive={false} className="p-5">
            <CardHeader
              icon={<History className="h-4 w-4 text-slate-300" />}
              title="Dernières alertes"
              subtitle={
                isRejeu
                  ? 'Relevés non nominaux de surveillance_serveur_cri'
                  : 'Relevés non nominaux de mesures_serveur_live_cri'
              }
            />
            {alerts.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                {isRejeu ? 'Aucune alerte sur les derniers relevés.' : 'Aucune alerte live pour le moment.'}
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {alerts.map((r: SurveillanceRow) => (
                  <li
                    key={r.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-800/80 bg-slate-950/50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-slate-200">
                        {r.cause_probable?.trim() || scenarioLabel(r.scenario)}
                      </p>
                      <p className="num mt-0.5 text-[10px] text-slate-500">
                        {formatClock(r.created_at)} · {scenarioLabel(r.scenario)}
                      </p>
                    </div>
                    <StatusPill tone={etatTone(r.etat_code)} dot>
                      {etatLabel(r.etat_code, r.etat_texte)}
                    </StatusPill>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>
        </div>
      </Stagger>
    </div>
  );
}

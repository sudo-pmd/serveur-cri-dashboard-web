'use client';

import { useMemo, useState, type ReactNode } from 'react';
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  Cpu,
  Download,
  Globe,
  KeyRound,
  ListFilter,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { ChartTip, type TipRow } from '@/components/ui/ChartTooltip';
import { EmptyState } from '@/components/ui/EmptyState';
import { CardHeader, GlassCard, Stagger } from '@/components/ui/GlassCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusPill } from '@/components/ui/StatusPill';
import { useTelemetry } from '@/hooks/useTelemetry';
import { cn } from '@/lib/cn';
import {
  CYBER_ALERT_SCORE,
  CYBER_WARN_SCORE,
  SSH_ALERT_PER_MIN,
  SSH_WARN_PER_MIN,
} from '@/lib/constants';
import { buildJournalCsv, csvFilename, downloadTextFile } from '@/lib/csv';
import { sshLabel, sshTone, toCyberPoints, type CyberPoint } from '@/lib/derive';
import { clamp, fmt, fmtInt, formatClock, formatDateTime } from '@/lib/format';
import {
  HEX,
  TONE_TEXT,
  cyberLabel,
  cyberTone,
  etatLabel,
  etatTone,
  isNum,
  scenarioLabel,
  type Tone,
} from '@/lib/theme';
import type { SurveillanceRow } from '@/lib/types';

type FilterKey = 'all' | 'critique' | 'vigilance' | 'cyber';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'Tous' },
  { key: 'vigilance', label: 'Vigilance' },
  { key: 'critique', label: 'Alerte Critique' },
  { key: 'cyber', label: 'Signaux cyber' },
];

function matchesFilter(row: SurveillanceRow, filter: FilterKey): boolean {
  if (filter === 'all') return true;
  if (filter === 'critique') return row.etat_code === 2;
  if (filter === 'vigilance') return row.etat_code === 1;
  return cyberTone(row.score_cyber) !== 'emerald' || isNum(row.ssh_echec_min) && row.ssh_echec_min >= SSH_WARN_PER_MIN;
}

function matchesQuery(row: SurveillanceRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q.length === 0) return true;
  const haystack = [
    row.cause_probable,
    row.etat_texte,
    etatLabel(row.etat_code, row.etat_texte),
    row.scenario,
    scenarioLabel(row.scenario),
    row.son_source,
    row.pc_timestamp,
    formatDateTime(row.created_at),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

interface VectorCardProps {
  title: string;
  icon: ReactNode;
  tone: Tone;
  statusLabel: string;
  statusTone: Tone;
  measures: Array<{ label: string; value: string; tone?: Tone }>;
  description: string;
  signals: string[];
}

function VectorCard({
  title,
  icon,
  tone,
  statusLabel,
  statusTone,
  measures,
  description,
  signals,
}: VectorCardProps) {
  return (
    <GlassCard className="flex flex-col p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-60"
        style={{ background: `linear-gradient(90deg, transparent, ${HEX[tone]}, transparent)` }}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border"
            style={{
              borderColor: `${HEX[tone]}45`,
              backgroundColor: `${HEX[tone]}14`,
              color: HEX[tone],
            }}
          >
            {icon}
          </span>
          <h2 className="text-sm font-semibold leading-snug tracking-tight text-slate-100">
            {title}
          </h2>
        </div>
        <StatusPill tone={statusTone} dot pulse={statusTone === 'ruby'}>
          {statusLabel}
        </StatusPill>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2.5">
        {measures.map((m) => (
          <div
            key={m.label}
            className="min-w-0 rounded-xl border border-slate-800/80 bg-slate-950/50 px-3 py-2"
          >
            <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              {m.label}
            </dt>
            <dd
              className={cn(
                'num mt-1 break-words text-sm font-semibold',
                m.tone ? TONE_TEXT[m.tone] : 'text-slate-100',
              )}
            >
              {m.value}
            </dd>
          </div>
        ))}
      </dl>

      <p className="mt-3.5 text-xs leading-relaxed text-slate-400">{description}</p>

      <ul className="mt-auto space-y-1.5 border-t border-slate-800/70 pt-3.5">
        {signals.map((s) => (
          <li key={s} className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-500" />
            {s}
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}

export default function CyberPage() {
  const { snapshot, history, loading, tableMissing } = useTelemetry();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState('');

  const row = snapshot?.row ?? null;

  const cyberPoints = useMemo(() => toCyberPoints(history), [history]);
  const normalPoints = useMemo(() => cyberPoints.filter((p) => !p.suspect), [cyberPoints]);
  const suspectPoints = useMemo(() => cyberPoints.filter((p) => p.suspect), [cyberPoints]);

  const events = useMemo(() => [...history].reverse(), [history]);

  const counts = useMemo(
    () => ({
      all: history.length,
      critique: history.filter((r) => r.etat_code === 2).length,
      vigilance: history.filter((r) => r.etat_code === 1).length,
      cyber: history.filter((r) => matchesFilter(r, 'cyber')).length,
    }),
    [history],
  );

  const filteredEvents = useMemo(
    () => events.filter((r) => matchesFilter(r, filter) && matchesQuery(r, query)),
    [events, filter, query],
  );

  const score = row?.score_cyber ?? null;
  const scoreTone = cyberTone(score);
  const scoreColor = HEX[scoreTone];
  // Échelle Z-score MATLAB : 0 à 5 pour la barre (vigilance 2,0 · alerte 3,5).
  const SCORE_SCALE_MAX = 5;
  const scorePct = isNum(score) ? clamp((score / SCORE_SCALE_MAX) * 100, 0, 100) : 0;

  const scenario = (row?.scenario ?? '').toLowerCase();
  const ssh = row?.ssh_echec_min ?? null;
  const miningAnomaly = scenario.includes('minage');
  const ddosAnomaly = scenario.includes('ddos');
  const sshAnomaly = scenario.includes('ssh') || scenario.includes('brute') || (isNum(ssh) && ssh >= SSH_ALERT_PER_MIN);

  const cpuValues = cyberPoints.map((p) => p.cpu_ghz);
  const netValues = cyberPoints.map((p) => p.net_mbps);
  const cpuDomain: [number, number] =
    cpuValues.length > 0
      ? [
          Math.max(0, Math.floor((Math.min(...cpuValues) - 0.1) * 10) / 10),
          Math.ceil((Math.max(...cpuValues) + 0.1) * 10) / 10,
        ]
      : [0, 5];
  const netDomain: [number, number] =
    netValues.length > 0 ? [0, Math.max(1, Math.ceil(Math.max(...netValues) * 1.15))] : [0, 100];

  const handleExport = () => {
    const csv = buildJournalCsv([...filteredEvents].reverse());
    downloadTextFile(csvFilename('journal-cybersecurite-serveur-cri'), csv);
  };

  const severityBadge = (r: SurveillanceRow) => {
    if (r.etat_code === 2) return { label: 'Critique', tone: 'ruby' as Tone };
    if (r.etat_code === 1) return { label: 'Vigilance', tone: 'amber' as Tone };
    if (cyberTone(r.score_cyber) !== 'emerald') return { label: 'Signal cyber', tone: cyberTone(r.score_cyber) };
    return { label: 'Normal', tone: 'emerald' as Tone };
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Détection d’intrusions & journal des incidents"
        title="Cybersécurité du serveur CRI"
        description="Trois vecteurs surveillés en continu : minage CPU caché, saturation réseau DDoS et force brute SSH. Le journal réunit les derniers événements enregistrés, alertes comprises."
        actions={
          <>
            {row && (
              <StatusPill tone={etatTone(row.etat_code)} dot pulse={row.etat_code === 2}>
                {etatLabel(row.etat_code, row.etat_texte)}
              </StatusPill>
            )}
            <span className="num rounded-full border border-slate-800/80 bg-slate-900/70 px-3 py-1.5 text-[11px] text-slate-400 backdrop-blur-md">
              Score cyber Z {fmt(score, 2)}
            </span>
          </>
        }
      />

      {loading && !row && (
        <GlassCard interactive={false} className="p-10">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
            <p className="text-sm text-slate-300">Chargement des données cybersécurité…</p>
          </div>
        </GlassCard>
      )}

      {!loading && !row && <EmptyState tableMissing={tableMissing} />}

      {row && (
        <>
          {/* Score cybersécurité */}
          <Stagger>
            <GlassCard className="p-5 sm:p-6" interactive={false}>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 flex-1 items-start gap-4">
                  <span
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border"
                    style={{
                      borderColor: `${scoreColor}55`,
                      backgroundColor: `${scoreColor}1a`,
                      color: scoreColor,
                    }}
                  >
                    <ShieldAlert className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                      Score cybersécurité · MATLAB
                    </p>
                    <div className="mt-1 flex flex-wrap items-end gap-x-3 gap-y-2">
                      <p
                        className="num text-4xl font-semibold leading-none tracking-tight"
                        style={{ color: scoreColor }}
                      >
                        {fmt(score, 2)}
                        <span className="ml-1.5 text-base font-medium text-slate-400">Z-score</span>
                      </p>
                      <StatusPill tone={scoreTone} dot pulse={scoreTone === 'ruby'}>
                        {cyberLabel(score)}
                      </StatusPill>
                    </div>
                    <div className="relative mt-4 h-2 w-full max-w-xl rounded-full bg-slate-800/80">
                      <div
                        className="h-full rounded-full transition-[width] duration-700"
                        style={{
                          width: `${scorePct}%`,
                          backgroundColor: scoreColor,
                          boxShadow: `0 0 12px ${scoreColor}88`,
                        }}
                      />
                      <span
                        className="absolute -top-1 h-4 w-px bg-amber-400/70"
                        style={{ left: `${(CYBER_WARN_SCORE / SCORE_SCALE_MAX) * 100}%` }}
                        title={`Vigilance à ${fmt(CYBER_WARN_SCORE, 1)}`}
                      />
                      <span
                        className="absolute -top-1 h-4 w-px bg-rose-400/80"
                        style={{ left: `${(CYBER_ALERT_SCORE / SCORE_SCALE_MAX) * 100}%` }}
                        title={`Alerte à ${fmt(CYBER_ALERT_SCORE, 1)}`}
                      />
                    </div>
                    <div className="num mt-2 flex max-w-xl justify-between text-[10px] text-slate-500">
                      <span>0</span>
                      <span>Vigilance {fmt(CYBER_WARN_SCORE, 1)}</span>
                      <span>Alerte {fmt(CYBER_ALERT_SCORE, 1)}</span>
                      <span>{SCORE_SCALE_MAX}</span>
                    </div>
                  </div>
                </div>

                <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:w-[300px]">
                  <div className="col-span-2 rounded-xl border border-slate-800/80 bg-slate-950/50 px-3.5 py-2.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                      Scénario actif
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-100">
                      {scenarioLabel(row.scenario)}
                    </p>
                  </div>
                  <div className="col-span-2 rounded-xl border border-slate-800/80 bg-slate-950/50 px-3.5 py-2.5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                      Diagnostic MATLAB
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      {row.cause_probable?.trim() || 'Aucun diagnostic transmis.'}
                    </p>
                  </div>
                </div>
              </div>
            </GlassCard>
          </Stagger>

          {/* 3 vecteurs surveillés */}
          <Stagger className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <VectorCard
              title="Minage CPU caché"
              icon={<Cpu className="h-4 w-4" />}
              tone="cyan"
              statusLabel={miningAnomaly ? 'Anomalie détectée' : 'Aucun signal'}
              statusTone={miningAnomaly ? 'ruby' : 'emerald'}
              measures={[
                { label: 'Charge CPU', value: `${fmt(row.cpu_ghz, 2)} GHz`, tone: 'cyan' },
                { label: 'Puissance', value: `${fmt(row.puissance_w, 1)} W` },
              ]}
              description="Croisement de la charge CPU (GHz) et de la puissance électrique (W) : un processus de minage consomme du CPU sans activité applicative proportionnée."
              signals={[
                'CPU (GHz) vs Puissance (W) comparés en continu',
                'Débits réseau entrant et sortant recoupés',
                'Score cyber et scénario produits par MATLAB',
              ]}
            />

            <VectorCard
              title="Saturation réseau DDoS"
              icon={<Globe className="h-4 w-4" />}
              tone="violet"
              statusLabel={ddosAnomaly ? 'Anomalie détectée' : 'Aucun signal'}
              statusTone={ddosAnomaly ? 'ruby' : 'emerald'}
              measures={[
                { label: 'Débit entrant', value: `${fmt(row.net_mbps, 2)} Mbit/s`, tone: 'violet' },
                { label: 'Débit sortant', value: `${fmt(row.net_out_mbps, 2)} Mbit/s` },
              ]}
              description="Pic anormal du débit réseau entrant (net_mbps), comparé au débit sortant et à la charge CPU : signature d’une saturation réseau de type DDoS."
              signals={[
                'Débit entrant net_mbps surveillé à chaque relevé',
                'Rapport entrant / sortant analysé',
                'Corrélation avec la charge CPU et le scénario',
              ]}
            />

            <VectorCard
              title="Force brute SSH"
              icon={<KeyRound className="h-4 w-4" />}
              tone={sshAnomaly ? 'ruby' : 'amber'}
              statusLabel={
                sshAnomaly && !(isNum(ssh) && ssh >= SSH_ALERT_PER_MIN)
                  ? 'Force brute suspectée'
                  : sshLabel(ssh)
              }
              statusTone={sshAnomaly ? 'ruby' : sshTone(ssh)}
              measures={[
                { label: 'Échecs SSH', value: `${fmtInt(ssh)} /min`, tone: sshTone(ssh) },
                {
                  label: 'Seuils',
                  value: `${SSH_WARN_PER_MIN} / ${SSH_ALERT_PER_MIN} par min`,
                },
              ]}
              description="Comptage par minute des échecs d’authentification SSH extraits des journaux système (ssh_echec_min) : vigilance dès 5/min, alerte à partir de 10/min."
              signals={[
                'Source : journaux d’authentification du serveur',
                'Blocage recommandé des adresses sources',
                'Désactiver l’authentification SSH par mot de passe',
              ]}
            />
          </Stagger>

          {/* Nuage de points CPU vs réseau */}
          <Stagger>
            <GlassCard className="flex flex-col p-5 sm:p-6">
              <CardHeader
                icon={<ShieldAlert className="h-4 w-4 text-sky-300" />}
                title="Charge CPU vs débit réseau entrant"
                subtitle="Chaque point représente un relevé de surveillance_serveur_cri — les points rubis signalent un scénario cyber ou un score élevé"
                right={
                  <StatusPill tone={cyberPoints.length > 0 ? 'cyan' : 'slate'} dot>
                    {cyberPoints.length > 0 ? `${cyberPoints.length} points` : 'En attente MATLAB'}
                  </StatusPill>
                }
              />

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HEX.cyan }} />
                  Trafic normal ({normalPoints.length})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HEX.ruby }} />
                  Suspect ({suspectPoints.length})
                </span>
              </div>

              <div className="mt-3 h-[300px] w-full">
                {cyberPoints.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 10, right: 16, bottom: 4, left: -12 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.10)" />
                      <XAxis
                        type="number"
                        dataKey="cpu_ghz"
                        name="CPU"
                        domain={cpuDomain}
                        tickCount={6}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value: number) => `${value}`}
                      />
                      <YAxis
                        type="number"
                        dataKey="net_mbps"
                        name="Entrant"
                        domain={netDomain}
                        tickLine={false}
                        axisLine={false}
                        width={48}
                        tickFormatter={(value: number) => `${value}`}
                      />
                      <ZAxis range={[46, 46]} />
                      <Tooltip
                        cursor={{ strokeDasharray: '3 3', stroke: 'rgba(148,163,184,0.3)' }}
                        content={
                          <ChartTip
                            formatLabel={() => ''}
                            render={(entries) => {
                              const d = entries[0]?.payload as CyberPoint | undefined;
                              if (!d) return [];
                              const tipRows: TipRow[] = [
                                {
                                  label: 'Charge CPU',
                                  value: `${fmt(d.cpu_ghz, 2)} GHz`,
                                  color: HEX.cyan,
                                },
                                {
                                  label: 'Débit entrant',
                                  value: `${fmt(d.net_mbps, 2)} Mbit/s`,
                                  color: HEX.violet,
                                },
                              ];
                              if (isNum(d.net_out_mbps)) {
                                tipRows.push({
                                  label: 'Débit sortant',
                                  value: `${fmt(d.net_out_mbps, 2)} Mbit/s`,
                                });
                              }
                              tipRows.push({
                                label: 'Score cyber',
                                value: fmt(d.score_cyber, 2),
                                color: HEX[cyberTone(d.score_cyber)],
                              });
                              tipRows.push({
                                label: 'État',
                                value: etatLabel(d.etat_code, d.etat_texte),
                                color: HEX[etatTone(d.etat_code)],
                              });
                              tipRows.push({
                                label: 'Relevé',
                                value: formatClock(d.created_at),
                              });
                              return tipRows;
                            }}
                          />
                        }
                      />
                      <Scatter
                        name="Trafic normal"
                        data={normalPoints}
                        fill={HEX.cyan}
                        fillOpacity={0.8}
                        isAnimationActive={false}
                      />
                      <Scatter
                        name="Suspect"
                        data={suspectPoints}
                        fill={HEX.ruby}
                        fillOpacity={0.95}
                        isAnimationActive={false}
                      />
                    </ScatterChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="grid h-full place-items-center rounded-xl border border-dashed border-slate-800 px-5 text-center text-xs leading-relaxed text-slate-500">
                    En attente des relevés MATLAB contenant cpu_ghz et net_mbps.
                  </div>
                )}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Axe horizontal : charge CPU (GHz) · axe vertical : débit réseau entrant (Mbit/s).
                Un minage ou un DDoS déplace les points vers le bas à droite ou le haut.
              </p>
            </GlassCard>
          </Stagger>

          {/* Journal filtrable */}
          <Stagger>
            <GlassCard interactive={false} className="p-0">
              <div className="p-5 pb-4">
                <CardHeader
                  icon={<ListFilter className="h-4 w-4 text-slate-300" />}
                  title="Journal des incidents"
                                      subtitle={`${filteredEvents.length} événement${filteredEvents.length > 1 ? 's' : ''} affiché${filteredEvents.length > 1 ? 's' : ''} sur ${history.length} enregistrés`}
                  right={
                    <button
                      type="button"
                      onClick={handleExport}
                      disabled={filteredEvents.length === 0}
                      className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Exporter en CSV
                    </button>
                  }
                />

                <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {FILTERS.map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setFilter(f.key)}
                        aria-pressed={filter === f.key}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors',
                          filter === f.key
                            ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                            : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200',
                        )}
                      >
                        {f.label}
                        <span className="num text-[10px] text-slate-500">{counts[f.key]}</span>
                      </button>
                    ))}
                  </div>
                  <div className="relative w-full lg:w-72">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Rechercher un diagnostic, un scénario…"
                      aria-label="Rechercher dans le journal"
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/60 py-2 pl-9 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-sky-500/50 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-y border-slate-800/80 bg-slate-950/40 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                      <th className="px-5 py-2.5 font-semibold">Horodatage</th>
                      <th className="px-3 py-2.5 font-semibold">État</th>
                      <th className="px-3 py-2.5 font-semibold">Scénario</th>
                      <th className="px-3 py-2.5 font-semibold">Diagnostic</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Score cyber</th>
                      <th className="px-3 py-2.5 text-right font-semibold">CPU (GHz)</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Entrant (Mbit/s)</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Sortant (Mbit/s)</th>
                      <th className="px-5 py-2.5 text-right font-semibold">SSH (/min)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEvents.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-5 py-8 text-center text-xs text-slate-500">
                          Aucun événement ne correspond à ce filtre.
                        </td>
                      </tr>
                    ) : (
                      filteredEvents.map((r) => {
                        const badge = severityBadge(r);
                        const rowScoreTone = cyberTone(r.score_cyber);
                        return (
                          <tr
                            key={r.id}
                            className="border-b border-slate-800/50 transition-colors last:border-0 hover:bg-slate-800/30"
                          >
                            <td className="num whitespace-nowrap px-5 py-3 text-slate-300">
                              {formatDateTime(r.created_at)}
                            </td>
                            <td className="px-3 py-3">
                              <StatusPill tone={badge.tone} dot>
                                {badge.label}
                              </StatusPill>
                            </td>
                            <td className="px-3 py-3">
                              <p className="whitespace-nowrap text-[11px] font-medium text-slate-200">
                                {scenarioLabel(r.scenario)}
                              </p>
                              <p className="num mt-0.5 text-[10px] text-slate-500">
                                {r.scenario ?? '—'}
                              </p>
                            </td>
                            <td className="max-w-[300px] px-3 py-3">
                              <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-300">
                                {r.cause_probable?.trim() || '—'}
                              </p>
                            </td>
                            <td
                              className={cn(
                                'num px-3 py-3 text-right font-semibold',
                                TONE_TEXT[rowScoreTone],
                              )}
                            >
                              {fmt(r.score_cyber, 2)}
                            </td>
                            <td className="num px-3 py-3 text-right text-slate-300">
                              {fmt(r.cpu_ghz, 2)}
                            </td>
                            <td className="num px-3 py-3 text-right text-slate-300">
                              {fmt(r.net_mbps, 2)}
                            </td>
                            <td className="num px-3 py-3 text-right text-slate-300">
                              {fmt(r.net_out_mbps, 2)}
                            </td>
                            <td
                              className={cn(
                                'num px-5 py-3 text-right',
                                TONE_TEXT[sshTone(r.ssh_echec_min)],
                              )}
                            >
                              {fmtInt(r.ssh_echec_min)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <p className="border-t border-slate-800/70 px-5 py-3 text-[11px] leading-relaxed text-slate-500">
                L’export CSV reprend les lignes filtrées et affichées, avec l’ensemble des colonnes
                métriques (RUL, Mahalanobis, stockage, swap, échecs SSH, acoustique).
              </p>
            </GlassCard>
          </Stagger>
        </>
      )}
    </div>
  );
}

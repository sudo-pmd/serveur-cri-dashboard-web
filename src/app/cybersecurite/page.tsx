'use client';

import { useMemo, useState } from 'react';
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
  Activity,
  Cpu,
  Download,
  Globe,
  Search,
  ShieldAlert,
  ListFilter,
} from 'lucide-react';
import { ChartTip, type TipRow } from '@/components/ui/ChartTooltip';
import { EmptyState } from '@/components/ui/EmptyState';
import { CardHeader, GlassCard, Stagger } from '@/components/ui/GlassCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusPill } from '@/components/ui/StatusPill';
import { PcStatusBadge } from '@/components/status/PcStatusBadge';
import { useTelemetry } from '@/hooks/useTelemetry';
import { cn } from '@/lib/cn';
import { CYBER_ALERT_SCORE, CYBER_WARN_SCORE } from '@/lib/constants';
import { buildJournalCsv, csvFilename, downloadTextFile } from '@/lib/csv';
import { toCyberPoints, type CyberPoint } from '@/lib/derive';
import { clamp, fmt, fmtInt, formatClock, formatDateTime } from '@/lib/format';
import {
  HEX,
  cyberLabel,
  cyberTone,
  etatLabel,
  etatTone,
  isNum,
  scenarioLabel,
} from '@/lib/theme';
import type { SurveillanceRow } from '@/lib/types';

type FilterKey = 'all' | 'critique' | 'vigilance';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'Tous' },
  { key: 'critique', label: 'Alerte Critique' },
  { key: 'vigilance', label: 'Vigilance' },
];

function matchesFilter(row: SurveillanceRow, filter: FilterKey): boolean {
  if (filter === 'all') return true;
  if (filter === 'critique') return row.etat_code === 2;
  return row.etat_code === 1;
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

export default function CyberPage() {
  const { rows, latest, loading, tableMissing } = useTelemetry();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState('');

  const cyberPoints = useMemo(() => toCyberPoints(rows), [rows]);
  const normalPoints = useMemo(() => cyberPoints.filter((p) => !p.suspect), [cyberPoints]);
  const suspectPoints = useMemo(() => cyberPoints.filter((p) => p.suspect), [cyberPoints]);

  const events = useMemo(() => [...rows].reverse(), [rows]);

  const counts = useMemo(
    () => ({
      all: rows.length,
      critique: rows.filter((r) => r.etat_code === 2).length,
      vigilance: rows.filter((r) => r.etat_code === 1).length,
    }),
    [rows],
  );

  const filteredEvents = useMemo(
    () => events.filter((r) => matchesFilter(r, filter) && matchesQuery(r, query)),
    [events, filter, query],
  );

  const score = latest?.score_cyber ?? null;
  const scoreTone = cyberTone(score);
  const scoreColor = HEX[scoreTone];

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
    if (filteredEvents.length === 0) return;
    const csv = buildJournalCsv([...filteredEvents].reverse());
    downloadTextFile(csvFilename('journal-incidents-cri'), csv);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Détection d’intrusions · Journal des incidents"
        title="Cybersécurité du serveur CRI"
        description="Surveillance du score de risque cyber, corrélation entre charge CPU et trafic réseau entrant, et journal exportable des alertes et événements."
        actions={
          latest && (
            <StatusPill tone={etatTone(latest.etat_code)} dot pulse={latest.etat_code === 2}>
              {etatLabel(latest.etat_code, latest.etat_texte)}
            </StatusPill>
          )
        }
      />

      <PcStatusBadge size="sm" />

      {loading && !latest && (
        <GlassCard interactive={false} className="p-10">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
            <p className="text-sm text-slate-300">Chargement du journal de sécurité…</p>
          </div>
        </GlassCard>
      )}

      {!loading && !latest && <EmptyState tableMissing={tableMissing} />}

      {latest && (
        <>
          {/* Score cyber + règles */}
          <Stagger className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <GlassCard className="p-6">
              <CardHeader
                icon={<ShieldAlert className="h-4 w-4 text-rose-300" />}
                title="Indicateur de risque cyber"
                subtitle="Score heuristique calculé par MATLAB (échelle 0–100)"
                right={
                  <StatusPill tone={scoreTone} dot pulse={scoreTone === 'ruby'}>
                    {cyberLabel(score)}
                  </StatusPill>
                }
              />

              <div className="mt-5 flex items-end gap-2">
                <p
                  className="num text-5xl font-semibold leading-none tracking-tight transition-colors duration-500"
                  style={{ color: scoreColor }}
                >
                  {fmt(score, 0)}
                </p>
                <span className="num pb-1 text-sm text-slate-400">/ 100</span>
              </div>

              <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-800/80">
                <div
                  className="h-full rounded-full transition-[width,background-color] duration-700 ease-out"
                  style={{
                    width: `${clamp(isNum(score) ? score : 0, 0, 100)}%`,
                    backgroundColor: scoreColor,
                    boxShadow: `0 0 14px ${scoreColor}88`,
                  }}
                />
              </div>
              <div className="num mt-1.5 flex justify-between text-[10px] text-slate-500">
                <span>0 · faible</span>
                <span className="text-amber-400/80">{CYBER_WARN_SCORE}</span>
                <span className="text-rose-400/80">{CYBER_ALERT_SCORE} · alerte</span>
                <span>100</span>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-slate-400">
                Un score supérieur ou égal à{' '}
                <span className="num text-rose-300">{CYBER_ALERT_SCORE}</span> déclenche l’alerte
                critique. Scénario actif :{' '}
                <span className="num text-slate-200">{latest.scenario ?? '—'}</span>.
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                Cause probable :{' '}
                <span className="text-slate-200">
                  {latest.cause_probable?.trim() || 'aucun diagnostic transmis'}
                </span>
              </p>
            </GlassCard>

            <GlassCard className="p-6">
              <CardHeader
                icon={<Cpu className="h-4 w-4 text-amber-300" />}
                title="Minage CPU caché"
                subtitle="Calcul cryptographique détourné"
                right={<StatusPill tone="amber">Règle 1</StatusPill>}
              />
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                Un processus de minage consomme le processeur en continu sans trafic réseau
                entrant proportionné. Le moteur MATLAB repère ce profil et le distingue d’une
                charge applicative normale.
              </p>
              <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-300">
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-400" />
                  Charge CPU (GHz) élevée de façon durable.
                </li>
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-400" />
                  Puissance électrique et température en hausse.
                </li>
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-400" />
                  Débit entrant (Mbit/s) faible par rapport au CPU consommé.
                </li>
              </ul>
            </GlassCard>

            <GlassCard className="p-6">
              <CardHeader
                icon={<Globe className="h-4 w-4 text-rose-300" />}
                title="Attaque DDoS"
                subtitle="Saturation par trafic malveillant"
                right={<StatusPill tone="ruby">Règle 2</StatusPill>}
              />
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                Une attaque par déni de service sature la liaison et le serveur avec un flux
                entrant anormal. Le diagnostic croise le débit réseau avec la charge CPU et la
                puissance.
              </p>
              <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-300">
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rose-400" />
                  Pic soudain du débit réseau entrant (Mbit/s).
                </li>
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rose-400" />
                  Charge CPU et puissance électrique sollicitées.
                </li>
                <li className="flex gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rose-400" />
                  Débit sortant faible ou saturé, service dégradé.
                </li>
              </ul>
            </GlassCard>
          </Stagger>

          {/* Scatter de corrélation comportementale */}
          <Stagger>
            <GlassCard className="p-5 sm:p-6">
              <CardHeader
                icon={<Activity className="h-4 w-4 text-sky-300" />}
                title="Corrélation comportementale CPU × réseau"
                subtitle="Charge CPU (GHz) en abscisse, débit réseau entrant (Mbit/s) en ordonnée"
                right={
                  <>
                    <StatusPill tone="emerald" dot>
                      Normal · {normalPoints.length}
                    </StatusPill>
                    <StatusPill tone="ruby" dot pulse={suspectPoints.length > 0}>
                      Suspect · {suspectPoints.length}
                    </StatusPill>
                  </>
                }
              />

              <div className="mt-3 h-[340px] w-full">
                {cyberPoints.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 12, right: 20, bottom: 8, left: 0 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(148,163,184,0.10)"
                      />
                      <XAxis
                        type="number"
                        dataKey="cpu_ghz"
                        name="Charge CPU"
                        domain={cpuDomain}
                        tickCount={7}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(value: number) => `${value}`}
                        label={{
                          value: 'Charge CPU (GHz)',
                          position: 'insideBottom',
                          offset: -2,
                          fill: '#64748B',
                          fontSize: 10,
                        }}
                      />
                      <YAxis
                        type="number"
                        dataKey="net_mbps"
                        name="Débit entrant"
                        domain={netDomain}
                        tickLine={false}
                        axisLine={false}
                        width={52}
                        tickFormatter={(value: number) => `${value}`}
                        label={{
                          value: 'Entrant (Mbit/s)',
                          angle: -90,
                          position: 'insideLeft',
                          offset: 14,
                          fill: '#64748B',
                          fontSize: 10,
                        }}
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
                                  label: 'Horodatage',
                                  value: formatClock(d.created_at),
                                },
                                {
                                  label: 'Charge CPU',
                                  value: `${fmt(d.cpu_ghz, 2)} GHz`,
                                  color: HEX.cyan,
                                },
                                {
                                  label: 'Débit entrant',
                                  value: `${fmt(d.net_mbps, 1)} Mbit/s`,
                                  color: HEX.violet,
                                },
                                {
                                  label: 'Débit sortant',
                                  value: `${fmt(d.net_out_mbps, 1)} Mbit/s`,
                                },
                                {
                                  label: 'Score cyber',
                                  value: `${fmt(d.score_cyber, 0)} / 100`,
                                  color: HEX[cyberTone(d.score_cyber)],
                                },
                                {
                                  label: 'État',
                                  value: etatLabel(d.etat_code, d.etat_texte),
                                  color: HEX[etatTone(d.etat_code)],
                                },
                              ];
                              if (d.cause_probable) {
                                tipRows.push({
                                  label: 'Diagnostic',
                                  value: d.cause_probable,
                                });
                              }
                              return tipRows;
                            }}
                          />
                        }
                      />
                      {suspectPoints.length > 0 && (
                        <Scatter
                          name="Suspect"
                          data={suspectPoints}
                          fill={HEX.ruby}
                          fillOpacity={0.9}
                          isAnimationActive={false}
                        />
                      )}
                      <Scatter
                        name="Normal"
                        data={normalPoints}
                        fill={HEX.emerald}
                        fillOpacity={0.75}
                        isAnimationActive={false}
                      />
                    </ScatterChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="grid h-full place-items-center rounded-xl border border-dashed border-slate-800 px-5 text-center text-xs text-slate-500">
                    En attente des relevés CPU et réseau transmis par MATLAB.
                  </div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: HEX.emerald }} />
                  Point normal (score &lt; {CYBER_ALERT_SCORE}, scénario hors cyber)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: HEX.ruby }} />
                  Point suspect (score ≥ {CYBER_ALERT_SCORE} ou scénario cyber actif)
                </span>
              </div>
            </GlassCard>
          </Stagger>

          {/* Journal des incidents */}
          <Stagger>
            <GlassCard className="p-0" interactive={false}>
              <div className="space-y-4 p-5 sm:p-6">
                <CardHeader
                  icon={<ListFilter className="h-4 w-4 text-slate-300" />}
                  title="Journal des alertes et événements"
                  subtitle={`${filteredEvents.length} événement${filteredEvents.length > 1 ? 's' : ''} affiché${filteredEvents.length > 1 ? 's' : ''} sur ${rows.length} relevés chargés`}
                  right={
                    <button
                      type="button"
                      onClick={handleExport}
                      disabled={filteredEvents.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-100 transition-colors hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Exporter en CSV
                    </button>
                  }
                />

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div
                    role="group"
                    aria-label="Filtrer par état"
                    className="flex flex-wrap items-center gap-1 rounded-full border border-slate-800 bg-slate-950/60 p-1"
                  >
                    {FILTERS.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setFilter(item.key)}
                        aria-pressed={filter === item.key}
                        className={cn(
                          'rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors',
                          filter === item.key
                            ? 'border-sky-400/30 bg-sky-500/20 text-sky-200'
                            : 'border-transparent text-slate-400 hover:text-slate-200',
                        )}
                      >
                        {item.label}
                        <span className="num ml-1.5 text-slate-500">{counts[item.key]}</span>
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-72">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Rechercher un diagnostic…"
                      aria-label="Rechercher un diagnostic"
                      className="w-full rounded-lg border border-slate-800 bg-slate-950/60 py-2 pl-9 pr-3 text-xs text-slate-200 outline-none transition-colors placeholder:text-slate-600 focus:border-sky-400/40"
                    />
                  </div>
                </div>
              </div>

              <div className="max-h-[560px] overflow-auto border-t border-slate-800/70">
                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-b border-slate-800/80 bg-[#0B1120] text-[10px] uppercase tracking-[0.14em] text-slate-500">
                      <th className="px-5 py-2.5 font-semibold">Horodatage</th>
                      <th className="px-3 py-2.5 font-semibold">État</th>
                      <th className="px-3 py-2.5 font-semibold">Scénario</th>
                      <th className="px-3 py-2.5 font-semibold">Diagnostic</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Score cyber</th>
                      <th className="px-3 py-2.5 text-right font-semibold">CPU (GHz)</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Entrant (Mbit/s)</th>
                      <th className="px-5 py-2.5 text-right font-semibold">Sortant (Mbit/s)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEvents.length === 0 && (
                      <tr>
                        <td colSpan={8} className="px-5 py-10 text-center text-xs text-slate-500">
                          Aucun événement ne correspond à ce filtre ou à cette recherche.
                        </td>
                      </tr>
                    )}
                    {filteredEvents.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-slate-800/50 transition-colors last:border-0 hover:bg-slate-800/30"
                      >
                        <td className="num whitespace-nowrap px-5 py-3 text-slate-300">
                          {formatDateTime(row.created_at)}
                        </td>
                        <td className="px-3 py-3">
                          <StatusPill tone={etatTone(row.etat_code)} dot pulse={row.etat_code === 2}>
                            {etatLabel(row.etat_code, row.etat_texte)}
                          </StatusPill>
                        </td>
                        <td className="px-3 py-3">
                          <span className="num whitespace-nowrap text-[11px] text-slate-300">
                            {row.scenario ?? '—'}
                          </span>
                        </td>
                        <td className="max-w-[360px] px-3 py-3 text-slate-300">
                          {row.cause_probable?.trim() || '—'}
                        </td>
                        <td
                          className="num px-3 py-3 text-right font-medium"
                          style={{ color: HEX[cyberTone(row.score_cyber)] }}
                        >
                          {fmtInt(row.score_cyber)}
                        </td>
                        <td className="num px-3 py-3 text-right text-slate-300">
                          {fmt(row.cpu_ghz, 2)}
                        </td>
                        <td className="num px-3 py-3 text-right text-slate-300">
                          {fmt(row.net_mbps, 1)}
                        </td>
                        <td className="num px-5 py-3 text-right text-slate-300">
                          {fmt(row.net_out_mbps, 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 px-5 py-3 text-[11px] text-slate-500 sm:px-6">
                <span>
                  Scénarios détectés :{' '}
                  <span className="num text-slate-400">
                    {[...new Set(rows.map((r) => r.scenario).filter(Boolean))].join(', ') || '—'}
                  </span>
                </span>
                <span>Export CSV : séparateur « ; », encodage UTF-8 (compatible Excel).</span>
              </div>
            </GlassCard>
          </Stagger>
        </>
      )}
    </div>
  );
}

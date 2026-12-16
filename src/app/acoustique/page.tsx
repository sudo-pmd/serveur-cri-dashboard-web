'use client';

import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { AudioWaveform, Info, Radio, Thermometer, Volume2 } from 'lucide-react';
import { ChartTip, type TipRow } from '@/components/ui/ChartTooltip';
import { CardHeader, GlassCard, Stagger } from '@/components/ui/GlassCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusPill } from '@/components/ui/StatusPill';
import { VuMeter } from '@/components/VuMeter';
import { useTelemetry } from '@/hooks/useTelemetry';
import { cn } from '@/lib/cn';
import { SOUND_ACTIVE_DB, SOUND_ALERT_DB } from '@/lib/constants';
import { toFanSoundPoints, type FanSoundPoint } from '@/lib/derive';
import { fmt, formatAge, formatClock, soundLabel, soundTimestamp } from '@/lib/format';
import {
  HEX,
  etatLabel,
  etatTone,
  isNum,
  soundStatutTone,
  soundTone,
} from '@/lib/theme';

interface SoundDatum {
  label: string;
  db: number | null;
  statut: string | null;
}

export default function AcoustiquePage() {
  const { history, snapshot, sounds, latestSound, soundLoading, soundError, espOnline, now } =
    useTelemetry();

  const dbValues = useMemo(
    () => sounds.map((s) => s.son_db).filter(isNum),
    [sounds],
  );

  const soundChartData = useMemo<SoundDatum[]>(
    () =>
      sounds.map((s) => ({
        label: soundLabel(s),
        db: s.son_db,
        statut: s.statut,
      })),
    [sounds],
  );

  const fanPoints = useMemo(() => toFanSoundPoints(history), [history]);
  const normalFan = useMemo(() => fanPoints.filter((p) => !p.anomalie), [fanPoints]);
  const anomalyFan = useMemo(() => fanPoints.filter((p) => p.anomalie), [fanPoints]);

  const liveDb = latestSound?.son_db ?? null;
  const liveTone = soundTone(liveDb);
  const lastTs = soundTimestamp(latestSound);
  const age = lastTs !== null ? (now - lastTs) / 1000 : null;

  const statut =
    latestSound?.statut ??
    (isNum(liveDb)
      ? liveDb >= SOUND_ALERT_DB
        ? 'ALERTE'
        : liveDb >= SOUND_ACTIVE_DB
          ? 'ACTIF'
          : 'CALME'
      : null);
  const statutTone = soundStatutTone(statut);

  const minDb = dbValues.length > 0 ? Math.min(...dbValues) : null;
  const maxDb = dbValues.length > 0 ? Math.max(...dbValues) : null;
  const avgDb =
    dbValues.length > 0 ? dbValues.reduce((acc, v) => acc + v, 0) / dbValues.length : null;

  const soundDomain: [number, number] =
    dbValues.length > 0
      ? [Math.max(0, Math.floor(Math.min(...dbValues) - 5)), 95]
      : [30, 95];

  const fanSonValues = fanPoints.map((p) => p.son_db);
  const fanSonDomain: [number, number] =
    fanSonValues.length > 0
      ? [Math.max(0, Math.floor(Math.min(...fanSonValues) - 3)), Math.ceil(Math.max(...fanSonValues) + 3)]
      : [30, 95];

  const noSound = !soundLoading && !latestSound;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Capteur acoustique ESP32 · Flux direct"
        title="Acoustique de la salle serveur"
        description="Le micro ESP32 (carte KY-037) publie une mesure toutes les 2 secondes dans mesures_son_cri. Cette page lit ce flux en direct, même lorsque le PC MATLAB est hors ligne."
        actions={
          <>
            <StatusPill tone={espOnline ? 'violet' : 'slate'} dot pulse={espOnline}>
              {espOnline ? 'ESP32 en direct' : 'ESP32 hors ligne'}
            </StatusPill>
            <span className="num rounded-full border border-slate-800/80 bg-slate-900/70 px-3 py-1.5 text-[11px] text-slate-400 backdrop-blur-md">
              60 dernières mesures · 2 s
            </span>
          </>
        }
      />

      {noSound && (
        <GlassCard interactive={false} className="p-8 sm:p-10">
          <div className="mx-auto flex max-w-xl flex-col items-center text-center">
            <div className="relative grid h-16 w-16 place-items-center">
              <span className="absolute inset-0 rounded-full border border-violet-400/20 animate-ping-slow" />
              <span className="absolute inset-2 rounded-full border border-violet-400/30 bg-violet-500/10" />
              <Volume2 className="relative h-6 w-6 text-violet-300" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-50">
              Aucune mesure acoustique reçue
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              La table <code className="num">mesures_son_cri</code> ne contient encore aucune
              ligne lisible. Vérifiez l’alimentation de l’ESP32, sa connexion Wi-Fi et
              l’adresse de destination de l’envoi HTTP.
            </p>
            {soundError && (
              <p className="num mt-3 rounded-lg border border-rose-500/30 bg-rose-500/[0.07] px-3 py-2 text-[11px] text-rose-200">
                {soundError}
              </p>
            )}
          </div>
        </GlassCard>
      )}

      {latestSound && (
        <Stagger>
          <GlassCard className="p-5 sm:p-6" interactive={false}>
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                  <Volume2 className="h-4 w-4 text-violet-300" />
                  Niveau sonore instantané
                </div>
                <div className="mt-2.5 flex flex-wrap items-end gap-3">
                  <p
                    className="num text-5xl font-semibold leading-none tracking-tight transition-colors duration-300 sm:text-6xl"
                    style={{ color: HEX[liveTone] }}
                  >
                    {fmt(liveDb, 1)}
                    <span className="ml-2 text-xl font-medium text-slate-400">dB</span>
                  </p>
                  <StatusPill
                    tone={statutTone}
                    dot
                    pulse={statut === 'ALERTE'}
                    className="mb-1 px-3 py-1.5 text-[11px]"
                  >
                    {statut ?? '—'}
                  </StatusPill>
                </div>
                <p className="mt-2.5 text-xs text-slate-400">
                  Dernière mesure :{' '}
                  <span className="num text-slate-200">
                    {soundLabel(latestSound)}
                  </span>
                  {age !== null && (
                    <>
                      {' · '}
                      <span
                        className={cn(
                          'num',
                          espOnline ? 'text-violet-300' : 'text-slate-500',
                        )}
                      >
                        il y a {formatAge(age)}
                      </span>
                    </>
                  )}
                  {latestSound.heure ? ` · horodatage capteur ${latestSound.heure}` : ''}
                </p>
              </div>

              <div className="grid w-full grid-cols-3 gap-2.5 sm:w-auto sm:min-w-[300px]">
                {[
                  { label: 'Minimum', value: minDb, color: HEX.emerald },
                  { label: 'Moyenne', value: avgDb, color: HEX.cyan },
                  { label: 'Crête', value: maxDb, color: HEX.amber },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-3 py-2.5"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                      {stat.label}
                    </p>
                    <p
                      className="num mt-1 text-base font-semibold"
                      style={{ color: stat.color }}
                    >
                      {fmt(stat.value, 1)}
                      <span className="ml-0.5 text-[10px] font-normal text-slate-500">dB</span>
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6">
              <VuMeter value={liveDb} peak={maxDb} />
              <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Barre segmentée de 35 à 95 dB : zone normale sous {SOUND_ACTIVE_DB} dB, activité
                entre {SOUND_ACTIVE_DB} et {SOUND_ALERT_DB} dB, alerte au-delà de {SOUND_ALERT_DB} dB.
                Le statut affiché est celui transmis par l’ESP32.
              </p>
              {snapshot && (
                <p className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-full border border-slate-800 bg-slate-950/50 px-2.5 py-1">
                    <Volume2 className="h-3 w-3 shrink-0 text-violet-300" />
                    <span>Fusion MATLAB :</span>
                    <span className="num text-slate-300">{fmt(snapshot.row.son_db, 1)} dB</span>
                    {snapshot.row.son_source ? (
                      <span className="break-all text-slate-500">{snapshot.row.son_source}</span>
                    ) : null}
                  </span>
                </p>
              )}
            </div>
          </GlassCard>
        </Stagger>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        {/* Évolution en direct */}
        {latestSound && (
          <Stagger className="xl:col-span-3">
            <GlassCard className="flex h-full flex-col p-5 sm:p-6">
              <CardHeader
                icon={<AudioWaveform className="h-4 w-4 text-violet-300" />}
                title="Évolution en direct du niveau sonore"
                subtitle="Flux ESP32 — mesures_son_cri, 60 dernières mesures (une toutes les 2 s)"
                right={
                  <StatusPill tone={espOnline ? 'violet' : 'slate'} dot pulse={espOnline}>
                    {espOnline ? 'Temps réel' : 'Dernier état'}
                  </StatusPill>
                }
              />

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HEX.violet }} />
                  Niveau sonore ESP32 (dB)
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-0.5 w-4 rounded-full"
                    style={{
                      backgroundImage: `repeating-linear-gradient(90deg, ${HEX.amber} 0 4px, transparent 4px 7px)`,
                    }}
                  />
                  Activité · {SOUND_ACTIVE_DB} dB
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-0.5 w-4 rounded-full"
                    style={{
                      backgroundImage: `repeating-linear-gradient(90deg, ${HEX.ruby} 0 4px, transparent 4px 7px)`,
                    }}
                  />
                  Alerte · {SOUND_ALERT_DB} dB
                </span>
              </div>

              <div className="mt-3 h-[300px] w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={soundChartData}
                    margin={{ top: 10, right: 16, bottom: 0, left: -16 }}
                  >
                    <defs>
                      <linearGradient id="soundFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={HEX.violet} stopOpacity={0.45} />
                        <stop offset="100%" stopColor={HEX.violet} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(148,163,184,0.10)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      minTickGap={42}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={46}
                      domain={soundDomain}
                      tickFormatter={(value: number) => `${value}`}
                    />
                    <Tooltip
                      cursor={{ stroke: 'rgba(148,163,184,0.25)' }}
                      content={
                        <ChartTip
                          render={(entries) => {
                            const d = entries[0]?.payload as SoundDatum | undefined;
                            if (!d) return [];
                            const tipRows: TipRow[] = [];
                            if (isNum(d.db)) {
                              tipRows.push({
                                label: 'Niveau sonore',
                                value: `${fmt(d.db, 1)} dB`,
                                color: HEX.violet,
                              });
                            }
                            if (d.statut) {
                              tipRows.push({
                                label: 'Statut ESP32',
                                value: d.statut,
                                color: HEX[soundStatutTone(d.statut)],
                              });
                            }
                            return tipRows;
                          }}
                        />
                      }
                    />
                    <ReferenceLine
                      y={SOUND_ACTIVE_DB}
                      stroke={HEX.amber}
                      strokeDasharray="6 5"
                      strokeWidth={1.5}
                      label={{
                        value: `Activité ${SOUND_ACTIVE_DB} dB`,
                        position: 'insideTopRight',
                        fill: '#FCD34D',
                        fontSize: 10,
                      }}
                    />
                    <ReferenceLine
                      y={SOUND_ALERT_DB}
                      stroke={HEX.ruby}
                      strokeDasharray="6 5"
                      strokeWidth={1.5}
                      label={{
                        value: `Alerte ${SOUND_ALERT_DB} dB`,
                        position: 'insideTopRight',
                        fill: '#FDA4AF',
                        fontSize: 10,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="db"
                      name="Niveau sonore"
                      stroke={HEX.violet}
                      strokeWidth={2}
                      fill="url(#soundFill)"
                      dot={false}
                      activeDot={{ r: 4, fill: HEX.violet, stroke: '#0B1220', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
          </Stagger>
        )}

        {/* Croisement ventilateur × bruit */}
        <Stagger className={cn('xl:col-span-2', !latestSound && 'xl:col-span-5')}>
          <GlassCard className="flex h-full flex-col p-5 sm:p-6">
            <CardHeader
              icon={<Thermometer className="h-4 w-4 text-amber-300" />}
              title="Croisement ventilateur × bruit"
              subtitle="Régime du ventilateur (%) contre niveau sonore (dB), issu du flux MATLAB"
              right={
                <StatusPill tone={fanPoints.length > 0 ? 'cyan' : 'slate'} dot>
                  {fanPoints.length > 0 ? `${fanPoints.length} points` : 'En attente MATLAB'}
                </StatusPill>
              }
            />

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HEX.violet }} />
                Fonctionnement normal
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: HEX.ruby }} />
                Anomalie mécanique / alerte
              </span>
            </div>

            <div className="mt-3 h-[300px] w-full flex-1">
              {fanPoints.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 14, bottom: 4, left: -12 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(148,163,184,0.10)"
                    />
                    <XAxis
                      type="number"
                      dataKey="vent_pct"
                      name="Ventilateur"
                      domain={[0, 100]}
                      tickCount={6}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value: number) => `${value}%`}
                    />
                    <YAxis
                      type="number"
                      dataKey="son_db"
                      name="Bruit"
                      domain={fanSonDomain}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                      tickFormatter={(value: number) => `${value}`}
                    />
                    <ZAxis range={[42, 42]} />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3', stroke: 'rgba(148,163,184,0.3)' }}
                      content={
                        <ChartTip
                          formatLabel={() => ''}
                          render={(entries) => {
                            const d = entries[0]?.payload as FanSoundPoint | undefined;
                            if (!d) return [];
                            return [
                              {
                                label: 'Ventilateur',
                                value: `${fmt(d.vent_pct, 1)} %`,
                                color: HEX.cyan,
                              },
                              {
                                label: 'Niveau sonore',
                                value: `${fmt(d.son_db, 1)} dB`,
                                color: HEX.violet,
                              },
                              {
                                label: 'État MATLAB',
                                value: etatLabel(d.etat_code, null),
                                color: HEX[etatTone(d.etat_code)],
                              },
                              {
                                label: 'Relevé',
                                value: formatClock(d.created_at),
                              },
                            ] satisfies TipRow[];
                          }}
                        />
                      }
                    />
                    <Scatter
                      name="Normal"
                      data={normalFan}
                      fill={HEX.violet}
                      fillOpacity={0.8}
                      isAnimationActive={false}
                    />
                    <Scatter
                      name="Anomalie"
                      data={anomalyFan}
                      fill={HEX.ruby}
                      fillOpacity={0.95}
                      isAnimationActive={false}
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 px-5 text-center">
                  <Radio className="h-5 w-5 text-slate-600" />
                  <p className="text-xs leading-relaxed text-slate-500">
                    Le croisement ventilateur × bruit nécessite le flux MATLAB (table
                    surveillance_serveur_cri). Les points apparaissent dès qu’un relevé contient
                    vent_pct et son_db.
                  </p>
                </div>
              )}
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              Une hausse du bruit corrélée au régime du ventilateur, à régime élevé, révèle une
              usure mécanique (roulement) mise en évidence par le moteur d’analyse.
            </p>
          </GlassCard>
        </Stagger>
      </div>
    </div>
  );
}

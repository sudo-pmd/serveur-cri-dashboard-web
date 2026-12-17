'use client';

import { Fragment, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  Layers,
  Server,
  type LucideIcon,
} from 'lucide-react';
import { ChartTip, type TipRow } from '@/components/ui/ChartTooltip';
import { CardHeader, GlassCard, Stagger } from '@/components/ui/GlassCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusPill } from '@/components/ui/StatusPill';
import { useTelemetry } from '@/hooks/useTelemetry';
import { cn } from '@/lib/cn';
import {
  BENCHMARK_METRICS,
  formatMs,
  isRetainedModel,
  modelColor,
  modelTone,
  shortModelName,
  type BenchmarkMetricKey,
} from '@/lib/benchmark';
import { ESP32_STALE_MS, PC_STALE_MS } from '@/lib/constants';
import { fmt } from '@/lib/format';
import { HEX, TONE_TEXT, isNum, type Tone } from '@/lib/theme';

/* ------------------------------------------------------------------ */
/* Schéma d'architecture + méthodologie                                */
/* ------------------------------------------------------------------ */

interface Formula {
  label: string;
  expr: string;
  note: string;
}

interface Spec {
  k: string;
  v: string;
}

interface ChainStep {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  flowLabel: string;
  icon: LucideIcon;
  tone: Tone;
  tags: string[];
  points: string[];
  formulas?: Formula[];
  specs?: Spec[];
}

const STEPS: ChainStep[] = [
  {
    id: 'esp32',
    number: '01',
    title: 'ESP32 & serveur CRI',
    subtitle: 'Acquisition matérielle : carte ESP32 + micro KY-037 et télémétrie du serveur',
    flowLabel: 'ESP32',
    icon: Cpu,
    tone: 'cyan',
    tags: ['ESP32 · KY-037', 'HTTP / 2 s', 'Télémétrie serveur'],
    points: [
      'Carte ESP32 avec micro KY-037 : mesure le niveau sonore de la salle et classe chaque mesure en CALME, ACTIF ou ALERTE.',
      'L’ESP32 envoie ses mesures par HTTP vers Supabase toutes les 2 secondes, sans passer par le PC de calcul : le flux acoustique reste actif même quand MATLAB est arrêté.',
      'Le serveur CRI fournit sa télémétrie (CPU GHz, énergie Wh, température de stockage, ventilateur, réseau entrant et sortant, stockage disque, swap, échecs SSH) ; MATLAB la rejoue depuis le relevé CSV.',
    ],
    formulas: [
      {
        label: 'Reconstitution de la puissance',
        expr: 'P = E_Wh × 180',
        note: 'L’énergie cumulée sur une fenêtre de 20 s est multipliée par 180 (3600 / 20) pour obtenir la puissance moyenne en watts.',
      },
    ],
    specs: [
      { k: 'Capteur sonore', v: 'ESP32 + micro analogique KY-037' },
      { k: 'Cadence acoustique', v: '1 mesure / 2 s → mesures_son_cri' },
      { k: 'Flux serveur', v: 'Télémétrie CSV rejouée par MATLAB' },
      { k: 'Indépendance', v: 'Flux son permanent, hors PC de calcul' },
    ],
  },
  {
    id: 'supabase',
    number: '02',
    title: 'Base Supabase',
    subtitle: 'PostgreSQL hébergé : 6 tables temps réel et Realtime',
    flowLabel: 'Supabase',
    icon: Database,
    tone: 'emerald',
    tags: ['PostgreSQL', '6 tables', 'Realtime'],
    points: [
      'etat_courant_cri : une seule ligne (id = 1) mise à jour par UPSERT par MATLAB ; l’application la lit toutes les 1,2 s.',
      'surveillance_serveur_cri : historique échantillonné toutes les 5 s et toutes les alertes ; l’application charge les 60 derniers points.',
      'mesures_son_cri : flux direct de l’ESP32 toutes les 2 s (temps_s, date, heure, son_db, statut).',
      'benchmark_serveur_cri : résultats comparatifs des modèles calculés par MATLAB (mahalanobis, PCA, euclidienne).',
    ],
    specs: [
      { k: 'etat_courant_cri', v: '1 ligne · UPSERT MATLAB · lecture 1,2 s' },
      { k: 'surveillance_serveur_cri', v: 'Historique 5 s + alertes · 60 derniers points' },
      { k: 'mesures_son_cri', v: 'Flux ESP32 2 s · indépendant de MATLAB' },
      { k: 'benchmark_serveur_cri', v: 'Modèles, avance, AUC, faux positifs, temps (ms)' },
      { k: 'mesures_serveur_live_cri', v: 'Mesures détaillées serveur (capteurs_chassis)' },
      { k: 'commande_serveur_cri', v: 'Pilotage id = 1 : data_mode, scénario, esp32_live, sync_now_token' },
      { k: 'Accès', v: 'Clé anon publique · aucune clé serveur secrète' },
    ],
  },
  {
    id: 'matlab',
    number: '03',
    title: 'Traitement MATLAB',
    subtitle: 'Moteur d’analyse prédictive DashboardServeurCRI',
    flowLabel: 'MATLAB',
    icon: BrainCircuit,
    tone: 'amber',
    tags: ['Mahalanobis 7 canaux', '3 fenêtres', 'RUL'],
    points: [
      'Le script DashboardServeurCRI rejoue la télémétrie serveur, fusionne le son live de l’ESP32 et exécute toute la chaîne d’analyse à chaque itération.',
      'Il en déduit l’état (0 normal, 1 vigilance, 2 alerte critique), l’indice de santé (0–100), la cause probable, le score cybersécurité, les RUL par composant et le scénario actif.',
      'La ligne unique etat_courant_cri est mise à jour par UPSERT à chaque cycle ; l’historique est échantillonné toutes les 5 s et chaque alerte est archivée.',
    ],
    formulas: [
      {
        label: 'Reconstitution de la puissance',
        expr: 'P = E_Wh × 180',
        note: 'Énergie de la fenêtre × 180 (3600 / 20 s) → puissance moyenne en watts.',
      },
      {
        label: 'Normalisation Z-score sur fenêtre saine',
        expr: 'z = (x − μ_sain) / σ_sain',
        note: 'Chaque canal est recentré et réduit par rapport à la fenêtre saine de référence.',
      },
      {
        label: 'Distance de Mahalanobis sur 7 canaux',
        expr: 'D_M = √( (z − μ)ᵀ Σ⁻¹ (z − μ) )',
        note: '7 canaux : CPU, puissance, température, ventilateur, réseau entrant, réseau sortant, stockage. Σ : covariance de la référence saine ; comparée à seuil_mahal.',
      },
      {
        label: 'Confirmation anti-fausse alarme',
        expr: 'anomalie confirmée = 3 fenêtres consécutives au-dessus du seuil',
        note: 'Élimine les faux positifs transitoires avant de lever une alerte.',
      },
      {
        label: 'Estimation de la RUL par régression glissante',
        expr: 'RUL = (T_crit − T) / pente · RUL = −1 si pente ≤ 0',
        note: 'T_crit = 65 °C ; fourchette [rul_bas, rul_haut]. RUL = −1 signifie « stable > 24 h ». RUL stockage et mémoire extrapolées de la même façon.',
      },
      {
        label: 'Score cybersécurité',
        expr: 'score_cyber = Z-score (seuil vigilance 2,0 · alerte 3,5)',
        note: 'Croise charge CPU vs puissance (minage), débits réseau (DDoS) et échecs SSH par minute (force brute) ; échelle Z-score MATLAB.',
      },
    ],
  },
  {
    id: 'vercel',
    number: '04',
    title: 'Restitution Vercel',
    subtitle: 'Application Next.js (App Router) déployée sur Vercel',
    flowLabel: 'Vercel',
    icon: Globe,
    tone: 'violet',
    tags: ['Next.js', 'Recharts', 'Vercel'],
    points: [
      'Application Next.js (App Router) en TypeScript, stylée avec Tailwind CSS, animée avec Framer Motion et graphée avec Recharts.',
      `Lecture de etat_courant_cri toutes les 1,2 s (+ Supabase Realtime). Le PC MATLAB est en ligne si Date.now() − updated_at < ${PC_STALE_MS / 1000} s, sinon hors ligne avec le temps écoulé. Le flux ESP32 reste lu toutes les 2 s.`,
      'Déployée sur Vercel sans variable secrète : l’URL et la clé anon publiques sont intégrées dans lib/supabase.ts, avec support optionnel des variables d’environnement.',
    ],
    specs: [
      {
        k: 'Pages',
        v: 'Supervision · Le serveur en direct · Prédiction & RUL · Acoustique ESP32 · Cybersécurité · Benchmark',
      },
      { k: 'Fraîcheur PC MATLAB', v: `updated_at < ${PC_STALE_MS / 1000} s` },
      { k: 'Fraîcheur ESP32', v: `cree_le < ${ESP32_STALE_MS / 1000} s` },
      { k: 'Actions globales', v: 'Mode Live BDD / CSV calé sur l’heure · Aide (tiroir) · QR Code Mobile (modale)' },
      { k: 'Hébergement', v: 'Vercel · npm run build sans configuration' },
    ],
  },
];

/* ------------------------------------------------------------------ */

export default function BenchmarkPage() {
  const { benchmark, benchmarkFallback } = useTelemetry();
  const [metricKey, setMetricKey] = useState<BenchmarkMetricKey>('taux_detection_pct');
  const [activeId, setActiveId] = useState<string>(STEPS[0].id);

  const metric = BENCHMARK_METRICS.find((m) => m.key === metricKey) ?? BENCHMARK_METRICS[0];

  const chartData = useMemo(
    () =>
      benchmark.map((m) => ({
        name: shortModelName(m.modele),
        full: m.modele,
        value: isNum(m[metric.key]) ? (m[metric.key] as number) : 0,
        fill: modelColor(m.modele),
      })),
    [benchmark, metric],
  );

  const values = chartData.map((d) => d.value);
  const maxVal = values.length > 0 ? Math.max(...values) : 0;
  const yDomain: [number, number] =
    metric.key === 'taux_detection_pct'
      ? [0, 100]
      : metric.key === 'score_auc'
        ? [0.9, 1]
        : metric.key === 'taux_faux_positifs_pct'
          ? [0, Math.max(1, maxVal * 1.3)]
          : [0, maxVal > 0 ? maxVal * 1.3 : 1];

  const active = STEPS.find((s) => s.id === activeId) ?? STEPS[0];
  const ActiveIcon = active.icon;
  const activeColor = HEX[active.tone];

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Benchmark des modèles & méthodologie"
        title="De la mesure à la prédiction"
        description="Comparaison des détecteurs d’anomalies calculée par MATLAB, puis chaîne complète du projet : ESP32 et serveur CRI, Supabase, MATLAB, Vercel. Sélectionnez une étape pour afficher son détail."
        actions={
          <>
            <StatusPill tone={benchmarkFallback ? 'amber' : 'emerald'} dot pulse={!benchmarkFallback}>
              {benchmarkFallback ? 'Valeurs de repli' : 'Données MATLAB en direct'}
            </StatusPill>
            <span className="num rounded-full border border-slate-800/80 bg-slate-900/70 px-3 py-1.5 text-[11px] text-slate-400 backdrop-blur-md">
              ESP32 → Supabase ↔ MATLAB → Vercel
            </span>
          </>
        }
      />

      {/* Benchmark : tableau + graphique comparatif */}
      <Stagger className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        {/* Tableau comparatif */}
        <div className="xl:col-span-3">
          <GlassCard interactive={false} className="flex h-full flex-col p-0">
            <div className="p-5 pb-4">
              <CardHeader
                icon={<BarChart3 className="h-4 w-4 text-sky-300" />}
                title="Comparaison des modèles de détection"
                subtitle="Distance de Mahalanobis, auto-encodeur PCA et distance euclidienne Z — résultats publiés dans benchmark_serveur_cri"
                right={
                  <StatusPill tone={benchmarkFallback ? 'amber' : 'emerald'} dot pulse={!benchmarkFallback}>
                    {benchmarkFallback ? 'Valeurs de repli intégrées' : 'Table Supabase'}
                  </StatusPill>
                }
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-y border-slate-800/80 bg-slate-950/40 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    <th className="px-5 py-2.5 font-semibold">Modèle</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Temps calcul (ms)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Avance (min)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Détection (%)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Faux positifs (%)</th>
                    <th className="px-5 py-2.5 text-right font-semibold">AUC</th>
                  </tr>
                </thead>
                <tbody>
                  {benchmark.map((m) => {
                    const retained = isRetainedModel(m.modele);
                    const tone = modelTone(m.modele);
                    return (
                      <tr
                        key={m.modele}
                        className={cn(
                          'border-b border-slate-800/50 transition-colors last:border-0 hover:bg-slate-800/30',
                          retained && 'bg-sky-500/[0.05]',
                        )}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: HEX[tone] }}
                            />
                            <span className="font-semibold text-slate-100">{m.modele}</span>
                            {retained && (
                              <StatusPill tone="cyan" dot>
                                Retenue
                              </StatusPill>
                            )}
                          </div>
                          {m.commentaire && (
                            <p className="mt-1 max-w-md text-[11px] leading-relaxed text-slate-400">
                              {m.commentaire}
                            </p>
                          )}
                        </td>
                        <td className="num px-3 py-3.5 text-right text-slate-300">
                          {formatMs(m.temps_calcul_ms)}
                        </td>
                        <td className="num px-3 py-3.5 text-right text-slate-300">
                          {fmt(m.avance_detection_min, 1)}
                        </td>
                        <td className="num px-3 py-3.5 text-right font-semibold text-emerald-300">
                          {fmt(m.taux_detection_pct, 1)}
                        </td>
                        <td className="num px-3 py-3.5 text-right text-slate-300">
                          {fmt(m.taux_faux_positifs_pct, 1)}
                        </td>
                        <td
                          className={cn(
                            'num px-5 py-3.5 text-right font-semibold',
                            TONE_TEXT[tone],
                          )}
                        >
                          {fmt(m.score_auc, 3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-auto border-t border-slate-800/70 px-5 py-3 text-[11px] leading-relaxed text-slate-500">
              La Distance de Mahalanobis est le modèle retenu par MATLAB : elle capture les
              corrélations entre les 7 canaux et offre la meilleure avance de détection pour un
              temps de calcul négligeable.
            </p>
          </GlassCard>
        </div>

        {/* Graphique comparatif */}
        <div className="xl:col-span-2">
          <GlassCard className="flex h-full flex-col p-5">
            <CardHeader
              icon={<Activity className="h-4 w-4 text-sky-300" />}
              title="Comparaison graphique"
              subtitle={metric.label}
            />

            <div className="mt-4 flex flex-wrap gap-1.5">
              {BENCHMARK_METRICS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMetricKey(m.key)}
                  aria-pressed={metricKey === m.key}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors',
                    metricKey === m.key
                      ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                      : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200',
                  )}
                >
                  {m.shortLabel}
                </button>
              ))}
            </div>

            <div className="mt-3 h-[260px] w-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 14, right: 8, bottom: 4, left: -10 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.10)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                    tick={{ fontSize: 10 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={54}
                    domain={yDomain}
                    tickFormatter={(value: number) =>
                      metric.key === 'score_auc'
                        ? fmt(value, 2)
                        : metric.key === 'temps_calcul_ms'
                          ? formatMs(value)
                          : fmt(value, 0)
                    }
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148,163,184,0.06)' }}
                    content={
                      <ChartTip
                        formatLabel={() => ''}
                        render={(entries) => {
                          const d = entries[0]?.payload as
                            | { name: string; full: string; value: number }
                            | undefined;
                          if (!d) return [];
                          return [
                            { label: 'Modèle', value: d.full },
                            { label: metric.label, value: metric.format(d.value), color: metric.color },
                          ] satisfies TipRow[];
                        }}
                      />
                    }
                  />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]} isAnimationActive={false} maxBarSize={72}>
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} fillOpacity={0.9} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{metric.note}</p>

            <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-800/70 pt-3 text-[11px] text-slate-400">
              {benchmark.map((m) => (
                <span key={m.modele} className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: modelColor(m.modele) }}
                  />
                  {shortModelName(m.modele)}
                </span>
              ))}
            </div>
          </GlassCard>
        </div>
      </Stagger>

      {/* Transparence sur le jeu de données réel */}
      <Stagger>
        <GlassCard interactive={false} className="p-5 sm:p-6">
          <CardHeader
            icon={<Database className="h-4 w-4 text-emerald-300" />}
            title="Transparence — jeu de données réel"
            subtitle="Fenêtre rejouée par MATLAB : 15/12/2026 14:00:00 → 16/12/2026 22:26:00"
            right={<StatusPill tone="cyan">32,43 h · 5 839 pas de 20 s</StatusPill>}
          />
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: 'Relevés serveur',
                value: '5 823',
                sub: '39 NaN ventilateur interpolés',
              },
              {
                title: 'Relevés ESP32',
                value: '58 381 uniques',
                sub: '58 449 bruts → 68 doublons (date, heure) supprimés',
              },
              {
                title: 'Créneaux HH:MM:SS',
                value: '4 320 / 4 320',
                sub: '0 fenêtre vide ±10 s',
              },
              {
                title: 'Colonnes 100 % NaN',
                value: '3 colonnes',
                sub: 'Temp_CPU2_C · Alim1_W · Alim2_W',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-3.5 py-3"
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  {item.title}
                </p>
                <p className="num mt-1 text-lg font-semibold text-slate-100">{item.value}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{item.sub}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 border-t border-slate-800/70 pt-3 text-[11px] leading-relaxed text-slate-500">
            Constantes du jeu réel : <span className="num text-slate-400">Energie_Wh = 0,47</span> (soit{' '}
            <span className="num text-slate-400">84,6 W</span>),{' '}
            <span className="num text-slate-400">Datastore_libre_Go = 397</span>,{' '}
            <span className="num text-slate-400">RAM_swap_Mo = 0</span>. Les scores affichés sont lus
            directement dans <span className="num">benchmark_serveur_cri</span> (publiés par{' '}
            <span className="num">benchmark_modeles_cri.m</span>) ; aucune valeur n’est recalculée
            côté navigateur. Les valeurs de repli ne servent que si la table est vide ou
            injoignable.
          </p>
        </GlassCard>
      </Stagger>

      {/* Schéma d'architecture interactif */}
      <Stagger>
        <GlassCard interactive={false} className="p-5 sm:p-6">
          <CardHeader
            icon={<Layers className="h-4 w-4 text-sky-300" />}
            title="Architecture matérielle et logicielle"
            subtitle="ESP32 → Supabase ↔ MATLAB → Vercel — cliquez sur une étape pour afficher sa méthodologie"
            right={
              <span className="num rounded-full border border-slate-800/80 bg-slate-900/70 px-3 py-1.5 text-[10px] text-slate-400">
                {STEPS.length} étapes · flux temps réel
              </span>
            }
          />

          <div className="mt-5 grid grid-cols-1 gap-2 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] lg:items-stretch lg:gap-1.5">
            {STEPS.map((step, index) => {
              const isActive = step.id === activeId;
              const Icon = step.icon;
              const color = HEX[step.tone];
              const bidirectional = step.id === 'matlab';
              return (
                <Fragment key={step.id}>
                  {index > 0 && (
                    <div className="flex items-center justify-center text-slate-600">
                      <span className="lg:hidden">
                        {bidirectional ? (
                          <ArrowUpDown className="h-4 w-4" />
                        ) : (
                          <ArrowDown className="h-4 w-4" />
                        )}
                      </span>
                      <span className="hidden lg:inline-flex">
                        {bidirectional ? (
                          <ArrowLeftRight className="h-5 w-5" />
                        ) : (
                          <ArrowRight className="h-5 w-5" />
                        )}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveId(step.id)}
                    aria-pressed={isActive}
                    className={cn(
                      'flex h-full w-full flex-col rounded-2xl border p-4 text-left transition-all duration-300',
                      isActive
                        ? 'bg-slate-900/85'
                        : 'border-slate-800/80 bg-slate-900/50 hover:-translate-y-0.5 hover:border-slate-700 hover:bg-slate-900/70',
                    )}
                    style={
                      isActive
                        ? {
                            borderColor: `${color}66`,
                            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.06), 0 12px 32px -10px rgba(0,0,0,0.8), 0 0 28px -12px ${color}aa`,
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="grid h-10 w-10 place-items-center rounded-xl border transition-colors"
                        style={{
                          borderColor: `${color}${isActive ? '66' : '33'}`,
                          backgroundColor: `${color}${isActive ? '24' : '12'}`,
                          color,
                        }}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <span
                        className="num text-[11px] font-semibold tracking-[0.16em]"
                        style={{ color: isActive ? color : '#64748B' }}
                      >
                        {step.number}
                      </span>
                    </div>
                    <p className="mt-3 text-sm font-semibold leading-snug text-slate-50">
                      {step.title}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      {step.subtitle}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {step.tags.map((tag) => (
                        <span
                          key={tag}
                          className="num rounded-md border border-slate-800 bg-slate-950/60 px-2 py-0.5 text-[10px] text-slate-400"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <span
                      className="mt-3 block text-[10px] font-semibold uppercase tracking-[0.16em]"
                      style={{ color: isActive ? color : '#64748B' }}
                    >
                      {step.flowLabel}
                      {isActive ? ' · sélectionné' : ''}
                    </span>
                  </button>
                </Fragment>
              );
            })}
          </div>

          {/* Détail de l'étape sélectionnée */}
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="mt-5 rounded-2xl border border-slate-800/80 bg-slate-950/45 p-5"
          >
            <div className="flex items-start gap-3.5">
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border"
                style={{
                  borderColor: `${activeColor}55`,
                  backgroundColor: `${activeColor}1a`,
                  color: activeColor,
                }}
              >
                <ActiveIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Étape {active.number} · {active.flowLabel}
                </p>
                <h3 className="mt-0.5 text-base font-bold leading-snug tracking-tight text-slate-50">
                  {active.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{active.subtitle}</p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Points clés
                </p>
                <ul className="mt-3 space-y-2.5">
                  {active.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-300">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-5">
                {active.formulas && active.formulas.length > 0 && (
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                      Formules actives
                    </p>
                    <ul className="mt-3 space-y-2.5">
                      {active.formulas.map((f) => (
                        <li
                          key={f.label}
                          className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-3"
                        >
                          <p className="text-[11px] font-semibold text-slate-200">{f.label}</p>
                          <code className="num mt-1.5 block overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/90 px-2.5 py-1.5 text-[11px] text-emerald-300">
                            {f.expr}
                          </code>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{f.note}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {active.specs && active.specs.length > 0 && (
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                      Spécifications
                    </p>
                    <dl className="mt-3 divide-y divide-slate-800/70 rounded-xl border border-slate-800/80 bg-slate-900/50">
                      {active.specs.map((spec) => (
                        <div
                          key={spec.k}
                          className="flex flex-col gap-0.5 px-3.5 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                        >
                          <dt className="num shrink-0 text-[11px] font-medium text-sky-300">
                            {spec.k}
                          </dt>
                          <dd className="text-[11px] leading-relaxed text-slate-300 sm:text-right">
                            {spec.v}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            </div>
          </motion.div>

          <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
            <Server className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Flux : l’ESP32 pousse le son dans Supabase toutes les 2 s ; MATLAB lit le son et la
            télémétrie, écrit etat_courant_cri (UPSERT) et l’historique ; l’application Next.js sur
            Vercel lit Supabase toutes les 1,2 s et en temps réel.
          </p>
        </GlassCard>
      </Stagger>
    </div>
  );
}

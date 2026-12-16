'use client';

import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  BrainCircuit,
  Check,
  Cpu,
  Database,
  Layers,
  MonitorSmartphone,
  Sigma,
  type LucideIcon,
} from 'lucide-react';
import { GlassCard, Stagger } from '@/components/ui/GlassCard';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusPill } from '@/components/ui/StatusPill';
import { cn } from '@/lib/cn';
import { ESP32_STALE_MS, PC_STALE_MS } from '@/lib/constants';
import { HEX, type Tone } from '@/lib/theme';

interface Formula {
  label: string;
  expr: ReactNode;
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
  icon: LucideIcon;
  tone: Tone;
  tags: string[];
  points: string[];
  formulas?: Formula[];
  specs?: Spec[];
}

const STEPS: ChainStep[] = [
  {
    id: 'acquisition',
    number: '01',
    title: 'Acquisition physique',
    subtitle: 'Serveur CRI + carte ESP32 / micro KY-037',
    icon: Cpu,
    tone: 'cyan',
    tags: ['Télémétrie CSV', 'ESP32 · KY-037', 'HTTP / 2 s'],
    points: [
      'Serveur CRI : un export de télémétrie est rejoué depuis un fichier CSV (CPU GHz, énergie Wh, température de stockage, ventilateur, réseau entrant et sortant, stockage disque).',
      'Carte ESP32 avec micro KY-037 : mesure le niveau sonore de la salle et classe chaque mesure en CALME, ACTIF ou ALERTE.',
      'L’ESP32 envoie ses mesures par HTTP vers Supabase toutes les 2 secondes, sans passer par le PC de calcul : le flux acoustique reste actif même quand MATLAB est arrêté.',
    ],
    specs: [
      { k: 'Serveur', v: 'Télémétrie CSV rejouée par MATLAB' },
      { k: 'Capteur sonore', v: 'ESP32 + micro analogique KY-037' },
      { k: 'Cadence acoustique', v: '1 mesure / 2 s → mesures_son_cri' },
      { k: 'Indépendance', v: 'Flux son permanent, hors PC de calcul' },
    ],
  },
  {
    id: 'stockage',
    number: '02',
    title: 'Stockage cloud',
    subtitle: 'Base PostgreSQL Supabase',
    icon: Database,
    tone: 'emerald',
    tags: ['PostgreSQL', 'RLS', 'Realtime'],
    points: [
      'Supabase héberge les deux tables du projet : mesures_son_cri pour le flux ESP32 et surveillance_serveur_cri pour les résultats du moteur MATLAB.',
      'La sécurité repose sur Row Level Security : la clé publique anon autorise uniquement la lecture et l’insertion, jamais la modification ni la suppression.',
      'Le site combine Supabase Realtime (insertions poussées immédiatement) et un sondage périodique de secours (1,5 s pour MATLAB, 2 s pour l’ESP32).',
    ],
    specs: [
      { k: 'mesures_son_cri', v: 'id · temps_s · date · heure · son_db · statut · cree_le' },
      {
        k: 'surveillance_serveur_cri',
        v: '25 colonnes : métriques, scores, RUL, diagnostic, scénario',
      },
      { k: 'Realtime', v: 'Événements INSERT poussés au navigateur' },
      { k: 'Accès', v: 'Clé anon publique · aucune clé serveur secrète' },
    ],
  },
  {
    id: 'matlab',
    number: '03',
    title: 'Traitement MATLAB',
    subtitle: 'Moteur d’analyse prédictive DashboardServeurCRI',
    icon: BrainCircuit,
    tone: 'amber',
    tags: ['Mahalanobis', 'EWMA', 'RUL'],
    points: [
      'Le script DashboardServeurCRI rejoue la télémétrie serveur, fusionne le son live de l’ESP32 et exécute toute la chaîne d’analyse à chaque itération.',
      'Il en déduit l’état (0 normal, 1 vigilance, 2 alerte critique), l’indice de santé (0–100), la cause probable, le score cybersécurité et le scénario actif.',
      'Un relevé complet est publié chaque seconde dans surveillance_serveur_cri.',
    ],
    formulas: [
      {
        label: 'Reconstitution de la puissance',
        expr: (
          <>
            P = (E<sub>Wh</sub> × 3600) / Δt
          </>
        ),
        note: 'E_Wh : énergie consommée sur l’intervalle Δt (en secondes) ; P en watts.',
      },
      {
        label: 'Normalisation Z-score',
        expr: (
          <>
            z = (x − μ<sub>ref</sub>) / σ<sub>ref</sub>
          </>
        ),
        note: 'Référence saine de 30 min : moyenne μ_ref et écart-type σ_ref calculés pour chaque variable.',
      },
      {
        label: 'Distance de Mahalanobis',
        expr: (
          <>
            D<sub>M</sub> = √( (z − μ)<sup>T</sup> Σ<sup>−1</sup> (z − μ) )
          </>
        ),
        note: 'Σ : matrice de covariance de la référence saine ; D_M est comparée au seuil d’alerte seuil_mahal.',
      },
      {
        label: 'Lissage exponentiel EWMA',
        expr: (
          <>
            S<sub>t</sub> = α·x<sub>t</sub> + (1 − α)·S<sub>t−1</sub>
          </>
        ),
        note: 'Lisse les signaux bruités avant le calcul de la tendance et du diagnostic.',
      },
      {
        label: 'Estimation de la RUL',
        expr: (
          <>
            RUL = (T<sub>crit</sub> − T) / pente &nbsp;·&nbsp; RUL = −1 si pente ≤ 0
          </>
        ),
        note: 'Régression linéaire glissante sur la température × EWMA ; T_crit = 65 °C ; fourchette [rul_bas, rul_haut]. RUL = −1 signifie « stable > 24 h ».',
      },
      {
        label: 'Score cybersécurité',
        expr: (
          <>
            score_cyber ∈ [0, 100]
          </>
        ),
        note: 'Heuristique croisant charge CPU, débits réseau entrant et sortant et scénario (minage CPU caché ou DDoS).',
      },
    ],
  },
  {
    id: 'web',
    number: '04',
    title: 'Restitution web',
    subtitle: 'Application Next.js hébergée sur Vercel',
    icon: MonitorSmartphone,
    tone: 'violet',
    tags: ['Next.js', 'Recharts', 'Vercel'],
    points: [
      'Application Next.js (App Router) en TypeScript, stylée avec Tailwind CSS, animée avec Framer Motion et graphée avec Recharts.',
      `Déployée sur Vercel sans variable secrète : la clé anon publique suffit pour compiler et fonctionner immédiatement. Détection automatique du PC : dernier created_at < ${PC_STALE_MS / 1000} s → en ligne ; sinon hors ligne avec conservation du dernier état connu.`,
      'La page Acoustique interroge mesures_son_cri en continu et reste donc utilisable même lorsque le PC de calcul est éteint.',
    ],
    specs: [
      {
        k: 'Pages',
        v: 'Vue d’ensemble · Prédiction & RUL · Acoustique · Cybersécurité · Architecture',
      },
      { k: 'Fraîcheur PC MATLAB', v: `created_at < ${PC_STALE_MS / 1000} s` },
      { k: 'Fraîcheur ESP32', v: `cree_le < ${ESP32_STALE_MS / 1000} s` },
      { k: 'Hébergement', v: 'Vercel · npm run build sans configuration' },
    ],
  },
];

export default function ArchitecturePage() {
  const [activeId, setActiveId] = useState<string>(STEPS[0].id);
  const active = STEPS.find((s) => s.id === activeId) ?? STEPS[0];
  const ActiveIcon = active.icon;
  const activeColor = HEX[active.tone];

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Architecture & méthodologie scientifique"
        title="De la mesure à la prédiction"
        description="Chaîne complète du projet : acquisition physique, stockage cloud Supabase, traitement MATLAB et restitution web Next.js. Sélectionnez une étape pour afficher son détail."
        actions={
          <span className="num rounded-full border border-slate-800/80 bg-slate-900/70 px-3 py-1.5 text-[11px] text-slate-400 backdrop-blur-md">
            ESP32 / CSV → Supabase → MATLAB → Next.js
          </span>
        }
      />

      {/* Schéma interactif */}
      <Stagger className="grid grid-cols-1 gap-8 lg:grid-cols-4 lg:gap-6">
        {STEPS.map((step, index) => {
          const isActive = step.id === activeId;
          const Icon = step.icon;
          const color = HEX[step.tone];
          return (
            <div key={step.id} className="relative">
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
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{step.subtitle}</p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {step.tags.map((tag) => (
                    <span
                      key={tag}
                      className={cn(
                        'num rounded-md border px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.08em] transition-colors',
                        isActive
                          ? 'border-slate-700 bg-slate-950/60 text-slate-200'
                          : 'border-slate-800 bg-slate-950/40 text-slate-500',
                      )}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </button>

              {index < STEPS.length - 1 && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute -right-[22px] top-1/2 z-10 hidden -translate-y-1/2 text-slate-600 lg:block"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-[22px] left-1/2 z-10 -translate-x-1/2 text-slate-600 lg:hidden"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </span>
                </>
              )}
            </div>
          );
        })}
      </Stagger>

      {/* Panneau de détail */}
      <GlassCard interactive={false} className="p-5 sm:p-7">
        <motion.div
          key={active.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
        >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3.5">
                <span
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border"
                  style={{
                    borderColor: `${activeColor}55`,
                    backgroundColor: `${activeColor}18`,
                    color: activeColor,
                  }}
                >
                  <ActiveIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p
                    className="num text-[10px] font-semibold uppercase tracking-[0.2em]"
                    style={{ color: activeColor }}
                  >
                    Étape {active.number}
                  </p>
                  <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-50">
                    {active.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">{active.subtitle}</p>
                </div>
              </div>
              <StatusPill tone={active.tone} dot>
                {active.id === 'matlab' ? 'Temps réel côté PC' : active.id === 'web' ? 'Vercel' : 'Chaîne CRI'}
              </StatusPill>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Points clés */}
              <div>
                <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                  <Layers className="h-3.5 w-3.5" />
                  Points clés
                </p>
                <ul className="mt-3 space-y-2.5">
                  {active.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-slate-950/40 p-3 text-xs leading-relaxed text-slate-300"
                    >
                      <span
                        className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full"
                        style={{ backgroundColor: `${activeColor}22`, color: activeColor }}
                      >
                        <Check className="h-2.5 w-2.5" />
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Spécifications ou formules */}
              <div>
                {active.formulas ? (
                  <>
                    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                      <Sigma className="h-3.5 w-3.5" />
                      Formules et méthode
                    </p>
                    <div className="mt-3 space-y-2.5">
                      {active.formulas.map((formula) => (
                        <div
                          key={formula.label}
                          className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5"
                        >
                          <p className="text-[11px] font-semibold text-slate-200">
                            {formula.label}
                          </p>
                          <p className="num mt-2 overflow-x-auto whitespace-nowrap rounded-lg border border-slate-800/80 bg-slate-950/80 px-3 py-2 text-[13px] font-medium text-sky-200">
                            {formula.expr}
                          </p>
                          <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                            {formula.note}
                          </p>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                      <Database className="h-3.5 w-3.5" />
                      Spécifications
                    </p>
                    <dl className="mt-3 divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-slate-800/80 bg-slate-950/40">
                      {(active.specs ?? []).map((spec) => (
                        <div
                          key={spec.k}
                          className="flex flex-col gap-1 px-3.5 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                        >
                          <dt className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                            {spec.k}
                          </dt>
                          <dd className="num text-[11px] leading-relaxed text-slate-200 sm:text-right">
                            {spec.v}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
              </div>
            </div>
          </motion.div>
      </GlassCard>

      <p className="text-center text-[11px] leading-relaxed text-slate-500">
        Un serveur sous surveillance — Serveur CRI · Prédiction &amp; Sécurité · Next.js · Supabase ·
        MATLAB · ESP32
      </p>
    </div>
  );
}

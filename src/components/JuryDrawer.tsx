'use client';

import { useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, CheckCircle2, X } from 'lucide-react';
import { useTelemetry } from '@/hooks/useTelemetry';
import { formatMs, isRetainedModel, shortModelName } from '@/lib/benchmark';
import {
  CYBER_ALERT_SCORE,
  DISK_ALERT_FREE_PCT,
  DISK_TOTAL_GO,
  PC_STALE_MS,
  SSH_ALERT_PER_MIN,
  SSH_WARN_PER_MIN,
} from '@/lib/constants';
import { diskFreePct, rulValues } from '@/lib/derive';
import { fmt, fmtInt, formatAge, soundTimestamp } from '@/lib/format';
import { cyberLabel, etatLabel, scenarioLabel, soundTone } from '@/lib/theme';
import type { MetricsFields, MetricsSnapshot, SoundRow, BenchmarkRow } from '@/lib/types';

interface Algorithm {
  name: string;
  formula?: string;
  description: string;
}

interface LiveItem {
  label: string;
  value: string;
  wide?: boolean;
}

interface JuryContent {
  pageTitle: string;
  intro: string;
  algorithms: Algorithm[];
  live: LiveItem[];
}

interface BuildArgs {
  pathname: string;
  row: MetricsFields | null;
  snapshot: MetricsSnapshot | null;
  pcOnline: boolean;
  now: number;
  historyCount: number;
  latestSound: SoundRow | null;
  sounds: SoundRow[];
  espOnline: boolean;
  benchmark: BenchmarkRow[];
  benchmarkFallback: boolean;
}

function rulText(rul: number | null | undefined): string {
  if (typeof rul !== 'number' || !Number.isFinite(rul) || rul < 0) return 'Stable (> 24 h)';
  return `${fmtInt(rul)} min`;
}

function buildJuryContent({
  pathname,
  row,
  snapshot,
  pcOnline,
  now,
  historyCount,
  latestSound,
  sounds,
  espOnline,
  benchmark,
  benchmarkFallback,
}: BuildArgs): JuryContent {
  const rul = rulValues(row);
  const soundTs = soundTimestamp(latestSound);
  const soundAge = soundTs !== null ? Math.max(0, (now - soundTs) / 1000) : null;
  const peakDb = sounds.reduce<number | null>((max, s) => {
    if (typeof s.son_db !== 'number' || !Number.isFinite(s.son_db)) return max;
    return max === null ? s.son_db : Math.max(max, s.son_db);
  }, null);
  const freePct = diskFreePct(row?.disk_go);
  const pcLabel = pcOnline ? 'PC MATLAB en ligne' : 'PC MATLAB hors ligne';

  if (pathname.startsWith('/prediction')) {
    return {
      pageTitle: 'Maintenance prédictive & RUL multi-composants',
      intro:
        'Cette page projette la dégradation de chaque composant à partir de la pente observée et de la marge restante avant le seuil critique. Les RUL sont recalculés par MATLAB à chaque relevé et publiés dans etat_courant_cri.',
      algorithms: [
        {
          name: 'Régression linéaire glissante',
          formula: 'pente = Cov(t, T) / Var(t)  (fenêtre glissante lissée EWMA)',
          description:
            'La pente thermique (°C/min) est estimée sur une fenêtre glissante de mesures lissées. La pente et son incertitude alimentent la projection sous le seuil de 65 °C.',
        },
        {
          name: 'RUL thermique',
          formula: 'RUL = (65 − T) / pente',
          description:
            'Temps restant avant le seuil critique de 65 °C, encadré par les bornes rul_bas et rul_haut. La valeur −1 signifie « stable au-delà de 24 h ».',
        },
        {
          name: 'RUL stockage & mémoire',
          description:
            'Extrapolation de la consommation d’espace disque et de swap à partir de leur tendance. Le stockage déclenche une alerte préventive sous 10 % d’espace libre (431 Go ≈ 8,3 %).',
        },
        {
          name: 'RUL globale',
          description:
            'Minimum des RUL par composant. La colonne composant_critique désigne le maillon qui limite la durée de vie du serveur.',
        },
      ],
      live: [
        { label: 'Indice de santé', value: `${fmtInt(row?.indice_sante)} %` },
        { label: 'RUL globale', value: rulText(rul.globale) },
        { label: 'Composant critique', value: row?.composant_critique ?? '—', wide: true },
        { label: 'RUL thermique', value: rulText(rul.thermique) },
        { label: 'RUL stockage', value: rulText(rul.stockage) },
        { label: 'RUL mémoire', value: rulText(rul.memoire) },
        { label: 'Température / pente', value: `${fmt(row?.temp_c, 1)} °C · ${fmt(row?.pente_temp, 2)} °C/min` },
        { label: 'Espace libre', value: freePct !== null ? `${fmt(row?.disk_go, 0)} Go (${fmt(freePct, 1)} %)` : '—' },
        { label: 'Fourchette RUL', value: `${fmt(row?.rul_bas, 0)} – ${fmt(row?.rul_haut, 0)} min` },
        { label: 'Source', value: snapshot?.source === 'current' ? 'etat_courant_cri (1,2 s)' : 'historique (repli)' },
      ],
    };
  }

  if (pathname.startsWith('/acoustique')) {
    return {
      pageTitle: 'Capteur acoustique ESP32 — flux direct',
      intro:
        'La page lit directement la table mesures_son_cri, alimentée par l’ESP32 toutes les 2 s. Elle reste donc active même quand le PC MATLAB est hors ligne.',
      algorithms: [
        {
          name: 'Acquisition ESP32 / KY-037',
          description:
            'Le microphone analogique est échantillonné par l’ESP32, converti en décibels puis classé CALME, ACTIF ou ALERTE. Chaque mesure est envoyée par HTTP toutes les 2 s dans mesures_son_cri.',
        },
        {
          name: 'Seuils acoustiques',
          formula: 'CALME < 60 dB ≤ ACTIF < 80 dB ≤ ALERTE',
          description:
            'Le vu-mètre couvre 35 à 95 dB. La crête affichée est le maximum des 60 dernières mesures chargées.',
        },
        {
          name: 'Fusion MATLAB',
          description:
            'MATLAB associe le son live (son_db, son_temps_s, son_source) aux autres canaux pour enrichir la distance de Mahalanobis.',
        },
        {
          name: 'Croisement ventilateur × bruit',
          description:
            'Une hausse du bruit corrélée au régime du ventilateur (vent_pct) révèle une usure mécanique du roulement.',
        },
      ],
      live: [
        { label: 'Niveau instantané', value: latestSound ? `${fmt(latestSound.son_db, 1)} dB` : '—' },
        { label: 'Statut', value: latestSound?.statut ?? '—' },
        { label: 'Crête (60 mesures)', value: peakDb !== null ? `${fmt(peakDb, 1)} dB` : '—' },
        { label: 'Dernière mesure', value: soundAge !== null ? `il y a ${formatAge(soundAge)}` : '—' },
        { label: 'ESP32', value: espOnline ? 'En direct (2 s)' : 'Hors ligne' },
        { label: 'Son fusionné MATLAB', value: `${fmt(row?.son_db, 1)} dB` },
        { label: 'Source MATLAB', value: row?.son_source ?? '—', wide: true },
      ],
    };
  }

  if (pathname.startsWith('/cybersecurite')) {
    return {
      pageTitle: 'Détection d’intrusions & journal des incidents',
      intro:
        'Cette page croise la charge CPU, la puissance, les débits réseau et les échecs SSH pour caractériser trois vecteurs d’attaque. Le journal reprend les 60 derniers points de surveillance_serveur_cri, alertes comprises.',
      algorithms: [
        {
          name: 'Minage CPU caché',
          formula: 'CPU élevé + puissance cohérente + trafic faible → suspect',
          description:
            'Croisement de la charge CPU (GHz), de la puissance (W) et des débits réseau. Un processus de minage consomme du CPU sans trafic applicatif proportionné.',
        },
        {
          name: 'Saturation réseau DDoS',
          description:
            'Pic anormal du débit entrant (net_mbps), comparé au débit sortant et à la charge CPU, caractéristique d’une saturation réseau.',
        },
        {
          name: 'Force brute SSH',
          formula: `vigilance ≥ ${SSH_WARN_PER_MIN}/min · alerte ≥ ${SSH_ALERT_PER_MIN}/min`,
          description:
            'Comptage par minute des échecs d’authentification extraits des journaux système (ssh_echec_min).',
        },
        {
          name: 'Score cybersécurité',
          formula: `Risque élevé ≥ ${CYBER_ALERT_SCORE}/100`,
          description:
            'Score heuristique 0–100 publié par MATLAB. Le journal complet est filtrable et exportable en CSV.',
        },
      ],
      live: [
        { label: 'Score cybersécurité', value: `${fmtInt(row?.score_cyber)} / 100 · ${cyberLabel(row?.score_cyber)}` },
        { label: 'Scénario', value: scenarioLabel(row?.scenario) },
        { label: 'Charge CPU', value: `${fmt(row?.cpu_ghz, 2)} GHz` },
        { label: 'Puissance', value: `${fmt(row?.puissance_w, 1)} W` },
        { label: 'Réseau entrant', value: `${fmt(row?.net_mbps, 2)} Mbit/s` },
        { label: 'Réseau sortant', value: `${fmt(row?.net_out_mbps, 2)} Mbit/s` },
        { label: 'Échecs SSH', value: `${fmtInt(row?.ssh_echec_min)} /min` },
        { label: 'PC MATLAB', value: pcLabel },
      ],
    };
  }

  if (pathname.startsWith('/benchmark')) {
    const aucs = benchmark
      .map((m) => m.score_auc)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const advances = benchmark
      .map((m) => m.avance_detection_min)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const times = benchmark
      .map((m) => m.temps_calcul_ms)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const retained = benchmark.find((m) => isRetainedModel(m.modele));

    return {
      pageTitle: 'Benchmark des modèles & méthodologie',
      intro:
        'MATLAB rejoue les mêmes scénarios de panne pour comparer trois détecteurs d’anomalies. Les résultats sont publiés dans benchmark_serveur_cri ; des valeurs de repli s’affichent si la table est vide.',
      algorithms: [
        {
          name: 'Protocole de benchmark',
          description:
            'Scénarios rejoués : panne thermique, usure ventilateur, minage CPU caché et saturation réseau. Chaque modèle est évalué sur les mêmes données et les mêmes seuils.',
        },
        {
          name: 'Distance de Mahalanobis (retenue)',
          formula: 'D_M = √((z − μ)ᵀ Σ⁻¹ (z − μ))',
          description:
            'Prend en compte les corrélations entre les 7 canaux ; meilleur compromis entre avance de détection, faux positifs et temps de calcul.',
        },
        {
          name: 'Auto-encodeur PCA (3 composantes)',
          description:
            'Reconstruction non supervisée dans un espace latent de dimension 3 ; l’erreur de reconstruction sert de score d’anomalie.',
        },
        {
          name: 'Distance Euclidienne Z',
          formula: 'd = √(Σ z_i²)',
          description:
            'Somme des écarts Z-score sans matrice de covariance : ignore les corrélations et détecte plus tard les pannes couplées.',
        },
        {
          name: 'Métriques comparées',
          description:
            'Temps de calcul (ms), avance de détection avant panne (min), taux de détection (%), taux de faux positifs (%) et score AUC.',
        },
      ],
      live: [
        { label: 'Source des résultats', value: benchmarkFallback ? 'Valeurs de repli intégrées' : 'Table benchmark_serveur_cri' },
        { label: 'Modèles comparés', value: String(benchmark.length) },
        { label: 'Modèle retenu', value: retained ? shortModelName(retained.modele) : 'Distance de Mahalanobis' },
        { label: 'Meilleur AUC', value: aucs.length ? fmt(Math.max(...aucs), 3) : '—' },
        { label: 'Avance maximale', value: advances.length ? `${fmt(Math.max(...advances), 1)} min` : '—' },
        { label: 'Temps de calcul min', value: times.length ? `${formatMs(Math.min(...times))} ms` : '—' },
      ],
    };
  }

  // Page d'accueil : supervision hybride
  return {
    pageTitle: 'Supervision hybride — vue d’ensemble',
    intro:
      'Le tableau de bord fusionne la télémétrie serveur calculée par MATLAB et le flux acoustique de l’ESP32. MATLAB met à jour la ligne unique etat_courant_cri par UPSERT ; cette page la lit toutes les 1,2 s et complète avec les 60 derniers points d’historique.',
    algorithms: [
      {
        name: 'Reconstitution de la puissance',
        formula: 'P = E_Wh × 180',
        description:
          'L’énergie cumulée sur une fenêtre de 20 s est multipliée par 180 (3600 / 20) pour obtenir la puissance moyenne en watts.',
      },
      {
        name: 'Normalisation Z-score sur fenêtre saine',
        formula: 'z = (x − μ_sain) / σ_sain',
        description:
          'Chaque canal est recentré et réduit par rapport à une fenêtre saine de référence, ce qui rend les capteurs comparables.',
      },
      {
        name: 'Distance de Mahalanobis sur 7 canaux',
        formula: 'D_M = √((z − μ)ᵀ Σ⁻¹ (z − μ))',
        description:
          'Mesure l’écart multivarié sur 7 canaux (CPU, puissance, température, ventilateur, réseau entrant, réseau sortant, stockage) en tenant compte de leurs corrélations. Elle est comparée au seuil d’alarme (seuil_mahal).',
      },
      {
        name: 'Confirmation anti-fausse alarme sur 3 fenêtres',
        description:
          'Une anomalie n’est confirmée que si le seuil reste dépassé sur 3 fenêtres consécutives, ce qui élimine les faux positifs transitoires.',
      },
      {
        name: 'Régression glissante pour la RUL',
        formula: 'RUL = (65 − T) / pente',
        description:
          'La durée de vie résiduelle est extrapolée par régression linéaire glissante de la température et des autres indicateurs de dégradation.',
      },
    ],
    live: [
      { label: 'État système', value: etatLabel(row?.etat_code, row?.etat_texte) },
      { label: 'Scénario actif', value: scenarioLabel(row?.scenario) },
      { label: 'Score Mahalanobis', value: `${fmt(row?.score_mahal, 2)} / seuil ${fmt(row?.seuil_mahal, 2)}` },
      { label: 'Indice de santé', value: `${fmtInt(row?.indice_sante)} %` },
      { label: 'Son ESP32', value: latestSound ? `${fmt(latestSound.son_db, 1)} dB · ${latestSound.statut ?? '—'}` : '—' },
      { label: 'PC MATLAB', value: pcLabel },
      { label: 'Historique chargé', value: `${historyCount} points (5 s)` },
      { label: `Fraîcheur PC (< ${PC_STALE_MS / 1000} s)`, value: snapshot ? formatAge((now - Date.parse(snapshot.at)) / 1000) : '—' },
      { label: 'Cause probable', value: row?.cause_probable ?? '—', wide: true },
      { label: 'Stockage libre', value: freePct !== null ? `${fmt(row?.disk_go, 0)} Go · ${fmt(freePct, 1)} % / ${fmt(DISK_TOTAL_GO, 0)} Go (seuil ${DISK_ALERT_FREE_PCT} %)` : '—', wide: true },
    ],
  };
}

interface JuryDrawerProps {
  open: boolean;
  onClose: () => void;
}

/** Tiroir latéral « Mode Jury » : algorithmes actifs sur la page courante + valeurs en direct. */
export function JuryDrawer({ open, onClose }: JuryDrawerProps) {
  const pathname = usePathname();
  const {
    snapshot,
    pcOnline,
    now,
    history,
    latestSound,
    sounds,
    espOnline,
    benchmark,
    benchmarkFallback,
  } = useTelemetry();

  const content = useMemo(
    () =>
      buildJuryContent({
        pathname,
        row: snapshot?.row ?? null,
        snapshot,
        pcOnline,
        now,
        historyCount: history.length,
        latestSound,
        sounds,
        espOnline,
        benchmark,
        benchmarkFallback,
      }),
    [
      pathname,
      snapshot,
      pcOnline,
      now,
      history.length,
      latestSound,
      sounds,
      espOnline,
      benchmark,
      benchmarkFallback,
    ],
  );

  const soundDb = latestSound?.son_db ?? null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="jury-wrap"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[60]"
        >
          <div
            className="absolute inset-0 bg-black/65 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Mode Jury"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 340, damping: 36 }}
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-slate-800/80 bg-[#070C17]/95 shadow-[-24px_0_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800/70 px-5 py-4">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-sky-400/30 bg-sky-500/10 text-sky-300">
                  <BookOpen className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-400/90">
                    Mode Jury
                  </p>
                  <h2 className="mt-0.5 text-sm font-bold leading-snug tracking-tight text-slate-50">
                    {content.pageTitle}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer le mode jury"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-800 bg-slate-900/80 text-slate-300 transition-colors hover:border-sky-400/40 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
              <p className="text-[13px] leading-relaxed text-slate-300">{content.intro}</p>

              <section>
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Valeurs en direct
                </h3>
                <dl className="mt-3 grid grid-cols-2 gap-2">
                  {content.live.map((item) => (
                    <div
                      key={item.label}
                      className={`min-w-0 rounded-xl border border-slate-800/80 bg-slate-950/50 px-3 py-2 ${
                        item.wide ? 'col-span-2' : ''
                      }`}
                    >
                      <dt className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                        {item.label}
                      </dt>
                      <dd className="num mt-1 break-words text-[12px] font-medium leading-snug text-slate-100">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section>
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Algorithmes actifs sur cette page
                </h3>
                <ol className="mt-3 space-y-3">
                  {content.algorithms.map((algo, index) => (
                    <li
                      key={algo.name}
                      className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="num mt-0.5 inline-grid h-5 w-8 shrink-0 place-items-center rounded-md border border-sky-400/30 bg-sky-500/10 text-[10px] font-semibold text-sky-300">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold leading-snug text-slate-100">
                            {algo.name}
                          </p>
                          {algo.formula && (
                            <code className="num mt-1.5 block overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/90 px-2.5 py-1.5 text-[11px] text-emerald-300">
                              {algo.formula}
                            </code>
                          )}
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                            {algo.description}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              <div className="flex items-start gap-2 rounded-xl border border-slate-800/80 bg-slate-950/40 p-3 text-[11px] leading-relaxed text-slate-400">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <p>
                  Les calculs sont exécutés par MATLAB et publiés dans Supabase ; cette interface
                  les restitue en temps réel (sondage 1,2 s + Supabase Realtime). Son ESP32 :{' '}
                  <span className="num text-slate-200">{fmt(soundDb, 1)} dB</span>
                  {latestSound?.statut ? ` · ${latestSound.statut}` : ''} · tonalité{' '}
                  {soundTone(soundDb) === 'emerald'
                    ? 'calme'
                    : soundTone(soundDb) === 'amber'
                      ? 'active'
                      : soundTone(soundDb) === 'ruby'
                        ? 'alerte'
                        : 'inconnue'}
                  .
                </p>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

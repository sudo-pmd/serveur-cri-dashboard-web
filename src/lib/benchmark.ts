import { fmt } from './format';
import { HEX, isNum, type Tone } from './theme';
import type { BenchmarkRow } from './types';

/** Valeurs de repli intégrées si la table benchmark_serveur_cri est vide ou inaccessible. */
export const FALLBACK_BENCHMARK: BenchmarkRow[] = [
  {
    modele: 'Distance de Mahalanobis (Retenue)',
    temps_calcul_ms: 0.0004,
    avance_detection_min: 23.7,
    taux_detection_pct: 92.1,
    taux_faux_positifs_pct: 0,
    score_auc: 0.986,
    commentaire: 'Capture les corrélations physiques entre capteurs en moins de 0,05 ms.',
  },
  {
    modele: 'Auto-encodeur PCA (3 comp.)',
    temps_calcul_ms: 0.0008,
    avance_detection_min: 22.7,
    taux_detection_pct: 88.8,
    taux_faux_positifs_pct: 0,
    score_auc: 0.98,
    commentaire: 'Bon compromis non supervisé, mais sensible à la dimension latente.',
  },
  {
    modele: 'Distance Euclidienne Z',
    temps_calcul_ms: 0.0004,
    avance_detection_min: 22.3,
    taux_detection_pct: 87.6,
    taux_faux_positifs_pct: 0,
    score_auc: 0.989,
    commentaire: 'Ignore les corrélations : détecte plus tard les pannes couplées.',
  },
];

export type BenchmarkMetricKey =
  | 'taux_detection_pct'
  | 'avance_detection_min'
  | 'score_auc'
  | 'temps_calcul_ms'
  | 'taux_faux_positifs_pct';

export interface BenchmarkMetric {
  key: BenchmarkMetricKey;
  label: string;
  shortLabel: string;
  color: string;
  /** 'better-high' : plus haut = meilleur ; 'better-low' : plus bas = meilleur. */
  direction: 'better-high' | 'better-low';
  format: (value: number | null | undefined) => string;
  note: string;
}

export const BENCHMARK_METRICS: BenchmarkMetric[] = [
  {
    key: 'taux_detection_pct',
    label: 'Taux de détection',
    shortLabel: 'Détection (%)',
    color: HEX.emerald,
    direction: 'better-high',
    format: (v) => (isNum(v) ? `${fmt(v, 1)} %` : '—'),
    note: 'Part des anomalies réellement détectées. Plus haut = meilleur.',
  },
  {
    key: 'avance_detection_min',
    label: 'Avance avant panne',
    shortLabel: 'Avance (min)',
    color: HEX.cyan,
    direction: 'better-high',
    format: (v) => (isNum(v) ? `${fmt(v, 1)} min` : '—'),
    note: 'Délai moyen entre l’alerte et la panne. Plus haut = plus de temps pour intervenir.',
  },
  {
    key: 'score_auc',
    label: 'Score AUC',
    shortLabel: 'AUC',
    color: HEX.violet,
    direction: 'better-high',
    format: (v) => (isNum(v) ? fmt(v, 3) : '—'),
    note: 'Aire sous la courbe ROC. Axe tronqué à 0,9 pour lire les écarts entre modèles.',
  },
  {
    key: 'taux_faux_positifs_pct',
    label: 'Taux de faux positifs',
    shortLabel: 'Faux positifs (%)',
    color: HEX.ruby,
    direction: 'better-low',
    format: (v) => (isNum(v) ? `${fmt(v, 1)} %` : '—'),
    note: 'Alertes déclenchées à tort. Plus bas = meilleur.',
  },
  {
    key: 'temps_calcul_ms',
    label: 'Temps de calcul',
    shortLabel: 'Temps (ms)',
    color: HEX.amber,
    direction: 'better-low',
    format: (v) => (isNum(v) ? `${formatMs(v)} ms` : '—'),
    note: 'Durée d’évaluation par cycle MATLAB. Plus bas = meilleur.',
  },
];

export function formatMs(value: number | null | undefined): string {
  if (!isNum(value)) return '—';
  if (value === 0) return '0';
  if (Math.abs(value) < 0.01) {
    return value.toLocaleString('fr-FR', { maximumSignificantDigits: 2 });
  }
  return fmt(value, 2);
}

export function shortModelName(modele: string): string {
  const lower = modele.toLowerCase();
  if (lower.includes('mahalanobis')) return 'Mahalanobis';
  if (lower.includes('pca') || lower.includes('auto')) return 'Auto-encodeur PCA';
  if (lower.includes('euclid')) return 'Euclidienne Z';
  return modele.length > 18 ? `${modele.slice(0, 17)}…` : modele;
}

export function isRetainedModel(modele: string): boolean {
  const lower = modele.toLowerCase();
  return lower.includes('retenue') || lower.includes('mahalanobis');
}

export function modelTone(modele: string): Tone {
  const lower = modele.toLowerCase();
  if (isRetainedModel(modele)) return 'cyan';
  if (lower.includes('pca') || lower.includes('auto')) return 'violet';
  if (lower.includes('euclid')) return 'amber';
  return 'slate';
}

export function modelColor(modele: string): string {
  return HEX[modelTone(modele)];
}

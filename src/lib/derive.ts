import {
  CYBER_ALERT_SCORE,
  CYBER_WARN_SCORE,
  DISK_ALERT_FREE_PCT,
  DISK_TOTAL_GO,
  SOUND_ALERT_DB,
  SSH_ALERT_PER_MIN,
  SSH_WARN_PER_MIN,
  SWAP_ALERT_MO,
  SWAP_WARN_MO,
  TEMP_CRITICAL_C,
} from './constants';
import { fmt, fmtInt, parseDate } from './format';
import { isNum, type Tone } from './theme';
import type {
  ChassisExtraSensors,
  MetricsFields,
  MetricsSnapshot,
  SurveillanceRow,
} from './types';

/** Détails matériels : capteurs_chassis (nouveau nom) ou details_materiel (schéma actuel). */
export function chassisOf(row: MetricsFields | null | undefined): ChassisExtraSensors {
  return row?.capteurs_chassis ?? row?.details_materiel ?? {};
}

/** Horodatage du relevé : mesure_timestamp, sinon pc_timestamp, sinon date d'écriture BDD. */
export function snapshotTime(snapshot: MetricsSnapshot | null | undefined): number | null {
  if (!snapshot) return null;
  return (
    parseDate(snapshot.row.mesure_timestamp) ??
    parseDate(snapshot.row.pc_timestamp) ??
    parseDate(snapshot.at)
  );
}

export type Priority = 'critique' | 'haute' | 'moyenne' | 'info';

export interface Recommendation {
  priority: Priority;
  title: string;
  detail: string;
}

export const PRIORITY_ORDER: Record<Priority, number> = {
  critique: 0,
  haute: 1,
  moyenne: 2,
  info: 3,
};

export interface RulValues {
  thermique: number | null;
  stockage: number | null;
  memoire: number | null;
  globale: number | null;
}

/** RUL par composant, avec repli sur l'ancienne colonne rul_min pour l'historique non migré. */
export function rulValues(row: MetricsFields | null | undefined): RulValues {
  if (!row) return { thermique: null, stockage: null, memoire: null, globale: null };
  const thermique = isNum(row.rul_thermique_min)
    ? row.rul_thermique_min
    : isNum(row.rul_min)
      ? row.rul_min
      : null;
  const stockage = isNum(row.rul_stockage_min) ? row.rul_stockage_min : null;
  const memoire = isNum(row.rul_memoire_min) ? row.rul_memoire_min : null;
  const globale = isNum(row.rul_globale_min) ? row.rul_globale_min : thermique;
  return { thermique, stockage, memoire, globale };
}

/** Une valeur négative (convention MATLAB : -1) ou absente signifie « stable > 24 h ». */
export function isStableRulValue(rul: number | null | undefined): boolean {
  return !isNum(rul) || rul < 0;
}

export function isStableRul(
  row:
    | {
        rul_min?: number | null;
        rul_thermique_min?: number | null;
        rul_globale_min?: number | null;
      }
    | null
    | undefined,
): boolean {
  if (!row) return true;
  const globale = isNum(row.rul_globale_min)
    ? row.rul_globale_min
    : isNum(row.rul_thermique_min)
      ? row.rul_thermique_min
      : row.rul_min;
  return isStableRulValue(globale);
}

/** Tonalité d'une valeur de RUL : stable = émeraude, critique sous 30 min, sinon ambre. */
export function rulTone(rul: number | null | undefined): Tone {
  if (isStableRulValue(rul)) return 'emerald';
  if ((rul as number) <= 30) return 'ruby';
  return 'amber';
}

/**
 * Pourcentage d'espace libre du datastore : priorité à capteurs_chassis.datastore_libre_min_pct,
 * puis au ratio disk_go / disk_ref_go, sinon capacité de repli DISK_TOTAL_GO.
 */
export function diskFreePct(
  diskGo: number | null | undefined,
  row?: MetricsFields | null,
): number | null {
  const chassisPct = chassisOf(row).datastore_libre_min_pct;
  if (isNum(chassisPct)) return chassisPct;
  if (!isNum(diskGo)) return null;
  const ref = isNum(row?.disk_ref_go) && (row?.disk_ref_go as number) > 0 ? (row?.disk_ref_go as number) : DISK_TOTAL_GO;
  return (diskGo / ref) * 100;
}

/** Tonalité du compteur d'échecs SSH par minute. */
export function sshTone(fails: number | null | undefined): Tone {
  if (!isNum(fails)) return 'slate';
  if (fails >= SSH_ALERT_PER_MIN) return 'ruby';
  if (fails >= SSH_WARN_PER_MIN) return 'amber';
  return 'emerald';
}

export function sshLabel(fails: number | null | undefined): string {
  if (!isNum(fails)) return 'Inconnu';
  if (fails >= SSH_ALERT_PER_MIN) return 'Brute force probable';
  if (fails >= SSH_WARN_PER_MIN) return 'Tentatives suspectes';
  return 'Activité normale';
}

export function swapTone(swapMo: number | null | undefined): Tone {
  if (!isNum(swapMo)) return 'slate';
  if (swapMo >= SWAP_ALERT_MO) return 'ruby';
  if (swapMo >= SWAP_WARN_MO) return 'amber';
  return 'emerald';
}

export function swapLabel(swapMo: number | null | undefined): string {
  if (!isNum(swapMo)) return 'Inconnu';
  if (swapMo >= SWAP_ALERT_MO) return 'Swap saturé';
  if (swapMo >= SWAP_WARN_MO) return 'Swap élevé';
  return 'Nominal';
}

/** Recommandations opérationnelles dérivées de l'état courant. */
export function buildRecommendations(
  row: MetricsFields,
  liveSoundDb?: number | null,
): Recommendation[] {
  const recs: Recommendation[] = [];
  const temp = row.temp_c;
  const slope = row.pente_temp;
  const vent = row.vent_pct;
  const cyber = row.score_cyber;
  const disk = row.disk_go;
  const swap = row.ram_swap_mo ?? null;
  const ssh = row.ssh_echec_min ?? null;
  const scenario = (row.scenario ?? '').toLowerCase();
  const critical = row.etat_code === 2;
  const rul = rulValues(row);
  const freePct = diskFreePct(disk, row);

  if (critical) {
    recs.push({
      priority: 'critique',
      title: 'Appliquer la procédure d’alerte critique',
      detail: row.cause_probable
        ? `Cause diagnostiquée : ${row.cause_probable}. Vérifier l’état du serveur et déclencher le plan de continuité du CRI.`
        : 'Un état critique est détecté. Vérifier le serveur et déclencher le plan de continuité du CRI.',
    });
  }

  // --- Cybersécurité ---
  const cyberPriority: Priority =
    critical || (isNum(cyber) && cyber >= CYBER_ALERT_SCORE) ? 'critique' : 'haute';

  if (scenario.includes('minage')) {
    recs.push({
      priority: cyberPriority,
      title: 'Suspecter un minage CPU caché',
      detail:
        'Identifier et arrêter les processus inconnus (top / htop), contrôler les tâches planifiées et les connexions sortantes, puis isoler la machine du réseau.',
    });
  } else if (scenario.includes('ddos')) {
    recs.push({
      priority: cyberPriority,
      title: 'Suspecter une attaque DDoS',
      detail:
        'Filtrer le trafic entrant au niveau du pare-feu ou du routeur, limiter le débit par source et prévenir le fournisseur d’accès.',
    });
  } else if (scenario.includes('ssh') || scenario.includes('brute')) {
    recs.push({
      priority: cyberPriority,
      title: 'Suspecter une force brute SSH',
      detail:
        'Consulter les journaux d’authentification (auth.log), bloquer les adresses sources au pare-feu, désactiver l’authentification par mot de passe et activer fail2ban.',
    });
  } else if (isNum(cyber) && cyber >= CYBER_ALERT_SCORE) {
    recs.push({
      priority: 'haute',
      title: 'Analyser l’activité réseau et CPU',
      detail: `Le score cyber Z-score atteint ${fmt(cyber, 2)} (seuil d’alerte ${fmt(CYBER_ALERT_SCORE, 1)}, vigilance ${fmt(CYBER_WARN_SCORE, 1)}). Contrôler les processus actifs, les débits entrants et sortants et les journaux SSH.`,
    });
  }

  if (isNum(ssh) && ssh >= SSH_WARN_PER_MIN) {
    recs.push({
      priority: ssh >= SSH_ALERT_PER_MIN ? 'critique' : 'haute',
      title: 'Endiguer les échecs d’authentification SSH',
      detail: `${fmtInt(ssh)} échec${ssh > 1 ? 's' : ''} SSH par minute détecté${ssh > 1 ? 's' : ''} (vigilance à ${SSH_WARN_PER_MIN}/min, alerte à ${SSH_ALERT_PER_MIN}/min). Bloquer les sources et renforcer l’accès SSH.`,
    });
  }

  // --- Thermique ---
  if (isNum(slope) && slope > 0.2 && !(isNum(temp) && temp >= TEMP_CRITICAL_C)) {
    const soon =
      (isNum(temp) && temp >= 55) ||
      (!isStableRulValue(rul.thermique) && (rul.thermique as number) < 60);
    recs.push({
      priority: soon ? 'haute' : 'moyenne',
      title: 'Surveiller la dérive thermique',
      detail: `La température augmente de ${fmt(slope, 2)} °C/min${
        !isStableRulValue(rul.thermique)
          ? ` ; le seuil de ${TEMP_CRITICAL_C} °C serait atteint dans environ ${fmtInt(rul.thermique)} min`
          : ''
      }. Contrôler le flux d’air et la ventilation de la salle.`,
    });
  }

  if (isNum(vent) && isNum(temp) && temp >= 55 && vent < 60) {
    recs.push({
      priority: temp >= TEMP_CRITICAL_C ? 'critique' : 'haute',
      title: 'Vérifier le ventilateur et les filtres',
      detail: `Ventilateur à ${fmtInt(vent)} % pour ${fmt(temp, 1)} °C. Nettoyer les filtres, contrôler le roulement et l’alimentation du ventilateur.`,
    });
  } else if (scenario.includes('ventilateur') || scenario.includes('usure')) {
    recs.push({
      priority: 'haute',
      title: 'Planifier le remplacement du ventilateur',
      detail:
        'Le bruit acoustique augmente avec le régime du ventilateur : le roulement est probablement usé. Prévoir un ventilateur de rechange.',
    });
  } else if (isNum(vent) && vent >= 90) {
    recs.push({
      priority: 'moyenne',
      title: 'Ventilateur proche de la saturation',
      detail: `Régime à ${fmtInt(vent)} %. Vérifier l’empoussièrement des filtres et la température ambiante de la salle.`,
    });
  }

  // --- RUL globale ---
  if (!isStableRulValue(rul.globale)) {
    const minRul = rul.globale as number;
    recs.push({
      priority: minRul <= 30 ? 'critique' : minRul <= 120 ? 'haute' : 'moyenne',
      title: 'Planifier une intervention avant la panne estimée',
      detail: `Durée de vie résiduelle globale estimée : ${fmtInt(minRul)} min${
        row.composant_critique ? ` (composant critique : ${row.composant_critique})` : ''
      }. Sauvegarder les données et préparer le remplacement ou la migration du service.`,
    });
  } else if (isNum(temp) && temp < TEMP_CRITICAL_C) {
    recs.push({
      priority: 'info',
      title: 'Maintenir la surveillance de routine',
      detail:
        'RUL globale stable (> 24 h) : aucune panne projetée. Poursuivre la supervision temps réel et les sauvegardes périodiques.',
    });
  }

  // --- Stockage ---
  if (isNum(disk) && freePct !== null && freePct < DISK_ALERT_FREE_PCT) {
    recs.push({
      priority: freePct < 5 ? 'haute' : 'moyenne',
      title: 'Libérer de l’espace de stockage',
      detail: `Il reste ${fmt(disk, 0)} Go libres, soit ${fmt(freePct, 1)} % du datastore (seuil préventif : ${DISK_ALERT_FREE_PCT} %). Purger les journaux anciens et archiver les données froides.`,
    });
  }

  // --- Mémoire & swap ---
  if (isNum(swap) && swap >= SWAP_WARN_MO) {
    recs.push({
      priority: swap >= SWAP_ALERT_MO ? 'haute' : 'moyenne',
      title: 'Soulager la mémoire et le swap',
      detail: `Swap utilisé : ${fmt(swap, 0)} Mo (vigilance à ${SWAP_WARN_MO} Mo). Identifier les processus les plus consommateurs et vérifier les fuites mémoire.`,
    });
  }

  // --- Acoustique live ---
  if (isNum(liveSoundDb) && liveSoundDb >= SOUND_ALERT_DB) {
    recs.push({
      priority: 'haute',
      title: 'Niveau sonore anormal dans la salle',
      detail: `Le micro ESP32 mesure ${fmt(liveSoundDb, 1)} dB (seuil d’alerte ${SOUND_ALERT_DB} dB). Identifier l’origine du bruit : ventilation, alarme ou intrusion.`,
    });
  }

  // --- Écart multivarié sans autre signal ---
  if (
    isNum(row.score_mahal) &&
    isNum(row.seuil_mahal) &&
    row.score_mahal > row.seuil_mahal &&
    recs.length === 0
  ) {
    recs.push({
      priority: 'moyenne',
      title: 'Analyser l’écart multivarié',
      detail: `Distance de Mahalanobis ${fmt(row.score_mahal, 2)} au-delà du seuil ${fmt(row.seuil_mahal, 2)}. Comparer les métriques à la référence saine.`,
    });
  }

  return recs
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority])
    .slice(0, 6);
}

export interface CyberPoint {
  id: number;
  cpu_ghz: number;
  net_mbps: number;
  net_out_mbps: number | null;
  score_cyber: number | null;
  suspect: boolean;
  created_at: string;
  etat_code: number | null;
  etat_texte: string | null;
  scenario: string | null;
  cause_probable: string | null;
}

export function isSuspectCyber(row: MetricsFields): boolean {
  const scenario = (row.scenario ?? '').toLowerCase();
  if (
    scenario.includes('cyber') ||
    scenario.includes('minage') ||
    scenario.includes('ddos') ||
    scenario.includes('ssh') ||
    scenario.includes('brute')
  ) {
    return true;
  }
  if (
    row.etat_code === 2 &&
    isNum(row.score_cyber) &&
    row.score_cyber >= CYBER_WARN_SCORE
  ) {
    return true;
  }
  return isNum(row.score_cyber) && row.score_cyber >= CYBER_ALERT_SCORE;
}

export function toCyberPoints(rows: SurveillanceRow[]): CyberPoint[] {
  const points: CyberPoint[] = [];
  for (const row of rows) {
    if (!isNum(row.cpu_ghz) || !isNum(row.net_mbps)) continue;
    points.push({
      id: row.id,
      cpu_ghz: row.cpu_ghz,
      net_mbps: row.net_mbps,
      net_out_mbps: row.net_out_mbps ?? null,
      score_cyber: row.score_cyber,
      suspect: isSuspectCyber(row),
      created_at: row.created_at,
      etat_code: row.etat_code,
      etat_texte: row.etat_texte,
      scenario: row.scenario,
      cause_probable: row.cause_probable,
    });
  }
  return points;
}

export interface FanSoundPoint {
  id: number;
  vent_pct: number;
  son_db: number;
  etat_code: number | null;
  anomalie: boolean;
  created_at: string;
  scenario: string | null;
}

export function toFanSoundPoints(rows: SurveillanceRow[]): FanSoundPoint[] {
  const points: FanSoundPoint[] = [];
  for (const row of rows) {
    if (!isNum(row.vent_pct) || !isNum(row.son_db)) continue;
    const scenario = (row.scenario ?? '').toLowerCase();
    points.push({
      id: row.id,
      vent_pct: row.vent_pct,
      son_db: row.son_db,
      etat_code: row.etat_code,
      anomalie: row.etat_code === 2 || scenario.includes('ventilateur') || scenario.includes('usure'),
      created_at: row.created_at,
      scenario: row.scenario,
    });
  }
  return points;
}

export interface LinearRegressionResult {
  slope: number;
  intercept: number;
  r2: number;
  residualStd: number;
  slopeStdErr: number;
  n: number;
  xMean: number;
  sxx: number;
  predict: (x: number) => number;
}

/** Régression linéaire des moindres carrés avec statistiques d'incertitude. */
export function linearRegression(
  points: Array<{ x: number; y: number }>,
): LinearRegressionResult | null {
  const n = points.length;
  if (n < 3) return null;

  let sx = 0;
  let sy = 0;
  let sx2 = 0;
  let sxy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
    sx2 += p.x * p.x;
    sxy += p.x * p.y;
  }
  const denom = n * sx2 - sx * sx;
  if (Math.abs(denom) < 1e-12) return null;

  const slope = (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  const yMean = sy / n;

  let sse = 0;
  let sst = 0;
  for (const p of points) {
    const fitted = slope * p.x + intercept;
    const residual = p.y - fitted;
    sse += residual * residual;
    sst += (p.y - yMean) * (p.y - yMean);
  }
  const dof = n - 2;
  const residualStd = dof > 0 ? Math.sqrt(sse / dof) : 0;
  const r2 = sst > 1e-12 ? 1 - sse / sst : 1;
  const xMean = sx / n;
  const sxx = sx2 - n * xMean * xMean;
  const slopeStdErr = sxx > 1e-12 ? residualStd / Math.sqrt(sxx) : 0;

  return {
    slope,
    intercept,
    r2,
    residualStd,
    slopeStdErr,
    n,
    xMean,
    sxx,
    predict: (x: number) => slope * x + intercept,
  };
}

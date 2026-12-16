import { rulValues } from './derive';
import { etatLabel } from './theme';
import type { SurveillanceRow } from './types';

const COLUMNS: Array<{ label: string; value: (row: SurveillanceRow) => unknown }> = [
  { label: 'Horodatage (UTC)', value: (r) => r.created_at },
  { label: 'État', value: (r) => etatLabel(r.etat_code, r.etat_texte) },
  { label: 'Code état', value: (r) => r.etat_code },
  { label: 'Scénario', value: (r) => r.scenario },
  { label: 'Cause probable', value: (r) => r.cause_probable },
  { label: 'Score cyber', value: (r) => r.score_cyber },
  { label: 'Score Mahalanobis', value: (r) => r.score_mahal },
  { label: 'Seuil Mahalanobis', value: (r) => r.seuil_mahal },
  { label: 'Indice de santé', value: (r) => r.indice_sante },
  { label: 'RUL thermique (min)', value: (r) => rulValues(r).thermique },
  { label: 'RUL stockage (min)', value: (r) => rulValues(r).stockage },
  { label: 'RUL mémoire (min)', value: (r) => rulValues(r).memoire },
  { label: 'RUL globale (min)', value: (r) => rulValues(r).globale },
  { label: 'RUL borne basse (min)', value: (r) => r.rul_bas },
  { label: 'RUL borne haute (min)', value: (r) => r.rul_haut },
  { label: 'Composant critique', value: (r) => r.composant_critique },
  { label: 'Pente thermique (°C/min)', value: (r) => r.pente_temp },
  { label: 'CPU (GHz)', value: (r) => r.cpu_ghz },
  { label: 'Puissance (W)', value: (r) => r.puissance_w },
  { label: 'Température (°C)', value: (r) => r.temp_c },
  { label: 'Ventilateur (%)', value: (r) => r.vent_pct },
  { label: 'Réseau entrant (Mbit/s)', value: (r) => r.net_mbps },
  { label: 'Réseau sortant (Mbit/s)', value: (r) => r.net_out_mbps },
  { label: 'Stockage libre (Go)', value: (r) => r.disk_go },
  { label: 'Swap utilisé (Mo)', value: (r) => r.ram_swap_mo },
  { label: 'Échecs SSH (/min)', value: (r) => r.ssh_echec_min },
  { label: 'Son (dB)', value: (r) => r.son_db },
  { label: 'Son horodatage capteur (s)', value: (r) => r.son_temps_s },
  { label: 'Source son', value: (r) => r.son_source },
];

function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[";\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** Génère le journal complet au format CSV (séparateur « ; », BOM UTF-8 pour Excel). */
export function buildJournalCsv(rows: SurveillanceRow[]): string {
  const header = COLUMNS.map((c) => escapeCell(c.label)).join(';');
  const lines = rows.map((row) => COLUMNS.map((col) => escapeCell(col.value(row))).join(';'));
  return `\uFEFF${[header, ...lines].join('\r\n')}`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function csvFilename(prefix: string, date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${prefix}-${stamp}.csv`;
}

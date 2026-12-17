/** Fraîcheur de etat_courant_cri.updated_at pour considérer le PC MATLAB en ligne. */
export const PC_STALE_MS = 15_000;

/** Fraîcheur du dernier relevé ESP32 (cadence 2 s) pour considérer le capteur en ligne. */
export const ESP32_STALE_MS = 8_000;

/** Fraîcheur de la vue serveur live (mesures_serveur_live_cri). */
export const SERVER_LIVE_STALE_MS = 120_000;

/** Cadences de lecture des tables Supabase. */
export const POLL_ETAT_MS = 1_200;
export const POLL_HISTORY_MS = 5_000;
export const POLL_SOUND_MS = 2_000;
export const POLL_BENCHMARK_MS = 30_000;

export const HISTORY_LIMIT = 60;
export const SOUND_PAGE_SIZE = 60;

/** Seuil critique matériel de la température de stockage. */
export const TEMP_CRITICAL_C = 65;

/** Seuils acoustiques (dB) — échelle MATLAB du capteur ESP32. */
export const SOUND_ACTIVE_DB = 49;
export const SOUND_ALERT_DB = 60;
export const VU_MIN_DB = 38;
export const VU_MAX_DB = 65;

/**
 * Stockage : capacité de référence de repli (≈ 5 193 Go) utilisée seulement si
 * disk_ref_go et capteurs_chassis.datastore_libre_min_pct sont absents.
 * Seuil préventif : moins de 10 % d'espace libre.
 */
export const DISK_TOTAL_GO = 5193;
export const DISK_ALERT_FREE_PCT = 10;

/** Mémoire & swap (Mo). */
export const SWAP_WARN_MO = 1_024;
export const SWAP_ALERT_MO = 2_048;

/** Force brute SSH : échecs d'authentification par minute. */
export const SSH_WARN_PER_MIN = 5;
export const SSH_ALERT_PER_MIN = 10;

/** Score cybersécurité : échelle Z-score MATLAB, vigilance à 2,0, alerte à 3,5. */
export const CYBER_WARN_SCORE = 2.0;
export const CYBER_ALERT_SCORE = 3.5;

/** Nombre de points affichés dans les sparklines des cartes KPI. */
export const SPARKLINE_POINTS = 20;

/** Derniers points archivés listés dans le tableau de synthèse de la vue d'ensemble. */
export const OVERVIEW_TABLE_ROWS = 8;

/** Scénarios injectables via commande_serveur_cri (mode CSV calé sur l'heure). */
export const SCENARIO_COMMANDS: Array<{ key: string; label: string }> = [
  { key: 'normal', label: 'Normal' },
  { key: 'panne_thermique', label: 'Dérive thermique' },
  { key: 'usure_ventilateur', label: 'Usure ventilateur' },
  { key: 'saturation_stockage', label: 'Saturation stockage' },
  { key: 'cyber_minage', label: 'Minage CPU' },
  { key: 'cyber_ddos', label: 'DDoS' },
  { key: 'cyber_bruteforce', label: 'Force brute SSH' },
];

/** Fraîcheur de etat_courant_cri.updated_at pour considérer le PC MATLAB en ligne. */
export const PC_STALE_MS = 6_000;

/** Fraîcheur du dernier relevé ESP32 (cadence 2 s) pour considérer le capteur en ligne. */
export const ESP32_STALE_MS = 8_000;

/** Cadences de lecture des 4 tables Supabase. */
export const POLL_ETAT_MS = 1_200;
export const POLL_HISTORY_MS = 5_000;
export const POLL_SOUND_MS = 2_000;
export const POLL_BENCHMARK_MS = 30_000;

export const HISTORY_LIMIT = 60;
export const SOUND_PAGE_SIZE = 60;

/** Seuil critique matériel de la température de stockage. */
export const TEMP_CRITICAL_C = 65;

/** Seuils acoustiques (dB). */
export const SOUND_ACTIVE_DB = 60;
export const SOUND_ALERT_DB = 80;
export const VU_MIN_DB = 35;
export const VU_MAX_DB = 95;

/**
 * Stockage : capacité de référence ≈ 5 193 Go (431 Go libres ≈ 8,3 % de libre).
 * Seuil préventif : moins de 10 % d'espace libre.
 */
export const DISK_TOTAL_GO = 5193;
export const DISK_ALERT_FREE_PCT = 10;

/** Mémoire & swap (Mo). */
export const SWAP_WARN_MO = 1_024;
export const SWAP_ALERT_MO = 4_096;

/** Force brute SSH : échecs d'authentification par minute. */
export const SSH_WARN_PER_MIN = 5;
export const SSH_ALERT_PER_MIN = 10;

/** Score cybersécurité : échelle 0–100, alerte à partir de 50. */
export const CYBER_ALERT_SCORE = 50;
export const CYBER_WARN_SCORE = 25;

/** Nombre de points affichés dans les sparklines des cartes KPI. */
export const SPARKLINE_POINTS = 20;

/** Derniers points archivés listés dans le tableau de synthèse de la vue d'ensemble. */
export const OVERVIEW_TABLE_ROWS = 8;

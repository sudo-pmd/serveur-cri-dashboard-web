/** Capteurs détaillés du châssis publiés par MATLAB dans capteurs_chassis (jsonb). */
export interface ChassisExtraSensors {
  temp_cpu1_c?: number | null;
  temp_cpu2_c?: number | null;
  temp_memoire_max_c?: number | null;
  temp_alim_max_c?: number | null;
  temp_max_c?: number | null;
  disque_lecture_mo_s?: number | null;
  disque_ecriture_mo_s?: number | null;
  disque_latence_max_ms?: number | null;
  datastore_libre_min_pct?: number | null;
  ram_pct?: number | null;
  ram_utilisee_go?: number | null;
  ram_active_go?: number | null;
  ram_ballon_mo?: number | null;
  reseau_paquets_perdus?: number | null;
  vm_allumees?: number | null;
  vm_total?: number | null;
  vcpu_actifs?: number | null;
  cpu_ready_pct?: number | null;
  alim1_w?: number | null;
  alim2_w?: number | null;
  alim_ok?: number | null;
  alim_total?: number | null;
  uptime_h?: number | null;
  alarmes?: number | null;
}

/** Colonnes métriques communes à etat_courant_cri, surveillance_serveur_cri et mesures_serveur_live_cri. */
export interface MetricsFields {
  pc_timestamp: string | null;
  t_sim_min: number | null;
  cpu_ghz: number | null;
  puissance_w: number | null;
  temp_c: number | null;
  vent_pct: number | null;
  net_mbps: number | null;
  net_out_mbps: number | null;
  disk_go: number | null;
  ram_swap_mo?: number | null;
  ssh_echec_min?: number | null;
  son_db: number | null;
  son_temps_s?: number | null;
  son_source: string | null;
  score_mahal: number | null;
  seuil_mahal: number | null;
  score_cyber: number | null;
  rul_thermique_min?: number | null;
  rul_bas: number | null;
  rul_haut: number | null;
  rul_stockage_min?: number | null;
  rul_memoire_min?: number | null;
  rul_globale_min?: number | null;
  composant_critique?: string | null;
  pente_temp: number | null;
  indice_sante: number | null;
  etat_code: number | null;
  etat_texte: string | null;
  cause_probable: string | null;
  scenario: string | null;
  /** Ancien nom de rul_thermique_min (historique non migré). */
  rul_min?: number | null;
  // --- Métadonnées publiées par MATLAB ---
  data_mode?: string | null;
  son_mode?: string | null;
  serveur_connecte?: boolean | null;
  mesure_timestamp?: string | null;
  temps_relatif_label?: string | null;
  disk_ref_go?: number | null;
  capteurs_chassis?: ChassisExtraSensors | null;
  /** Ancien nom / schéma actuel de capteurs_chassis. */
  details_materiel?: ChassisExtraSensors | null;
}

/** Ligne unique (id = 1) mise à jour par UPSERT par MATLAB. */
export interface EtatCourantRow extends MetricsFields {
  id: number;
  updated_at: string;
}

/** Historique échantillonné (5 s) + toutes les alertes. */
export interface SurveillanceRow extends MetricsFields {
  id: number;
  created_at: string;
}

export type SnapshotSource = 'current' | 'history';

/** Dernière photo des métriques, issue de etat_courant_cri ou, à défaut, du dernier point d'historique. */
export interface MetricsSnapshot {
  row: MetricsFields;
  at: string;
  source: SnapshotSource;
}

export interface SoundRow {
  id: number;
  temps_s: number | null;
  date: string | null;
  heure: string | null;
  son_db: number | null;
  statut: string | null;
  cree_le?: string | null;
}

export interface BenchmarkRow {
  id?: number;
  created_at?: string | null;
  modele: string;
  temps_calcul_ms: number | null;
  avance_detection_min: number | null;
  taux_detection_pct: number | null;
  taux_faux_positifs_pct: number | null;
  score_auc: number | null;
  commentaire: string | null;
}

/** Ligne unique (id = 1) de commande_serveur_cri : pilotage MATLAB depuis l'interface. */
export interface CommandRow {
  id: number;
  data_mode: string | null;
  scenario: string | null;
  esp32_live: boolean | null;
  sync_now_token: number | null;
  updated_at?: string | null;
}

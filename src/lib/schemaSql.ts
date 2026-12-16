/** Script SQL de création de la table d'état courant (à exécuter dans Supabase SQL Editor). */
export const CREATE_ETAT_COURANT_SQL = `CREATE TABLE IF NOT EXISTS etat_courant_cri (
  id INTEGER PRIMARY KEY DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  pc_timestamp TEXT,
  t_sim_min DOUBLE PRECISION,
  cpu_ghz DOUBLE PRECISION,
  puissance_w DOUBLE PRECISION,
  temp_c DOUBLE PRECISION,
  vent_pct DOUBLE PRECISION,
  net_mbps DOUBLE PRECISION,
  net_out_mbps DOUBLE PRECISION,
  disk_go DOUBLE PRECISION,
  ram_swap_mo DOUBLE PRECISION,
  ssh_echec_min DOUBLE PRECISION,
  son_db DOUBLE PRECISION,
  son_temps_s DOUBLE PRECISION,
  son_source TEXT,
  score_mahal DOUBLE PRECISION,
  seuil_mahal DOUBLE PRECISION,
  score_cyber DOUBLE PRECISION,
  rul_thermique_min DOUBLE PRECISION,
  rul_bas DOUBLE PRECISION,
  rul_haut DOUBLE PRECISION,
  rul_stockage_min DOUBLE PRECISION,
  rul_memoire_min DOUBLE PRECISION,
  rul_globale_min DOUBLE PRECISION,
  composant_critique TEXT,
  pente_temp DOUBLE PRECISION,
  indice_sante INTEGER,
  etat_code INTEGER,
  etat_texte TEXT,
  cause_probable TEXT,
  scenario TEXT
);

ALTER TABLE etat_courant_cri ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lecture publique etat courant"
  ON etat_courant_cri FOR SELECT USING (true);

CREATE POLICY "Insertion publique etat courant"
  ON etat_courant_cri FOR INSERT WITH CHECK (true);

CREATE POLICY "Mise a jour publique etat courant"
  ON etat_courant_cri FOR UPDATE USING (true) WITH CHECK (true);`;

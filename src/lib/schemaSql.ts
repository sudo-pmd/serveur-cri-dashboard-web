/** Script SQL de création/mise à jour des tables Supabase (à exécuter dans Supabase SQL Editor). */
export const CREATE_ETAT_COURANT_SQL = `-- Table d'état courant (1 seule ligne, id = 1, UPSERT MATLAB)
CREATE TABLE IF NOT EXISTS etat_courant_cri (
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
  scenario TEXT,
  -- Métadonnées publiées par MATLAB
  data_mode TEXT DEFAULT 'direct',
  son_mode TEXT,
  serveur_connecte BOOLEAN,
  mesure_timestamp TIMESTAMPTZ,
  temps_relatif_label TEXT,
  disk_ref_go DOUBLE PRECISION,
  capteurs_chassis JSONB
);

-- Migration si la table existe déjà :
-- ALTER TABLE etat_courant_cri
--   ADD COLUMN IF NOT EXISTS data_mode TEXT DEFAULT 'direct',
--   ADD COLUMN IF NOT EXISTS son_mode TEXT,
--   ADD COLUMN IF NOT EXISTS serveur_connecte BOOLEAN,
--   ADD COLUMN IF NOT EXISTS mesure_timestamp TIMESTAMPTZ,
--   ADD COLUMN IF NOT EXISTS temps_relatif_label TEXT,
--   ADD COLUMN IF NOT EXISTS disk_ref_go DOUBLE PRECISION,
--   ADD COLUMN IF NOT EXISTS capteurs_chassis JSONB;

ALTER TABLE etat_courant_cri ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Lecture publique etat courant"
  ON etat_courant_cri FOR SELECT USING (true);

CREATE POLICY "Insertion publique etat courant"
  ON etat_courant_cri FOR INSERT WITH CHECK (true);

CREATE POLICY "Mise a jour publique etat courant"
  ON etat_courant_cri FOR UPDATE USING (true) WITH CHECK (true);

-- Mesures détaillées du serveur (vue live, capteurs_chassis)
CREATE TABLE IF NOT EXISTS mesures_serveur_live_cri (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  pc_timestamp TEXT,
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
  score_mahal DOUBLE PRECISION,
  seuil_mahal DOUBLE PRECISION,
  score_cyber DOUBLE PRECISION,
  indice_sante INTEGER,
  etat_code INTEGER,
  etat_texte TEXT,
  cause_probable TEXT,
  scenario TEXT,
  data_mode TEXT,
  serveur_connecte BOOLEAN,
  mesure_timestamp TIMESTAMPTZ,
  disk_ref_go DOUBLE PRECISION,
  capteurs_chassis JSONB
);
ALTER TABLE mesures_serveur_live_cri ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture publique mesures live"
  ON mesures_serveur_live_cri FOR SELECT USING (true);
CREATE POLICY "Insertion publique mesures live"
  ON mesures_serveur_live_cri FOR INSERT WITH CHECK (true);

-- Commandes de l'interface vers MATLAB (1 seule ligne, id = 1)
CREATE TABLE IF NOT EXISTS commande_serveur_cri (
  id INTEGER PRIMARY KEY DEFAULT 1,
  data_mode TEXT DEFAULT 'direct',
  scenario TEXT DEFAULT 'normal',
  esp32_live BOOLEAN DEFAULT false,
  sync_now_token BIGINT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE commande_serveur_cri ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture publique commande"
  ON commande_serveur_cri FOR SELECT USING (true);
CREATE POLICY "Insertion publique commande"
  ON commande_serveur_cri FOR INSERT WITH CHECK (true);
CREATE POLICY "Mise a jour publique commande"
  ON commande_serveur_cri FOR UPDATE USING (true) WITH CHECK (true);

-- Colonnes optionnelles de l'historique (si le MATLAB récent les écrit) :
-- ALTER TABLE surveillance_serveur_cri
--   ADD COLUMN IF NOT EXISTS rul_thermique_min DOUBLE PRECISION,
--   ADD COLUMN IF NOT EXISTS rul_stockage_min DOUBLE PRECISION,
--   ADD COLUMN IF NOT EXISTS rul_memoire_min DOUBLE PRECISION,
--   ADD COLUMN IF NOT EXISTS rul_globale_min DOUBLE PRECISION,
--   ADD COLUMN IF NOT EXISTS ram_swap_mo DOUBLE PRECISION,
--   ADD COLUMN IF NOT EXISTS ssh_echec_min DOUBLE PRECISION,
--   ADD COLUMN IF NOT EXISTS composant_critique TEXT,
--   ADD COLUMN IF NOT EXISTS data_mode TEXT,
--   ADD COLUMN IF NOT EXISTS son_mode TEXT,
--   ADD COLUMN IF NOT EXISTS serveur_connecte BOOLEAN,
--   ADD COLUMN IF NOT EXISTS mesure_timestamp TIMESTAMPTZ,
--   ADD COLUMN IF NOT EXISTS temps_relatif_label TEXT,
--   ADD COLUMN IF NOT EXISTS disk_ref_go DOUBLE PRECISION,
--   ADD COLUMN IF NOT EXISTS capteurs_chassis JSONB;`;

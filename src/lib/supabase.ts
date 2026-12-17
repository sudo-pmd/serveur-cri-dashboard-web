import { createClient } from '@supabase/supabase-js';

/**
 * Identifiants publics (clé anon) intégrés directement pour un déploiement Vercel immédiat.
 * Les variables NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY restent optionnelles.
 */
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://dpmtkovjdzoptvsruzpn.supabase.co';

export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRwbXRrb3ZqZHpvcHR2c3J1enBuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNjc1OTMsImV4cCI6MjExMjg0MzU5M30.mNd6N7ygFXY4ZiUgVY2NF38yBe8pI0pIAsjbuCduwG8';

export const SUPABASE_PROJECT_REF = 'dpmtkovjdzoptvsruzpn';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  realtime: {
    params: {
      eventsPerSecond: 5,
    },
  },
});

/** Tables Supabase exploitées par l'application. */
export const ETAT_TABLE = 'etat_courant_cri';
export const HISTORY_TABLE = 'surveillance_serveur_cri';
export const SOUND_TABLE = 'mesures_son_cri';
export const BENCHMARK_TABLE = 'benchmark_serveur_cri';
export const COMMAND_TABLE = 'commande_serveur_cri';
export const SERVER_LIVE_TABLE = 'mesures_serveur_live_cri';

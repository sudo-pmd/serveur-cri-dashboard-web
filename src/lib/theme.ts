import {
  CYBER_ALERT_SCORE,
  CYBER_WARN_SCORE,
  SOUND_ACTIVE_DB,
  SOUND_ALERT_DB,
  TEMP_CRITICAL_C,
} from './constants';

export type Tone = 'emerald' | 'amber' | 'ruby' | 'cyan' | 'violet' | 'slate';

/** Palette sémantique du NOC. */
export const HEX: Record<Tone, string> = {
  emerald: '#10B981',
  amber: '#F59E0B',
  ruby: '#F43F5E',
  cyan: '#38BDF8',
  violet: '#A78BFA',
  slate: '#94A3B8',
};

/** Classes de texte sémantiques (littérales pour la compilation Tailwind). */
export const TONE_TEXT: Record<Tone, string> = {
  emerald: 'text-emerald-300',
  amber: 'text-amber-300',
  ruby: 'text-rose-300',
  cyan: 'text-sky-300',
  violet: 'text-violet-300',
  slate: 'text-slate-300',
};

export function isNum(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function santeTone(value: number | null | undefined): Tone {
  const v = isNum(value) ? value : 0;
  if (v >= 70) return 'emerald';
  if (v >= 40) return 'amber';
  return 'ruby';
}

export function santeColor(value: number | null | undefined): string {
  return HEX[santeTone(value)];
}

export function tempTone(temp: number | null | undefined): Tone {
  if (!isNum(temp)) return 'slate';
  if (temp >= TEMP_CRITICAL_C - 5) return 'ruby';
  if (temp >= 55) return 'amber';
  return 'emerald';
}

export function soundTone(db: number | null | undefined): Tone {
  if (!isNum(db)) return 'slate';
  if (db >= SOUND_ALERT_DB) return 'ruby';
  if (db >= SOUND_ACTIVE_DB) return 'amber';
  return 'emerald';
}

export function cyberTone(score: number | null | undefined): Tone {
  if (!isNum(score)) return 'slate';
  if (score >= CYBER_ALERT_SCORE) return 'ruby';
  if (score >= CYBER_WARN_SCORE) return 'amber';
  return 'emerald';
}

export function cyberLabel(score: number | null | undefined): string {
  if (!isNum(score)) return 'Indéterminé';
  if (score >= CYBER_ALERT_SCORE) return 'Risque élevé';
  if (score >= CYBER_WARN_SCORE) return 'Risque modéré';
  return 'Risque faible';
}

export function etatTone(code: number | null | undefined): Tone {
  if (code === 2) return 'ruby';
  if (code === 1) return 'amber';
  if (code === 0) return 'emerald';
  return 'slate';
}

export function etatLabel(code: number | null | undefined, texte?: string | null): string {
  if (texte && texte.trim().length > 0) return texte;
  if (code === 0) return 'Normal';
  if (code === 1) return 'Vigilance';
  if (code === 2) return 'Alerte Critique';
  return 'Inconnu';
}

export const SCENARIO_LABELS: Record<string, string> = {
  normal: 'Normal',
  panne_thermique: 'Panne thermique',
  usure_ventilateur: 'Usure ventilateur',
  saturation_stockage: 'Saturation stockage',
  cyber_minage: 'Cyber · Minage caché',
  cyber_ddos: 'Cyber · DDoS',
  cyber_ssh: 'Cyber · Force brute SSH',
  cyber_bruteforce: 'Cyber · Force brute SSH',
  force_brute_ssh: 'Cyber · Force brute SSH',
};

export function scenarioLabel(scenario: string | null | undefined): string {
  if (!scenario) return 'Inconnu';
  const key = scenario.toLowerCase();
  if (SCENARIO_LABELS[key]) return SCENARIO_LABELS[key];
  if (key.includes('minage')) return 'Cyber · Minage caché';
  if (key.includes('ddos')) return 'Cyber · DDoS';
  if (key.includes('ssh') || key.includes('brute')) return 'Cyber · Force brute SSH';
  if (key.includes('ventilateur') || key.includes('usure')) return 'Usure ventilateur';
  if (key.includes('thermiq')) return 'Panne thermique';
  if (key.includes('stockage') || key.includes('datastore')) return 'Saturation stockage';
  return scenario;
}

export function scenarioTone(scenario: string | null | undefined): Tone {
  const s = (scenario ?? '').toLowerCase();
  if (s === 'normal' || s === '') return s === 'normal' ? 'emerald' : 'slate';
  if (s.startsWith('cyber') || s.includes('ssh') || s.includes('brute') || s.includes('minage') || s.includes('ddos')) {
    return 'ruby';
  }
  return 'amber';
}

export function soundStatutTone(statut: string | null | undefined): Tone {
  const s = (statut ?? '').toUpperCase();
  if (s === 'ALERTE') return 'ruby';
  if (s === 'ACTIF') return 'amber';
  if (s === 'CALME') return 'emerald';
  return 'slate';
}

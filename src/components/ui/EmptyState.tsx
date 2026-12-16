'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Copy,
  Database,
  ExternalLink,
  Radio,
  Radar,
} from 'lucide-react';
import { CREATE_ETAT_COURANT_SQL } from '@/lib/schemaSql';
import { SUPABASE_PROJECT_REF } from '@/lib/supabase';
import { StatusPill } from './StatusPill';

interface EmptyStateProps {
  tableMissing?: boolean;
}

const STEPS: Array<{ title: string; detail: string }> = [
  {
    title: 'Ouvrir MATLAB',
    detail: 'Sur le PC de calcul, placer le dossier du projet CRI dans le chemin MATLAB.',
  },
  {
    title: 'Lancer DashboardServeurCRI',
    detail:
      'Le script rejoue la télémétrie serveur, fusionne le son ESP32 et met à jour la ligne unique etat_courant_cri (UPSERT).',
  },
  {
    title: 'Observer en direct',
    detail:
      'Cette page lit etat_courant_cri toutes les 1,2 s (+ Supabase Realtime) et l’historique toutes les 5 s dès la première ligne écrite.',
  },
];

/** Écran d'attente élégant lorsque etat_courant_cri est vide ou absente. */
export function EmptyState({ tableMissing = false }: EmptyStateProps) {
  const [copied, setCopied] = useState(false);
  const sqlEditorUrl = `https://supabase.com/dashboard/project/${SUPABASE_PROJECT_REF}/sql/new`;

  const copySql = async () => {
    try {
      await navigator.clipboard.writeText(CREATE_ETAT_COURANT_SQL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Presse-papiers indisponible : l'utilisateur peut sélectionner le script ci-dessous.
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/75 p-6 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07),0_18px_40px_-12px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:p-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 h-72 w-[520px] -translate-x-1/2 rounded-full bg-sky-500/10 blur-3xl"
      />
      <div className="relative mx-auto flex max-w-3xl flex-col items-center text-center">
        <div className="relative grid h-20 w-20 place-items-center">
          <span className="absolute inset-0 rounded-full border border-sky-400/20 animate-ping-slow" />
          <span className="absolute inset-2 rounded-full border border-sky-400/20" />
          <span className="absolute inset-4 rounded-full border border-sky-400/30 bg-sky-500/10" />
          <Radar className="relative h-7 w-7 text-sky-300" />
        </div>

        <div className="mt-5">
          <StatusPill tone={tableMissing ? 'amber' : 'cyan'} dot pulse>
            {tableMissing ? 'Table Supabase manquante' : 'En attente du flux MATLAB'}
          </StatusPill>
        </div>

        <h2 className="mt-4 text-balance text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
          {tableMissing
            ? 'La table etat_courant_cri est introuvable'
            : 'En attente du premier relevé MATLAB'}
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
          {tableMissing
            ? 'La table etat_courant_cri n’est pas accessible dans Supabase. Créez-la une seule fois avec le script SQL ci-dessous, puis lancez DashboardServeurCRI dans MATLAB.'
            : 'Le tableau de bord attend la ligne unique écrite par MATLAB. Dès que etat_courant_cri (id = 1) est mise à jour, les indicateurs apparaissent automatiquement.'}
        </p>

        <ol className="mt-8 grid w-full gap-3 text-left sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="flex flex-col rounded-xl border border-slate-800/80 bg-slate-950/50 p-4"
            >
              <span className="num inline-grid h-6 w-6 place-items-center rounded-md border border-sky-400/30 bg-sky-500/10 text-[11px] font-semibold text-sky-300">
                {index + 1}
              </span>
              <p className="mt-2.5 text-sm font-semibold text-slate-100">{step.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{step.detail}</p>
              {index === 1 && (
                <code className="num mt-2.5 block rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-2 text-[11px] text-emerald-300">
                  &gt;&gt; DashboardServeurCRI
                </code>
              )}
            </li>
          ))}
        </ol>

        {tableMissing && (
          <div className="mt-6 w-full rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-4 text-left">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-amber-200">
                    Exécutez le script SQL dans le Supabase SQL Editor.
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-100/70">
                    Il crée la table <code className="num">etat_courant_cri</code> et ses règles
                    d’accès public (lecture, insertion, mise à jour pour l’UPSERT MATLAB). La page
                    se connecte ensuite automatiquement, sans rechargement.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={sqlEditorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-500/25"
                >
                  Ouvrir le SQL Editor
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={copySql}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? 'SQL copié' : 'Copier le SQL'}
                </button>
              </div>
            </div>
            <details className="group mt-3">
              <summary className="cursor-pointer select-none text-xs font-medium text-amber-200/80 transition-colors hover:text-amber-100">
                Afficher le script SQL complet
              </summary>
              <pre className="num mt-2 max-h-72 overflow-auto rounded-lg border border-slate-800 bg-slate-950/85 p-3 text-[11px] leading-relaxed text-slate-300">
                {CREATE_ETAT_COURANT_SQL}
              </pre>
            </details>
          </div>
        )}

        <Link
          href="/acoustique"
          className="mt-8 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-4 py-2 text-xs font-medium text-violet-200 transition-colors hover:bg-violet-500/20"
        >
          <Radio className="h-3.5 w-3.5" />
          Le capteur acoustique ESP32 reste consultable en direct
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </motion.div>
  );
}

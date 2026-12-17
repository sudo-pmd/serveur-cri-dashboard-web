'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  GraduationCap,
  HelpCircle,
  QrCode,
  Server,
  ShieldAlert,
  Volume2,
  X,
  type LucideIcon,
} from 'lucide-react';

interface GuideSection {
  icon: LucideIcon;
  title: string;
  lines: string[];
}

const SECTIONS: GuideSection[] = [
  {
    icon: Activity,
    title: 'Supervision — vue d’ensemble',
    lines: [
      'La bannière en haut indique l’état du serveur : NORMAL (vert), VIGILANCE (ambre) ou ALERTE CRITIQUE (rubis). Elle affiche aussi le scénario actif et la cause probable.',
      'Les 5 cartes résument l’essentiel : Puissance (W) et CPU (GHz), Température (°C) et Ventilateur (%), Son ESP32 (dB), Indice de santé (%) et RUL globale (minutes restantes ou « Stable »).',
      'Les deux graphiques montrent le score de Mahalanobis face à son seuil d’alarme, puis la température comparée au niveau sonore.',
      'Le tableau du bas liste les 8 derniers points archivés.',
    ],
  },
  {
    icon: Server,
    title: 'Le serveur en direct',
    lines: [
      'La façade montre le bouton Power, les voyants Santé, Réseau et UID, les 8 baies disque et la jauge Datastore.',
      'L’intérieur montre les 3 ventilateurs, les flux d’air (cyan frais → ambre → corail), les CPU et les barrettes mémoire ; le bloc arrière montre le processeur, la puissance et les alims.',
      'Le module Micro ESP32 reste actif même quand le serveur est déconnecté. En haut, le bouton segmenté « Live BDD | CSV calé sur l’heure » change de mode.',
      'En mode CSV calé sur l’heure, la carte « Détails » affiche la date et l’heure du relevé rejoué, avec l’écart par rapport à la date d’aujourd’hui (Aujourd’hui, Hier, il y a N jours…).',
      'En mode Live BDD, la page montre les dernières mesures live (table mesures_serveur_live_cri). S’il n’y en a aucune pour le moment, un message l’indique. Si la commande MATLAB n’est pas disponible, la bascule reste possible localement dans l’interface (badge « Bascule locale »).',
      'Survolez un élément pour son détail ; cliquez dessus pour ouvrir le panneau d’inspection en dessous.',
    ],
  },
  {
    icon: Clock,
    title: 'Prédiction & RUL',
    lines: [
      'La grande jauge donne l’indice de santé de 0 à 100 %.',
      'Trois cartes estiment la durée de vie résiduelle (RUL) : système thermique (seuil 65 °C), espace de stockage (alerte préventive sous 10 % libre) et mémoire avec le swap.',
      '« Stable (> 24 h) » signifie qu’aucune panne n’est projetée dans les 24 prochaines heures.',
      'La courbe de projection prolonge la tendance de la température jusqu’au seuil critique de 65 °C.',
    ],
  },
  {
    icon: Volume2,
    title: 'Acoustique ESP32',
    lines: [
      'Le vu-mètre couvre 38 à 65 dB : zone calme sous 49 dB, activité entre 49 et 60 dB, alerte au-delà de 60 dB.',
      'La crête indique le niveau maximal récent. Le statut (CALME, ACTIF, ALERTE) est celui transmis par le capteur.',
      'Le nuage ventilateur × bruit aide à repérer l’usure d’un roulement : un bruit qui monte avec le régime du ventilateur est suspect.',
    ],
  },
  {
    icon: ShieldAlert,
    title: 'Cybersécurité',
    lines: [
      'Trois vecteurs sont surveillés : minage CPU caché (CPU vs puissance), saturation réseau DDoS (débit entrant) et force brute SSH (échecs par minute).',
      'Le score cybersécurité est un Z-score MATLAB : vigilance dès 2,0, alerte dès 3,5.',
      'Le journal peut être filtré, recherché, puis exporté en CSV pour le rapport.',
    ],
  },
  {
    icon: BarChart3,
    title: 'Benchmark & méthode',
    lines: [
      'Le tableau compare trois modèles de détection (Mahalanobis, auto-encodeur PCA, distance euclidienne Z) : avance avant panne, détection, faux positifs, AUC et temps de calcul.',
      'Le graphique en barres permet de comparer une métrique à la fois.',
      'Le schéma ESP32 → Supabase ↔ MATLAB → Vercel présente la chaîne complète : cliquez sur une étape pour voir son détail et ses formules.',
    ],
  },
  {
    icon: QrCode,
    title: 'Lire sur téléphone',
    lines: [
      'Le bouton « QR Code Mobile », en haut à droite, affiche un QR Code de la page courante.',
      'Scannez-le avec l’appareil photo du téléphone pour ouvrir la même page en direct.',
    ],
  },
];

interface HelpDrawerProps {
  open: boolean;
  onClose: () => void;
}

/** Tiroir latéral « Aide » : guide de lecture du site, accessible depuis toutes les pages. */
export function HelpDrawer({ open, onClose }: HelpDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="help-wrap"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[70]"
        >
          <div
            className="absolute inset-0 bg-black/65 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Guide d’utilisation"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 340, damping: 36 }}
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-slate-800/80 bg-[#070C17]/95 shadow-[-24px_0_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800/70 px-5 py-4">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-sky-400/30 bg-sky-500/10 text-sky-300">
                  <HelpCircle className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-400/90">
                    Aide
                  </p>
                  <h2 className="mt-0.5 text-sm font-bold leading-snug tracking-tight text-slate-50">
                    Guide d’utilisation
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer l’aide"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-800 bg-slate-900/80 text-slate-300 transition-colors hover:border-sky-400/40 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
              <p className="text-[13px] leading-relaxed text-slate-300">
                « Un serveur sous surveillance » suit en direct le serveur du CRI : il détecte les
                anomalies, estime la panne à venir et signale les activités suspectes. Voici comment
                lire chaque page.
              </p>

              <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5 text-xs leading-relaxed text-slate-400">
                <span className="font-semibold text-slate-200">Codes couleur :</span> vert = normal,
                ambre = vigilance, rubis = alerte critique. Le badge de la carte « Son ESP32 » est
                violet.
              </div>

              {SECTIONS.map((section) => {
                const Icon = section.icon;
                return (
                  <section key={section.title}>
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-sky-300" />
                      <h3 className="text-[13px] font-semibold text-slate-100">{section.title}</h3>
                    </div>
                    <ul className="mt-2.5 space-y-2">
                      {section.lines.map((line) => (
                        <li
                          key={line}
                          className="flex items-start gap-2 text-xs leading-relaxed text-slate-400"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300/80" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}

              <section className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 shrink-0 text-sky-300" />
                  <h3 className="text-[13px] font-semibold text-slate-100">À propos</h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  Projet de supervision prédictive et de sécurité du serveur du CRI, réalisé à
                  l’École Polytechnique de Thiès (EPT), Sénégal. « Un serveur sous surveillance »
                  est le cri de l’EPT.
                </p>
              </section>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

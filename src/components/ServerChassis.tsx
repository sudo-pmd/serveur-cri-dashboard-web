'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, Maximize2, Mic, Minimize2 } from 'lucide-react';
import { StatusPill } from '@/components/ui/StatusPill';
import { useTelemetry } from '@/hooks/useTelemetry';
import { cn } from '@/lib/cn';
import { SOUND_ACTIVE_DB, SOUND_ALERT_DB } from '@/lib/constants';
import { chassisOf, diskFreePct, rulValues, snapshotTime } from '@/lib/derive';
import {
  clamp,
  fmt,
  fmtInt,
  formatDate,
  formatRelativeDayClock,
  parseDate,
} from '@/lib/format';
import { HEX, etatTone, isNum, type Tone } from '@/lib/theme';

export type ChassisVariant = 'full' | 'compact';

interface ServerChassisProps {
  variant?: ChassisVariant;
  selected?: string | null;
  onSelect?: (part: string) => void;
}

interface Hotspot {
  name: string;
  value: string;
  status: string;
  tone: Tone;
  source: string;
}

const OFF = '#475569';
const LED = {
  emerald: '#34d399',
  amber: '#f59e0b',
  ruby: '#f43f5e',
  cyan: '#38bdf8',
  violet: '#a78bfa',
  slate: '#64748b',
} as const;

const PART_ORDER = [
  'power',
  'sante',
  'reseau',
  'uid',
  'baie1',
  'baie2',
  'baie3',
  'baie4',
  'baie5',
  'baie6',
  'baie7',
  'baie8',
  'fan',
  'cpu1',
  'cpu2',
  'dimm',
  'processeur',
  'puissance',
  'alim1',
  'alim2',
];

function glowId(tone: Tone): string {
  return `url(#glow-${tone})`;
}

function ledColor(tone: Tone | 'off'): string {
  return tone === 'off' ? OFF : LED[tone];
}

const cssVars = (vars: Record<string, string>): CSSProperties => vars as CSSProperties;

/* ------------------------------------------------------------------ */
/* Définitions SVG partagées                                          */
/* ------------------------------------------------------------------ */

function SceneDefs() {
  return (
    <defs>
      <linearGradient id="rack-ear" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#202938" />
        <stop offset="100%" stopColor="#0e141f" />
      </linearGradient>
      <linearGradient id="chassis-shell" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#151c29" />
        <stop offset="100%" stopColor="#090e17" />
      </linearGradient>
      <linearGradient id="card-dark" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#171f2e" />
        <stop offset="100%" stopColor="#0f1520" />
      </linearGradient>
      <linearGradient id="pcb-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#103f30" />
        <stop offset="50%" stopColor="#0a281e" />
        <stop offset="100%" stopColor="#061b14" />
      </linearGradient>
      <linearGradient id="blade-grad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#cbd5e1" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
      <radialGradient id="hub-grad" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#94a3b8" />
        <stop offset="100%" stopColor="#1e293b" />
      </radialGradient>
      {(['emerald', 'amber', 'ruby', 'cyan', 'violet'] as Tone[]).map((tone) => (
        <filter
          key={tone}
          id={`glow-${tone}`}
          x="-120%"
          y="-120%"
          width="340%"
          height="340%"
        >
          <feGaussianBlur stdDeviation="3.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      ))}
      <pattern id="intake-holes" width="10" height="10" patternUnits="userSpaceOnUse">
        <circle cx="5" cy="5" r="1.7" fill="#050912" />
      </pattern>
      <pattern id="pcb-traces" width="48" height="48" patternUnits="userSpaceOnUse">
        <path
          d="M0 12h20l6 6h22M8 0v24h14l6 6M0 36h30l8-8h10M36 0v16l8 8v24"
          fill="none"
          stroke="#34d399"
          strokeWidth="1"
          opacity="0.10"
        />
      </pattern>
    </defs>
  );
}

/* ------------------------------------------------------------------ */
/* Carte satellite Micro ESP32                                        */
/* ------------------------------------------------------------------ */

function MicroCard({ compact }: { compact?: boolean }) {
  const { latestSound, espOnline } = useTelemetry();
  const db = latestSound?.son_db ?? null;
  const statut =
    latestSound?.statut ??
    (isNum(db)
      ? db >= SOUND_ALERT_DB
        ? 'ALERTE'
        : db >= SOUND_ACTIVE_DB
          ? 'ACTIF'
          : 'CALME'
      : null);
  const tone: Tone =
    statut === 'ALERTE' ? 'ruby' : statut === 'ACTIF' ? 'amber' : statut === 'CALME' ? 'emerald' : 'slate';
  const waveColor = db !== null && db >= SOUND_ALERT_DB ? '#fb7185' : '#a78bfa';
  const wavePeriod = `${clamp(0.55, 2.2 - ((db ?? 40) - 35) / 22, 2.2)}s`;

  return (
    <div
      className={cn(
        'rounded-xl border border-violet-400/40 bg-[#0d1222]/95 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl',
        compact ? 'w-full max-w-[260px] p-2.5' : 'p-3',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-violet-300">
          <Mic className="h-3.5 w-3.5" />
          Micro ESP32
        </span>
        <span
          className={cn(
            'num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em]',
            espOnline
              ? 'border-violet-400/50 bg-violet-500/15 text-violet-200'
              : 'border-slate-600/60 bg-slate-800/70 text-slate-400',
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              espOnline ? 'animate-pulse bg-violet-300' : 'bg-slate-500',
            )}
          />
          {espOnline ? 'LIVE' : 'ARCHIVE'}
        </span>
      </div>

      <div className="mt-2 flex items-center gap-3">
        <svg viewBox="0 0 64 56" className="h-[52px] w-[64px] shrink-0" aria-hidden="true">
          {[8, 15, 22].map((r, i) => (
            <circle
              key={r}
              cx="32"
              cy="28"
              r={r}
              fill="none"
              stroke={waveColor}
              strokeWidth="1.4"
              className="sound-wave"
              style={{ animationDelay: `${-i * 0.45}s`, ['--wave-period' as string]: wavePeriod } as CSSProperties}
            />
          ))}
          <circle cx="32" cy="28" r="11" fill="#1e1b4b" stroke="#a78bfa" strokeWidth="1.4" />
          <path
            d="M32 21a3 3 0 0 0-3 3v3a3 3 0 0 0 6 0v-3a3 3 0 0 0-3-3Zm-6.5 6.5a6.5 6.5 0 0 0 13 0M32 34v4m-3.5 0h7"
            fill="none"
            stroke="#ddd6fe"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
        <div className="min-w-0">
          <p className="num text-[26px] font-semibold leading-none tracking-tight text-slate-50">
            {fmt(db, 1)}
            <span className="ml-1 text-xs font-medium text-slate-400">dB</span>
          </p>
          <div className="mt-1.5">
            <StatusPill tone={tone} dot pulse={statut === 'ALERTE'}>
              {statut ?? '—'}
            </StatusPill>
          </div>
        </div>
      </div>
      <p className="mt-2 text-[10px] leading-snug text-slate-500">
        Capteur indépendant : reste actif même serveur déconnecté.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Composant principal                                                */
/* ------------------------------------------------------------------ */

export function ServerChassis({ variant = 'full', selected = null, onSelect }: ServerChassisProps) {
  const t = useTelemetry();
  const {
    snapshot,
    serverConnected,
    dataMode,
    tempsRelatifLabel,
    pcOnline,
    latestSound,
    latestLive,
    liveLoading,
    now,
  } = t;
  const wrapRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const isRejeu = dataMode === 'rejeu_reel';
  const replayTs = snapshotTime(snapshot);
  const liveTs = parseDate(latestLive?.created_at);
  const connected = isRejeu ? serverConnected : Boolean(latestLive);
  const row = isRejeu ? (snapshot?.row ?? null) : (latestLive ?? null);
  const c = connected ? chassisOf(row) : {};
  const scenario = (row?.scenario ?? '').toLowerCase();

  const v = useMemo(
    () => ({
      temp: connected ? (row?.temp_c ?? null) : null,
      cpu: connected ? (row?.cpu_ghz ?? null) : null,
      puissance: connected ? (row?.puissance_w ?? null) : null,
      vent: connected ? (row?.vent_pct ?? null) : null,
      netIn: connected ? (row?.net_mbps ?? null) : null,
      netOut: connected ? (row?.net_out_mbps ?? null) : null,
      disk: connected ? (row?.disk_go ?? null) : null,
      swap: connected ? (row?.ram_swap_mo ?? null) : null,
      sante: connected ? (row?.indice_sante ?? null) : null,
      tempCpu1: connected ? (c.temp_cpu1_c ?? null) : null,
      tempCpu2: connected ? (c.temp_cpu2_c ?? null) : null,
      tempMem: connected ? (c.temp_memoire_max_c ?? null) : null,
      tempAlim: connected ? (c.temp_alim_max_c ?? null) : null,
      tempMax: connected ? (c.temp_max_c ?? null) : null,
      ramPct: connected ? (c.ram_pct ?? null) : null,
      io: connected
        ? (c.disque_lecture_mo_s ?? 0) + (c.disque_ecriture_mo_s ?? 0)
        : 0,
      vms: connected ? (c.vm_allumees ?? null) : null,
      vmTotal: connected ? (c.vm_total ?? null) : null,
      vcpu: connected ? (c.vcpu_actifs ?? null) : null,
      ready: connected ? (c.cpu_ready_pct ?? null) : null,
      alimOk: connected ? (c.alim_ok ?? null) : null,
      alimTotal: connected ? (c.alim_total ?? null) : null,
      alarmes: connected ? (c.alarmes ?? null) : null,
      paquets: connected ? (c.reseau_paquets_perdus ?? null) : null,
      diskPct: connected ? diskFreePct(row?.disk_go, row) : null,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [connected, row],
  );

  const soundDb = latestSound?.son_db ?? null;
  const rulStock = connected ? rulValues(row).stockage : null;
  const rulStockActive = isNum(rulStock) && rulStock >= 0 ? rulStock : null;

  const usureScenario = scenario.includes('ventilateur') || scenario.includes('usure');
  const saturationScenario = scenario.includes('stockage') || scenario.includes('saturation');
  const thermiqueScenario = scenario.includes('thermiq');
  const minageScenario = scenario.includes('minage');
  const ddosScenario = scenario.includes('ddos');

  const wear =
    connected &&
    (usureScenario ||
      (isNum(soundDb) && soundDb >= SOUND_ALERT_DB && (v.vent ?? 0) < 60));

  // --- Couleurs dérivées ---
  const etatCode = connected ? (row?.etat_code ?? null) : null;
  const powerTone: Tone | 'off' = !connected
    ? 'off'
    : etatCode === 2
      ? 'ruby'
      : etatCode === 1
        ? 'amber'
        : 'emerald';
  const powerColor = ledColor(powerTone);

  const santeToneVal: Tone | 'off' =
    !connected || v.sante === null
      ? 'off'
      : v.sante >= 75
        ? 'emerald'
        : v.sante >= 40
          ? 'amber'
          : 'ruby';
  const reseauTone: Tone | 'off' =
    !connected || (v.netIn === null && v.netOut === null)
      ? 'off'
      : ddosScenario || (v.paquets ?? 0) > 0
        ? 'ruby'
        : (v.netIn ?? 0) > 60
          ? 'amber'
          : 'emerald';
  const uidCritical = connected && ((v.alarmes ?? 0) > 0 || etatCode === 2);
  const uidTone: Tone | 'off' = !connected
    ? 'off'
    : uidCritical
      ? 'ruby'
      : selected
        ? 'cyan'
        : 'off';

  const airColor = !connected || v.temp === null
    ? '#64748b'
    : v.temp >= 58 || thermiqueScenario
      ? '#f43f5e'
      : v.temp >= 50
        ? '#f59e0b'
        : v.temp >= 44
          ? '#34d399'
          : '#38bdf8';
  const airOpacity = connected ? 0.9 : 0.22;

  const fanPeriod = `${clamp(0.28, 58 / Math.max(v.vent ?? 8, 8), 4.0).toFixed(2)}s`;
  const airPeriod = `${clamp(0.4, 3.4 - (v.vent ?? 0) / 35, 3.4).toFixed(2)}s`;
  const netBlink = `${clamp(0.5, 2.4 - ((v.netIn ?? 0) + (v.netOut ?? 0)) / 60, 2.4).toFixed(2)}s`;

  const bayTone: Tone | 'off' = !connected
    ? 'off'
    : (v.temp ?? 0) >= 60 ||
        (rulStockActive !== null && rulStockActive < 30) ||
        saturationScenario
      ? 'ruby'
      : (v.temp ?? 0) >= 50 || rulStockActive !== null
        ? 'amber'
        : 'emerald';
  const baySparkle = `${clamp(0.6, 3 - v.io / 20, 3).toFixed(2)}s`;

  const cpu1Color = !connected || v.tempCpu1 === null
    ? '#64748b'
    : minageScenario && (v.tempCpu1 ?? 0) >= 45
      ? '#f43f5e'
      : v.tempCpu1 >= 60
        ? '#f43f5e'
        : v.tempCpu1 >= 50
          ? '#f59e0b'
          : '#38bdf8';
  const cpu1Glow = connected && minageScenario ? 'amber' : null;

  const dimmTone: Tone | 'off' = !connected || v.ramPct === null
    ? 'off'
    : (v.swap ?? 0) >= 2048
      ? 'ruby'
      : (v.swap ?? 0) >= 1024 || (v.tempMem ?? 0) >= 45
        ? 'amber'
        : 'emerald';
  const dimmColor = ledColor(dimmTone);

  const alim1On = connected && (v.alimTotal ?? 0) >= 1;
  const alim2On = connected && (v.alimTotal ?? 0) >= 2;

  const globalTone: Tone = !connected ? 'slate' : (etatTone(etatCode) as Tone);
  const globalColor = LED[globalTone];

  // --- Tooltips honnêtes ---
  const hotspots: Record<string, Hotspot> = {
    power: {
      name: 'Bouton Power',
      value: !connected
        ? '—'
        : etatCode === 0
          ? 'NORMAL'
          : etatCode === 1
            ? 'VIGILANCE'
            : etatCode === 2
              ? 'ALERTE CRITIQUE'
              : '—',
      status: connected ? 'Bouton d’état du serveur' : 'Serveur déconnecté',
      tone: powerTone === 'off' ? 'slate' : powerTone,
      source: 'etat_code MATLAB (0 normal, 1 vigilance, 2 critique).',
    },
    sante: {
      name: 'LED Santé',
      value: fmt(v.sante, 0) === '—' ? '—' : `${fmtInt(v.sante)} %`,
      status: v.sante === null ? 'Non mesuré' : v.sante >= 75 ? 'Sain' : v.sante >= 40 ? 'À surveiller' : 'Dégradé',
      tone: santeToneVal === 'off' ? 'slate' : santeToneVal,
      source: 'indice_sante MATLAB (0–100).',
    },
    reseau: {
      name: 'LED Réseau',
      value: `${fmt(v.netIn, 2)} / ${fmt(v.netOut, 2)} Mbit/s`,
      status: ddosScenario
        ? 'DDoS détecté'
        : (v.paquets ?? 0) > 0
          ? `${fmtInt(v.paquets)} paquets perdus`
          : 'Trafic nominal',
      tone: reseauTone === 'off' ? 'slate' : reseauTone,
      source: 'net_mbps + net_out_mbps ; clignotement rythmé par le trafic.',
    },
    uid: {
      name: 'LED UID',
      value: `${fmtInt(v.alarmes)} alarme(s)`,
      status: uidCritical ? 'Alarme active' : selected ? 'Composant sélectionné' : 'Éteinte',
      tone: uidTone === 'off' ? 'slate' : uidTone,
      source: 'alarmes de capteurs_chassis ; cyan quand un composant est inspecté.',
    },
    fan: {
      name: 'Ventilateurs V2 · V3 · V4',
      value: `${fmtInt(v.vent)} %`,
      status: wear ? 'Usure / bruit anormal' : connected ? 'Rotation nominale' : 'Arrêtés',
      tone: wear ? 'amber' : connected ? 'emerald' : 'slate',
      source: 'Sonde unique Ventilateur_max_pct pilotant les 3 rotors.',
    },
    cpu1: {
      name: 'CPU 1',
      value: v.tempCpu1 === null ? '—' : `${fmt(v.tempCpu1, 1)} °C`,
      status: minageScenario ? 'Minage suspecté' : v.tempCpu1 === null ? 'Non mesuré' : 'Actif',
      tone: minageScenario ? 'ruby' : v.tempCpu1 === null ? 'slate' : (v.tempCpu1 ?? 0) >= 50 ? 'amber' : 'cyan',
      source: 'capteurs_chassis.temp_cpu1_c.',
    },
    cpu2: {
      name: 'CPU 2',
      value: v.tempCpu2 === null ? '—' : `${fmt(v.tempCpu2, 1)} °C`,
      status: v.tempCpu2 === null ? 'Non mesuré (sonde absente)' : 'Actif',
      tone: v.tempCpu2 === null ? 'slate' : 'cyan',
      source: 'capteurs_chassis.temp_cpu2_c — NaN dans l’export réel.',
    },
    dimm: {
      name: 'Barrettes mémoire (DIMM)',
      value: v.ramPct === null ? '—' : `${fmt(v.ramPct, 1)} %`,
      status:
        dimmTone === 'off'
          ? 'Non mesuré'
          : dimmTone === 'ruby'
            ? 'Swap saturé'
            : dimmTone === 'amber'
              ? 'Pression mémoire'
              : 'Nominal',
      tone: dimmTone === 'off' ? 'slate' : dimmTone,
      source: `capteurs_chassis.ram_pct · swap ${fmt(v.swap, 0)} Mo${
        v.tempMem !== null ? ` · ${fmt(v.tempMem, 1)} °C` : ''
      }.`,
    },
    processeur: {
      name: 'Processeur',
      value: `${fmt(v.cpu, 2)} GHz`,
      status: v.cpu === null ? 'Non mesuré' : 'Charge mesurée',
      tone: v.cpu === null ? 'slate' : 'cyan',
      source: `cpu_ghz (0–6 GHz)${
        v.ready !== null ? ` · CPU ready ${fmt(v.ready, 1)} %` : ''
      }${v.vcpu !== null ? ` · ${fmtInt(v.vcpu)} vCPU` : ''}.`,
    },
    puissance: {
      name: 'Puissance',
      value: `${fmt(v.puissance, 1)} W`,
      status: minageScenario ? 'Consommation anormale' : v.puissance === null ? 'Non mesuré' : 'Nominal',
      tone: minageScenario ? 'amber' : v.puissance === null ? 'slate' : 'amber',
      source:
        v.tempAlim !== null
          ? `Temp. alim ${fmt(v.tempAlim, 1)} °C (temp_alim_max_c).`
          : v.tempMax !== null
            ? `Temp. max ${fmt(v.tempMax, 1)} °C (temp_max_c).`
            : 'Puissance et température max issues de capteurs_chassis.',
    },
    alim1: {
      name: 'Alimentation Alim 1',
      value: v.alimOk !== null ? `${fmtInt(v.alimOk)}/${fmtInt(v.alimTotal)} alimentation(s) OK` : '—',
      status: alim1On ? 'Active' : 'Non mesurée',
      tone: alim1On ? 'emerald' : 'slate',
      source: 'Puissance individuelle Alim1_W non mesurée par la sonde actuelle.',
    },
    alim2: {
      name: 'Alimentation Alim 2',
      value: v.alimOk !== null ? `${fmtInt(v.alimOk)}/${fmtInt(v.alimTotal)} alimentation(s) OK` : '—',
      status: alim2On ? 'Active' : 'Non mesurée / absente',
      tone: alim2On ? 'emerald' : 'slate',
      source: 'Puissance individuelle Alim2_W non mesurée par la sonde actuelle.',
    },
    micro: {
      name: 'Micro ESP32',
      value: `${fmt(soundDb, 1)} dB`,
      status: latestSound?.statut ?? (t.espOnline ? 'ACTIF' : 'ARCHIVE'),
      tone: soundDb !== null && soundDb >= SOUND_ALERT_DB ? 'ruby' : soundDb !== null && soundDb >= SOUND_ACTIVE_DB ? 'amber' : 'violet',
      source: 'mesures_son_cri (1 mesure / 2 s) — indépendant du PC MATLAB.',
    },
  };
  for (let i = 1; i <= 8; i += 1) {
    const key = `baie${i}`;
    const tone = bayTone === 'off' ? 'slate' : bayTone;
    hotspots[key] = {
      name: `Baie disque ${i}`,
      value:
        bayTone === 'off'
          ? '—'
          : `${fmt(v.disk, 0)} Go libres (${fmt(v.diskPct, 1)} %)`,
      status:
        bayTone === 'off'
          ? 'Non mesuré'
          : bayTone === 'ruby'
            ? 'Saturation / alerte'
            : bayTone === 'amber'
              ? 'Attention'
              : 'Nominal',
      tone,
      source:
        'Indicateur agrégé (température et I/O globales du contrôleur stockage) — pas de sonde SMART individuelle par baie dans l’export.',
    };
  }

  const place = (event: ReactMouseEvent) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: clamp(event.clientX - rect.left, 130, Math.max(130, rect.width - 130)),
      y: Math.max(150, event.clientY - rect.top),
    };
  };
  const bind = (id: string) => ({
    onMouseEnter: (event: ReactMouseEvent) => {
      setTip({ id, ...place(event) });
    },
    onMouseMove: (event: ReactMouseEvent) => {
      setTip((prev) => (prev ? { id: prev.id, ...place(event) } : prev));
    },
    onMouseLeave: () => setTip(null),
    onClick:
      variant === 'full' && onSelect
        ? () => onSelect(id)
        : undefined,
    style: { cursor: variant === 'full' && onSelect ? 'pointer' : 'default' } as CSSProperties,
  });

  const toggleFullscreen = async () => {
    try {
      const el = wrapRef.current?.closest('[data-chassis-root]') as HTMLElement | null;
      const target = el ?? wrapRef.current;
      if (!document.fullscreenElement) {
        await target?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      /* API plein écran indisponible */
    }
  };

  // Synchronise l'état du bouton avec l'API plein écran.
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const subtitleRejeu =
    replayTs !== null
      ? `CSV calé sur l’heure · relevé ${formatRelativeDayClock(replayTs, now)} (${formatDate(replayTs)}${
          tempsRelatifLabel ? ` · ${tempsRelatifLabel}` : ''
        })`
      : `CSV calé sur l’heure${tempsRelatifLabel ? ` · ${tempsRelatifLabel}` : ''}`;
  const subtitleLive =
    liveTs !== null
      ? `Live BDD · dernière mesure ${formatRelativeDayClock(liveTs, now)} (${formatDate(liveTs)})`
      : liveLoading
        ? 'Live BDD · chargement des mesures…'
        : 'Live BDD · aucune mesure live pour le moment';

  const selectedBox: Record<string, { x: number; y: number; w: number; h: number }> = {
    power: { x: 74, y: 56, w: 56, h: 56 },
    sante: { x: 154, y: 65, w: 24, h: 24 },
    reseau: { x: 214, y: 65, w: 24, h: 24 },
    uid: { x: 274, y: 65, w: 24, h: 24 },
    fan: { x: 372, y: 72, w: 96, h: 276 },
    cpu1: { x: 526, y: 92, w: 158, h: 108 },
    cpu2: { x: 526, y: 222, w: 158, h: 108 },
    dimm: { x: 720, y: 76, w: 130, h: 264 },
    processeur: { x: 922, y: 52, w: 180, h: 68 },
    puissance: { x: 922, y: 128, w: 180, h: 78 },
    alim1: { x: 922, y: 218, w: 180, h: 72 },
    alim2: { x: 922, y: 300, w: 180, h: 72 },
  };
  for (let i = 1; i <= 8; i += 1) {
    const col = i % 2 === 1 ? 0 : 1;
    const rowIdx = Math.floor((i - 1) / 2);
    selectedBox[`baie${i}`] = { x: (col === 0 ? 72 : 206) - 3, y: 132 + rowIdx * 44 - 3, w: 124, h: 42 };
  }

  /* ---------------- Scène SVG ---------------- */

  const renderScene = (zone: 'all' | 'facade' | 'interior') => (
    <>
      {zone === 'all' && (
        <g>
          {/* Oreilles de rack 19" */}
          {[20, 1118].map((x) => (
            <g key={x}>
              <rect x={x} y={20} width={22} height={380} rx={6} fill="url(#rack-ear)" stroke="#2a3447" />
              {[74, 156, 238, 320].map((sy) => (
                <rect key={sy} x={x + 7} y={sy} width={8} height={38} rx={4} fill="#070b12" />
              ))}
              {[58, 362].map((sy) => (
                <g key={sy}>
                  <circle cx={x + 11} cy={sy} r={4.5} fill="#3a465b" stroke="#0b111c" strokeWidth={1} />
                  <circle cx={x + 11} cy={sy} r={2} fill="#1e293b" />
                </g>
              ))}
            </g>
          ))}
          {/* Cadre du châssis */}
          <rect x={44} y={26} width={1072} height={368} rx={14} fill="url(#chassis-shell)" stroke="#2a3447" strokeWidth={1.5} />
          <path d="M 62 27.5 H 1100" stroke="#ffffff" strokeOpacity={0.09} strokeWidth={1.5} fill="none" />
        </g>
      )}

      {/* ---------- ZONE 1 : FAÇADE AVANT ---------- */}
      {(zone === 'all' || zone === 'facade') && (
        <g>
          <rect x={58} y={42} width={280} height={336} rx={12} fill="#101622" stroke="#2b3648" />

          {/* Bandeau Power & LEDs */}
          <rect x={68} y={54} width={260} height={64} rx={8} fill="#0b111c" stroke="#1c2637" />

          {/* Bouton Power */}
          <g {...bind('power')}>
            {connected && (
              <circle cx={102} cy={84} r={30} fill={powerColor} opacity={0.18} filter={glowId(powerTone === 'off' ? 'cyan' : powerTone)} />
            )}
            <circle cx={102} cy={84} r={24} fill="url(#card-dark)" stroke="#3b4a61" strokeWidth={2} />
            <circle cx={102} cy={84} r={19} fill="none" stroke={powerColor} strokeOpacity={connected ? 0.95 : 0.5} strokeWidth={1.6} />
            <circle
              cx={102}
              cy={84}
              r={10}
              fill="none"
              stroke={powerColor}
              strokeWidth={2.2}
              strokeLinecap="round"
              className={connected ? (etatCode === 1 ? 'led-breathe' : etatCode === 2 ? 'led-pulse' : undefined) : undefined}
            />
            <path
              d="M102 77.5v6.5M96.5 80.5a7.5 7.5 0 1 0 11 0"
              fill="none"
              stroke={powerColor}
              strokeWidth={1.9}
              strokeLinecap="round"
              opacity={connected ? 1 : 0.6}
            />
          </g>

          {/* LED Santé */}
          <g {...bind('sante')}>
            <circle cx={166} cy={77} r={7} fill={ledColor(santeToneVal)} opacity={0.3} />
            <circle cx={166} cy={77} r={6.5} fill={ledColor(santeToneVal)} filter={santeToneVal === 'off' ? undefined : glowId(santeToneVal)} />
            <text x={166} y={103} textAnchor="middle" fontSize={11} fill="#94a3b8">Santé</text>
          </g>

          {/* LED Réseau */}
          <g {...bind('reseau')}>
            <circle cx={226} cy={77} r={7} fill={ledColor(reseauTone)} opacity={0.3} />
            <circle cx={226} cy={77} r={6.5} fill={ledColor(reseauTone)} filter={reseauTone === 'off' ? undefined : glowId(reseauTone)}>
              {reseauTone !== 'off' && (
                <animate attributeName="opacity" values="1;0.45;1" dur={netBlink} repeatCount="indefinite" />
              )}
            </circle>
            <text x={226} y={103} textAnchor="middle" fontSize={11} fill="#94a3b8">Réseau</text>
          </g>

          {/* LED UID */}
          <g {...bind('uid')}>
            <circle cx={286} cy={77} r={7} fill={ledColor(uidTone)} opacity={0.3} />
            <circle
              cx={286}
              cy={77}
              r={6.5}
              fill={ledColor(uidTone)}
              filter={uidTone === 'off' ? undefined : glowId(uidTone)}
              className={uidCritical ? 'led-pulse' : undefined}
            >
              {uidCritical && <animate attributeName="opacity" values="1;0.3;1" dur="0.9s" repeatCount="indefinite" />}
            </circle>
            <text x={286} y={103} textAnchor="middle" fontSize={11} fill="#94a3b8">UID</text>
          </g>

          {/* 8 baies de stockage */}
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
            const col = n % 2 === 1 ? 0 : 1;
            const rowIdx = Math.floor((n - 1) / 2);
            const x = col === 0 ? 72 : 206;
            const y = 132 + rowIdx * 44;
            const color = ledColor(bayTone);
            return (
              <g key={n} {...bind(`baie${n}`)}>
                <rect x={x} y={y} width={118} height={36} rx={6} fill="#19202e" stroke="#334155" />
                <rect x={x + 4} y={y + 8} width={6} height={20} rx={2} fill="#2a3445" stroke="#3d4a5f" strokeWidth={0.6} />
                <circle cx={x + 18} cy={y + 18} r={4.2} fill={color} filter={bayTone === 'off' ? undefined : glowId(bayTone === 'ruby' ? 'ruby' : bayTone === 'amber' ? 'amber' : 'emerald')}>
                  {bayTone === 'ruby' && <animate attributeName="opacity" values="1;0.3;1" dur="0.9s" repeatCount="indefinite" />}
                  {bayTone === 'emerald' && <animate attributeName="opacity" values="1;0.55;1" dur={baySparkle} repeatCount="indefinite" />}
                </circle>
                {[0, 1, 2, 3].map((k) => (
                  <rect key={k} x={x + 28 + k * 5} y={y + 9} width={2} height={18} rx={1} fill="#0b111c" />
                ))}
                <text x={x + 112} y={y + 21.5} textAnchor="end" fontSize={10} fill="#94a3b8" fontFamily="ui-monospace, monospace">
                  baie {n}
                </text>
              </g>
            );
          })}

          {/* Micro-jauge Datastore & VMs */}
          <g>
            <text x={72} y={322} fontSize={10} fill="#94a3b8" fontFamily="ui-monospace, monospace">
              {connected && v.disk !== null
                ? `Datastore : ${fmt(v.disk, 0)} Go (${fmt(v.diskPct, 1)} %)`
                : 'Datastore : —'}
            </text>
            {connected && v.vms !== null && v.vmTotal !== null && (
              <text x={324} y={322} textAnchor="end" fontSize={10} fill="#7dd3fc" fontFamily="ui-monospace, monospace">
                VMs {fmtInt(v.vms)}/{fmtInt(v.vmTotal)}
              </text>
            )}
            <rect x={72} y={328} width={252} height={5} rx={2.5} fill="#0b111c" stroke="#1e293b" strokeWidth={0.6} />
            {v.diskPct !== null && (
              <rect
                x={72}
                y={328}
                width={clamp((v.diskPct / 100) * 252, 3, 252)}
                height={5}
                rx={2.5}
                fill={v.diskPct < 5 ? LED.ruby : v.diskPct < 10 ? LED.amber : LED.emerald}
                opacity={0.9}
              />
            )}
            <rect x={72 + 0.1 * 252} y={326} width={1.2} height={9} fill="#f59e0b" opacity={0.7} />
          </g>

          {/* Grille perforée d'entrée d'air */}
          <rect x={72} y={344} width={252} height={24} rx={4} fill="#070b14" stroke="#1b2434" />
          <rect x={72} y={344} width={252} height={24} rx={4} fill="url(#intake-holes)" />
          {connected && (
            <rect
              x={72}
              y={344}
              width={252}
              height={24}
              rx={4}
              fill="none"
              stroke={airColor}
              strokeOpacity={0.28}
              strokeWidth={1}
            />
          )}

          <text x={198} y={390} textAnchor="middle" fontSize={10} fill="#94a3b8" letterSpacing="2">
            FAÇADE
          </text>
        </g>
      )}

      {/* ---------- ZONE 2 : INTÉRIEUR, CAPOT OUVERT ---------- */}
      {(zone === 'all' || zone === 'interior') && (
        <g>
          <rect x={356} y={42} width={548} height={336} rx={12} fill="#0b1019" stroke="#2b3648" />
          <text x={433} y={58} textAnchor="middle" fontSize={10.5} fill="#cbd5e1" letterSpacing="1.4">
            Ventilateurs
          </text>

          {/* 3 rotors V2, V3, V4 */}
          {[
            { key: 'V2', cy: 118 },
            { key: 'V3', cy: 210 },
            { key: 'V4', cy: 302 },
          ].map((fan) => (
            <g key={fan.key} {...bind('fan')}>
              {wear && (
                <circle
                  cx={420}
                  cy={fan.cy}
                  r={41.5}
                  fill="none"
                  stroke={(v.temp ?? 0) >= 58 ? LED.ruby : LED.amber}
                  strokeWidth={2.4}
                  className="ring-pulse"
                  filter={glowId((v.temp ?? 0) >= 58 ? 'ruby' : 'amber')}
                />
              )}
              <g className={wear ? 'fan-vibrate' : undefined}>
                <circle cx={420} cy={fan.cy} r={44} fill="#1c2432" stroke="#2e3a4d" strokeWidth={1.2} />
                <circle cx={420} cy={fan.cy} r={36} fill="#0a0f18" stroke="#111827" strokeWidth={1.5} />
                <g
                  className={cn('fan-spin', !connected && 'fan-paused')}
                  style={cssVars({ '--fan-period': fanPeriod })}
                >
                  <g transform={`translate(420 ${fan.cy})`}>
                    {Array.from({ length: 7 }, (_, k) => (
                      <path
                        key={k}
                        d="M0 -6 C 10 -10, 18 -26, 6 -34 C 0 -36, -6 -30, -5 -22 C -4 -14, -3 -8, 0 -6 Z"
                        fill="url(#blade-grad)"
                        fillOpacity={connected ? 0.92 : 0.45}
                        stroke="#64748b"
                        strokeWidth={0.5}
                        transform={`rotate(${(k * 360) / 7})`}
                      />
                    ))}
                  </g>
                </g>
                <circle cx={420} cy={fan.cy} r={9} fill="url(#hub-grad)" stroke="#64748b" strokeWidth={0.8} />
                <circle cx={420} cy={fan.cy} r={3} fill="#0f172a" />
              </g>
              <text
                x={420}
                y={fan.cy - 46}
                textAnchor="middle"
                fontSize={9.5}
                fill="#94a3b8"
                fontFamily="ui-monospace, monospace"
              >
                {fan.key} · {connected ? `${fmtInt(v.vent)} %` : '—'}
              </text>
            </g>
          ))}

          {/* Carte mère PCB émeraude */}
          <rect x={506} y={58} width={386} height={300} rx={10} fill="url(#pcb-bg)" stroke="#1f634b" />
          <rect x={506} y={58} width={386} height={300} rx={10} fill="url(#pcb-traces)" />
          {[
            [516, 68],
            [882, 68],
            [516, 348],
            [882, 348],
          ].map(([cx, cy]) => (
            <g key={`${cx}-${cy}`}>
              <circle cx={cx} cy={cy} r={3.2} fill="#0f3d2e" stroke="#1f634b" strokeWidth={0.8} />
              <circle cx={cx} cy={cy} r={1.2} fill="#34d399" opacity={0.5} />
            </g>
          ))}

          {/* 4 couloirs de flux d'air */}
          {[104, 174, 244, 314].map((y) => (
            <g key={y}>
              <path d={`M 502 ${y} H 884`} fill="none" stroke={airColor} strokeOpacity={0.12} strokeWidth={2.4} />
              <path
                d={`M 502 ${y} H 884`}
                fill="none"
                stroke={airColor}
                strokeOpacity={airOpacity}
                strokeWidth={2.6}
                strokeDasharray="10 14"
                strokeLinecap="round"
                className={cn(connected && (v.vent ?? 0) > 0 ? 'air-flow' : undefined)}
                style={cssVars({ '--air-period': airPeriod })}
              />
              <path
                d={`M 886 ${y - 5} L 896 ${y} L 886 ${y + 5}`}
                fill="none"
                stroke={airColor}
                strokeOpacity={connected ? 0.9 : 0.25}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          ))}

          {/* Socket CPU 1 */}
          <g {...bind('cpu1')}>
            {connected && cpu1Glow && (
              <rect x={522} y={88} width={166} height={116} rx={9} fill="none" stroke={LED.amber} strokeWidth={2.4} opacity={0.8} filter={glowId('amber')} className="ring-pulse" />
            )}
            {connected && cpu1Color !== '#64748b' && !cpu1Glow && (
              <rect x={523} y={89} width={164} height={114} rx={8} fill="none" stroke={cpu1Color} strokeOpacity={0.35} strokeWidth={2} />
            )}
            <rect x={526} y={92} width={158} height={108} rx={6} fill="#1d2430" stroke="#334155" />
            {Array.from({ length: 11 }, (_, k) => (
              <rect key={k} x={534 + k * 14.2} y={100} width={3} height={92} rx={1} fill="#2c3648" />
            ))}
            <rect x={562} y={122} width={86} height={48} rx={6} fill="#0f1520" stroke="#334155" />
            <text x={605} y={138} textAnchor="middle" fontSize={10} fill="#cbd5e1" letterSpacing="1">
              CPU 1
            </text>
            <text
              x={605}
              y={160}
              textAnchor="middle"
              fontSize={16}
              fontWeight={600}
              fill={cpu1Color}
              fontFamily="ui-monospace, monospace"
            >
              {v.tempCpu1 === null ? '—' : `${fmt(v.tempCpu1, 1)} °C`}
            </text>
          </g>

          {/* Socket CPU 2 */}
          <g {...bind('cpu2')}>
            <rect x={526} y={222} width={158} height={108} rx={6} fill="#1d2430" stroke="#334155" />
            {Array.from({ length: 11 }, (_, k) => (
              <rect key={k} x={534 + k * 14.2} y={230} width={3} height={92} rx={1} fill="#2c3648" />
            ))}
            <rect x={562} y={252} width={86} height={48} rx={6} fill="#0f1520" stroke="#334155" />
            <text x={605} y={268} textAnchor="middle" fontSize={10} fill="#94a3b8" letterSpacing="1">
              CPU 2
            </text>
            <text
              x={605}
              y={290}
              textAnchor="middle"
              fontSize={16}
              fontWeight={600}
              fill={v.tempCpu2 === null ? '#64748b' : '#38bdf8'}
              fontFamily="ui-monospace, monospace"
            >
              {v.tempCpu2 === null ? '—' : `${fmt(v.tempCpu2, 1)} °C`}
            </text>
          </g>

          {/* 2 bancs de 6 barrettes DIMM */}
          <g {...bind('dimm')}>
            {[80, 220].map((bankY) => (
              <g key={bankY}>
                <rect x={721} y={bankY} width={128} height={116} rx={5} fill="#0d1420" opacity={0.65} stroke="#1e293b" />
                {Array.from({ length: 6 }, (_, k) => {
                  const sx = 726 + k * 19;
                  const sy = bankY + 6;
                  const sh = 104;
                  const fillH = v.ramPct !== null ? clamp((v.ramPct / 100) * sh, 0, sh) : 0;
                  return (
                    <g key={k}>
                      <rect x={sx} y={sy} width={10} height={sh} rx={2} fill="#16202f" stroke="#283548" strokeWidth={0.7} />
                      {v.ramPct !== null && (
                        <rect
                          x={sx + 1}
                          y={sy + sh - fillH + 1}
                          width={8}
                          height={Math.max(fillH - 2, 0)}
                          rx={1.5}
                          fill={dimmColor}
                          opacity={0.85}
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            ))}
            <text x={848} y={350} textAnchor="end" fontSize={9} fill="#64748b">
              barrettes mémoire{v.tempMem !== null ? ` · ${fmt(v.tempMem, 1)} °C` : ''}
            </text>
          </g>

          <text x={630} y={390} textAnchor="middle" fontSize={10} fill="#94a3b8" letterSpacing="1">
            INTÉRIEUR (CAPOT OUVERT) · FLUX D’AIR DE L’AVANT VERS L’ARRIÈRE →
          </text>
        </g>
      )}

      {/* ---------- ZONE 3 : BLOC ARRIÈRE ---------- */}
      {zone === 'all' && (
        <g>
          {/* Processeur */}
          <g {...bind('processeur')}>
            <rect x={922} y={52} width={180} height={68} rx={8} fill="url(#card-dark)" stroke="#2b3648" />
            <text x={934} y={68} fontSize={9.5} fill="#94a3b8">Processeur</text>
            <text x={934} y={90} fontSize={18} fontWeight={600} fill="#e2e8f0" fontFamily="ui-monospace, monospace">
              {v.cpu === null ? '—' : `${fmt(v.cpu, 2)} GHz`}
            </text>
            <rect x={934} y={97} width={156} height={4} rx={2} fill="#0b111c" />
            {v.cpu !== null && (
              <rect x={934} y={97} width={clamp((v.cpu / 6) * 156, 2, 156)} height={4} rx={2} fill={LED.cyan} opacity={0.9} />
            )}
            <text x={934} y={114} fontSize={8} fill="#64748b" fontFamily="ui-monospace, monospace">
              {v.ready !== null || v.vcpu !== null
                ? `ready ${v.ready !== null ? `${fmt(v.ready, 1)} %` : '—'} · ${v.vcpu !== null ? `${fmtInt(v.vcpu)} vCPU` : '— vCPU'}`
                : connected
                  ? 'cpu_ghz'
                  : 'non mesuré'}
            </text>
          </g>

          {/* Puissance */}
          <g {...bind('puissance')}>
            {(minageScenario || thermiqueScenario) && connected && (
              <rect x={922} y={128} width={180} height={78} rx={8} fill="none" stroke={minageScenario ? LED.amber : LED.ruby} strokeWidth={2} filter={glowId(minageScenario ? 'amber' : 'ruby')} className="ring-pulse" />
            )}
            <rect x={922} y={128} width={180} height={78} rx={8} fill="url(#card-dark)" stroke="#2b3648" />
            <text x={934} y={144} fontSize={9.5} fill="#94a3b8">Puissance</text>
            <text
              x={934}
              y={170}
              fontSize={19}
              fontWeight={600}
              fill={minageScenario && connected ? LED.amber : '#fcd34d'}
              fontFamily="ui-monospace, monospace"
            >
              {v.puissance === null ? '—' : `${fmt(v.puissance, 1)} W`}
            </text>
            <text x={934} y={192} fontSize={9} fill="#94a3b8">
              {v.tempAlim !== null
                ? `Temp. alim ${fmt(v.tempAlim, 1)} °C`
                : v.tempMax !== null
                  ? `Temp. max ${fmt(v.tempMax, 1)} °C`
                  : connected
                    ? 'Température max : —'
                    : 'Non mesuré'}
            </text>
          </g>

          {/* Alim 1 & Alim 2 */}
          {[
            { id: 'alim1', label: 'Alim 1', y: 218, on: alim1On },
            { id: 'alim2', label: 'Alim 2', y: 300, on: alim2On },
          ].map((alim) => (
            <g key={alim.id} {...bind(alim.id)}>
              <rect x={922} y={alim.y} width={180} height={72} rx={8} fill="url(#card-dark)" stroke="#2b3648" />
              {Array.from({ length: 6 }, (_, k) => (
                <rect key={k} x={934} y={alim.y + 16 + k * 7} width={28} height={3} rx={1.5} fill="#050912" stroke="#1e293b" strokeWidth={0.5} />
              ))}
              <circle
                cx={1028}
                cy={alim.y + 30}
                r={5.5}
                fill={alim.on ? LED.emerald : '#475569'}
                filter={alim.on ? glowId('emerald') : undefined}
                className={alim.on ? 'led-breathe' : undefined}
              />
              <text x={934} y={alim.y + 68} fontSize={10} fill="#cbd5e1" letterSpacing="0.8">
                {alim.label}
              </text>
              <text x={1090} y={alim.y + 60} textAnchor="end" fontSize={8.5} fill="#94a3b8">
                {v.alimTotal !== null ? `${fmtInt(v.alimOk)}/${fmtInt(v.alimTotal)} OK` : 'non mesuré'}
              </text>
              {!alim.on && connected && (
                <text x={1090} y={alim.y + 68} textAnchor="end" fontSize={7.5} fill="#64748b">
                  non mesurée / absente
                </text>
              )}
            </g>
          ))}
        </g>
      )}
    </>
  );

  const renderSvg = (zone: 'all' | 'facade' | 'interior', viewBox: string, className?: string) => (
    <svg viewBox={viewBox} className={cn('h-auto w-full select-none', className)} role="img" aria-label="Châssis du serveur CRI — vue en coupe">
      <SceneDefs />
      {renderScene(zone)}
      {zone === 'all' && selected && selectedBox[selected] && (
        <rect
          x={selectedBox[selected].x}
          y={selectedBox[selected].y}
          width={selectedBox[selected].w}
          height={selectedBox[selected].h}
          rx={8}
          fill="none"
          stroke={LED.cyan}
          strokeWidth={1.8}
          filter={glowId('cyan')}
          className="pointer-events-none"
        />
      )}
    </svg>
  );

  return (
    <section
      data-chassis-root
      className="relative overflow-hidden rounded-2xl border border-slate-700/70 bg-[#070b14] p-4 shadow-[0_28px_80px_-24px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.06)] sm:p-5"
    >
      {/* Halo ambiant d'arrière-plan reflétant l'état global */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[80%] -translate-x-1/2 rounded-full opacity-25 blur-3xl transition-colors duration-700"
        style={{ backgroundColor: globalColor }}
      />

      <div className="relative" ref={wrapRef}>
        {/* En-tête au-dessus du châssis */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-slate-50">Le serveur en direct</h2>
            <div className="mt-1 min-h-[18px] text-xs text-slate-400">
              {dataMode === 'rejeu_reel' ? (
                <span className="num">{subtitleRejeu}</span>
              ) : liveTs !== null ? (
                <span className="num">{subtitleLive}</span>
              ) : (
                <span className="inline-flex items-center rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-200">
                  {subtitleLive}
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={pcOnline ? 'emerald' : 'ruby'} dot pulse={pcOnline}>
              {pcOnline ? 'MATLAB en ligne' : 'MATLAB hors ligne'}
            </StatusPill>
            {variant === 'full' && (
              <button
                type="button"
                onClick={toggleFullscreen}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-sky-400/40 hover:text-sky-200"
              >
                {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                {fullscreen ? 'Quitter' : 'Plein écran'}
              </button>
            )}
            {variant === 'compact' && (
              <Link
                href="/serveur"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-sky-400/40 hover:text-sky-200"
              >
                Agrandir
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>

        {/* ---------- Variante FULL ---------- */}
        {variant === 'full' && (
          <>
            {/* Desktop / tablette : vue panoramique + module Micro ESP32 en surimpression au-dessus des ventilateurs */}
            <div className="hidden lg:block">
              <div className="relative pt-[112px]">
                <div className="absolute left-[30%] top-0 z-10 w-[248px]" {...bind('micro')}>
                  <MicroCard />
                </div>
                <div
                  aria-hidden="true"
                  className="absolute left-[35.6%] top-[98px] h-[20px] border-l border-dashed border-violet-400/60"
                />
                {renderSvg('all', '0 0 1160 440')}
              </div>
            </div>

            {/* Mobile / petite tablette : empilement Façade → Intérieur → Bloc arrière → Micro ESP32 */}
            <div className="space-y-4 lg:hidden">
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                  1 · Façade avant
                </p>
                <div className="rounded-xl border border-slate-800/70 bg-[#080d17] p-1.5">
                  {renderSvg('facade', '52 34 294 354')}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                  2 · Intérieur (capot ouvert)
                </p>
                <div className="rounded-xl border border-slate-800/70 bg-[#080d17] p-1.5">
                  {renderSvg('interior', '350 34 562 354')}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                  3 · Bloc arrière — calcul, puissance &amp; alims
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['processeur', 'Processeur', v.cpu === null ? '—' : `${fmt(v.cpu, 2)} GHz`, 'text-slate-100', 'cyan'],
                      [
                        'puissance',
                        'Puissance',
                        v.puissance === null ? '—' : `${fmt(v.puissance, 1)} W`,
                        minageScenario && connected ? 'text-amber-300' : 'text-amber-200',
                        'amber',
                      ],
                      ['alim1', 'Alim 1', v.alimOk !== null ? `${fmtInt(v.alimOk)}/${fmtInt(v.alimTotal)} OK` : '—', alim1On ? 'text-emerald-300' : 'text-slate-500', alim1On ? 'emerald' : 'slate'],
                      ['alim2', 'Alim 2', v.alimOk !== null ? `${fmtInt(v.alimOk)}/${fmtInt(v.alimTotal)} OK` : '—', alim2On ? 'text-emerald-300' : 'text-slate-500', alim2On ? 'emerald' : 'slate'],
                    ] as Array<[string, string, string, string, Tone]>
                  ).map(([id, label, value, cls, tone]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelect?.(id)}
                      onMouseEnter={() => setTip({ id, x: 130, y: 150 })}
                      onMouseLeave={() => setTip(null)}
                      className={cn(
                        'rounded-xl border bg-[#0f1520] px-3.5 py-3 text-left transition-colors',
                        selected === id ? 'border-sky-400/60' : 'border-slate-800 hover:border-slate-700',
                      )}
                    >
                      <p className="flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-slate-500">
                        {label}
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: LED[tone] }} />
                      </p>
                      <p className={cn('num mt-1 text-lg font-semibold', cls)}>{value}</p>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                  4 · Module externe Micro ESP32
                </p>
                <div {...bind('micro')}>
                  <MicroCard />
                </div>
              </div>
            </div>
          </>
        )}

        {/* ---------- Variante COMPACT ---------- */}
        {variant === 'compact' && (
          <div>
            {renderSvg('all', '0 0 1160 440')}
            <div className="mt-3 flex justify-end">
              <div {...bind('micro')}>
                <MicroCard compact />
              </div>
            </div>
          </div>
        )}

        {/* Légende inférieure */}
        <div className="mt-4 flex flex-col gap-2 border-t border-slate-800/70 pt-3.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-300">
            {(
              [
                ['normal', LED.emerald],
                ['attention', LED.amber],
                ['alerte', LED.ruby],
                ['non mesuré', '#64748b'],
              ] as Array<[string, string]>
            ).map(([label, color]) => (
              <span key={label} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                {label}
              </span>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Les ventilateurs tournent à la vitesse lue sur <span className="num text-slate-400">Ventilateur_max_pct</span> ;
            les voyants disques et réseau reflètent l’activité mesurée ; les éléments en gris ne
            sont pas exposés par la sonde actuelle. Survolez
            {variant === 'full' ? ' ou cliquez' : ''} sur un élément pour ses détails.
          </p>
        </div>

        {/* Tooltip flottant glassmorphique */}
        {tip && hotspots[tip.id] && (
          <div
            className="pointer-events-none absolute z-30 w-64 -translate-x-1/2 -translate-y-full rounded-xl border border-slate-700/80 bg-[#0b1220]/95 p-3 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.9)] backdrop-blur-xl"
            style={{ left: tip.x, top: tip.y - 10 }}
          >
            {(() => {
              const h = hotspots[tip.id];
              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-slate-100">{h.name}</p>
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: HEX[h.tone] }}
                    />
                  </div>
                  <p className="num mt-1 text-sm font-semibold" style={{ color: HEX[h.tone] }}>
                    {h.value}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-300">{h.status}</p>
                  <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">{h.source}</p>
                </>
              );
            })()}
          </div>
        )}
      </div>
    </section>
  );
}

export { PART_ORDER };

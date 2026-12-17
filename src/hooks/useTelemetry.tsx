'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { FALLBACK_BENCHMARK } from '@/lib/benchmark';
import {
  ESP32_STALE_MS,
  HISTORY_LIMIT,
  PC_STALE_MS,
  POLL_BENCHMARK_MS,
  POLL_ETAT_MS,
  POLL_HISTORY_MS,
  POLL_SOUND_MS,
  SERVER_LIVE_STALE_MS,
  SOUND_PAGE_SIZE,
} from '@/lib/constants';
import { parseDate, soundTimestamp } from '@/lib/format';
import {
  BENCHMARK_TABLE,
  COMMAND_TABLE,
  ETAT_TABLE,
  HISTORY_TABLE,
  SERVER_LIVE_TABLE,
  SOUND_TABLE,
  supabase,
} from '@/lib/supabase';
import type {
  BenchmarkRow,
  EtatCourantRow,
  MetricsSnapshot,
  SoundRow,
  SurveillanceRow,
} from '@/lib/types';

export type DataMode = 'direct' | 'rejeu_reel';

export interface CommandState {
  data_mode: DataMode;
  scenario: string;
  esp32_live: boolean;
  sync_now_token: number;
}

const DEFAULT_COMMAND: CommandState = {
  data_mode: 'direct',
  scenario: 'normal',
  esp32_live: false,
  sync_now_token: 0,
};

interface TelemetryContextValue {
  // Table etat_courant_cri (1 ligne, UPSERT MATLAB) — lue toutes les 1,2 s
  current: EtatCourantRow | null;
  snapshot: MetricsSnapshot | null;
  pcOnline: boolean;
  /** MATLAB déclare le serveur connecté (serveur_connecte !== false, etat_code !== -1) et updated_at frais. */
  serverConnected: boolean;
  lastSyncAt: number | null;
  loading: boolean;
  error: string | null;
  tableMissing: boolean;
  // Historique surveillance_serveur_cri — 60 derniers points (5 s + alertes)
  history: SurveillanceRow[];
  historyLoading: boolean;
  historyError: string | null;
  // Table mesures_son_cri — flux ESP32 toutes les 2 s, dédupliqué par (date, heure)
  sounds: SoundRow[];
  latestSound: SoundRow | null;
  soundLoading: boolean;
  soundError: string | null;
  espOnline: boolean;
  soundDuplicates: number;
  // Table mesures_serveur_live_cri — dernières mesures du mode Live BDD
  liveRows: SurveillanceRow[];
  latestLive: SurveillanceRow | null;
  liveLoading: boolean;
  liveError: string | null;
  liveTableMissing: boolean;
  liveOnline: boolean;
  // Table benchmark_serveur_cri
  benchmark: BenchmarkRow[];
  benchmarkLoading: boolean;
  benchmarkFallback: boolean;
  // Mode & pilotage (commande_serveur_cri, id = 1)
  dataMode: DataMode;
  /** Vrai si le mode affiché a été basculé localement sans confirmation MATLAB. */
  modeOverride: boolean;
  tempsRelatifLabel: string | null;
  esp32Live: boolean;
  command: CommandState;
  commandError: string | null;
  commandPending: boolean;
  sendCommand: (patch: Partial<CommandState>) => Promise<void>;
  setDataMode: (mode: DataMode) => Promise<void>;
  setScenario: (scenario: string) => Promise<void>;
  setEsp32Live: (value: boolean) => Promise<void>;
  syncNow: () => Promise<void>;
  // Contrôles
  autoRefresh: boolean;
  setAutoRefresh: (value: boolean) => void;
  refreshing: boolean;
  refresh: () => void;
  // Horloge partagée (ms)
  now: number;
}

const TelemetryContext = createContext<TelemetryContextValue | null>(null);

function isMissingTableError(error: { code?: string | null; message?: string | null }): boolean {
  const code = error.code ?? '';
  const message = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    message.includes('schema cache') ||
    message.includes('does not exist')
  );
}

function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Erreur réseau inconnue';
}

function soundKey(sound: SoundRow): string {
  if (sound.date && sound.heure) return `${sound.date}|${sound.heure}`;
  return `id:${sound.id}`;
}

/** Déduplique par (date, heure) — en cas de doublon, garde la dernière ligne reçue. */
function dedupeSounds(rows: SoundRow[]): { unique: SoundRow[]; duplicates: number } {
  const map = new Map<string, SoundRow>();
  for (const r of rows) map.set(soundKey(r), r);
  const unique = [...map.values()].sort(
    (a, b) => (soundTimestamp(a) ?? 0) - (soundTimestamp(b) ?? 0),
  );
  return { unique, duplicates: rows.length - unique.length };
}

export function TelemetryProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<EtatCourantRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableMissing, setTableMissing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);

  const [history, setHistory] = useState<SurveillanceRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [sounds, setSounds] = useState<SoundRow[]>([]);
  const [soundLoading, setSoundLoading] = useState(true);
  const [soundError, setSoundError] = useState<string | null>(null);
  const [soundDuplicates, setSoundDuplicates] = useState(0);

  const [liveRows, setLiveRows] = useState<SurveillanceRow[]>([]);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveTableMissing, setLiveTableMissing] = useState(false);

  const [benchmark, setBenchmark] = useState<BenchmarkRow[]>(FALLBACK_BENCHMARK);
  const [benchmarkLoading, setBenchmarkLoading] = useState(true);
  const [benchmarkFallback, setBenchmarkFallback] = useState(true);

  const [command, setCommand] = useState<CommandState>(DEFAULT_COMMAND);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [commandPending, setCommandPending] = useState(false);
  const commandRef = useRef<CommandState>(DEFAULT_COMMAND);
  /** Bascule locale immédiate (le temps que MATLAB confirme, ou si la commande est indisponible). */
  const [localMode, setLocalMode] = useState<DataMode | null>(null);

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState<number>(() => Date.now());
  const aliveRef = useRef(true);

  const fetchCurrent = useCallback(async () => {
    try {
      const { data, error: err } = await supabase
        .from(ETAT_TABLE)
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(1);
      if (!aliveRef.current) return;
      if (err) {
        if (isMissingTableError(err)) {
          setTableMissing(true);
          setError(null);
        } else {
          setError(err.message);
        }
      } else {
        const row = ((data ?? []) as EtatCourantRow[])[0] ?? null;
        setTableMissing(false);
        setError(null);
        if (row) {
          setCurrent(row);
          setLastSyncAt(Date.now());
          setNow(Date.now());
        }
      }
    } catch (e) {
      if (aliveRef.current) setError(errorText(e));
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      const { data, error: err } = await supabase
        .from(HISTORY_TABLE)
        .select('*')
        .order('id', { ascending: false })
        .limit(HISTORY_LIMIT);
      if (!aliveRef.current) return;
      if (err) {
        setHistoryError(err.message);
      } else {
        setHistoryError(null);
        setHistory(((data ?? []) as SurveillanceRow[]).slice().reverse());
      }
    } catch (e) {
      if (aliveRef.current) setHistoryError(errorText(e));
    } finally {
      if (aliveRef.current) setHistoryLoading(false);
    }
  }, []);

  const fetchSounds = useCallback(async () => {
    try {
      // Tri par id décroissant puis déduplication par clé (date, heure).
      const { data, error: err } = await supabase
        .from(SOUND_TABLE)
        .select('*')
        .order('id', { ascending: false })
        .limit(SOUND_PAGE_SIZE + 20);
      if (!aliveRef.current) return;
      if (err) {
        setSoundError(err.message);
      } else {
        setSoundError(null);
        const raw = ((data ?? []) as SoundRow[]).slice().reverse();
        const { unique, duplicates } = dedupeSounds(raw);
        setSoundDuplicates(duplicates);
        setSounds(unique.slice(-SOUND_PAGE_SIZE));
      }
    } catch (e) {
      if (aliveRef.current) setSoundError(errorText(e));
    } finally {
      if (aliveRef.current) setSoundLoading(false);
    }
  }, []);

  const fetchLive = useCallback(async () => {
    try {
      const { data, error: err } = await supabase
        .from(SERVER_LIVE_TABLE)
        .select('*')
        .order('id', { ascending: false })
        .limit(HISTORY_LIMIT);
      if (!aliveRef.current) return;
      if (err) {
        if (isMissingTableError(err)) {
          setLiveTableMissing(true);
          setLiveError(null);
        } else {
          setLiveError(err.message);
        }
        setLiveRows([]);
      } else {
        setLiveTableMissing(false);
        setLiveError(null);
        setLiveRows(((data ?? []) as SurveillanceRow[]).slice().reverse());
      }
    } catch (e) {
      if (aliveRef.current) setLiveError(errorText(e));
    } finally {
      if (aliveRef.current) setLiveLoading(false);
    }
  }, []);

  const fetchBenchmark = useCallback(async () => {
    try {
      const { data, error: err } = await supabase
        .from(BENCHMARK_TABLE)
        .select('*')
        .order('id', { ascending: false })
        .limit(3);
      if (!aliveRef.current) return;
      if (err) {
        setBenchmarkFallback(true);
      } else {
        const rows = ((data ?? []) as BenchmarkRow[]).slice().reverse();
        if (rows.length > 0) {
          setBenchmark(rows);
          setBenchmarkFallback(false);
        } else {
          setBenchmark(FALLBACK_BENCHMARK);
          setBenchmarkFallback(true);
        }
      }
    } catch {
      if (aliveRef.current) {
        setBenchmark(FALLBACK_BENCHMARK);
        setBenchmarkFallback(true);
      }
    } finally {
      if (aliveRef.current) setBenchmarkLoading(false);
    }
  }, []);

  const refresh = useCallback(() => {
    setRefreshing(true);
    void Promise.all([
      fetchCurrent(),
      fetchHistory(),
      fetchSounds(),
      fetchLive(),
      fetchBenchmark(),
    ]).finally(() => {
      if (aliveRef.current) setRefreshing(false);
    });
  }, [fetchCurrent, fetchHistory, fetchSounds, fetchLive, fetchBenchmark]);

  /** UPSERT de commande_serveur_cri (id = 1) : MATLAB bascule de mode, scénario ou horloge. */
  const sendCommand = useCallback(async (patch: Partial<CommandState>) => {
    const next: CommandState = {
      ...commandRef.current,
      ...patch,
      sync_now_token: patch.sync_now_token ?? commandRef.current.sync_now_token,
    };
    commandRef.current = next;
    setCommand(next);
    setCommandPending(true);
    try {
      const { error: err } = await supabase.from(COMMAND_TABLE).upsert(
        {
          id: 1,
          data_mode: next.data_mode,
          scenario: next.scenario,
          esp32_live: next.esp32_live,
          sync_now_token: next.sync_now_token,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );
      if (!aliveRef.current) return;
      if (err) {
        setCommandError(
          isMissingTableError(err)
            ? 'Table commande_serveur_cri absente : le pilotage est indisponible.'
            : err.message,
        );
      } else {
        setCommandError(null);
      }
    } catch (e) {
      if (aliveRef.current) setCommandError(errorText(e));
    } finally {
      if (aliveRef.current) setCommandPending(false);
    }
  }, []);

  const setDataMode = useCallback(
    async (mode: DataMode) => {
      // La vue bascule tout de suite, même si la commande MATLAB échoue.
      setLocalMode(mode);
      if (mode === 'direct') {
        await sendCommand({ data_mode: 'direct', scenario: 'normal', esp32_live: false });
      } else {
        await sendCommand({ data_mode: 'rejeu_reel', esp32_live: true });
      }
    },
    [sendCommand],
  );

  const setScenario = useCallback(
    async (scenario: string) => {
      await sendCommand({ scenario });
    },
    [sendCommand],
  );

  const setEsp32Live = useCallback(
    async (value: boolean) => {
      await sendCommand({ esp32_live: value });
    },
    [sendCommand],
  );

  const syncNow = useCallback(async () => {
    await sendCommand({ sync_now_token: Date.now() });
  }, [sendCommand]);

  // Premier chargement + horloge (500 ms) pour la fraîcheur PC / ESP32 / serveur.
  useEffect(() => {
    aliveRef.current = true;
    void fetchCurrent();
    void fetchHistory();
    void fetchSounds();
    void fetchLive();
    void fetchBenchmark();
    const clock = window.setInterval(() => setNow(Date.now()), 500);
    return () => {
      aliveRef.current = false;
      window.clearInterval(clock);
    };
  }, [fetchCurrent, fetchHistory, fetchSounds, fetchLive, fetchBenchmark]);

  // Sondage périodique : état 1,2 s · historique 5 s · son 2 s · benchmark 30 s.
  useEffect(() => {
    if (!autoRefresh) return;
    const etatTimer = window.setInterval(() => void fetchCurrent(), POLL_ETAT_MS);
    const historyTimer = window.setInterval(() => void fetchHistory(), POLL_HISTORY_MS);
    const liveTimer = window.setInterval(() => void fetchLive(), POLL_HISTORY_MS);
    const soundTimer = window.setInterval(() => void fetchSounds(), POLL_SOUND_MS);
    const benchmarkTimer = window.setInterval(() => void fetchBenchmark(), POLL_BENCHMARK_MS);
    return () => {
      window.clearInterval(etatTimer);
      window.clearInterval(historyTimer);
      window.clearInterval(liveTimer);
      window.clearInterval(soundTimer);
      window.clearInterval(benchmarkTimer);
    };
  }, [autoRefresh, fetchCurrent, fetchHistory, fetchLive, fetchSounds, fetchBenchmark]);

  // Supabase Realtime : UPSERT de l'état courant, historique, mesures sonores.
  useEffect(() => {
    const channel = supabase
      .channel('cri-live-flux-v4')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: ETAT_TABLE },
        (payload) => {
          const row = payload.new as EtatCourantRow | null;
          if (!row || typeof row.id !== 'number') return;
          setTableMissing(false);
          setError(null);
          setCurrent(row);
          setLastSyncAt(Date.now());
          setNow(Date.now());
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: ETAT_TABLE },
        (payload) => {
          const row = payload.new as EtatCourantRow | null;
          if (!row || typeof row.id !== 'number') return;
          setTableMissing(false);
          setError(null);
          setCurrent(row);
          setLastSyncAt(Date.now());
          setNow(Date.now());
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: HISTORY_TABLE },
        (payload) => {
          const row = payload.new as SurveillanceRow | null;
          if (!row || typeof row.id !== 'number') return;
          setHistory((prev) => {
            if (prev.some((r) => r.id === row.id)) return prev;
            return [...prev, row].sort((a, b) => a.id - b.id).slice(-HISTORY_LIMIT);
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: SERVER_LIVE_TABLE },
        (payload) => {
          const row = payload.new as SurveillanceRow | null;
          if (!row || typeof row.id !== 'number') return;
          setLiveTableMissing(false);
          setLiveError(null);
          setLiveRows((prev) => {
            if (prev.some((r) => r.id === row.id)) return prev;
            return [...prev, row].sort((a, b) => a.id - b.id).slice(-HISTORY_LIMIT);
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: SOUND_TABLE },
        (payload) => {
          const row = payload.new as SoundRow | null;
          if (!row || typeof row.id !== 'number') return;
          setNow(Date.now());
          setSounds((prev) => {
            const key = soundKey(row);
            if (prev.some((s) => s.id === row.id || soundKey(s) === key)) {
              setSoundDuplicates((d) => d + 1);
              return prev;
            }
            const merged = dedupeSounds([...prev, row]).unique;
            return merged.slice(-SOUND_PAGE_SIZE);
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const latestHistory = history.length > 0 ? history[history.length - 1] : null;
  const latestSound = sounds.length > 0 ? sounds[sounds.length - 1] : null;
  const latestLive = liveRows.length > 0 ? liveRows[liveRows.length - 1] : null;

  const liveOnline = useMemo(() => {
    const ts = parseDate(latestLive?.created_at);
    return ts !== null && now - ts < SERVER_LIVE_STALE_MS;
  }, [latestLive, now]);

  const snapshot = useMemo<MetricsSnapshot | null>(() => {
    if (current?.updated_at) {
      return { row: current, at: current.updated_at, source: 'current' };
    }
    // Repli : dernier point de l'historique si etat_courant_cri est vide.
    if (latestHistory) {
      return { row: latestHistory, at: latestHistory.created_at, source: 'history' };
    }
    return null;
  }, [current, latestHistory]);

  const pcOnline = useMemo(() => {
    if (!current?.updated_at) return false;
    const ts = Date.parse(current.updated_at);
    return Number.isFinite(ts) && now - ts < PC_STALE_MS;
  }, [current, now]);

  /** Serveur supervisé considéré connecté : MATLAB en ligne et serveur_connecte !== false. */
  const serverConnected = useMemo(() => {
    if (!pcOnline) return false;
    if (current?.serveur_connecte === false || current?.etat_code === -1) return false;
    return true;
  }, [pcOnline, current]);

  const espOnline = useMemo(() => {
    const ts = soundTimestamp(latestSound);
    if (ts === null) return false;
    return now - ts < ESP32_STALE_MS;
  }, [latestSound, now]);

  const reportedMode: DataMode =
    (current?.data_mode ?? command.data_mode) === 'rejeu_reel' ? 'rejeu_reel' : 'direct';
  const dataMode: DataMode = localMode ?? reportedMode;
  const modeOverride = localMode !== null && localMode !== reportedMode;

  // La bascule locale s'efface dès que MATLAB confirme le mode demandé.
  useEffect(() => {
    if (localMode !== null && reportedMode === localMode) setLocalMode(null);
  }, [localMode, reportedMode]);

  const tempsRelatifLabel = current?.temps_relatif_label?.trim() || null;

  const esp32Live = dataMode === 'rejeu_reel' && command.esp32_live;

  const value = useMemo<TelemetryContextValue>(
    () => ({
      current,
      snapshot,
      pcOnline,
      serverConnected,
      lastSyncAt,
      loading,
      error,
      tableMissing,
      history,
      historyLoading,
      historyError,
      sounds,
      latestSound,
      soundLoading,
      soundError,
      espOnline,
      soundDuplicates,
      liveRows,
      latestLive,
      liveLoading,
      liveError,
      liveTableMissing,
      liveOnline,
      benchmark,
      benchmarkLoading,
      benchmarkFallback,
      dataMode,
      modeOverride,
      tempsRelatifLabel,
      esp32Live,
      command,
      commandError,
      commandPending,
      sendCommand,
      setDataMode,
      setScenario,
      setEsp32Live,
      syncNow,
      autoRefresh,
      setAutoRefresh,
      refreshing,
      refresh,
      now,
    }),
    [
      current,
      snapshot,
      pcOnline,
      serverConnected,
      lastSyncAt,
      loading,
      error,
      tableMissing,
      history,
      historyLoading,
      historyError,
      sounds,
      latestSound,
      soundLoading,
      soundError,
      espOnline,
      soundDuplicates,
      liveRows,
      latestLive,
      liveLoading,
      liveError,
      liveTableMissing,
      liveOnline,
      benchmark,
      benchmarkLoading,
      benchmarkFallback,
      dataMode,
      modeOverride,
      tempsRelatifLabel,
      esp32Live,
      command,
      commandError,
      commandPending,
      sendCommand,
      setDataMode,
      setScenario,
      setEsp32Live,
      syncNow,
      autoRefresh,
      refreshing,
      refresh,
      now,
    ],
  );

  return <TelemetryContext.Provider value={value}>{children}</TelemetryContext.Provider>;
}

export function useTelemetry(): TelemetryContextValue {
  const ctx = useContext(TelemetryContext);
  if (!ctx) throw new Error('useTelemetry doit être utilisé dans TelemetryProvider');
  return ctx;
}

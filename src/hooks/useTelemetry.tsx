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
  SOUND_PAGE_SIZE,
} from '@/lib/constants';
import { soundTimestamp } from '@/lib/format';
import {
  BENCHMARK_TABLE,
  ETAT_TABLE,
  HISTORY_TABLE,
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

interface TelemetryContextValue {
  // Table etat_courant_cri (1 ligne, UPSERT MATLAB) — lue toutes les 1,2 s
  current: EtatCourantRow | null;
  snapshot: MetricsSnapshot | null;
  pcOnline: boolean;
  lastSyncAt: number | null;
  loading: boolean;
  error: string | null;
  tableMissing: boolean;
  // Historique surveillance_serveur_cri — 60 derniers points (5 s + alertes)
  history: SurveillanceRow[];
  historyLoading: boolean;
  historyError: string | null;
  // Table mesures_son_cri — flux ESP32 toutes les 2 s
  sounds: SoundRow[];
  latestSound: SoundRow | null;
  soundLoading: boolean;
  soundError: string | null;
  espOnline: boolean;
  // Table benchmark_serveur_cri
  benchmark: BenchmarkRow[];
  benchmarkLoading: boolean;
  benchmarkFallback: boolean;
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

  const [benchmark, setBenchmark] = useState<BenchmarkRow[]>(FALLBACK_BENCHMARK);
  const [benchmarkLoading, setBenchmarkLoading] = useState(true);
  const [benchmarkFallback, setBenchmarkFallback] = useState(true);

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
      const { data, error: err } = await supabase
        .from(SOUND_TABLE)
        .select('*')
        .order('id', { ascending: false })
        .limit(SOUND_PAGE_SIZE);
      if (!aliveRef.current) return;
      if (err) {
        setSoundError(err.message);
      } else {
        setSoundError(null);
        setSounds(((data ?? []) as SoundRow[]).slice().reverse());
      }
    } catch (e) {
      if (aliveRef.current) setSoundError(errorText(e));
    } finally {
      if (aliveRef.current) setSoundLoading(false);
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
      fetchBenchmark(),
    ]).finally(() => {
      if (aliveRef.current) setRefreshing(false);
    });
  }, [fetchCurrent, fetchHistory, fetchSounds, fetchBenchmark]);

  // Premier chargement + horloge (500 ms) pour la fraîcheur PC / ESP32.
  useEffect(() => {
    aliveRef.current = true;
    void fetchCurrent();
    void fetchHistory();
    void fetchSounds();
    void fetchBenchmark();
    const clock = window.setInterval(() => setNow(Date.now()), 500);
    return () => {
      aliveRef.current = false;
      window.clearInterval(clock);
    };
  }, [fetchCurrent, fetchHistory, fetchSounds, fetchBenchmark]);

  // Sondage périodique : état 1,2 s · historique 5 s · son 2 s · benchmark 30 s.
  useEffect(() => {
    if (!autoRefresh) return;
    const etatTimer = window.setInterval(() => void fetchCurrent(), POLL_ETAT_MS);
    const historyTimer = window.setInterval(() => void fetchHistory(), POLL_HISTORY_MS);
    const soundTimer = window.setInterval(() => void fetchSounds(), POLL_SOUND_MS);
    const benchmarkTimer = window.setInterval(() => void fetchBenchmark(), POLL_BENCHMARK_MS);
    return () => {
      window.clearInterval(etatTimer);
      window.clearInterval(historyTimer);
      window.clearInterval(soundTimer);
      window.clearInterval(benchmarkTimer);
    };
  }, [autoRefresh, fetchCurrent, fetchHistory, fetchSounds, fetchBenchmark]);

  // Supabase Realtime : UPSERT de l'état courant, historique, mesures sonores.
  useEffect(() => {
    const channel = supabase
      .channel('cri-live-flux-v2')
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
        { event: 'INSERT', schema: 'public', table: SOUND_TABLE },
        (payload) => {
          const row = payload.new as SoundRow | null;
          if (!row || typeof row.id !== 'number') return;
          setNow(Date.now());
          setSounds((prev) => {
            if (prev.some((s) => s.id === row.id)) return prev;
            return [...prev, row].sort((a, b) => a.id - b.id).slice(-SOUND_PAGE_SIZE);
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

  const espOnline = useMemo(() => {
    const ts = soundTimestamp(latestSound);
    if (ts === null) return false;
    return now - ts < ESP32_STALE_MS;
  }, [latestSound, now]);

  const value = useMemo<TelemetryContextValue>(
    () => ({
      current,
      snapshot,
      pcOnline,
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
      benchmark,
      benchmarkLoading,
      benchmarkFallback,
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
      benchmark,
      benchmarkLoading,
      benchmarkFallback,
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

import { TEMP_CRITICAL_C } from './constants';
import { linearRegression } from './derive';
import { isNum } from './theme';
import type { SurveillanceRow } from './types';

export interface ProjectionPoint {
  /** Minutes relatives au dernier relevé (0 = maintenant, négatif = historique). */
  x: number;
  temp: number | null;
  proj: number | null;
  high: number | null;
  low: number | null;
}

export interface ThermalProjection {
  data: ProjectionPoint[];
  slope: number | null;
  crossingX: number | null;
  minutesToCritical: number | null;
  horizonX: number;
  nowTemp: number | null;
  yDomain: [number, number];
  status: 'stable' | 'derive' | 'critique' | 'insuffisant';
  note: string;
  windowCount: number;
}

const HISTORY_POINTS = 90;
const REGRESSION_WINDOW = 45;
const CONFIDENCE_Z = 1.96;

/**
 * Construit l'historique thermique et la projection linéaire jusqu'au seuil critique,
 * avec une bande d'incertitude à 95 %.
 */
export function buildThermalProjection(rows: SurveillanceRow[]): ThermalProjection {
  const recent = rows
    .slice(-HISTORY_POINTS)
    .filter((r) => isNum(r.temp_c));

  if (recent.length === 0) {
    return {
      data: [],
      slope: null,
      crossingX: null,
      minutesToCritical: null,
      horizonX: 60,
      nowTemp: null,
      yDomain: [40, 70],
      status: 'insuffisant',
      note: 'Aucune mesure de température disponible.',
      windowCount: 0,
    };
  }

  // Axe temporel : t_sim_min (minutes simulées MATLAB) si exploitable, sinon created_at.
  const allSim = recent.every(
    (r) => isNum(r.t_sim_min) && isNum(r.temp_c) && Number.isFinite(r.t_sim_min),
  );
  const simValues = recent.map((r) => r.t_sim_min).filter(isNum);
  const useSim = allSim && simValues.length > 1 && Math.max(...simValues) > Math.min(...simValues);

  const firstCreated = Date.parse(recent[0].created_at);
  const rawX = recent.map((r, index) => {
    if (useSim && isNum(r.t_sim_min)) return r.t_sim_min;
    const ts = Date.parse(r.created_at);
    if (Number.isFinite(ts) && Number.isFinite(firstCreated)) return (ts - firstCreated) / 60000;
    return index;
  });
  const lastX = rawX[rawX.length - 1];
  const shifted = rawX.map((x) => x - lastX);

  const history: ProjectionPoint[] = recent.map((r, index) => ({
    x: shifted[index],
    temp: r.temp_c,
    proj: null,
    high: null,
    low: null,
  }));

  const nowTemp = recent[recent.length - 1].temp_c;
  const temps = recent.map((r) => r.temp_c as number);
  const minTemp = Math.min(...temps);
  const yLow = Math.max(0, Math.floor(minTemp - 3));
  const yHigh = Math.max(70, Math.ceil(Math.max(...temps) + 4));

  // Fenêtre de régression : les N derniers points.
  const windowStart = Math.max(0, shifted.length - REGRESSION_WINDOW);
  const regressionPoints = recent
    .slice(windowStart)
    .map((r, i) => ({ x: shifted[windowStart + i], y: r.temp_c as number }));
  const reg = linearRegression(regressionPoints);

  if (!reg) {
    return {
      data: history,
      slope: null,
      crossingX: null,
      minutesToCritical: null,
      horizonX: 60,
      nowTemp,
      yDomain: [yLow, yHigh],
      status: 'insuffisant',
      note: 'Historique insuffisant pour estimer une tendance (3 relevés minimum).',
      windowCount: regressionPoints.length,
    };
  }

  const slope = reg.slope; // °C/min
  const yAtNow = reg.predict(0);
  const rising = slope > 0.002;
  const alreadyCritical = yAtNow >= TEMP_CRITICAL_C;
  const crossingX = rising ? (TEMP_CRITICAL_C - reg.intercept) / slope : null;
  const minutesToCritical = crossingX !== null && crossingX > 0 ? crossingX : null;

  let horizonX: number;
  if (rising && !alreadyCritical && minutesToCritical !== null) {
    horizonX = Math.min(Math.max(minutesToCritical * 1.12, 15), 360);
  } else {
    horizonX = 60;
  }

  const steps = 26;
  const projection: ProjectionPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = (horizonX * i) / steps;
    const central = reg.intercept + slope * x;
    const se =
      reg.residualStd > 0 && reg.sxx > 0
        ? reg.residualStd *
          Math.sqrt(1 / reg.n + ((x - reg.xMean) * (x - reg.xMean)) / reg.sxx)
        : 0;
    projection.push({
      x,
      temp: null,
      proj: central,
      high: central + CONFIDENCE_Z * se,
      low: central - CONFIDENCE_Z * se,
    });
  }

  const data: ProjectionPoint[] = [...history, ...projection];

  let status: ThermalProjection['status'];
  let note: string;
  if (alreadyCritical) {
    status = 'critique';
    note = `Seuil critique de ${TEMP_CRITICAL_C} °C déjà atteint (${yAtNow.toFixed(1)} °C).`;
  } else if (!rising || minutesToCritical === null) {
    status = 'stable';
    note = `Température stable ou en baisse (pente ${slope >= 0 ? '+' : ''}${slope.toFixed(2)} °C/min) : aucun franchissement de ${TEMP_CRITICAL_C} °C projeté.`;
  } else if (minutesToCritical > 1440) {
    status = 'derive';
    note = `Dérive lente (${slope.toFixed(2)} °C/min) : franchissement de ${TEMP_CRITICAL_C} °C estimé au-delà de 24 h.`;
  } else {
    status = 'derive';
    const m = Math.round(minutesToCritical);
    const human = m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
    note = `Franchissement de ${TEMP_CRITICAL_C} °C projeté dans ≈ ${human} (pente ${slope >= 0 ? '+' : ''}${slope.toFixed(2)} °C/min).`;
  }

  return {
    data,
    slope,
    crossingX,
    minutesToCritical,
    horizonX,
    nowTemp,
    yDomain: [yLow, yHigh],
    status,
    note,
    windowCount: regressionPoints.length,
  };
}

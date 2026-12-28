export function computeElasticOffset(rawPullPx: number, maxPullPx = 104): number {
  if (!Number.isFinite(rawPullPx) || rawPullPx <= 0) return 0;
  const safeMax = Math.max(20, maxPullPx);
  return Math.round(safeMax * (1 - Math.exp(-rawPullPx / (safeMax * 0.9))) * 10) / 10;
}

export function computeHoldProgress(elapsedMs: number, durationMs: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 1;
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  return Math.min(1, Math.max(0, elapsedMs / durationMs));
}

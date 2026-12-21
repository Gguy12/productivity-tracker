/** True when data was last synced more than maxAgeSec before now. */
export function isOutOfDate(
  syncedAt: Date,
  now: Date,
  maxAgeSec: number,
): boolean {
  const ageSec = (now.getTime() - syncedAt.getTime()) / 1000;
  return ageSec > maxAgeSec;
}

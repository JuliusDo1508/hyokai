// This profile only records milestones, never an in-progress map or loadout.
export type DiveLog = { depth: number; score: number; chain: number };
const key = 'hyokai.diveLog.v1';

export function readLog(): DiveLog {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved && [saved.depth, saved.score, saved.chain].every((v) => Number.isSafeInteger(v) && v >= 0) && saved.depth <= 9)
      return saved;
  } catch {
    /* Private browsing and blocked storage still allow play. */
  }
  return { depth: 0, score: 0, chain: 0 };
}

export function recordDive(depth: number, score: number, chain: number) {
  const old = readLog();
  const log = { depth: Math.max(depth, old.depth), score: Math.max(score, old.score), chain: Math.max(chain, old.chain) };
  try {
    localStorage.setItem(key, JSON.stringify(log));
  } catch {
    /* optional */
  }
  return log;
}

export function startingGift(depth: number) {
  return { armor: depth >= 2 ? 10 : 0, od: depth >= 4 ? 0.25 : 0 };
}

export function logLine(log: DiveLog) {
  if (!log.depth) return 'Follow the gold sonar route. Clear the first lockdown to choose a relic.';
  const next =
    log.depth < 2
      ? 'REACH B2 FOR STARTING ARMOR'
      : log.depth < 4
        ? '+10 STARTING ARMOR  ·  BEAT POSEIDON FOR ABYSS CHARGE'
        : '+10 STARTING ARMOR  ·  +25% ABYSS';
  return `BEST B${log.depth}  ·  ${log.score} PTS  ·  ${next}`;
}

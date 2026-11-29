/**
 * Little Pear — Internal Daily Quota Manager
 *
 * Each authenticated user (identified by their Google user ID) receives a
 * configurable number of free AI operations per day. The counter resets
 * automatically at UTC midnight (or 24 h after first use if preferred).
 *
 * No external service is involved — this is 100% server-side and invisible
 * to the end user except for a friendly "daily limit reached" message.
 */

const FREE_DAILY_LIMIT = Number(process.env.DAILY_FREE_LIMIT ?? 20); // default 20/day

interface UserBucket {
  used: number;
  windowStart: number; // Unix ms when the current 24-h window started
}

const buckets = new Map<string, UserBucket>();

function getWindowStart(): number {
  // Align to UTC midnight for clean daily resets
  const now = new Date();
  now.setUTCHours(0, 0, 0, 0);
  return now.getTime();
}

export interface QuotaResult {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  resetInMs: number; // milliseconds until the window resets
}

function getOrCreateBucket(userId: string): UserBucket {
  const windowStart = getWindowStart();
  const existing = buckets.get(userId);

  if (!existing || existing.windowStart < windowStart) {
    // New day — reset bucket
    const fresh: UserBucket = { used: 0, windowStart };
    buckets.set(userId, fresh);
    return fresh;
  }
  return existing;
}

export function checkQuota(userId: string): QuotaResult {
  const bucket = getOrCreateBucket(userId);
  const nextMidnightUtc = bucket.windowStart + 24 * 60 * 60 * 1000;
  const resetInMs = Math.max(0, nextMidnightUtc - Date.now());

  return {
    allowed: bucket.used < FREE_DAILY_LIMIT,
    used: bucket.used,
    limit: FREE_DAILY_LIMIT,
    remaining: Math.max(0, FREE_DAILY_LIMIT - bucket.used),
    resetInMs,
  };
}

export function consumeQuota(userId: string): QuotaResult {
  const bucket = getOrCreateBucket(userId);
  if (bucket.used < FREE_DAILY_LIMIT) {
    bucket.used += 1;
  }
  const nextMidnightUtc = bucket.windowStart + 24 * 60 * 60 * 1000;
  const resetInMs = Math.max(0, nextMidnightUtc - Date.now());

  return {
    allowed: true, // already consumed — just return info
    used: bucket.used,
    limit: FREE_DAILY_LIMIT,
    remaining: Math.max(0, FREE_DAILY_LIMIT - bucket.used),
    resetInMs,
  };
}

/** Returns the remaining hours & minutes as an Arabic/English string */
export function formatResetTime(resetInMs: number, lang: 'ar' | 'en' = 'ar'): string {
  const totalMinutes = Math.ceil(resetInMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (lang === 'ar') {
    if (hours > 0) {
      return `${hours} ساعة${minutes > 0 ? ` و${minutes} دقيقة` : ''}`;
    }
    return `${minutes} دقيقة`;
  }
  if (hours > 0) {
    return `${hours}h${minutes > 0 ? ` ${minutes}m` : ''}`;
  }
  return `${minutes}m`;
}

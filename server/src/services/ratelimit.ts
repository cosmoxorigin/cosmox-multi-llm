import { getDb, hasDb } from '../db/index.js';

interface Window {
  timestamps: number[];
  tokenCount: number;
  tokenTimestamps: { ts: number; tokens: number }[];
}

// Key format: "platform:modelId:keyId:type" where type is rpm|rpd|tpm|tpd
const windows = new Map<string, Window>();

function getWindow(key: string): Window {
  let w = windows.get(key);
  if (!w) {
    w = { timestamps: [], tokenCount: 0, tokenTimestamps: [] };
    windows.set(key, w);
  }
  return w;
}

function pruneTimestamps(timestamps: number[], windowMs: number, now: number): number[] {
  const cutoff = now - windowMs;
  return timestamps.filter(ts => ts > cutoff);
}

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

function dailyKey(platform: string, modelId: string, keyId: number): string {
  return `${platform}:${modelId}:${keyId}:daily`;
}

function readDailyFromDb(key: string, now: number): { reqCount: number; tokenCount: number } | null {
  if (!hasDb()) return null;
  try {
    const row = getDb()
      .prepare('SELECT window_start, req_count, token_count FROM rate_limit_counters WHERE counter_key = ?')
      .get(key) as { window_start: number; req_count: number; token_count: number } | undefined;
    if (!row || row.window_start <= now - DAY) return { reqCount: 0, tokenCount: 0 };
    return { reqCount: row.req_count, tokenCount: row.token_count };
  } catch {
    return null;
  }
}

function addDailyRequestToDb(key: string, now: number): void {
  if (!hasDb()) return;
  try {
    const db = getDb();
    const row = db
      .prepare('SELECT window_start, req_count FROM rate_limit_counters WHERE counter_key = ?')
      .get(key) as { window_start: number; req_count: number } | undefined;
    if (!row || row.window_start <= now - DAY) {
      db.prepare(`
        INSERT INTO rate_limit_counters (counter_key, window_start, req_count, token_count)
        VALUES (?, ?, 1, 0)
        ON CONFLICT(counter_key) DO UPDATE SET window_start = excluded.window_start, req_count = 1, token_count = 0
      `).run(key, now);
    } else {
      db.prepare('UPDATE rate_limit_counters SET req_count = req_count + 1 WHERE counter_key = ?').run(key);
    }
  } catch {
    // Non-fatal if DB table unavailable
  }
}

function addDailyTokensToDb(key: string, tokens: number, now: number): void {
  if (!hasDb() || tokens <= 0) return;
  try {
    const db = getDb();
    const row = db
      .prepare('SELECT window_start FROM rate_limit_counters WHERE counter_key = ?')
      .get(key) as { window_start: number } | undefined;
    if (!row || row.window_start <= now - DAY) {
      db.prepare(`
        INSERT INTO rate_limit_counters (counter_key, window_start, req_count, token_count)
        VALUES (?, ?, 0, ?)
        ON CONFLICT(counter_key) DO UPDATE SET window_start = excluded.window_start, req_count = 0, token_count = excluded.token_count
      `).run(key, now, tokens);
    } else {
      db.prepare('UPDATE rate_limit_counters SET token_count = token_count + ? WHERE counter_key = ?').run(tokens, key);
    }
  } catch {
    // Non-fatal if DB table unavailable
  }
}

export function canMakeRequest(
  platform: string,
  modelId: string,
  keyId: number,
  limits: { rpm: number | null; rpd: number | null; tpm: number | null; tpd: number | null },
): boolean {
  const now = Date.now();

  if (limits.rpm !== null) {
    const key = `${platform}:${modelId}:${keyId}:rpm`;
    const w = getWindow(key);
    w.timestamps = pruneTimestamps(w.timestamps, MINUTE, now);
    if (w.timestamps.length >= limits.rpm) return false;
  }

  if (limits.rpd !== null) {
    const dbDaily = readDailyFromDb(dailyKey(platform, modelId, keyId), now);
    if (dbDaily) {
      if (dbDaily.reqCount >= limits.rpd) return false;
    } else {
      const key = `${platform}:${modelId}:${keyId}:rpd`;
      const w = getWindow(key);
      w.timestamps = pruneTimestamps(w.timestamps, DAY, now);
      if (w.timestamps.length >= limits.rpd) return false;
    }
  }

  return true;
}

export function canUseTokens(
  platform: string,
  modelId: string,
  keyId: number,
  estimatedTokens: number,
  limits: { tpm: number | null; tpd: number | null },
): boolean {
  const now = Date.now();

  if (limits.tpm !== null) {
    const key = `${platform}:${modelId}:${keyId}:tpm`;
    const w = getWindow(key);
    w.tokenTimestamps = w.tokenTimestamps.filter(t => t.ts > now - MINUTE);
    const used = w.tokenTimestamps.reduce((sum, t) => sum + t.tokens, 0);
    if (used + estimatedTokens > limits.tpm) return false;
  }

  if (limits.tpd !== null) {
    const dbDaily = readDailyFromDb(dailyKey(platform, modelId, keyId), now);
    if (dbDaily) {
      if (dbDaily.tokenCount + estimatedTokens > limits.tpd) return false;
    } else {
      const key = `${platform}:${modelId}:${keyId}:tpd`;
      const w = getWindow(key);
      w.tokenTimestamps = w.tokenTimestamps.filter(t => t.ts > now - DAY);
      const used = w.tokenTimestamps.reduce((sum, t) => sum + t.tokens, 0);
      if (used + estimatedTokens > limits.tpd) return false;
    }
  }

  return true;
}

export function recordRequest(platform: string, modelId: string, keyId: number) {
  const now = Date.now();

  const rpmKey = `${platform}:${modelId}:${keyId}:rpm`;
  getWindow(rpmKey).timestamps.push(now);

  const rpdKey = `${platform}:${modelId}:${keyId}:rpd`;
  getWindow(rpdKey).timestamps.push(now);

  addDailyRequestToDb(dailyKey(platform, modelId, keyId), now);
}

export function recordTokens(
  platform: string,
  modelId: string,
  keyId: number,
  tokens: number,
) {
  const now = Date.now();

  const tpmKey = `${platform}:${modelId}:${keyId}:tpm`;
  getWindow(tpmKey).tokenTimestamps.push({ ts: now, tokens });

  const tpdKey = `${platform}:${modelId}:${keyId}:tpd`;
  getWindow(tpdKey).tokenTimestamps.push({ ts: now, tokens });

  addDailyTokensToDb(dailyKey(platform, modelId, keyId), tokens, now);
}

// Cooldown: when a provider returns 429, block that model+key for a period
const cooldowns = new Map<string, number>(); // key -> expiry timestamp

export function setCooldown(platform: string, modelId: string, keyId: number, durationMs = 60_000) {
  const key = `${platform}:${modelId}:${keyId}:cooldown`;
  cooldowns.set(key, Date.now() + durationMs);
}

export function isOnCooldown(platform: string, modelId: string, keyId: number): boolean {
  const key = `${platform}:${modelId}:${keyId}:cooldown`;
  const expiry = cooldowns.get(key);
  if (!expiry) return false;
  if (Date.now() > expiry) {
    cooldowns.delete(key);
    return false;
  }
  return true;
}

export function cooldownSeconds(platform: string, modelId: string, keyId: number) {
  const until = cooldowns.get(platform + ':' + modelId + ':' + keyId + ':cooldown') ?? 0;
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

export function getRateLimitStatus(
  platform: string,
  modelId: string,
  keyId: number,
  limits: { rpm: number | null; rpd: number | null; tpm: number | null; tpd: number | null },
) {
  const now = Date.now();

  const rpmW = getWindow(`${platform}:${modelId}:${keyId}:rpm`);
  rpmW.timestamps = pruneTimestamps(rpmW.timestamps, MINUTE, now);

  const rpdW = getWindow(`${platform}:${modelId}:${keyId}:rpd`);
  rpdW.timestamps = pruneTimestamps(rpdW.timestamps, DAY, now);

  const tpmW = getWindow(`${platform}:${modelId}:${keyId}:tpm`);
  tpmW.tokenTimestamps = tpmW.tokenTimestamps.filter(t => t.ts > now - MINUTE);
  const tpmUsed = tpmW.tokenTimestamps.reduce((sum, t) => sum + t.tokens, 0);

  const dailyMem = getWindow(platform + ':' + modelId + ':' + keyId + ':tpd').tokenTimestamps.filter(t => t.ts > now - DAY);
  const dbDaily = readDailyFromDb(dailyKey(platform, modelId, keyId), now);

  return {
    tpd: { used: dbDaily ? dbDaily.tokenCount : dailyMem.reduce((sum, t) => sum + t.tokens, 0), limit: limits.tpd },
    rpm: { used: rpmW.timestamps.length, limit: limits.rpm },
    rpd: { used: dbDaily ? dbDaily.reqCount : rpdW.timestamps.length, limit: limits.rpd },
    tpm: { used: tpmUsed, limit: limits.tpm },
  };
}

export function resetAllRateLimits(): void {
  windows.clear();
  cooldowns.clear();
}

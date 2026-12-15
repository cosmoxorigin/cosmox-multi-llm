import crypto from 'crypto';
import type { Request } from 'express';
import { getDb, getUnifiedApiKey, hasDb } from '../db/index.js';

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

const gatewayRpmMap = new Map<number, number[]>();

export interface GatewayAuthSuccess {
  ok: true;
  isMaster: boolean;
  gatewayKeyId: number | null;
  name: string;
}

export interface GatewayAuthFailure {
  ok: false;
  status: 401 | 429;
  message: string;
  type: 'authentication_error' | 'rate_limit_error';
}

export type GatewayAuthResult = GatewayAuthSuccess | GatewayAuthFailure;

export function timingSafeStringEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  const compareA = a.length === b.length ? a : Buffer.alloc(b.length);
  return crypto.timingSafeEqual(compareA, b) && a.length === b.length;
}

export function extractGatewayToken(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (auth) {
    const bearer = auth.replace(/^Bearer\s+/i, '').trim();
    if (bearer) return bearer;
  }
  const xApiKey = req.get('x-api-key')?.trim();
  return xApiKey || undefined;
}

function getDayBucketStart(now: number): number {
  return Math.floor(now / DAY_MS) * DAY_MS;
}

function getGatewayDayCount(keyId: number, now: number): number {
  if (!hasDb()) return 0;
  const db = getDb();
  const bucket = getDayBucketStart(now);
  const row = db
    .prepare('SELECT window_start, req_count FROM rate_limit_counters WHERE counter_key = ?')
    .get(`gw:${keyId}:day`) as { window_start: number; req_count: number } | undefined;
  if (!row || row.window_start !== bucket) return 0;
  return row.req_count;
}

function incrementGatewayDayCount(keyId: number, now: number): void {
  if (!hasDb()) return;
  const db = getDb();
  const bucket = getDayBucketStart(now);
  const counterKey = `gw:${keyId}:day`;
  db.prepare(`
    INSERT INTO rate_limit_counters (counter_key, window_start, req_count, token_count)
    VALUES (?, ?, 1, 0)
    ON CONFLICT(counter_key) DO UPDATE SET
      req_count = CASE WHEN window_start = excluded.window_start THEN req_count + 1 ELSE 1 END,
      window_start = excluded.window_start
  `).run(counterKey, bucket);
}

/**
 * Authenticates an incoming /v1/* request against either the primary unified key
 * or an enabled scoped gateway_key (with optional RPM and RPD enforcement).
 */
export function authenticateGatewayRequest(req: Request, consumeQuota = true): GatewayAuthResult {
  const token = extractGatewayToken(req);
  if (!token) {
    return {
      ok: false,
      status: 401,
      message: 'Invalid API key',
      type: 'authentication_error',
    };
  }

  const unifiedKey = getUnifiedApiKey();
  if (timingSafeStringEqual(token, unifiedKey)) {
    return {
      ok: true,
      isMaster: true,
      gatewayKeyId: null,
      name: 'Master Key',
    };
  }

  const db = getDb();
  const scopedKeys = db
    .prepare('SELECT id, name, api_key, rpm_limit, rpd_limit FROM gateway_keys WHERE enabled = 1')
    .all() as Array<{
      id: number;
      name: string;
      api_key: string;
      rpm_limit: number | null;
      rpd_limit: number | null;
    }>;

  const matched = scopedKeys.find(row => timingSafeStringEqual(token, row.api_key));
  if (!matched) {
    return {
      ok: false,
      status: 401,
      message: 'Invalid API key',
      type: 'authentication_error',
    };
  }

  if (consumeQuota) {
    const now = Date.now();
    if (matched.rpm_limit !== null) {
      const timestamps = (gatewayRpmMap.get(matched.id) ?? []).filter(t => now - t < MINUTE_MS);
      if (timestamps.length >= matched.rpm_limit) {
        return {
          ok: false,
          status: 429,
          message: `Gateway key "${matched.name}" exceeded ${matched.rpm_limit} RPM limit.`,
          type: 'rate_limit_error',
        };
      }
      if (matched.rpd_limit !== null && getGatewayDayCount(matched.id, now) >= matched.rpd_limit) {
        return {
          ok: false,
          status: 429,
          message: `Gateway key "${matched.name}" exceeded ${matched.rpd_limit} RPD limit.`,
          type: 'rate_limit_error',
        };
      }
      timestamps.push(now);
      gatewayRpmMap.set(matched.id, timestamps);
    } else if (matched.rpd_limit !== null) {
      if (getGatewayDayCount(matched.id, now) >= matched.rpd_limit) {
        return {
          ok: false,
          status: 429,
          message: `Gateway key "${matched.name}" exceeded ${matched.rpd_limit} RPD limit.`,
          type: 'rate_limit_error',
        };
      }
    }

    if (matched.rpd_limit !== null) {
      incrementGatewayDayCount(matched.id, now);
    }
    try {
      db.prepare("UPDATE gateway_keys SET last_used_at = datetime('now') WHERE id = ?").run(matched.id);
    } catch {
      // Non-fatal metadata update
    }
  }

  return {
    ok: true,
    isMaster: false,
    gatewayKeyId: matched.id,
    name: matched.name,
  };
}

export function resetGatewayAuthLimits(): void {
  gatewayRpmMap.clear();
}

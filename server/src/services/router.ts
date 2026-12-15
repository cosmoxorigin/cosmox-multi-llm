import { getDb, hasDb } from '../db/index.js';
import { getProvider } from '../providers/index.js';
import { OpenAICompatProvider } from '../providers/openai-compat.js';
import { decrypt } from '../lib/crypto.js';
import { canMakeRequest, canUseTokens, isOnCooldown } from './ratelimit.js';
import type { BaseProvider } from '../providers/base.js';

interface ModelRow {
  id: number;
  platform: string;
  model_id: string;
  display_name: string;
  rpm_limit: number | null;
  rpd_limit: number | null;
  tpm_limit: number | null;
  tpd_limit: number | null;
  supports_tools?: number;
  supports_vision?: number;
  supports_reasoning?: number;
}

interface KeyRow {
  id: number;
  platform: string;
  encrypted_key: string;
  iv: string;
  auth_tag: string;
  status: string;
  enabled: number;
}

interface FallbackRow {
  model_db_id: number;
  priority: number;
  enabled: number;
}

interface CustomProviderRow {
  id: number;
  name: string;
  kind: 'local' | 'custom';
  base_url: string;
  encrypted_key: string | null;
  iv: string | null;
  auth_tag: string | null;
  model_id: string;
  enabled: number;
  priority: number;
  supports_tools: number;
  supports_vision: number;
}

export interface RouteRequirements {
  tools?: boolean;
  vision?: boolean;
}

export interface RouteResult {
  provider: BaseProvider;
  modelId: string;
  modelDbId: number;
  apiKey: string;
  keyId: number;
  platform: string;
  displayName: string;
  isCustom?: boolean;
}

// ── Dynamic priority: track 429s per model and demote accordingly ──
// Key: model_db_id → { count, lastHit, penalty }
const rateLimitPenalties = new Map<number, { count: number; lastHit: number; penalty: number }>();

const PENALTY_PER_429 = 3;
const MAX_PENALTY = 10;
const DECAY_INTERVAL_MS = 2 * 60 * 1000;
const DECAY_AMOUNT = 1;

export function recordRateLimitHit(modelDbId: number) {
  const existing = rateLimitPenalties.get(modelDbId);
  const now = Date.now();
  if (existing) {
    existing.count++;
    existing.lastHit = now;
    existing.penalty = Math.min(existing.penalty + PENALTY_PER_429, MAX_PENALTY);
  } else {
    rateLimitPenalties.set(modelDbId, { count: 1, lastHit: now, penalty: PENALTY_PER_429 });
  }
}

export function recordSuccess(modelDbId: number) {
  const existing = rateLimitPenalties.get(modelDbId);
  if (existing) {
    existing.penalty = Math.max(0, existing.penalty - 1);
    if (existing.penalty === 0) {
      rateLimitPenalties.delete(modelDbId);
    }
  }
}

function getPenalty(modelDbId: number): number {
  const entry = rateLimitPenalties.get(modelDbId);
  if (!entry) return 0;

  const now = Date.now();
  const elapsed = now - entry.lastHit;
  const decaySteps = Math.floor(elapsed / DECAY_INTERVAL_MS);
  if (decaySteps > 0) {
    entry.penalty = Math.max(0, entry.penalty - decaySteps * DECAY_AMOUNT);
    entry.lastHit = now;
    if (entry.penalty === 0) {
      rateLimitPenalties.delete(modelDbId);
      return 0;
    }
  }

  return entry.penalty;
}

export function getAllPenalties(): Array<{ modelDbId: number; count: number; penalty: number }> {
  const result: Array<{ modelDbId: number; count: number; penalty: number }> = [];
  for (const [modelDbId, entry] of rateLimitPenalties) {
    const penalty = getPenalty(modelDbId);
    if (penalty > 0) {
      result.push({ modelDbId, count: entry.count, penalty });
    }
  }
  return result.sort((a, b) => b.penalty - a.penalty);
}

function tryCustomProviders(
  skipKeys: Set<string> | undefined,
  scope: { platform: string; modelId?: string; keyId?: number } | undefined,
  requirements: RouteRequirements | undefined,
): RouteResult | null {
  if (!hasDb()) return null;
  let customRows: CustomProviderRow[] = [];
  try {
    customRows = getDb()
      .prepare('SELECT * FROM custom_providers WHERE enabled = 1 ORDER BY priority ASC, id ASC')
      .all() as CustomProviderRow[];
  } catch {
    return null;
  }

  for (const row of customRows) {
    if (scope && scope.platform !== row.kind && scope.platform !== `custom:${row.id}`) continue;
    if (scope?.modelId !== undefined && row.model_id !== scope.modelId) continue;
    if (requirements?.tools && row.supports_tools === 0) continue;
    if (requirements?.vision && row.supports_vision === 0) continue;

    const syntheticKeyId = -row.id;
    const skipId = `${row.kind}:${row.model_id}:${syntheticKeyId}`;
    if (skipKeys?.has(skipId)) continue;
    if (isOnCooldown(row.kind, row.model_id, syntheticKeyId)) continue;

    let apiKey = 'local';
    if (row.encrypted_key && row.iv && row.auth_tag) {
      try {
        apiKey = decrypt(row.encrypted_key, row.iv, row.auth_tag);
      } catch {
        continue;
      }
    }

    const provider = new OpenAICompatProvider({
      platform: row.kind as any,
      name: row.name,
      baseUrl: row.base_url.replace(/\/+$/, ''),
      allowAnonymous: row.kind === 'local',
      timeoutMs: row.kind === 'local' ? 120000 : 30000,
    });

    return {
      provider,
      modelId: row.model_id,
      modelDbId: syntheticKeyId,
      apiKey,
      keyId: syntheticKeyId,
      platform: row.kind,
      displayName: `${row.name} (${row.model_id})`,
      isCustom: true,
    };
  }
  return null;
}

export function routeRequest(
  estimatedTokens = 1000,
  skipKeys?: Set<string>,
  preferredModelDbId?: number,
  scope?: { platform: string; modelId?: string; keyId?: number },
  requirements?: RouteRequirements,
): RouteResult {
  const db = getDb();

  if (scope?.platform === 'local' || scope?.platform === 'custom' || scope?.platform?.startsWith('custom:')) {
    const customMatch = tryCustomProviders(skipKeys, scope, requirements);
    if (customMatch) return customMatch;
    const err = new Error('Selected local/custom route unavailable.') as any;
    err.status = 429;
    throw err;
  }

  const fallbackChain = db.prepare(`
    SELECT fc.model_db_id, fc.priority, fc.enabled
    FROM fallback_config fc
    ORDER BY fc.priority ASC
  `).all() as FallbackRow[];

  const sortedChain = fallbackChain.map(entry => ({
    ...entry,
    effectivePriority: entry.priority + getPenalty(entry.model_db_id),
  })).sort((a, b) => a.effectivePriority - b.effectivePriority);

  if (preferredModelDbId) {
    const idx = sortedChain.findIndex(e => e.model_db_id === preferredModelDbId);
    if (idx > 0) {
      const [preferred] = sortedChain.splice(idx, 1);
      sortedChain.unshift(preferred);
    }
  }

  const modelStmt = db.prepare('SELECT * FROM models WHERE id = ? AND enabled = 1');
  const keysStmt = db.prepare(
    "SELECT k.* FROM api_keys k JOIN model_access a ON k.id=a.key_id LEFT JOIN primary_keys p ON p.key_id=k.id WHERE a.model_id=? AND a.access NOT IN ('Denied','Unavailable') ORDER BY (p.key_id IS NOT NULL) DESC,(a.access='Verified') DESC,k.id",
  );

  // Two-pass capability preference when tools/vision are requested:
  // Pass 0 requires matching capability; if an explicit scope has no tagged models,
  // Pass 1 relaxes only vision/tool hint when explicitly pinned.
  const passes = requirements?.tools || requirements?.vision ? [true, false] : [false];

  for (const strictCapabilities of passes) {
    for (const entry of sortedChain) {
      if (!entry.enabled) continue;

      const model = modelStmt.get(entry.model_db_id) as ModelRow | undefined;
      if (!model) continue;
      if (scope && (model.platform !== scope.platform ||
          (scope.modelId !== undefined && model.model_id !== scope.modelId))) continue;

      if (strictCapabilities) {
        if (requirements?.tools && model.supports_tools === 0) continue;
        if (requirements?.vision && model.supports_vision === 0) continue;
      } else if (!scope?.modelId && !preferredModelDbId) {
        // In unpinned auto mode, still avoid known non-tool models when tools are supplied.
        if (requirements?.tools && model.supports_tools === 0) continue;
      }

      const provider = getProvider(model.platform as any);
      if (!provider) continue;

      const keys = keysStmt.all(model.id) as KeyRow[];
      if (keys.length === 0) continue;

      const limits = {
        rpm: model.rpm_limit,
        rpd: model.rpd_limit,
        tpm: model.tpm_limit,
        tpd: model.tpd_limit,
      };

      for (const key of keys) {
        if (scope?.keyId !== undefined && scope.keyId !== key.id) continue;
        const skipId = `${model.platform}:${model.model_id}:${key.id}`;
        if (skipKeys?.has(skipId)) continue;
        if (isOnCooldown(model.platform, model.model_id, key.id)) continue;
        if (!canMakeRequest(model.platform, model.model_id, key.id, limits)) continue;
        if (!canUseTokens(model.platform, model.model_id, key.id, estimatedTokens, limits)) continue;

        const decryptedKey = decrypt(key.encrypted_key, key.iv, key.auth_tag);

        return {
          provider,
          modelId: model.model_id,
          modelDbId: model.id,
          apiKey: decryptedKey,
          keyId: key.id,
          platform: model.platform,
          displayName: model.display_name,
        };
      }
    }
  }

  // Final fallback: enabled Local / Custom endpoints (only when not scoped to a specific cloud platform)
  if (!scope) {
    const customFallback = tryCustomProviders(skipKeys, undefined, requirements);
    if (customFallback) return customFallback;
  }

  const err = new Error(scope
    ? 'Selected route unavailable. Check the key, model routing and quota, or choose Auto.'
    : 'All models exhausted. Add more API keys or wait for rate limits to reset.') as any;
  err.status = 429;
  throw err;
}

import { getDb } from '../db/index.js';
import type { Platform } from '@cosmox-multi-llm/shared/types.js';

export interface FreeCatalogResult {
  /** Model IDs confirmed free and available to auto-test for this key/platform. */
  free: Set<string>;
  /** All live model IDs returned by the upstream catalog, or null if live lookup was skipped/failed. */
  liveIds: Set<string> | null;
}

interface CacheEntry {
  expires: number;
  result: FreeCatalogResult;
}

const PUBLIC_TTL_MS = 5 * 60 * 1000;
const KEYED_TTL_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 4500;

const cache = new Map<string, CacheEntry>();

export function clearFreeModelCache(keyId?: number): void {
  if (keyId === undefined) {
    cache.clear();
    return;
  }
  const suffix = `:${keyId}`;
  for (const key of cache.keys()) {
    if (key.endsWith(suffix)) cache.delete(key);
  }
}

function getCuratedFreeRows(platform: Platform): Set<string> {
  const db = getDb();
  const rows = db.prepare(`
    SELECT m.model_id
    FROM models m
    JOIN fallback_config f ON f.model_db_id = m.id
    WHERE m.platform = ? AND m.enabled = 1 AND f.enabled = 1
      AND length(trim(m.monthly_token_budget)) > 0
  `).all(platform) as { model_id: string }[];
  return new Set(rows.map(r => r.model_id));
}

async function fetchJson(url: string, headers: Record<string, string> = {}): Promise<{ status: number; data: any } | null> {
  try {
    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: 'error',
    });
    if (!res.ok) return { status: res.status, data: null };
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  } catch {
    return null;
  }
}

function isZeroPrice(pricing: Record<string, unknown> | undefined): boolean {
  if (!pricing) return false;
  const prompt = pricing.prompt;
  const completion = pricing.completion;
  if (prompt === undefined || completion === undefined) return false;
  return Number(prompt) === 0 && Number(completion) === 0 && Number(pricing.request ?? 0) === 0;
}

function isTextOutput(arch: { output_modalities?: unknown } | undefined): boolean {
  if (!Array.isArray(arch?.output_modalities)) return true;
  return arch.output_modalities.includes('text');
}

async function fetchLivePricingCatalog(platform: 'openrouter' | 'kilo' | 'pollinations' | 'ovh'): Promise<{ liveIds: Set<string>; freeIds: Set<string> } | null> {
  if (platform === 'openrouter' || platform === 'kilo') {
    const url = platform === 'openrouter'
      ? 'https://openrouter.ai/api/v1/models'
      : 'https://api.kilo.ai/api/gateway/v1/models';
    const res = await fetchJson(url);
    const list = res?.data?.data;
    if (!Array.isArray(list)) return null;
    const liveIds = new Set<string>();
    const freeIds = new Set<string>();
    for (const m of list) {
      if (typeof m?.id !== 'string') continue;
      liveIds.add(m.id);
      const hasFreeTag = m.isFree === true || m.id.endsWith(':free') || (platform === 'kilo' && m.id.endsWith('-free'));
      if (hasFreeTag && isTextOutput(m.architecture) && isZeroPrice(m.pricing)) {
        freeIds.add(m.id);
      }
    }
    return { liveIds, freeIds };
  }

  if (platform === 'pollinations') {
    const res = await fetchJson('https://text.pollinations.ai/models');
    if (!Array.isArray(res?.data)) return null;
    const liveIds = new Set<string>();
    const freeIds = new Set<string>();
    for (const m of res.data) {
      const id = typeof m?.name === 'string' ? m.name : typeof m?.id === 'string' ? m.id : null;
      if (!id) continue;
      liveIds.add(id);
      const isFreeTier = m.tier === 'anonymous' || m.tier === 'free' || m.tier === undefined;
      const textOut = !Array.isArray(m.output_modalities) || m.output_modalities.includes('text');
      if (isFreeTier && textOut) freeIds.add(id);
    }
    return { liveIds, freeIds };
  }

  // OVHcloud AI Endpoints: public /v1/models includes pricing per model
  const res = await fetchJson('https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/models');
  const list = res?.data?.data;
  if (!Array.isArray(list)) return null;
  const liveIds = new Set<string>();
  const freeIds = new Set<string>();
  for (const m of list) {
    if (typeof m?.id !== 'string') continue;
    liveIds.add(m.id);
    if (isZeroPrice(m.pricing)) freeIds.add(m.id);
  }
  return { liveIds, freeIds };
}

async function fetchPublicCatalogIds(platform: 'sambanova' | 'nvidia' | 'huggingface' | 'ollama' | 'llm7'): Promise<Set<string> | null> {
  const urls: Record<typeof platform, string> = {
    sambanova: 'https://api.sambanova.ai/v1/models',
    nvidia: 'https://integrate.api.nvidia.com/v1/models',
    huggingface: 'https://router.huggingface.co/v1/models',
    ollama: 'https://ollama.com/v1/models',
    llm7: 'https://api.llm7.io/v1/models',
  };
  const res = await fetchJson(urls[platform]);
  const list = res?.data?.data;
  if (!Array.isArray(list)) return null;
  const ids = new Set<string>();
  for (const m of list) {
    if (typeof m?.id !== 'string') continue;
    if (platform === 'llm7') {
      if (m.model_type && m.model_type !== 'chat') continue;
      if (m.tier === 'pro') continue;
    }
    ids.add(m.id);
  }
  return ids;
}

async function fetchKeyedCatalogIds(
  platform: 'google' | 'groq' | 'cerebras' | 'cohere' | 'cloudflare' | 'zhipu',
  apiKey: string,
): Promise<Set<string> | null> {
  if (!apiKey) return null;

  if (platform === 'google') {
    const res = await fetchJson(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
      { 'x-goog-api-key': apiKey },
    );
    const list = res?.data?.models;
    if (!Array.isArray(list)) return null;
    const ids = new Set<string>();
    for (const m of list) {
      if (typeof m?.name !== 'string') continue;
      if (Array.isArray(m.supportedGenerationMethods) && !m.supportedGenerationMethods.includes('generateContent')) continue;
      ids.add(m.name.replace(/^models\//, ''));
    }
    return ids;
  }

  if (platform === 'cohere') {
    const res = await fetchJson('https://api.cohere.ai/v1/models', { Authorization: `Bearer ${apiKey}` });
    const list = res?.data?.models;
    if (!Array.isArray(list)) return null;
    const ids = new Set<string>();
    for (const m of list) {
      if (typeof m?.name !== 'string') continue;
      if (Array.isArray(m.endpoints) && !m.endpoints.includes('chat')) continue;
      ids.add(m.name);
    }
    return ids;
  }

  if (platform === 'cloudflare') {
    const sep = apiKey.indexOf(':');
    if (sep === -1) return null;
    const accountId = apiKey.slice(0, sep);
    const token = apiKey.slice(sep + 1);
    if (!/^[a-f0-9]{32}$/i.test(accountId) || !token) return null;
    const ids = new Set<string>();
    for (let page = 1; page <= 5; page++) {
      const res = await fetchJson(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/models/search?per_page=100&page=${page}`,
        { Authorization: `Bearer ${token}` },
      );
      const list = res?.data?.result;
      if (!Array.isArray(list)) return page === 1 ? null : ids;
      for (const m of list) {
        if (typeof m?.name === 'string') ids.add(m.name);
      }
      const totalPages = Number(res?.data?.result_info?.total_pages ?? 1);
      if (page >= totalPages || list.length === 0) break;
    }
    return ids;
  }

  const urls: Record<'groq' | 'cerebras' | 'zhipu', string> = {
    groq: 'https://api.groq.com/openai/v1/models',
    cerebras: 'https://api.cerebras.ai/v1/models',
    zhipu: 'https://open.bigmodel.cn/api/paas/v4/models',
  };
  const res = await fetchJson(urls[platform], { Authorization: `Bearer ${apiKey}` });
  const list = res?.data?.data;
  if (!Array.isArray(list)) return null;
  const ids = new Set<string>();
  for (const m of list) {
    if (typeof m?.id !== 'string') continue;
    if (platform === 'groq' && m.active === false) continue;
    ids.add(m.id);
  }
  return ids;
}

function intersect(a: Set<string>, b: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const item of a) {
    if (b.has(item)) out.add(item);
  }
  return out;
}

function isKeyScopedPlatform(platform: Platform): boolean {
  return platform === 'google' || platform === 'groq' || platform === 'cerebras' ||
    platform === 'cohere' || platform === 'cloudflare' || platform === 'zhipu';
}

/**
 * Resolves free and live-available model IDs for a provider/key.
 *
 * - Pricing-verified platforms (OpenRouter, Kilo, Pollinations, OVH) verify
 *   $0/free metadata directly against the provider's live catalog when reachable.
 * - Curated free-tier platforms intersect curated catalog models
 *   (non-empty monthly_token_budget) with the provider's live /models response,
 *   falling back to curated catalog models if live discovery is unavailable or
 *   auth-rejected (so model verification still surfaces exact auth/model errors).
 * - Manually enrolled Studio models (empty monthly_token_budget) stay gated
 *   unless explicitly confirmed $0 by a live pricing catalog.
 */
export async function resolveFreeModels(
  platform: Platform,
  keyId?: number,
  apiKey?: string,
): Promise<FreeCatalogResult> {
  const keyed = isKeyScopedPlatform(platform) && keyId !== undefined;
  const cacheKey = keyed ? `${platform}:${keyId}` : platform;
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) {
    return cached.result;
  }

  const curated = getCuratedFreeRows(platform);
  let result: FreeCatalogResult;

  if (platform === 'openrouter' || platform === 'kilo' || platform === 'pollinations' || platform === 'ovh') {
    const live = await fetchLivePricingCatalog(platform);
    if (live) {
      // OVH's /v1/models marks non-chat models (whisper/tts/sdxl) as $0 too;
      // intersecting with curated chat models keeps non-chat endpoints excluded
      // while OpenRouter/Kilo/Pollinations check text output modality directly.
      const free = platform === 'ovh' ? intersect(curated, live.freeIds) : live.freeIds;
      result = { free, liveIds: live.liveIds };
    } else {
      result = { free: curated, liveIds: null };
    }
  } else if (platform === 'sambanova' || platform === 'nvidia' || platform === 'huggingface' || platform === 'ollama' || platform === 'llm7') {
    const liveIds = await fetchPublicCatalogIds(platform);
    result = {
      free: liveIds ? intersect(curated, liveIds) : curated,
      liveIds,
    };
  } else if (platform === 'google' || platform === 'groq' || platform === 'cerebras' || platform === 'cohere' || platform === 'cloudflare' || platform === 'zhipu') {
    const liveIds = apiKey ? await fetchKeyedCatalogIds(platform, apiKey) : null;
    result = {
      free: liveIds ? intersect(curated, liveIds) : curated,
      liveIds,
    };
  } else {
    // Retired / non-free platforms (mistral, github): 0 curated free rows.
    result = { free: curated, liveIds: null };
  }

  // Only cache keyed lookups when live lookup succeeded (don't cache transient failures/unauthenticated fallback).
  if (!keyed || result.liveIds !== null) {
    const ttl = keyed ? KEYED_TTL_MS : PUBLIC_TTL_MS;
    cache.set(cacheKey, { expires: Date.now() + ttl, result });
  }

  return result;
}

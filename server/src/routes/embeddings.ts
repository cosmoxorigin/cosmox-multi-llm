import crypto from 'crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb, hasDb } from '../db/index.js';
import { decrypt } from '../lib/crypto.js';
import { authenticateGatewayRequest } from '../services/gatewayAuth.js';
import { isRetryableError, logRequest } from './proxy.js';

export const embeddingsRouter = Router();

const embeddingRequestSchema = z.object({
  input: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
  model: z.string().optional(),
  encoding_format: z.enum(['float', 'base64']).optional(),
  dimensions: z.number().int().positive().max(4096).optional(),
});

interface EmbeddingCandidate {
  platform: string;
  modelId: string;
  keyId: number | null;
  apiKey: string;
  baseUrl?: string;
}

const DEFAULT_EMBEDDING_MODELS: Record<string, string> = {
  google: 'gemini-embedding-001',
  cloudflare: '@cf/baai/bge-base-en-v1.5',
  nvidia: 'nvidia/llama-3.2-nv-embedqa-1b-v2',
  cohere: 'embed-english-v3.0',
  mistral: 'mistral-embed',
};

const OPENAI_EMBEDDING_URLS: Record<string, string> = {
  nvidia: 'https://integrate.api.nvidia.com/v1/embeddings',
  cohere: 'https://api.cohere.ai/compatibility/v1/embeddings',
  mistral: 'https://api.mistral.ai/v1/embeddings',
  openrouter: 'https://openrouter.ai/api/v1/embeddings',
};

function inferPlatformFromEmbeddingModel(modelId: string): string | null {
  const m = modelId.toLowerCase();
  if (m.includes('gemini-embedding') || m.includes('text-embedding-004') || m.includes('embedding-001')) return 'google';
  if (m.startsWith('@cf/')) return 'cloudflare';
  if (m.startsWith('embed-')) return 'cohere';
  if (m.includes('nv-embed') || m.startsWith('nvidia/')) return 'nvidia';
  if (m.startsWith('mistral-embed')) return 'mistral';
  return null;
}

function getDecryptedKeysForPlatform(platform: string): Array<{ id: number; apiKey: string }> {
  const db = getDb();
  const rows = db.prepare(`
    SELECT k.id, k.encrypted_key, k.iv, k.auth_tag
    FROM api_keys k
    LEFT JOIN primary_keys p ON p.key_id = k.id
    WHERE k.platform = ? AND k.enabled = 1 AND k.status != 'invalid'
    ORDER BY (p.key_id IS NOT NULL) DESC, k.id ASC
  `).all(platform) as Array<{ id: number; encrypted_key: string; iv: string; auth_tag: string }>;

  const out: Array<{ id: number; apiKey: string }> = [];
  for (const r of rows) {
    try {
      out.push({ id: r.id, apiKey: decrypt(r.encrypted_key, r.iv, r.auth_tag) });
    } catch {
      // Skip undecryptable key
    }
  }
  return out;
}

function getCustomEmbeddingCandidates(modelFilter?: string, kindFilter?: string): EmbeddingCandidate[] {
  if (!hasDb()) return [];
  const rows = getDb()
    .prepare('SELECT id, kind, base_url, encrypted_key, iv, auth_tag, model_id FROM custom_providers WHERE enabled = 1 ORDER BY priority ASC, id ASC')
    .all() as Array<{
      id: number;
      kind: string;
      base_url: string;
      encrypted_key: string | null;
      iv: string | null;
      auth_tag: string | null;
      model_id: string;
    }>;

  const out: EmbeddingCandidate[] = [];
  for (const r of rows) {
    if (kindFilter && kindFilter !== r.kind && kindFilter !== `custom:${r.id}`) continue;
    let apiKey = 'local';
    if (r.encrypted_key && r.iv && r.auth_tag) {
      try {
        apiKey = decrypt(r.encrypted_key, r.iv, r.auth_tag);
      } catch {
        continue;
      }
    }
    out.push({
      platform: r.kind,
      modelId: modelFilter || r.model_id,
      keyId: null,
      apiKey,
      baseUrl: `${r.base_url.replace(/\/+$/, '')}/embeddings`,
    });
  }
  return out;
}

function buildCandidates(requestedModel?: string): EmbeddingCandidate[] {
  const candidates: EmbeddingCandidate[] = [];
  const OPENAI_ALIASES = new Set(['text-embedding-3-small', 'text-embedding-3-large', 'text-embedding-ada-002']);

  if (requestedModel?.includes('::')) {
    const [platform, modelPart] = requestedModel.split('::');
    const resolvedModel = modelPart === 'auto' ? DEFAULT_EMBEDDING_MODELS[platform] : modelPart;
    if (platform === 'local' || platform === 'custom' || platform.startsWith('custom:')) {
      return getCustomEmbeddingCandidates(modelPart === 'auto' ? undefined : modelPart, platform);
    }
    if (!resolvedModel) return [];
    for (const k of getDecryptedKeysForPlatform(platform)) {
      candidates.push({ platform, modelId: resolvedModel, keyId: k.id, apiKey: k.apiKey });
    }
    return candidates;
  }

  if (requestedModel && requestedModel !== 'auto') {
    const inferred = inferPlatformFromEmbeddingModel(requestedModel);
    if (inferred) {
      for (const k of getDecryptedKeysForPlatform(inferred)) {
        candidates.push({ platform: inferred, modelId: requestedModel, keyId: k.id, apiKey: k.apiKey });
      }
    }
    candidates.push(...getCustomEmbeddingCandidates(requestedModel));
    if (!OPENAI_ALIASES.has(requestedModel)) {
      return candidates;
    }
  }

  // Auto order across free cloud embeddings providers + custom/local fallback
  for (const platform of ['google', 'cloudflare', 'nvidia', 'cohere', 'mistral']) {
    const modelId = DEFAULT_EMBEDDING_MODELS[platform];
    for (const k of getDecryptedKeysForPlatform(platform)) {
      candidates.push({ platform, modelId, keyId: k.id, apiKey: k.apiKey });
    }
  }
  candidates.push(...getCustomEmbeddingCandidates());
  return candidates;
}

function encodeEmbeddingVector(values: number[], format: 'float' | 'base64'): number[] | string {
  if (format !== 'base64') return values;
  const f32 = new Float32Array(values);
  return Buffer.from(f32.buffer).toString('base64');
}

async function callEmbeddingProvider(
  candidate: EmbeddingCandidate,
  inputs: string[],
  dimensions?: number,
): Promise<{ vectors: number[][]; promptTokens: number }> {
  if (candidate.platform === 'google') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate.modelId)}:batchEmbedContents?key=${encodeURIComponent(candidate.apiKey)}`;
    const body = {
      requests: inputs.map(text => ({
        model: `models/${candidate.modelId}`,
        content: { parts: [{ text }] },
        ...(dimensions ? { outputDimensionality: dimensions } : {}),
      })),
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({})) as any;
      throw new Error(`Google Embeddings API error ${res.status}: ${err?.error?.message ?? res.statusText}`);
    }
    const data = await res.json() as { embeddings?: Array<{ values?: number[] }> };
    const vectors = (data.embeddings ?? []).map(e => e.values ?? []);
    if (vectors.length !== inputs.length) {
      throw new Error('Google Embeddings returned mismatched embedding count');
    }
    const promptTokens = inputs.reduce((s, t) => s + Math.ceil(t.length / 4), 0);
    return { vectors, promptTokens };
  }

  let url = candidate.baseUrl;
  let token = candidate.apiKey;
  if (candidate.platform === 'cloudflare') {
    const sep = candidate.apiKey.indexOf(':');
    if (sep === -1) throw new Error('Cloudflare key must be in format "account_id:api_token"');
    const accountId = candidate.apiKey.slice(0, sep);
    token = candidate.apiKey.slice(sep + 1);
    url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/embeddings`;
  } else if (!url) {
    url = OPENAI_EMBEDDING_URLS[candidate.platform];
  }

  if (!url) {
    throw new Error(`Provider '${candidate.platform}' does not support embeddings`);
  }

  const payload: Record<string, unknown> = {
    model: candidate.modelId,
    input: inputs.length === 1 ? inputs[0] : inputs,
    ...(dimensions ? { dimensions } : {}),
  };
  if (candidate.platform === 'nvidia') {
    payload.input_type = 'query';
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as any;
    throw new Error(`${candidate.platform} Embeddings API error ${res.status}: ${err?.error?.message ?? err?.message ?? res.statusText}`);
  }

  const data = await res.json() as {
    data?: Array<{ index?: number; embedding: number[] }>;
    usage?: { prompt_tokens?: number; total_tokens?: number };
  };
  const items = [...(data.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const vectors = items.map(item => item.embedding);
  const promptTokens = data.usage?.prompt_tokens ?? inputs.reduce((s, t) => s + Math.ceil(t.length / 4), 0);
  return { vectors, promptTokens };
}

embeddingsRouter.post('/embeddings', async (req: Request, res: Response) => {
  const auth = authenticateGatewayRequest(req);
  if (!auth.ok) {
    res.status(auth.status).json({ error: { message: auth.message, type: auth.type } });
    return;
  }

  const requestId = req.get('X-Request-Id')?.trim() || crypto.randomUUID().slice(0, 16);
  res.setHeader('X-Request-Id', requestId);

  const parsed = embeddingRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: {
        message: `Invalid request: ${parsed.error.issues.map(e => e.message).join(', ')}`,
        type: 'invalid_request_error',
      },
    });
    return;
  }

  const { input, model, dimensions, encoding_format = 'float' } = parsed.data;
  const inputs = Array.isArray(input) ? input : [input];
  const candidates = buildCandidates(model);

  if (candidates.length === 0) {
    res.status(429).json({
      error: {
        message: 'No configured provider keys support embeddings. Add a Google, Cloudflare, NVIDIA, Cohere, Mistral, or Local endpoint key.',
        type: 'routing_error',
      },
    });
    return;
  }

  const start = Date.now();
  let lastError: any = null;

  for (let attempt = 0; attempt < candidates.length; attempt++) {
    const candidate = candidates[attempt];
    try {
      const { vectors, promptTokens } = await callEmbeddingProvider(candidate, inputs, dimensions);
      res.setHeader('X-Routed-Via', `${candidate.platform}/${candidate.modelId}`);
      if (attempt > 0) res.setHeader('X-Fallback-Attempts', String(attempt));

      logRequest(
        candidate.platform,
        candidate.modelId,
        'success',
        promptTokens,
        0,
        Date.now() - start,
        null,
        requestId,
        candidate.keyId,
        attempt,
      );

      res.json({
        object: 'list',
        data: vectors.map((vec, index) => ({
          object: 'embedding',
          index,
          embedding: encodeEmbeddingVector(vec, encoding_format),
        })),
        model: candidate.modelId,
        usage: {
          prompt_tokens: promptTokens,
          total_tokens: promptTokens,
        },
      });
      return;
    } catch (err: any) {
      logRequest(
        candidate.platform,
        candidate.modelId,
        'error',
        inputs.reduce((s, t) => s + Math.ceil(t.length / 4), 0),
        0,
        Date.now() - start,
        err.message,
        requestId,
        candidate.keyId,
        attempt,
      );
      lastError = err;
      if (isRetryableError(err) || attempt + 1 < candidates.length) {
        continue;
      }
      res.status(502).json({
        error: { message: `Embeddings error (${candidate.platform}): ${err.message}`, type: 'provider_error' },
      });
      return;
    }
  }

  res.status(502).json({
    error: { message: `All embedding providers failed. Last: ${lastError?.message}`, type: 'provider_error' },
  });
});

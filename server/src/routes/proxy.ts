import crypto from 'crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type {
  ChatCompletionChunk,
  ChatCompletionResponse,
  ChatMessage,
  ChatToolChoice,
  ChatToolDefinition,
} from '@cosmox-multi-llm/shared/types.js';
import { routeRequest, recordRateLimitHit, recordSuccess, type RouteRequirements, type RouteResult } from '../services/router.js';
import { recordRequest, recordTokens, setCooldown } from '../services/ratelimit.js';
import { getDb, hasDb } from '../db/index.js';
import { contentToString } from '../lib/content.js';
import { authenticateGatewayRequest } from '../services/gatewayAuth.js';
import { buildCacheKey, getCachedResponse, isCacheEnabled, setCachedResponse } from '../services/cache.js';
import { emitWebhookEvent } from '../services/webhooks.js';

export const proxyRouter = Router();

// Virtual "auto" model. Clients like Hermes require a non-empty `model` field
// on every request, but cosmox-multi-llm's whole point is to pick the model itself.
// Requesting this id means "let the router decide" — identical to omitting
// `model` entirely.
const AUTO_MODEL_ID = 'auto';

function isAutoModel(modelId: string | undefined): boolean {
  return modelId === AUTO_MODEL_ID;
}

// Sticky sessions: track which model served each "session"
// Key: hash of first user message -> model_db_id
// This prevents model switching mid-conversation which causes hallucination
const stickySessionMap = new Map<string, { modelDbId: number; lastUsed: number }>();
const STICKY_TTL_MS = 30 * 60 * 1000; // 30 min session TTL

function getSessionKey(messages: ChatMessage[]): string {
  const firstUser = messages.find(m => m.role === 'user');
  if (!firstUser) return '';
  const text = typeof firstUser.content === 'string' ? firstUser.content : contentToString(firstUser.content);
  if (!text) return '';
  const hash = crypto.createHash('sha1').update(text).digest('hex');
  return `${hash}:${messages.length > 2 ? 'multi' : 'single'}`;
}

function getStickyModel(messages: ChatMessage[]): number | undefined {
  const hasAssistant = messages.some(m => m.role === 'assistant');
  if (!hasAssistant) return undefined;

  const key = getSessionKey(messages);
  if (!key) return undefined;

  const entry = stickySessionMap.get(key);
  if (!entry) return undefined;

  if (Date.now() - entry.lastUsed > STICKY_TTL_MS) {
    stickySessionMap.delete(key);
    return undefined;
  }
  return entry.modelDbId;
}

function setStickyModel(messages: ChatMessage[], modelDbId: number) {
  if (modelDbId <= 0) return;
  const key = getSessionKey(messages);
  if (!key) return;
  stickySessionMap.set(key, { modelDbId, lastUsed: Date.now() });

  if (stickySessionMap.size > 500) {
    const now = Date.now();
    for (const [k, v] of stickySessionMap) {
      if (now - v.lastUsed > STICKY_TTL_MS) stickySessionMap.delete(k);
    }
  }
}

export function hasVisionContent(messages: ChatMessage[]): boolean {
  return messages.some(m =>
    Array.isArray(m.content) &&
    m.content.some(b => b?.type === 'image_url' || b?.type === 'image' || b?.type === 'input_image'),
  );
}

// OpenAI-compatible /models endpoint (used by Hermes / OpenAI SDKs for discovery)
proxyRouter.get('/models', (_req: Request, res: Response) => {
  const db = getDb();
  const models = db.prepare('SELECT platform, model_id, display_name, context_window FROM models WHERE enabled = 1 ORDER BY intelligence_rank').all() as any[];
  const customModels = hasDb()
    ? db.prepare('SELECT id, name, kind, model_id FROM custom_providers WHERE enabled = 1 ORDER BY priority ASC, id ASC').all() as any[]
    : [];

  res.json({
    object: 'list',
    data: [
      { id: AUTO_MODEL_ID, object: 'model', created: 0, owned_by: 'cosmox-multi-llm', name: 'Auto (router picks the best available model)', context_window: null },
      ...models.map(m => ({ id: m.model_id, object: 'model', created: 0, owned_by: m.platform, name: m.display_name, context_window: m.context_window })),
      ...customModels.map(c => ({ id: c.model_id, object: 'model', created: 0, owned_by: c.kind, name: `${c.name} (${c.model_id})`, context_window: null })),
    ],
  });
});

const MAX_RETRIES = 20;

const toolCallSchema = z.object({
  id: z.string().min(1),
  type: z.literal('function'),
  function: z.object({
    name: z.string().min(1),
    arguments: z.string(),
  }),
  thought_signature: z.string().optional(),
});

// OpenAI multimodal envelope.
const contentBlockSchema = z.object({ type: z.string() }).passthrough();
const contentSchema = z.union([z.string(), z.array(contentBlockSchema)]);

function hasNonEmptyContent(content: unknown): boolean {
  if (typeof content === 'string') return content.length > 0;
  if (Array.isArray(content)) return content.length > 0;
  return false;
}

const systemMessageSchema = z.object({
  role: z.literal('system'),
  content: contentSchema,
  name: z.string().optional(),
});

const userMessageSchema = z.object({
  role: z.literal('user'),
  content: contentSchema,
  name: z.string().optional(),
});

const assistantMessageSchema = z.object({
  role: z.literal('assistant'),
  content: z.union([contentSchema, z.null()]).optional(),
  name: z.string().optional(),
  tool_calls: z.array(toolCallSchema).optional(),
}).refine((msg) => {
  const hasContent = hasNonEmptyContent(msg.content);
  const hasToolCalls = (msg.tool_calls?.length ?? 0) > 0;
  return hasContent || hasToolCalls;
}, {
  message: 'assistant messages must include non-empty content or tool_calls',
});

const toolMessageSchema = z.object({
  role: z.literal('tool'),
  content: contentSchema,
  tool_call_id: z.string().min(1),
  name: z.string().optional(),
});

const toolDefinitionSchema = z.object({
  type: z.literal('function'),
  function: z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    parameters: z.record(z.string(), z.unknown()).optional(),
    strict: z.boolean().optional(),
  }),
});

const toolChoiceSchema = z.union([
  z.enum(['none', 'auto', 'required']),
  z.object({
    type: z.literal('function'),
    function: z.object({
      name: z.string().min(1),
    }),
  }),
]);

const chatCompletionSchema = z.object({
  messages: z.array(z.union([
    systemMessageSchema,
    userMessageSchema,
    assistantMessageSchema,
    toolMessageSchema,
  ])).min(1),
  model: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  max_tokens: z.number().int().positive().optional(),
  top_p: z.number().min(0).max(1).optional(),
  stream: z.boolean().optional(),
  tools: z.array(toolDefinitionSchema).optional(),
  tool_choice: toolChoiceSchema.optional(),
  parallel_tool_calls: z.boolean().optional(),
});

function isQuotaError(message: string): boolean {
  return /\b429\b|rate[ _-]?limit|too many requests|quota|resource_exhausted/i.test(message);
}

export function isRetryableError(err: any): boolean {
  const msg = (err.message ?? '').toLowerCase();
  return isQuotaError(msg)
    || msg.includes('aborted') || msg.includes('timeout') || msg.includes('etimedout')
    || msg.includes('econnrefused') || msg.includes('econnreset')
    || msg.includes('503') || msg.includes('unavailable')
    || msg.includes('500') || msg.includes('internal server error')
    || msg.includes('413') || msg.includes('payload too large') || msg.includes('request body too large')
    || msg.includes('request entity too large') || msg.includes('content too large')
    || msg.includes('404') || msg.includes('not found') || msg.includes('no endpoints found');
}

export interface RoutedChatInput {
  messages: ChatMessage[];
  model?: string;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  tools?: ChatToolDefinition[];
  tool_choice?: ChatToolChoice;
  parallel_tool_calls?: boolean;
  pinnedKeyId?: number;
  requestId: string;
  useCache: boolean;
  treatClaudeAliasAsAuto?: boolean;
}

export type RoutedChatOutcome =
  | {
      ok: true;
      response: ChatCompletionResponse;
      routePlatform: string;
      routeModel: string;
      attempt: number;
      cacheHit: boolean;
    }
  | {
      ok: false;
      status: number;
      message: string;
      type: string;
      code?: string;
    };

export interface StreamCallbacks {
  isAborted: () => boolean;
  onStart: (meta: { route: RouteResult; attempt: number }) => void;
  onChunk: (chunk: ChatCompletionChunk) => void;
  onComplete: (meta: { route: RouteResult; attempt: number; outputTokens: number }) => void;
  onMidStreamError: (err: Error, meta: { route: RouteResult; attempt: number }) => void;
  onPreStreamFailure: (err: { status: number; message: string; type: string; code?: string }) => void;
}

function customProviderMatchesScope(platform: string, id: string): boolean {
  const db = getDb();
  if (platform.startsWith('custom:')) {
    const customId = Number(platform.slice(7));
    if (!Number.isSafeInteger(customId) || customId < 1) return false;
    return Boolean(db.prepare(
      "SELECT 1 FROM custom_providers WHERE enabled = 1 AND id = ? AND (? = 'auto' OR model_id = ?)",
    ).get(customId, id, id));
  }
  if (platform === 'local' || platform === 'custom') {
    return Boolean(db.prepare(
      "SELECT 1 FROM custom_providers WHERE enabled = 1 AND kind = ? AND (? = 'auto' OR model_id = ?)",
    ).get(platform, id, id));
  }
  return false;
}

type ScopeResolution =
  | {
      ok: true;
      preferredModel?: number;
      scope?: { platform: string; modelId?: string; keyId?: number };
    }
  | {
      ok: false;
      status: number;
      message: string;
      type: string;
      code?: string;
    };

function resolveScope(
  messages: ChatMessage[],
  requestedModel?: string,
  pinnedKeyId?: number,
  treatClaudeAliasAsAuto = false,
): ScopeResolution {
  let preferredModel: number | undefined;
  let scope: { platform: string; modelId?: string; keyId?: number } | undefined;
  const db = getDb();

  if (requestedModel?.includes('::')) {
    const [platform, id, extra] = requestedModel.split('::');
    const validCatalog = Boolean(platform && id && extra === undefined && db.prepare(
      "SELECT 1 FROM models WHERE enabled = 1 AND platform = ? AND (? = 'auto' OR model_id = ?)",
    ).get(platform, id, id));
    const validCustom = Boolean(platform && id && extra === undefined && customProviderMatchesScope(platform, id));
    if (!validCatalog && !validCustom) {
      return {
        ok: false,
        status: 400,
        message: 'Unknown or disabled provider/model selection.',
        type: 'invalid_request_error',
        code: 'model_not_found',
      };
    }
    scope = { platform, modelId: id === 'auto' ? undefined : id };
  } else if (!requestedModel || isAutoModel(requestedModel)) {
    preferredModel = getStickyModel(messages);
  } else {
    const enabled = db.prepare('SELECT id FROM models WHERE model_id = ? AND enabled = 1').get(requestedModel) as { id: number } | undefined;
    if (enabled) {
      preferredModel = enabled.id;
    } else {
      const enabledCustom = hasDb()
        ? db.prepare('SELECT id, kind, model_id FROM custom_providers WHERE model_id = ? AND enabled = 1 ORDER BY priority ASC, id ASC LIMIT 1').get(requestedModel) as { id: number; kind: string; model_id: string } | undefined
        : undefined;
      if (enabledCustom) {
        scope = { platform: `custom:${enabledCustom.id}`, modelId: enabledCustom.model_id };
      } else if (treatClaudeAliasAsAuto && requestedModel.toLowerCase().startsWith('claude-')) {
        preferredModel = getStickyModel(messages);
      } else {
        const disabled = db.prepare('SELECT id FROM models WHERE model_id = ?').get(requestedModel) as { id: number } | undefined;
        const disabledCustom = hasDb()
          ? db.prepare('SELECT id FROM custom_providers WHERE model_id = ?').get(requestedModel) as { id: number } | undefined
          : undefined;
        const reason = disabled || disabledCustom ? 'is disabled' : 'is not in the catalog';
        return {
          ok: false,
          status: 400,
          message: `Model '${requestedModel}' ${reason}. Use 'auto' (or omit the 'model' field) to auto-route, or call /v1/models for the available list.`,
          type: 'invalid_request_error',
          code: 'model_not_found',
        };
      }
    }
  }

  if (pinnedKeyId !== undefined) {
    if (!scope || !Number.isSafeInteger(pinnedKeyId) || !db.prepare(
      "SELECT 1 FROM api_keys WHERE id=? AND platform=? AND enabled=1 AND status!='invalid'",
    ).get(pinnedKeyId, scope.platform)) {
      return {
        ok: false,
        status: 400,
        message: 'Selected key unavailable. Choose another key or Auto.',
        type: 'invalid_request_error',
      };
    }
    scope.keyId = pinnedKeyId;
  }

  return { ok: true, preferredModel, scope };
}

function estimateTokens(messages: ChatMessage[], maxTokens?: number) {
  const inputTokens = messages.reduce((sum, m) => {
    const text = contentToString(m.content);
    return sum + Math.ceil(text.length / 4);
  }, 0);
  return { inputTokens, total: inputTokens + (maxTokens ?? 1000) };
}

function buildRequirements(messages: ChatMessage[], tools?: ChatToolDefinition[]): RouteRequirements {
  return {
    tools: Boolean(tools && tools.length > 0),
    vision: hasVisionContent(messages),
  };
}

export async function executeNonStreamingChat(input: RoutedChatInput): Promise<RoutedChatOutcome> {
  const start = Date.now();
  const {
    messages,
    model: requestedModel,
    temperature,
    max_tokens,
    top_p,
    tools,
    tool_choice,
    parallel_tool_calls,
    pinnedKeyId,
    requestId,
    useCache,
    treatClaudeAliasAsAuto = false,
  } = input;

  const resolved = resolveScope(messages, requestedModel, pinnedKeyId, treatClaudeAliasAsAuto);
  if (!resolved.ok) return resolved;

  const { inputTokens: estimatedInputTokens, total: estimatedTotal } = estimateTokens(messages, max_tokens);
  const requirements = buildRequirements(messages, tools);
  const cacheKey = useCache
    ? buildCacheKey({
        model: requestedModel ?? AUTO_MODEL_ID,
        pinnedKeyId: pinnedKeyId ?? null,
        messages,
        temperature: temperature ?? null,
        max_tokens: max_tokens ?? null,
        top_p: top_p ?? null,
        tools: tools ?? null,
        tool_choice: tool_choice ?? null,
        parallel_tool_calls: parallel_tool_calls ?? null,
      })
    : null;

  if (cacheKey) {
    const cached = getCachedResponse(cacheKey);
    if (cached) {
      const platform = cached._routed_via?.platform ?? 'cache';
      logRequest(
        platform,
        cached.model,
        'success',
        cached.usage?.prompt_tokens ?? estimatedInputTokens,
        cached.usage?.completion_tokens ?? 0,
        Date.now() - start,
        null,
        requestId,
        null,
        0,
      );
      return {
        ok: true,
        response: cached,
        routePlatform: platform,
        routeModel: cached.model,
        attempt: 0,
        cacheHit: true,
      };
    }
  }

  const skipKeys = new Set<string>();
  let lastError: any = null;
  let retryModel: number | undefined;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    let route: RouteResult;
    try {
      route = routeRequest(
        estimatedTotal,
        skipKeys.size > 0 ? skipKeys : undefined,
        retryModel ?? resolved.preferredModel,
        resolved.scope,
        requirements,
      );
      if (retryModel && !route.isCustom && route.modelDbId !== retryModel) {
        recordRateLimitHit(retryModel);
      }
      retryModel = undefined;
    } catch (err: any) {
      if (retryModel) recordRateLimitHit(retryModel);
      emitWebhookEvent('exhausted', err?.message ?? 'All models exhausted', {
        requestId,
        requestedModel: requestedModel ?? AUTO_MODEL_ID,
        lastError: lastError?.message ?? null,
      });
      if (lastError) {
        const all400 = /\bAPI error 400\b/.test(String(lastError.message));
        return {
          ok: false,
          status: all400 ? 502 : 429,
          message: all400
            ? `Provider rejected request across available models. Last: ${lastError.message}`
            : `${resolved.scope ? 'Selected route unavailable' : 'All models rate-limited'}. Last error: ${lastError.message}`,
          type: all400 ? 'provider_error' : 'rate_limit_error',
        };
      }
      return {
        ok: false,
        status: err.status ?? 503,
        message: err.message,
        type: 'routing_error',
      };
    }

    if (!route.isCustom) {
      recordRequest(route.platform, route.modelId, route.keyId);
    }

    try {
      let result;
      try {
        result = await route.provider.chatCompletion(
          route.apiKey,
          messages,
          route.modelId,
          { temperature, max_tokens, top_p, tools, tool_choice, parallel_tool_calls },
        );
      } catch (firstErr: any) {
        if (/API error 400\b/.test(firstErr?.message ?? '') && resolved.scope?.modelId) {
          result = await route.provider.chatCompletion(
            route.apiKey,
            messages,
            route.modelId,
            {
              temperature: temperature !== undefined ? Math.min(temperature, 0.7) : undefined,
              max_tokens,
              tools,
              tool_choice,
            },
          );
        } else {
          throw firstErr;
        }
      }

      const totalTokens = result.usage?.total_tokens ?? 0;
      if (!route.isCustom) {
        recordTokens(route.platform, route.modelId, route.keyId, totalTokens);
        recordSuccess(route.modelDbId);
        setStickyModel(messages, route.modelDbId);
      }

      if (cacheKey) {
        setCachedResponse(cacheKey, route.modelId, route.platform, result);
      }

      logRequest(
        route.platform,
        route.modelId,
        'success',
        result.usage?.prompt_tokens ?? 0,
        result.usage?.completion_tokens ?? 0,
        Date.now() - start,
        null,
        requestId,
        route.isCustom ? null : route.keyId,
        attempt,
      );

      return {
        ok: true,
        response: result,
        routePlatform: route.platform,
        routeModel: route.modelId,
        attempt,
        cacheHit: false,
      };
    } catch (err: any) {
      const latency = Date.now() - start;
      logRequest(
        route.platform,
        route.modelId,
        'error',
        estimatedInputTokens,
        0,
        latency,
        err.message,
        requestId,
        route.isCustom ? null : route.keyId,
        attempt,
      );

      if (/API error (403|404|410)\b/.test(err.message)) {
        if (!route.isCustom) {
          getDb().prepare('INSERT OR REPLACE INTO model_checks VALUES(?,?,?,?)')
            .run(route.keyId, route.modelDbId, err.message.includes('403') ? 'Denied' : 'Unavailable', Date.now());
        }
        const skipId = `${route.platform}:${route.modelId}:${route.keyId}`;
        skipKeys.add(skipId);
        setCooldown(route.platform, route.modelId, route.keyId, 120_000);
        lastError = err;
        if (!resolved.scope?.modelId) continue;
        return {
          ok: false,
          status: 502,
          message: 'Model access denied or unavailable. Open API keys -> Verify models to find a working alternative.',
          type: 'provider_error',
        };
      }

      if (isRetryableError(err) || (/API error 400\b/.test(err.message) && !resolved.scope?.modelId)) {
        const skipId = `${route.platform}:${route.modelId}:${route.keyId}`;
        skipKeys.add(skipId);
        setCooldown(route.platform, route.modelId, route.keyId, 120_000);
        if (!route.isCustom) {
          if (isQuotaError(err.message)) retryModel = route.modelDbId;
          else recordRateLimitHit(route.modelDbId);
        }
        if (isQuotaError(err.message)) {
          emitWebhookEvent('rate_limited', `Rate limited on ${route.platform}/${route.modelId}`, {
            platform: route.platform,
            modelId: route.modelId,
            attempt,
            requestId,
          });
        }
        lastError = err;
        console.log(`[Proxy] ${err.message.slice(0, 60)} from ${route.displayName}, falling back (attempt ${attempt + 1}/${MAX_RETRIES})`);
        continue;
      }

      return {
        ok: false,
        status: 502,
        message: `Provider error (${route.displayName}): ${err.message}`,
        type: 'provider_error',
      };
    }
  }

  emitWebhookEvent('exhausted', `All models rate-limited after ${MAX_RETRIES} attempts`, {
    requestId,
    requestedModel: requestedModel ?? AUTO_MODEL_ID,
    lastError: lastError?.message ?? null,
  });

  return {
    ok: false,
    status: 429,
    message: `All models rate-limited after ${MAX_RETRIES} attempts. Last: ${lastError?.message}`,
    type: 'rate_limit_error',
  };
}

export async function executeStreamingChat(input: RoutedChatInput, callbacks: StreamCallbacks): Promise<void> {
  const start = Date.now();
  const {
    messages,
    model: requestedModel,
    temperature,
    max_tokens,
    top_p,
    tools,
    tool_choice,
    parallel_tool_calls,
    pinnedKeyId,
    requestId,
    treatClaudeAliasAsAuto = false,
  } = input;

  const resolved = resolveScope(messages, requestedModel, pinnedKeyId, treatClaudeAliasAsAuto);
  if (!resolved.ok) {
    callbacks.onPreStreamFailure(resolved);
    return;
  }

  const { inputTokens: estimatedInputTokens, total: estimatedTotal } = estimateTokens(messages, max_tokens);
  const requirements = buildRequirements(messages, tools);

  const skipKeys = new Set<string>();
  let lastError: any = null;
  let retryModel: number | undefined;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    let route: RouteResult;
    try {
      route = routeRequest(
        estimatedTotal,
        skipKeys.size > 0 ? skipKeys : undefined,
        retryModel ?? resolved.preferredModel,
        resolved.scope,
        requirements,
      );
      if (retryModel && !route.isCustom && route.modelDbId !== retryModel) {
        recordRateLimitHit(retryModel);
      }
      retryModel = undefined;
    } catch (err: any) {
      if (retryModel) recordRateLimitHit(retryModel);
      emitWebhookEvent('exhausted', err?.message ?? 'All models exhausted', {
        requestId,
        requestedModel: requestedModel ?? AUTO_MODEL_ID,
        lastError: lastError?.message ?? null,
      });
      if (lastError) {
        const all400 = /\bAPI error 400\b/.test(String(lastError.message));
        callbacks.onPreStreamFailure({
          status: all400 ? 502 : 429,
          message: all400
            ? `Provider rejected request across available models. Last: ${lastError.message}`
            : `${resolved.scope ? 'Selected route unavailable' : 'All models rate-limited'}. Last error: ${lastError.message}`,
          type: all400 ? 'provider_error' : 'rate_limit_error',
        });
      } else {
        callbacks.onPreStreamFailure({
          status: err.status ?? 503,
          message: err.message,
          type: 'routing_error',
        });
      }
      return;
    }

    if (!route.isCustom) {
      recordRequest(route.platform, route.modelId, route.keyId);
    }

    let totalOutputTokens = 0;
    let streamStarted = false;
    const streamOpts = { temperature, max_tokens, top_p, tools, tool_choice, parallel_tool_calls };
    const runStreamOnce = async (opts: typeof streamOpts) => {
      const gen = route.provider.streamChatCompletion(
        route.apiKey,
        messages,
        route.modelId,
        opts,
      );

      for await (const chunk of gen) {
        if (callbacks.isAborted()) break;
        if (!streamStarted) {
          callbacks.onStart({ route, attempt });
          streamStarted = true;
        }
        const text = chunk.choices[0]?.delta?.content ?? '';
        const reasoning = ((chunk.choices[0]?.delta as Record<string, unknown> | undefined)?.reasoning_content as string | undefined) ?? '';
        const argChunk = chunk.choices[0]?.delta?.tool_calls?.map(tc => tc.function?.arguments ?? '').join('') ?? '';
        totalOutputTokens += Math.ceil((text.length + reasoning.length + argChunk.length) / 4);
        callbacks.onChunk(chunk);
      }
    };

    try {
      try {
        await runStreamOnce(streamOpts);
      } catch (firstErr: any) {
        if (!streamStarted && /API error 400\b/.test(firstErr?.message ?? '') && resolved.scope?.modelId) {
          await runStreamOnce({
            temperature: temperature !== undefined ? Math.min(temperature, 0.7) : undefined,
            max_tokens,
            top_p: undefined,
            tools,
            tool_choice,
            parallel_tool_calls: undefined,
          });
        } else {
          throw firstErr;
        }
      }

      if (!streamStarted && !callbacks.isAborted()) {
        callbacks.onStart({ route, attempt });
      }
      callbacks.onComplete({ route, attempt, outputTokens: totalOutputTokens });

      if (!route.isCustom) {
        recordTokens(route.platform, route.modelId, route.keyId, estimatedInputTokens + totalOutputTokens);
        recordSuccess(route.modelDbId);
        setStickyModel(messages, route.modelDbId);
      }

      logRequest(
        route.platform,
        route.modelId,
        'success',
        estimatedInputTokens,
        totalOutputTokens,
        Date.now() - start,
        null,
        requestId,
        route.isCustom ? null : route.keyId,
        attempt,
      );
      return;
    } catch (err: any) {
      if (streamStarted) {
        logRequest(
          route.platform,
          route.modelId,
          'error',
          estimatedInputTokens,
          totalOutputTokens,
          Date.now() - start,
          err.message,
          requestId,
          route.isCustom ? null : route.keyId,
          attempt,
        );
        callbacks.onMidStreamError(err, { route, attempt });
        return;
      }

      logRequest(
        route.platform,
        route.modelId,
        'error',
        estimatedInputTokens,
        0,
        Date.now() - start,
        err.message,
        requestId,
        route.isCustom ? null : route.keyId,
        attempt,
      );

      if (/API error (403|404|410)\b/.test(err.message)) {
        if (!route.isCustom) {
          getDb().prepare('INSERT OR REPLACE INTO model_checks VALUES(?,?,?,?)')
            .run(route.keyId, route.modelDbId, err.message.includes('403') ? 'Denied' : 'Unavailable', Date.now());
        }
        const skipId = `${route.platform}:${route.modelId}:${route.keyId}`;
        skipKeys.add(skipId);
        setCooldown(route.platform, route.modelId, route.keyId, 120_000);
        lastError = err;
        if (!resolved.scope?.modelId) continue;
        callbacks.onPreStreamFailure({
          status: 502,
          message: 'Model access denied or unavailable. Open API keys -> Verify models to find a working alternative.',
          type: 'provider_error',
        });
        return;
      }

      if (isRetryableError(err) || (/API error 400\b/.test(err.message) && !resolved.scope?.modelId)) {
        const skipId = `${route.platform}:${route.modelId}:${route.keyId}`;
        skipKeys.add(skipId);
        setCooldown(route.platform, route.modelId, route.keyId, 120_000);
        if (!route.isCustom) {
          if (isQuotaError(err.message)) retryModel = route.modelDbId;
          else recordRateLimitHit(route.modelDbId);
        }
        if (isQuotaError(err.message)) {
          emitWebhookEvent('rate_limited', `Rate limited on ${route.platform}/${route.modelId}`, {
            platform: route.platform,
            modelId: route.modelId,
            attempt,
            requestId,
          });
        }
        lastError = err;
        console.log(`[Proxy] ${err.message.slice(0, 60)} from ${route.displayName}, falling back (attempt ${attempt + 1}/${MAX_RETRIES})`);
        continue;
      }

      callbacks.onPreStreamFailure({
        status: 502,
        message: `Provider error (${route.displayName}): ${err.message}`,
        type: 'provider_error',
      });
      return;
    }
  }

  emitWebhookEvent('exhausted', `All models rate-limited after ${MAX_RETRIES} attempts`, {
    requestId,
    requestedModel: requestedModel ?? AUTO_MODEL_ID,
    lastError: lastError?.message ?? null,
  });

  callbacks.onPreStreamFailure({
    status: 429,
    message: `All models rate-limited after ${MAX_RETRIES} attempts. Last: ${lastError?.message}`,
    type: 'rate_limit_error',
  });
}

proxyRouter.post('/chat/completions', async (req: Request, res: Response) => {
  const auth = authenticateGatewayRequest(req);
  if (!auth.ok) {
    res.status(auth.status).json({
      error: { message: auth.message, type: auth.type },
    });
    return;
  }

  const requestId = req.get('X-Request-Id')?.trim() || crypto.randomUUID().slice(0, 16);
  res.setHeader('X-Request-Id', requestId);

  const parsed = chatCompletionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: {
        message: `Invalid request: ${parsed.error.issues.map(e => e.message).join(', ')}`,
        type: 'invalid_request_error',
      },
    });
    return;
  }

  const { model: requestedModel, temperature, max_tokens, top_p, stream, tools, tool_choice, parallel_tool_calls } = parsed.data;
  const messages: ChatMessage[] = parsed.data.messages.map((m): ChatMessage => {
    if (m.role === 'assistant') {
      return {
        role: 'assistant',
        content: m.content ?? null,
        ...(m.name ? { name: m.name } : {}),
        ...(m.tool_calls ? {
          tool_calls: m.tool_calls.map(tc => ({
            id: tc.id,
            type: tc.type,
            function: tc.function,
            thought_signature: tc.thought_signature,
          })),
        } : {}),
      };
    }

    if (m.role === 'tool') {
      return {
        role: 'tool',
        content: m.content,
        tool_call_id: m.tool_call_id,
        ...(m.name ? { name: m.name } : {}),
      };
    }

    return {
      role: m.role,
      content: m.content,
      ...(m.name ? { name: m.name } : {}),
    };
  });

  const pinnedRaw = req.get('X-Cosmox-Key-Id');
  let pinnedKeyId: number | undefined;
  if (pinnedRaw !== undefined) {
    pinnedKeyId = Number(pinnedRaw);
  }

  const bypassCache = req.get('X-Cosmox-No-Cache') === 'true' || Boolean(req.get('Cache-Control')?.includes('no-cache'));
  const forceCache = req.get('X-Cosmox-Cache') === 'true';
  const useCache = !stream && !bypassCache && (isCacheEnabled() || forceCache);

  const chatInput: RoutedChatInput = {
    messages,
    model: requestedModel,
    temperature,
    max_tokens,
    top_p,
    tools,
    tool_choice,
    parallel_tool_calls,
    pinnedKeyId,
    requestId,
    useCache,
  };

  if (stream) {
    let clientAborted = false;
    res.on('close', () => {
      if (!res.writableEnded) clientAborted = true;
    });

    await executeStreamingChat(chatInput, {
      isAborted: () => clientAborted || res.writableEnded,
      onStart: ({ route, attempt }) => {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Routed-Via', `${route.platform}/${route.modelId}`);
        if (attempt > 0) res.setHeader('X-Fallback-Attempts', String(attempt));
      },
      onChunk: (chunk) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(chunk)}\n\n`);
        }
      },
      onComplete: () => {
        if (!res.writableEnded) {
          res.write('data: [DONE]\n\n');
          res.end();
        }
      },
      onMidStreamError: (streamErr, { route }) => {
        console.error(`[Proxy] Mid-stream error from ${route.displayName}:`, streamErr.message);
        const payload = { error: { message: `Provider error (${route.displayName}): stream interrupted`, type: 'stream_error' } };
        try { if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`); } catch { /* socket gone */ }
        try { if (!res.writableEnded) { res.write('data: [DONE]\n\n'); res.end(); } } catch { /* socket gone */ }
      },
      onPreStreamFailure: (err) => {
        res.status(err.status).json({
          error: {
            message: err.message,
            type: err.type,
            ...(err.code ? { code: err.code } : {}),
          },
        });
      },
    });
    return;
  }

  const outcome = await executeNonStreamingChat(chatInput);
  if (!outcome.ok) {
    res.status(outcome.status).json({
      error: {
        message: outcome.message,
        type: outcome.type,
        ...(outcome.code ? { code: outcome.code } : {}),
      },
    });
    return;
  }

  res.setHeader('X-Routed-Via', `${outcome.routePlatform}/${outcome.routeModel}`);
  if (outcome.attempt > 0) res.setHeader('X-Fallback-Attempts', String(outcome.attempt));
  if (useCache) res.setHeader('X-Cache', outcome.cacheHit ? 'HIT' : 'MISS');
  res.json(outcome.response);
});

export function logRequest(
  platform: string,
  modelId: string,
  status: string,
  inputTokens: number,
  outputTokens: number,
  latencyMs: number,
  error: string | null,
  requestId: string | null = null,
  keyId: number | null = null,
  attempt = 0,
) {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO requests (platform, model_id, status, input_tokens, output_tokens, latency_ms, error, request_id, key_id, attempt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(platform, modelId, status, inputTokens, outputTokens, latencyMs, error, requestId, keyId, attempt);
  } catch (e) {
    console.error('Failed to log request:', e);
  }
}

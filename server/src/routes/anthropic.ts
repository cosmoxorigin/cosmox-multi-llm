import crypto from 'crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type {
  ChatContentBlock,
  ChatMessage,
  ChatToolChoice,
  ChatToolDefinition,
} from '@cosmox-multi-llm/shared/types.js';
import { authenticateGatewayRequest } from '../services/gatewayAuth.js';
import { isCacheEnabled } from '../services/cache.js';
import { contentToString } from '../lib/content.js';
import { executeNonStreamingChat, executeStreamingChat, type RoutedChatInput } from './proxy.js';

export const anthropicRouter = Router();

const anthropicBlockSchema = z.object({ type: z.string() }).passthrough();

const anthropicMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.union([z.string(), z.array(anthropicBlockSchema)]),
});

const anthropicToolSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  input_schema: z.record(z.string(), z.unknown()).optional(),
}).passthrough();

const anthropicToolChoiceSchema = z.union([
  z.object({ type: z.literal('auto') }),
  z.object({ type: z.literal('any') }),
  z.object({ type: z.literal('none') }),
  z.object({ type: z.literal('tool'), name: z.string().min(1) }),
]);

const anthropicRequestSchema = z.object({
  model: z.string().optional(),
  system: z.union([
    z.string(),
    z.array(z.object({ type: z.string(), text: z.string().optional() }).passthrough()),
  ]).optional(),
  messages: z.array(anthropicMessageSchema).min(1),
  max_tokens: z.number().int().positive().optional(),
  temperature: z.number().min(0).max(2).optional(),
  top_p: z.number().min(0).max(1).optional(),
  stream: z.boolean().optional(),
  tools: z.array(anthropicToolSchema).optional(),
  tool_choice: anthropicToolChoiceSchema.optional(),
});

function flattenSystem(system: z.infer<typeof anthropicRequestSchema>['system']): string | undefined {
  if (!system) return undefined;
  if (typeof system === 'string') return system;
  const text = system
    .filter(b => b.type === 'text' && typeof b.text === 'string')
    .map(b => b.text)
    .join('\n');
  return text || undefined;
}

function extractToolResultContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((item: any) => (typeof item === 'string' ? item : (typeof item?.text === 'string' ? item.text : JSON.stringify(item))))
      .join('\n');
  }
  return '';
}

function toOpenAiMessages(parsed: z.infer<typeof anthropicRequestSchema>): ChatMessage[] {
  const out: ChatMessage[] = [];
  const systemText = flattenSystem(parsed.system);
  if (systemText) {
    out.push({ role: 'system', content: systemText });
  }

  for (const msg of parsed.messages) {
    if (typeof msg.content === 'string') {
      out.push({ role: msg.role, content: msg.content });
      continue;
    }

    if (msg.role === 'user') {
      const blocks = msg.content;
      for (const b of blocks) {
        if (b.type === 'tool_result' && typeof (b as any).tool_use_id === 'string') {
          out.push({
            role: 'tool',
            tool_call_id: (b as any).tool_use_id,
            content: extractToolResultContent((b as any).content) || 'ok',
          });
        }
      }

      const userBlocks: ChatContentBlock[] = [];
      for (const b of blocks) {
        if (b.type === 'text' && typeof (b as any).text === 'string') {
          userBlocks.push({ type: 'text', text: (b as any).text });
        } else if (b.type === 'image' && (b as any).source) {
          const src = (b as any).source;
          if (src.type === 'base64' && src.data) {
            userBlocks.push({
              type: 'image_url',
              image_url: { url: `data:${src.media_type ?? 'image/png'};base64,${src.data}` },
            });
          } else if (src.type === 'url' && src.url) {
            userBlocks.push({
              type: 'image_url',
              image_url: { url: src.url },
            });
          }
        }
      }

      if (userBlocks.length > 0) {
        const allText = userBlocks.every(b => b.type === 'text');
        out.push({
          role: 'user',
          content: allText ? userBlocks.map(b => b.text ?? '').join('\n') : userBlocks,
        });
      }
      continue;
    }

    // assistant message blocks
    const textParts: string[] = [];
    const toolCalls: NonNullable<ChatMessage['tool_calls']> = [];
    for (const b of msg.content) {
      if (b.type === 'text' && typeof (b as any).text === 'string') {
        textParts.push((b as any).text);
      } else if (b.type === 'tool_use' && typeof (b as any).name === 'string') {
        toolCalls.push({
          id: typeof (b as any).id === 'string' && (b as any).id ? (b as any).id : `toolu_${crypto.randomUUID().slice(0, 12)}`,
          type: 'function',
          function: {
            name: (b as any).name,
            arguments: JSON.stringify((b as any).input ?? {}),
          },
        });
      }
    }

    const joined = textParts.join('\n');
    out.push({
      role: 'assistant',
      content: joined || (toolCalls.length > 0 ? null : ''),
      ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
    });
  }

  return out;
}

function toOpenAiTools(tools?: z.infer<typeof anthropicRequestSchema>['tools']): ChatToolDefinition[] | undefined {
  if (!tools || tools.length === 0) return undefined;
  return tools.map(t => ({
    type: 'function',
    function: {
      name: t.name,
      ...(t.description ? { description: t.description } : {}),
      ...(t.input_schema ? { parameters: t.input_schema } : {}),
    },
  }));
}

function toOpenAiToolChoice(tc?: z.infer<typeof anthropicRequestSchema>['tool_choice']): ChatToolChoice | undefined {
  if (!tc) return undefined;
  if (tc.type === 'auto') return 'auto';
  if (tc.type === 'any') return 'required';
  if (tc.type === 'none') return 'none';
  if (tc.type === 'tool') return { type: 'function', function: { name: tc.name } };
  return undefined;
}

function safeJsonParseObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : { value: parsed };
  } catch {
    return { raw };
  }
}

function mapStopReason(finishReason: string | null | undefined, hasToolCalls: boolean): 'tool_use' | 'max_tokens' | 'end_turn' {
  if (hasToolCalls || finishReason === 'tool_calls') return 'tool_use';
  if (finishReason === 'length') return 'max_tokens';
  return 'end_turn';
}

anthropicRouter.post('/messages', async (req: Request, res: Response) => {
  const auth = authenticateGatewayRequest(req);
  if (!auth.ok) {
    res.status(auth.status).json({
      type: 'error',
      error: { type: auth.type, message: auth.message },
    });
    return;
  }

  const requestId = req.get('X-Request-Id')?.trim() || crypto.randomUUID().slice(0, 16);
  res.setHeader('X-Request-Id', requestId);

  const parsed = anthropicRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      type: 'error',
      error: {
        type: 'invalid_request_error',
        message: `Invalid request: ${parsed.error.issues.map(e => e.message).join(', ')}`,
      },
    });
    return;
  }

  const messages = toOpenAiMessages(parsed.data);
  if (messages.length === 0) {
    res.status(400).json({
      type: 'error',
      error: { type: 'invalid_request_error', message: 'messages must include at least one non-empty message' },
    });
    return;
  }

  const bypassCache = req.get('X-Cosmox-No-Cache') === 'true' || Boolean(req.get('Cache-Control')?.includes('no-cache'));
  const forceCache = req.get('X-Cosmox-Cache') === 'true';
  const useCache = !parsed.data.stream && !bypassCache && (isCacheEnabled() || forceCache);

  const chatInput: RoutedChatInput = {
    messages,
    model: parsed.data.model ?? 'auto',
    temperature: parsed.data.temperature,
    max_tokens: parsed.data.max_tokens ?? 1024,
    top_p: parsed.data.top_p,
    tools: toOpenAiTools(parsed.data.tools),
    tool_choice: toOpenAiToolChoice(parsed.data.tool_choice),
    requestId,
    useCache,
    treatClaudeAliasAsAuto: true,
  };

  if (parsed.data.stream) {
    let clientAborted = false;
    res.on('close', () => {
      if (!res.writableEnded) clientAborted = true;
    });

    const msgId = `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
    let nextBlockIndex = 0;
    let textBlockIndex: number | null = null;
    const openBlocks = new Set<number>();
    const toolBlocks = new Map<number, { blockIndex: number; id: string; name: string }>();
    let lastFinishReason: string | null = null;

    const sendEvent = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    await executeStreamingChat(chatInput, {
      isAborted: () => clientAborted || res.writableEnded,
      onStart: ({ route, attempt }) => {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Routed-Via', `${route.platform}/${route.modelId}`);
        if (attempt > 0) res.setHeader('X-Fallback-Attempts', String(attempt));

        sendEvent('message_start', {
          type: 'message_start',
          message: {
            id: msgId,
            type: 'message',
            role: 'assistant',
            model: route.modelId,
            content: [],
            stop_reason: null,
            stop_sequence: null,
            usage: { input_tokens: 0, output_tokens: 0 },
          },
        });
      },
      onChunk: (chunk) => {
        const choice = chunk.choices[0];
        if (!choice) return;
        if (choice.finish_reason) lastFinishReason = choice.finish_reason;

        const textDelta = choice.delta?.content;
        if (textDelta) {
          if (textBlockIndex === null) {
            textBlockIndex = nextBlockIndex++;
            openBlocks.add(textBlockIndex);
            sendEvent('content_block_start', {
              type: 'content_block_start',
              index: textBlockIndex,
              content_block: { type: 'text', text: '' },
            });
          }
          sendEvent('content_block_delta', {
            type: 'content_block_delta',
            index: textBlockIndex,
            delta: { type: 'text_delta', text: textDelta },
          });
        }

        const toolCalls = choice.delta?.tool_calls;
        if (toolCalls && toolCalls.length > 0) {
          if (textBlockIndex !== null && openBlocks.has(textBlockIndex)) {
            sendEvent('content_block_stop', { type: 'content_block_stop', index: textBlockIndex });
            openBlocks.delete(textBlockIndex);
            textBlockIndex = null;
          }

          for (const [arrIdx, tc] of toolCalls.entries()) {
            const idx = (tc as { index?: number }).index ?? arrIdx;
            let entry = toolBlocks.get(idx);
            if (!entry) {
              const blockIndex = nextBlockIndex++;
              entry = {
                blockIndex,
                id: tc.id || `toolu_${crypto.randomUUID().slice(0, 12)}`,
                name: tc.function?.name || 'tool',
              };
              toolBlocks.set(idx, entry);
              openBlocks.add(blockIndex);
              sendEvent('content_block_start', {
                type: 'content_block_start',
                index: blockIndex,
                content_block: { type: 'tool_use', id: entry.id, name: entry.name, input: {} },
              });
            }
            if (tc.function?.arguments) {
              sendEvent('content_block_delta', {
                type: 'content_block_delta',
                index: entry.blockIndex,
                delta: { type: 'input_json_delta', partial_json: tc.function.arguments },
              });
            }
          }
        }
      },
      onComplete: ({ outputTokens }) => {
        if (nextBlockIndex === 0) {
          sendEvent('content_block_start', {
            type: 'content_block_start',
            index: 0,
            content_block: { type: 'text', text: '' },
          });
          openBlocks.add(0);
        }

        for (const idx of [...openBlocks].sort((a, b) => a - b)) {
          sendEvent('content_block_stop', { type: 'content_block_stop', index: idx });
        }
        openBlocks.clear();

        sendEvent('message_delta', {
          type: 'message_delta',
          delta: {
            stop_reason: mapStopReason(lastFinishReason, toolBlocks.size > 0),
            stop_sequence: null,
          },
          usage: { output_tokens: outputTokens },
        });
        sendEvent('message_stop', { type: 'message_stop' });
        if (!res.writableEnded) res.end();
      },
      onMidStreamError: (err) => {
        sendEvent('error', {
          type: 'error',
          error: { type: 'api_error', message: err.message },
        });
        if (!res.writableEnded) res.end();
      },
      onPreStreamFailure: (err) => {
        res.status(err.status).json({
          type: 'error',
          error: { type: err.type, message: err.message },
        });
      },
    });
    return;
  }

  const outcome = await executeNonStreamingChat(chatInput);
  if (!outcome.ok) {
    res.status(outcome.status).json({
      type: 'error',
      error: { type: outcome.type, message: outcome.message },
    });
    return;
  }

  res.setHeader('X-Routed-Via', `${outcome.routePlatform}/${outcome.routeModel}`);
  if (outcome.attempt > 0) res.setHeader('X-Fallback-Attempts', String(outcome.attempt));
  if (useCache) res.setHeader('X-Cache', outcome.cacheHit ? 'HIT' : 'MISS');

  const firstChoice = outcome.response.choices[0];
  const msg = firstChoice?.message;
  const content: Array<Record<string, unknown>> = [];
  const text = contentToString(msg?.content ?? '');
  if (text) {
    content.push({ type: 'text', text });
  }
  const toolCalls = msg?.tool_calls ?? [];
  for (const tc of toolCalls) {
    content.push({
      type: 'tool_use',
      id: tc.id,
      name: tc.function.name,
      input: safeJsonParseObject(tc.function.arguments),
    });
  }
  if (content.length === 0) {
    content.push({ type: 'text', text: '' });
  }

  res.json({
    id: `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
    type: 'message',
    role: 'assistant',
    model: outcome.response.model,
    content,
    stop_reason: mapStopReason(firstChoice?.finish_reason, toolCalls.length > 0),
    stop_sequence: null,
    usage: {
      input_tokens: outcome.response.usage?.prompt_tokens ?? 0,
      output_tokens: outcome.response.usage?.completion_tokens ?? 0,
    },
  });
});

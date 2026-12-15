import type {
  ChatMessage,
  ChatCompletionResponse,
  ChatCompletionChunk,
  Platform,
} from '@cosmox-multi-llm/shared/types.js';
import { BaseProvider, type CompletionOptions } from './base.js';
import { prepareMessagesForModel } from '../lib/content.js';

/**
 * Generic provider for platforms that use an OpenAI-compatible API.
 * Covers: Groq, Cerebras, SambaNova, NVIDIA NIM, Mistral, OpenRouter,
 * GitHub Models, Fireworks AI, Ollama Cloud, Kilo, Pollinations, LLM7, OVH.
 */
export class OpenAICompatProvider extends BaseProvider {
  readonly platform: Platform;
  readonly name: string;
  private readonly baseUrl: string;
  private readonly extraHeaders: Record<string, string>;
  private readonly validateUrl?: string;
  private readonly customCatalogUrl?: string;
  private readonly allowAnonymous: boolean;
  /** Per-provider HTTP timeout override. Default raised to 45000ms so slow reasoning/MoE models do not abort prematurely. */
  private readonly timeoutMs: number;

  override get catalogUrl() { return this.customCatalogUrl ?? (this.baseUrl + '/models'); }

  constructor(opts: {
    platform: Platform;
    name: string;
    baseUrl: string;
    extraHeaders?: Record<string, string>;
    validateUrl?: string;
    catalogUrl?: string;
    allowAnonymous?: boolean;
    timeoutMs?: number;
  }) {
    super();
    this.platform = opts.platform;
    this.name = opts.name;
    this.baseUrl = opts.baseUrl;
    this.extraHeaders = opts.extraHeaders ?? {};
    this.validateUrl = opts.validateUrl;
    this.customCatalogUrl = opts.catalogUrl;
    this.allowAnonymous = opts.allowAnonymous ?? false;
    this.timeoutMs = opts.timeoutMs ?? 45000;
  }

  private authHeaders(apiKey: string): Record<string, string> {
    if (this.allowAnonymous && /^(anonymous|anon|none|free|no-key)$/i.test(apiKey.trim())) {
      return { ...this.extraHeaders };
    }
    return { 'Authorization': `Bearer ${apiKey}`, ...this.extraHeaders };
  }

  private buildRequestBody(messages: ChatMessage[], modelId: string, options: CompletionOptions | undefined, stream: boolean) {
    const formattedMessages = prepareMessagesForModel(messages, modelId);
    const hasTools = Array.isArray(options?.tools) && options.tools.length > 0;
    const body: Record<string, unknown> = {
      model: modelId,
      messages: formattedMessages,
    };
    if (options?.temperature !== undefined) body.temperature = options.temperature;
    if (options?.max_tokens !== undefined) body.max_tokens = options.max_tokens;
    // Many NIM / Moonshot / reasoning endpoints validate strict `0 < top_p < 1` or reject default `top_p: 1`.
    if (options?.top_p !== undefined && options.top_p < 1) body.top_p = options.top_p;
    if (hasTools) {
      body.tools = options!.tools;
      if (options?.tool_choice !== undefined) body.tool_choice = options.tool_choice;
      if (options?.parallel_tool_calls !== undefined) body.parallel_tool_calls = options.parallel_tool_calls;
    }
    if (stream) body.stream = true;
    return body;
  }

  async chatCompletion(
    apiKey: string,
    messages: ChatMessage[],
    modelId: string,
    options?: CompletionOptions,
  ): Promise<ChatCompletionResponse> {
    const res = await this.fetchWithTimeout(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        ...this.authHeaders(apiKey),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(this.buildRequestBody(messages, modelId, options, false)),
    }, this.timeoutMs);

    if (!res.ok) {
      const detail = await this.readErrorDetail(res);
      throw new Error(`${this.name} API error ${res.status}: ${detail}`);
    }

    const data = await res.json() as ChatCompletionResponse;
    normalizeChoices(data);
    data._routed_via = { platform: this.platform, model: modelId };
    return data;
  }

  async *streamChatCompletion(
    apiKey: string,
    messages: ChatMessage[],
    modelId: string,
    options?: CompletionOptions,
  ): AsyncGenerator<ChatCompletionChunk> {
    const res = await this.fetchWithTimeout(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        ...this.authHeaders(apiKey),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(this.buildRequestBody(messages, modelId, options, true)),
    }, this.timeoutMs);

    if (!res.ok) {
      const detail = await this.readErrorDetail(res);
      throw new Error(`${this.name} API error ${res.status}: ${detail}`);
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();
    let buffer = '';
    let emittedContentChars = 0;
    let sawToolCalls = false;
    let accumulatedReasoning = '';

    const processLine = (line: string): { done: boolean; chunk?: ChatCompletionChunk } => {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data: ')) return { done: false };
      const raw = trimmed.slice(6);
      if (raw === '[DONE]') return { done: true };
      try {
        const chunk = JSON.parse(raw) as ChatCompletionChunk;
        for (const choice of chunk.choices ?? []) {
          const delta = choice.delta as Record<string, unknown> | undefined;
          if (!delta) continue;
          if (Array.isArray(delta.content)) {
            delta.content = delta.content
              .map((seg: any) => (typeof seg === 'string' ? seg : (seg?.text ?? '')))
              .join('');
          }
          if (typeof delta.content === 'string' && delta.content.length > 0) {
            emittedContentChars += delta.content.length;
          }
          if (Array.isArray(delta.tool_calls) && delta.tool_calls.length > 0) {
            sawToolCalls = true;
          }
          const r = typeof delta.reasoning_content === 'string'
            ? delta.reasoning_content
            : (typeof delta.reasoning === 'string' ? delta.reasoning : '');
          if (r) {
            delta.reasoning_content = r;
            accumulatedReasoning += r;
          }
        }
        return { done: false, chunk };
      } catch {
        return { done: false };
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const parsed = processLine(line);
        if (parsed.done) {
          if (emittedContentChars === 0 && !sawToolCalls && accumulatedReasoning.length > 0) {
            yield {
              id: this.makeId(),
              object: 'chat.completion.chunk',
              created: Math.floor(Date.now() / 1000),
              model: modelId,
              choices: [{ index: 0, delta: { content: accumulatedReasoning }, finish_reason: null }],
            };
          }
          return;
        }
        if (parsed.chunk) yield parsed.chunk;
      }
    }

    if (buffer.trim()) {
      const parsed = processLine(buffer);
      if (parsed.chunk) yield parsed.chunk;
    }

    if (emittedContentChars === 0 && !sawToolCalls && accumulatedReasoning.length > 0) {
      yield {
        id: this.makeId(),
        object: 'chat.completion.chunk',
        created: Math.floor(Date.now() / 1000),
        model: modelId,
        choices: [{ index: 0, delta: { content: accumulatedReasoning }, finish_reason: 'stop' }],
      };
    }
  }

  async validateKey(apiKey: string): Promise<boolean> {
    const url = this.validateUrl ?? `${this.baseUrl}/models`;
    const res = await this.fetchWithTimeout(url, {
      method: 'GET',
      headers: this.authHeaders(apiKey),
    }, 10000);
    return res.status !== 401 && res.status !== 403;
  }
}

function normalizeChoices(data: ChatCompletionResponse): void {
  for (const choice of data.choices ?? []) {
    const msg = choice.message as ChatMessage & {
      reasoning_content?: string;
      reasoning?: string;
      content: unknown;
    };
    if (Array.isArray(msg.content)) {
      msg.content = (msg.content as Array<{ text?: string; type?: string }>)
        .map(seg => (typeof seg === 'string' ? seg : (seg.text ?? '')))
        .join('');
    }
    const hasToolCalls = Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0;
    if (!hasToolCalls && (msg.content === '' || msg.content == null)) {
      const fold = (typeof msg.reasoning_content === 'string' && msg.reasoning_content.length > 0)
        ? msg.reasoning_content
        : (typeof msg.reasoning === 'string' && msg.reasoning.length > 0 ? msg.reasoning : null);
      if (fold !== null) msg.content = fold;
    }
  }
}

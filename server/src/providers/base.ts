import type {
  ChatMessage,
  ChatCompletionResponse,
  ChatCompletionChunk,
  ChatToolDefinition,
  ChatToolChoice,
  Platform,
} from '@cosmox-multi-llm/shared/types.js';

export interface CompletionOptions {
  model?: string;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  tools?: ChatToolDefinition[];
  tool_choice?: ChatToolChoice;
  parallel_tool_calls?: boolean;
}

export abstract class BaseProvider {
  get catalogUrl(): string | undefined { return undefined; }
  abstract readonly platform: Platform;
  abstract readonly name: string;

  abstract chatCompletion(
    apiKey: string,
    messages: ChatMessage[],
    modelId: string,
    options?: CompletionOptions,
  ): Promise<ChatCompletionResponse>;

  abstract streamChatCompletion(
    apiKey: string,
    messages: ChatMessage[],
    modelId: string,
    options?: CompletionOptions,
  ): AsyncGenerator<ChatCompletionChunk>;

  abstract validateKey(apiKey: string): Promise<boolean>;

  protected async fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs = 45000,
  ): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
  }

  protected async readErrorDetail(res: Response): Promise<string> {
    let rawText = '';
    let parsed: any = null;
    try {
      if (typeof res.text === 'function') {
        rawText = await res.text();
        try { parsed = JSON.parse(rawText); } catch { /* plain text response */ }
      } else if (typeof res.json === 'function') {
        parsed = await res.json();
      }
    } catch {
      // Fall back to statusText
    }
    const msg =
      parsed?.error?.message ||
      parsed?.errors?.[0]?.message ||
      parsed?.detail ||
      parsed?.message ||
      parsed?.title ||
      rawText.trim().slice(0, 240);
    return msg || res.statusText || 'Error';
  }

  protected makeId(): string {
    return `chatcmpl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

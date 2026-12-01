import type { ChatMessage } from '@cosmox-multi-llm/shared/types.js';

// OpenAI-spec message content can be one of:
//   - string                        (plain text)
//   - null                          (assistant with tool_calls only)
//   - Array<ContentBlock>           (multimodal envelope; we extract text only)
//
// cosmox-multi-llm accepts the array envelope so clients like opencode and
// continue.dev (which always serialize as arrays) don't 400. Non-text blocks
// are dropped silently — vision/audio aren't supported (see README).
export type ContentTextBlock = { type: 'text'; text: string };
export type ContentBlock = ContentTextBlock | { type: string; [key: string]: unknown };

export function contentToString(content: unknown): string {
  if (typeof content === 'string') return content;
  if (content == null) return '';
  if (Array.isArray(content)) {
    return content
      .map((b) => (typeof b === 'string' ? b : (b as ContentTextBlock)?.type === 'text' ? (b as ContentTextBlock).text : ''))
      .join('');
  }
  return '';
}

export function flattenMessageContent(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((m) => ({
    ...m,
    content: contentToString(m.content),
  }));
}

/**
 * Strips non-text multimodal blocks (e.g. image_url) for non-vision models while
 * preserving null (assistant tool_calls) and text-only arrays untouched.
 */
export function prepareMessagesForModel(messages: ChatMessage[], modelId: string): ChatMessage[] {
  if (isVisionModel(modelId)) return messages;

  return messages.map((m) => {
    if (!Array.isArray(m.content)) return m;
    const hasNonTextBlock = m.content.some(
      (b) => typeof b !== 'string' && (b as { type?: unknown })?.type !== 'text',
    );
    if (!hasNonTextBlock) return m;
    return {
      ...m,
      content: contentToString(m.content),
    };
  });
}

export function isVisionModel(modelId: string): boolean {
  const normalized = modelId.toLowerCase();
  return (
    normalized.includes('gemini') ||
    normalized.includes('gpt-4o') ||
    normalized.includes('claude-3') ||
    normalized.includes('pixtral') ||
    normalized.includes('qwen-vl') ||
    normalized.includes('qwen2-vl') ||
    normalized.includes('qwen3-vl') ||
    normalized.includes('vision') ||
    normalized.includes('scout') ||
    normalized.includes('glm-4v') ||
    normalized.includes('glm-4.6v')
  );
}


import { describe, it, expect } from 'vitest';
import { contentToString, flattenMessageContent, prepareMessagesForModel } from '../../lib/content.js';

describe('contentToString', () => {
  it('passes strings through', () => {
    expect(contentToString('hello')).toBe('hello');
    expect(contentToString('')).toBe('');
  });

  it('treats null and undefined as empty string', () => {
    expect(contentToString(null)).toBe('');
    expect(contentToString(undefined)).toBe('');
  });

  it('joins text blocks in OpenAI multimodal array envelope', () => {
    expect(contentToString([
      { type: 'text', text: 'hello ' },
      { type: 'text', text: 'world' },
    ])).toBe('hello world');
  });

  it('drops non-text blocks silently (image_url etc.) — vision unsupported', () => {
    expect(contentToString([
      { type: 'text', text: 'describe ' },
      { type: 'image_url', image_url: { url: 'https://example.com/x.png' } },
      { type: 'text', text: 'this' },
    ])).toBe('describe this');
  });

  it('handles an array of bare strings (some clients send this)', () => {
    expect(contentToString(['foo', 'bar'])).toBe('foobar');
  });

  it('returns empty string for unrecognized types instead of throwing', () => {
    expect(contentToString(42 as unknown)).toBe('');
    expect(contentToString({ unknown: true } as unknown)).toBe('');
  });
});

describe('flattenMessageContent', () => {
  it('converts every message content to a string', () => {
    const out = flattenMessageContent([
      { role: 'user', content: 'plain' },
      { role: 'user', content: [{ type: 'text', text: 'array' }] },
      { role: 'assistant', content: null, tool_calls: [{ id: 'x', type: 'function', function: { name: 'f', arguments: '{}' } }] },
    ]);
    expect(out[0].content).toBe('plain');
    expect(out[1].content).toBe('array');
    expect(out[2].content).toBe('');
  });

  it('preserves other message fields (tool_calls, name, tool_call_id)', () => {
    const out = flattenMessageContent([
      { role: 'tool', content: 'result', tool_call_id: 'call-1', name: 'fn' },
    ]);
    expect(out[0]).toMatchObject({
      role: 'tool',
      content: 'result',
      tool_call_id: 'call-1',
      name: 'fn',
    });
  });
});

describe('prepareMessagesForModel', () => {
  const sampleMessages = [
    { role: 'user' as const, content: [{ type: 'text', text: 'hi' }] },
    { role: 'assistant' as const, content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'fn', arguments: '{}' } }] },
    { role: 'user' as const, content: [{ type: 'text', text: 'look ' }, { type: 'image_url', image_url: { url: 'https://example.com/a.png' } }] },
  ];

  it('preserves null and text-only arrays while flattening image payloads for non-vision models', () => {
    const out = prepareMessagesForModel(sampleMessages, 'llama-3.3-70b-versatile');
    expect(Array.isArray(out[0].content)).toBe(true);
    expect(out[1].content).toBeNull();
    expect(out[2].content).toBe('look ');
  });

  it('keeps image blocks intact for vision models', () => {
    const out = prepareMessagesForModel(sampleMessages, 'gemini-2.5-flash');
    expect(Array.isArray(out[2].content)).toBe(true);
    expect((out[2].content as unknown[]).length).toBe(2);
  });
});

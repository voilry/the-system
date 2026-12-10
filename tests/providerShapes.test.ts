/**
 * THE SYSTEM — the shapes a request can be sent in.
 *
 * Source of truth: docs/plan.md 16.2 — the provider is a swappable setting,
 * and the structured-output mode is used "where the provider supports it".
 *
 * A provider that refuses a parameter says which one. The app reads the
 * refusal and asks again in the shape the provider asked for, so a night is
 * not lost to a provider that is otherwise perfect.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { complete } from '../src/ai/client';
import type { ProviderSettings } from '../src/domain/settings';
import { compat } from '../src/ai/providerCompat';

function settings(overrides: Partial<ProviderSettings> = {}): ProviderSettings {
  return {
    baseUrl: 'https://compat.example.com/v1',
    apiKey: 'sk-test',
    model: 'a-model',
    maxTokens: 4096,
    temperature: 0.7,
    ...overrides,
  };
}

/** The bodies the app sent, so the test can read the shape of each one. */
interface Sent {
  url: string;
  body: Record<string, unknown>;
}

function fakeFetch(responses: Array<{ status: number; body: string }>): {
  sent: Sent[];
  restore: () => void;
} {
  const original = globalThis.fetch;
  const sent: Sent[] = [];
  let index = 0;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) as Record<string, unknown> });
    const answer = responses[Math.min(index, responses.length - 1)];
    index += 1;
    return {
      ok: answer?.status === 200,
      status: answer?.status ?? 200,
      json: async () => JSON.parse(answer?.body ?? '{}'),
      text: async () => answer?.body ?? '',
    };
  }) as unknown as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = original; } };
}

const afterEachRestore = (): void => {
  compat.rememberMaxTokensField('https://compat.example.com/v1', 'max_tokens');
  compat.enableJsonSchema('https://compat.example.com/v1');
};

afterEach(() => {
  afterEachRestore();
  vi.restoreAllMocks();
});

describe('the shape of the request', () => {
  it('is the one every provider takes', async () => {
    const { sent, restore } = fakeFetch([
      { status: 200, body: JSON.stringify({ choices: [{ message: { content: '{}' } }] }) },
    ]);
    try {
      await complete(settings(), { system: 'the prompt', messages: [] });
    } finally {
      restore();
    }
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body.max_tokens).toBe(4096);
    expect(sent[0]?.body.temperature).toBe(0.7);
  });

  it('takes the token limit in the field the provider asked for', async () => {
    const { sent, restore } = fakeFetch([
      {
        status: 400,
        body: JSON.stringify({
          error: {
            message:
              "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead.",
          },
        }),
      },
      { status: 200, body: JSON.stringify({ choices: [{ message: { content: '{}' } }] }) },
    ]);
    try {
      const result = await complete(settings(), { system: 'the prompt', messages: [] });
      expect(result.text).toBe('{}');
    } finally {
      restore();
    }
    expect(sent).toHaveLength(2);
    expect(sent[0]?.body.max_tokens).toBe(4096);
    expect(sent[1]?.body.max_completion_tokens).toBe(4096);
    expect(sent[1]?.body.max_tokens).toBeUndefined();
  });

  it('asks without the structured-output mode when the provider refuses it', async () => {
    const { sent, restore } = fakeFetch([
      { status: 400, body: JSON.stringify({ error: { message: 'response_format is not supported' } }) },
      { status: 200, body: JSON.stringify({ choices: [{ message: { content: '{}' } }] }) },
    ]);
    try {
      await complete(
        settings(),
        { system: 'the prompt', messages: [], jsonSchema: { name: 'plan', schema: {} } },
      );
    } finally {
      restore();
    }
    expect(sent).toHaveLength(2);
    expect(sent[0]?.body.response_format).toBeDefined();
    expect(sent[1]?.body.response_format).toBeUndefined();
  });

  it('asks without the temperature when the provider refuses it', async () => {
    const { sent, restore } = fakeFetch([
      {
        status: 400,
        body: JSON.stringify({
          error: {
            message:
              "Unsupported value: 'temperature' does not support 0.7 with this model. Only the default (1) is supported.",
          },
        }),
      },
      { status: 200, body: JSON.stringify({ choices: [{ message: { content: '{}' } }] }) },
    ]);
    try {
      await complete(settings(), { system: 'the prompt', messages: [] });
    } finally {
      restore();
    }
    expect(sent).toHaveLength(2);
    expect(sent[0]?.body.temperature).toBe(0.7);
    expect(sent[1]?.body.temperature).toBeUndefined();
  });

  it('does not ask again for a shape the provider already refused', async () => {
    const { sent, restore } = fakeFetch([
      { status: 400, body: JSON.stringify({ error: { message: 'response_format is not supported' } }) },
      { status: 200, body: JSON.stringify({ choices: [{ message: { content: '{}' } }] }) },
    ]);
    try {
      await complete(
        settings(),
        { system: 'the prompt', messages: [], jsonSchema: { name: 'plan', schema: {} } },
      );
      // The second call already knows: the mode is not asked for again.
      await complete(
        settings(),
        { system: 'the prompt', messages: [], jsonSchema: { name: 'plan', schema: {} } },
      );
    } finally {
      restore();
    }
    expect(sent).toHaveLength(3);
    expect(sent[2]?.body.response_format).toBeUndefined();
  });

  it('posts to the endpoint the user typed, once', async () => {
    const { sent, restore } = fakeFetch([
      { status: 200, body: JSON.stringify({ choices: [{ message: { content: '{}' } }] }) },
    ]);
    try {
      await complete(
        settings({ baseUrl: 'https://compat.example.com/v1/chat/completions' }),
        { system: 'the prompt', messages: [] },
      );
    } finally {
      restore();
    }
    expect(sent[0]?.url).toBe('https://compat.example.com/v1/chat/completions');
  });

  it('gives up on a refusal that is not about a shape', async () => {
    const { sent, restore } = fakeFetch([
      { status: 401, body: JSON.stringify({ error: { message: 'invalid api key' } }) },
    ]);
    try {
      await expect(complete(settings(), { system: 'the prompt', messages: [] })).rejects.toThrow(
        'failed with 401',
      );
    } finally {
      restore();
    }
    expect(sent).toHaveLength(1);
  });

  it('refuses to call an endpoint that is not there', async () => {
    await expect(
      complete(settings({ baseUrl: '' }), { system: 'the prompt', messages: [] }),
    ).rejects.toThrow('No endpoint');
  });
});

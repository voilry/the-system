/**
 * THE SYSTEM — the provider.
 *
 * Source of truth: docs/plan.md 6.3 (the nightly call) and 18 ("Model
 * unreachable: pre-generated fallback content keeps the day running").
 *
 * The app asks one question in two places: "is there a model to talk to?"
 * The answer is not "is there an API key?" A model running on the user's own
 * machine answers without one.
 */

import { describe, expect, it, vi } from 'vitest';

import {
  COMPLETION_TIMEOUT_MS,
  complete,
  extractJson,
  isCleartextEndpoint,
  isLocalEndpoint,
  providerReady,
} from '../src/ai/client';
import type { ProviderSettings } from '../src/domain/settings';

function settings(overrides: Partial<ProviderSettings> = {}): ProviderSettings {
  return {
    baseUrl: 'https://api.example.com/v1',
    apiKey: 'sk-test',
    model: 'a-model',
    maxTokens: 4096,
    temperature: 0.7,
    ...overrides,
  };
}

describe('the provider', () => {
  it('is ready with an endpoint, a model and a key', () => {
    expect(providerReady(settings())).toBe(true);
  });

  it('is not ready without an endpoint', () => {
    expect(providerReady(settings({ baseUrl: '  ' }))).toBe(false);
  });

  it('is not ready without a model', () => {
    expect(providerReady(settings({ model: '' }))).toBe(false);
  });

  it('is ready without a key when the model runs on the machine', () => {
    expect(providerReady(settings({ apiKey: '', baseUrl: 'http://localhost:11434/v1' }))).toBe(true);
  });

  it('is not ready without a key when the model runs somewhere else', () => {
    expect(providerReady(settings({ apiKey: '', baseUrl: 'https://api.example.com/v1' }))).toBe(false);
  });

  it('knows the local hosts', () => {
    for (const url of [
      'http://localhost:11434/v1',
      'https://127.0.0.1:1234/v1',
      'http://10.0.2.2:11434/v1',
      'http://my-model.local:8080/v1',
    ]) {
      expect(isLocalEndpoint(url)).toBe(true);
    }
  });

  it('does not mistake a remote host for a local one', () => {
    for (const url of [
      'https://api.example.com/v1',
      'https://localhost.example.com/v1',
      'https://mylocal.host/v1',
    ]) {
      expect(isLocalEndpoint(url)).toBe(false);
    }
  });

  it('has no endpoint at all when the settings are empty', () => {
    expect(isLocalEndpoint('')).toBe(false);
  });
});

describe('the plain connection', () => {
  it('is the user’s own machine', () => {
    // A model on the phone, on the host machine or on the user’s own
    // network may answer in plain http: the traffic never leaves the room.
    for (const url of [
      'http://localhost:11434/v1',
      'http://127.0.0.1:1234/v1',
      'http://10.0.2.2:11434/v1',
      'http://my-model.local:8080/v1',
      'http://192.168.1.10:1234/v1',
      'http://10.1.2.3:1234/v1',
      'http://172.16.0.9:1234/v1',
    ]) {
      expect(isCleartextEndpoint(url)).toBe(false);
    }
  });

  it('is somebody else’s computer', () => {
    // plan.md 16.4 — the letter, the goals and the day’s digest go to the
    // provider every night. On a plain connection they would be on the wire
    // in the clear.
    for (const url of [
      'http://api.example.com/v1',
      'http://192.169.1.10:1234/v1',
      'http://172.32.0.9:1234/v1',
      'http://mylocal.host/v1',
    ]) {
      expect(isCleartextEndpoint(url)).toBe(true);
    }
  });

  it('is never a secure endpoint', () => {
    expect(isCleartextEndpoint('https://api.example.com/v1')).toBe(false);
    expect(isCleartextEndpoint('')).toBe(false);
  });

  it('is refused before anything is sent', async () => {
    // The call never leaves the phone: no fetch, no key, no letter.
    const original = globalThis.fetch;
    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: '{}' } }] }),
        text: async () => '',
      };
    }) as unknown as typeof fetch;

    try {
      await expect(
        complete(settings({ baseUrl: 'http://api.example.com/v1' }), {
          system: 'the prompt',
          messages: [],
        }),
      ).rejects.toThrow('https');
      expect(called).toBe(false);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('is not a model the app will use', () => {
    // The app says no before it sends anything: the starter day runs and the
    // Settings screen says why.
    expect(providerReady(settings({ baseUrl: 'http://api.example.com/v1' }))).toBe(false);
  });
});

describe('the model answer', () => {
  it('is read from a fenced block', () => {
    expect(extractJson('```json\n{"focus":"sleep"}\n```')).toEqual({ focus: 'sleep' });
  });

  it('is read from prose around one object', () => {
    expect(extractJson('Here is the day: {"focus":"sleep"} — good luck.')).toEqual({
      focus: 'sleep',
    });
  });

  it('is read from prose around a list of days', () => {
    // A two-day plan is a list. The prose around it must not cost the night
    // its plan.
    const answer = extractJson('Two days:\n[{"date":"2026-01-01"},{"date":"2026-01-02"}]');
    expect(Array.isArray(answer)).toBe(true);
    expect(answer).toHaveLength(2);
  });

  it('keeps a wrapper object whole', () => {
    // The object may hold the list inside it. The list must not be read on
    // its own.
    const answer = extractJson('Here: {"plans":[{"date":"2026-01-01"}]}');
    expect(answer).toEqual({ plans: [{ date: '2026-01-01' }] });
  });

  it('refuses an answer that is not JSON', () => {
    expect(() => extractJson('the day is about sleep')).toThrow();
  });

  it('refuses an empty answer', () => {
    expect(() => extractJson('   ')).toThrow();
  });
});

describe('the deadline', () => {
  it('gives up on a provider that sends the headers and then goes quiet', async () => {
    // The deadline covers the whole exchange, not only the headers. A
    // provider that answers with the headers and then stalls would hold the
    // planning call open, and the day would never start.
    vi.useFakeTimers();
    const original = globalThis.fetch;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      const signal = init.signal as AbortSignal | undefined;
      return {
        ok: true,
        status: 200,
        json: () =>
          new Promise((_resolve, reject) => {
            signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
        text: async () => '',
      };
    }) as unknown as typeof fetch;

    try {
      const pending = complete(settings(), { system: 'the prompt', messages: [] });
      const assertion = expect(pending).rejects.toThrow('did not answer in time');
      await vi.advanceTimersByTimeAsync(COMPLETION_TIMEOUT_MS + 10);
      await assertion;
    } finally {
      globalThis.fetch = original;
      vi.useRealTimers();
    }
  });

  it('does not talk to a provider that was cancelled before the call started', async () => {
    // A signal that was already aborted never fires again, so a listener
    // alone would let the call go out anyway.
    const original = globalThis.fetch;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      const signal = init.signal as AbortSignal | undefined;
      if (signal?.aborted) throw new Error('aborted');
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: '{}' } }] }),
        text: async () => '',
      };
    }) as unknown as typeof fetch;

    const controller = new AbortController();
    controller.abort();
    try {
      // A cancelled call is its own thing: it is not a provider that failed,
      // and the day is left alone rather than replaced by a fallback.
      await expect(
        complete(settings(), { system: 'the prompt', messages: [] }, controller.signal),
      ).rejects.toThrow('cancelled');
    } finally {
      globalThis.fetch = original;
    }
  });
});

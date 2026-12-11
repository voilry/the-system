/**
 * THE SYSTEM — the awakening distillation, the model's side.
 *
 * Source of truth: docs/plan.md 10.1 ("The AI distills it into the profile
 * and archives the original"), 10.3 ("What it writes down"), 13 and 17 (code
 * owns the limits).
 *
 * The model writes the words. Code owns the limits: an answer that breaks
 * the shape is a failed call, not a broken profile, and there is no
 * fallback, because the profile the user wrote is already usable.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const client = vi.hoisted(() => ({
  text: '{}',
  fail: false,
  calls: [] as Array<{ settings: unknown; request: unknown; shape: unknown }>,
}));

vi.mock('../src/ai/client', async () => {
  const actual = await vi.importActual<typeof import('../src/ai/client')>('../src/ai/client');
  return {
    ...actual,
    completeStructured: vi.fn(async (settings: unknown, request: unknown, shape: unknown) => {
      client.calls.push({ settings, request, shape });
      if (client.fail) throw new Error('the endpoint refused the call');
      return {
        text: client.text,
        usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
      };
    }),
  };
});

import { runAwakening } from '../src/ai/awakening';
import { createWorld } from '../src/engine/world';
import type { ProviderSettings } from '../src/domain/settings';

const SETTINGS: ProviderSettings = {
  baseUrl: 'https://example.test/v1',
  apiKey: 'key',
  model: 'a-model',
  maxTokens: 2000,
  temperature: 0.4,
};

const VALID = {
  profile: {
    goals: ['Run a 5k'],
    baseline: 'Has not run in two years.',
    constraints: [],
    works: [],
    fails: [],
    avoid: [],
    observations: [],
  },
  needsMap: [],
  stats: [],
  handoff: '',
};

beforeEach(() => {
  client.text = JSON.stringify(VALID);
  client.fail = false;
  client.calls.length = 0;
});

describe('the distillation', () => {
  it('reads the letter and the profile', async () => {
    const state = createWorld();
    state.profile.letter = 'I want to run again.';
    state.profile.goals = ['run a 5k'];

    const result = await runAwakening({ state, settings: SETTINGS });

    expect(result.ok).toBe(true);
    const request = client.calls[0]?.request as { messages: Array<{ content: string }> };
    expect(request.messages[0]?.content).toContain('I want to run again.');
    expect(request.messages[0]?.content).toContain('run a 5k');
  });

  it('carries the persona into the system prompt', async () => {
    const state = createWorld();
    state.profile.persona = 'sarcastic';

    await runAwakening({ state, settings: SETTINGS });

    const request = client.calls[0]?.request as { system: string };
    expect(request.system).toContain('Persona style guide: Sarcastic');
  });

  it('carries the frozen prompt with it', async () => {
    const state = createWorld();
    await runAwakening({ state, settings: SETTINGS });
    const request = client.calls[0]?.request as { system: string };
    expect(request.system).toContain('You are The System.');
  });

  it('gives back what the model wrote', async () => {
    const state = createWorld();
    const result = await runAwakening({ state, settings: SETTINGS });
    expect(result.output?.profile?.goals).toEqual(['Run a 5k']);
    expect(result.usage?.totalTokens).toBe(30);
  });
});

describe('a failed distillation', () => {
  it('leaves the profile as the user wrote it', async () => {
    // There is no fallback here: a failed distillation is a failed call, and
    // the profile the user wrote is already usable.
    const state = createWorld();
    state.profile.letter = 'I want to run again.';
    client.fail = true;

    const result = await runAwakening({ state, settings: SETTINGS });

    expect(result.ok).toBe(false);
    expect(result.output).toBeUndefined();
    expect(state.profile.letter).toBe('I want to run again.');
  });

  it('says why the call failed', async () => {
    const state = createWorld();
    client.fail = true;
    const result = await runAwakening({ state, settings: SETTINGS });
    expect(result.error).toContain('the endpoint refused the call');
  });

  it('refuses an answer that breaks the shape', async () => {
    // plan.md 13 and 17 — code owns the limits. An answer that breaks them
    // is a failed call, not a broken profile.
    const state = createWorld();
    client.text = JSON.stringify({ profile: { goals: 'not a list' } });

    const result = await runAwakening({ state, settings: SETTINGS });

    expect(result.ok).toBe(false);
    expect(result.output).toBeUndefined();
    expect(result.error).toContain('did not fit the profile shape');
  });

  it('refuses an answer that is not JSON at all', async () => {
    const state = createWorld();
    client.text = 'I could not do that.';
    const result = await runAwakening({ state, settings: SETTINGS });
    expect(result.ok).toBe(false);
  });
});

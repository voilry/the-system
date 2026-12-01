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

import { describe, expect, it } from 'vitest';

import { isLocalEndpoint, providerReady, type ProviderSettings } from '../src/ai/client';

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

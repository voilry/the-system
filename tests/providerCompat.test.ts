/**
 * THE SYSTEM — what the provider will accept.
 *
 * Source of truth: docs/plan.md 16.2 — "OpenAI-compatible API, so the
 * provider is a swappable setting" and "Structured output or JSON-schema
 * mode where the provider supports it".
 *
 * The rules are here, away from the network, so they can be checked without
 * a server: the endpoint the user typed, the refusal the provider sent
 * back, and the shape the app asks for next.
 */

import { describe, expect, it } from 'vitest';

import {
  chatEndpoint,
  hostOf,
  isLocalEndpoint,
  isTransientStatus,
  isUsableBaseUrl,
  maxTokensRejection,
  normalizeBaseUrl,
  ProviderCompat,
  responseFormatRejection,
  temperatureRejection,
} from '../src/ai/providerCompat';

describe('the endpoint', () => {
  it('is read from what the user typed', () => {
    expect(hostOf('https://api.example.com/v1')).toBe('api.example.com');
    expect(hostOf('api.example.com/v1')).toBe('api.example.com');
    expect(hostOf('api.example.com:8080/v1')).toBe('api.example.com');
    expect(hostOf('http://user:pass@api.example.com/v1')).toBe('api.example.com');
    expect(hostOf('http://[::1]:1234/v1')).toBe('::1');
  });

  it('takes the scheme the user left out', () => {
    // People paste the host. The app asks for the secure one and only
    // drops to plain http for a model on the same network.
    expect(normalizeBaseUrl('api.example.com/v1')).toBe('https://api.example.com/v1');
    expect(normalizeBaseUrl('localhost:11434/v1')).toBe('http://localhost:11434/v1');
    expect(normalizeBaseUrl('https://api.example.com/v1/')).toBe('https://api.example.com/v1');
    expect(normalizeBaseUrl('  ')).toBe('');
  });

  it('is usable when it can be called', () => {
    expect(isUsableBaseUrl('https://api.example.com/v1')).toBe(true);
    expect(isUsableBaseUrl('api.example.com/v1')).toBe(true);
    expect(isUsableBaseUrl('http://192.168.1.10:1234/v1')).toBe(true);
  });

  it('is not usable when it is not an endpoint', () => {
    expect(isUsableBaseUrl('')).toBe(false);
    expect(isUsableBaseUrl('   ')).toBe(false);
    expect(isUsableBaseUrl('a-model')).toBe(false);
    expect(isUsableBaseUrl('file:///etc/passwd')).toBe(false);
    expect(isUsableBaseUrl('ftp://example.com')).toBe(false);
  });

  it('is not appended to itself', () => {
    // The endpoint people paste is sometimes the whole thing.
    expect(chatEndpoint('https://api.example.com/v1')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
    expect(chatEndpoint('https://api.example.com/v1/chat/completions')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
    expect(chatEndpoint('https://api.example.com/v1/chat/completions/')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
    expect(chatEndpoint('')).toBe('');
  });
});

describe('the local model', () => {
  it('is still the local model', () => {
    expect(isLocalEndpoint('http://localhost:11434/v1')).toBe(true);
    expect(isLocalEndpoint('https://127.0.0.1:1234/v1')).toBe(true);
    expect(isLocalEndpoint('http://10.0.2.2:11434/v1')).toBe(true);
    expect(isLocalEndpoint('http://my-model.local:8080/v1')).toBe(true);
    expect(isLocalEndpoint('localhost:11434/v1')).toBe(true);
  });

  it('is not a local model', () => {
    expect(isLocalEndpoint('https://api.example.com/v1')).toBe(false);
    expect(isLocalEndpoint('https://localhost.example.com/v1')).toBe(false);
    expect(isLocalEndpoint('https://mylocal.host/v1')).toBe(false);
    expect(isLocalEndpoint('')).toBe(false);
  });
});

describe('the refusal', () => {
  it('names the token limit field the provider wants', () => {
    const body = JSON.stringify({
      error: {
        message:
          "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead.",
      },
    });
    expect(maxTokensRejection(400, body)).toBe(true);
    expect(maxTokensRejection(422, body)).toBe(true);
    expect(maxTokensRejection(500, body)).toBe(false);
    expect(maxTokensRejection(400, 'something else entirely')).toBe(false);
  });

  it('names the structured-output mode the provider refuses', () => {
    expect(responseFormatRejection(400, "response_format is not supported")).toBe(true);
    expect(responseFormatRejection(400, "Unknown parameter: json_schema")).toBe(true);
    expect(responseFormatRejection(400, 'the schema is invalid')).toBe(false);
    expect(responseFormatRejection(500, 'response_format is not supported')).toBe(false);
  });

  it('names the temperature the provider refuses', () => {
    expect(
      temperatureRejection(
        400,
        "Unsupported value: 'temperature' does not support 0.7 with this model. Only the default (1) is supported.",
      ),
    ).toBe(true);
    expect(temperatureRejection(400, 'the temperature was too high')).toBe(false);
  });

  it('knows which failures come and go', () => {
    expect(isTransientStatus(429)).toBe(true);
    expect(isTransientStatus(500)).toBe(true);
    expect(isTransientStatus(503)).toBe(true);
    expect(isTransientStatus(408)).toBe(true);
    // A refused key and a model that does not exist are the same twice.
    expect(isTransientStatus(401)).toBe(false);
    expect(isTransientStatus(403)).toBe(false);
    expect(isTransientStatus(404)).toBe(false);
    expect(isTransientStatus(400)).toBe(false);
  });
});

describe('what the app learned', () => {
  it('starts with the shape every provider takes', () => {
    const compat = new ProviderCompat();
    expect(compat.maxTokensField('https://api.example.com/v1')).toBe('max_tokens');
    expect(compat.jsonSchemaEnabled('https://api.example.com/v1')).toBe(true);
  });

  it('remembers the shape the provider asked for', () => {
    const compat = new ProviderCompat();
    compat.rememberMaxTokensField('https://api.example.com/v1', 'max_completion_tokens');
    compat.disableJsonSchema('https://api.example.com/v1');
    expect(compat.maxTokensField('https://api.example.com/v1')).toBe('max_completion_tokens');
    expect(compat.jsonSchemaEnabled('https://api.example.com/v1')).toBe(false);
  });

  it('keeps one provider apart from another', () => {
    const compat = new ProviderCompat();
    compat.disableJsonSchema('https://api.example.com/v1');
    expect(compat.jsonSchemaEnabled('https://other.example.com/v1')).toBe(true);
  });

  it('asks for the mode again when the provider is asked again', () => {
    const compat = new ProviderCompat();
    compat.disableJsonSchema('https://api.example.com/v1');
    compat.enableJsonSchema('https://api.example.com/v1');
    expect(compat.jsonSchemaEnabled('https://api.example.com/v1')).toBe(true);
  });

  it('remembers the shape however the endpoint was written', () => {
    const compat = new ProviderCompat();
    compat.rememberMaxTokensField('https://api.example.com/v1/', 'max_completion_tokens');
    expect(compat.maxTokensField('https://api.example.com/v1')).toBe('max_completion_tokens');
  });
});

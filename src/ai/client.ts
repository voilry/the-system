/**
 * THE SYSTEM — the AI client.
 *
 * Source of truth: docs/plan.md 16.2 (the AI stack: an OpenAI-compatible
 * API, prompt caching on the frozen prompt and the map, structured output or
 * JSON-schema mode, a validate-and-retry loop).
 *
 * The provider is a swappable setting. The app only needs one strong model
 * call per day.
 */

import { PlanSchema, PlanSetSchema } from '../engine/planSchema';
import {
  chatEndpoint,
  compat,
  isCleartextEndpoint,
  isLocalEndpoint,
  isUsableBaseUrl,
  maxTokensRejection,
  responseFormatRejection,
  temperatureRejection,
  type MaxTokensField,
} from './providerCompat';

export { isCleartextEndpoint, isLocalEndpoint };

export interface ProviderSettings {
  /** Base URL of an OpenAI-compatible endpoint. */
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Maximum tokens for the completion. */
  maxTokens: number;
  temperature: number;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CompletionRequest {
  system: string;
  messages: ChatMessage[];
  /** When set, the model must answer with JSON matching this schema. */
  jsonSchema?: { name: string; schema: Record<string, unknown>; strict?: boolean };
  maxTokens?: number;
  temperature?: number;
}

export interface CompletionUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedPromptTokens: number;
}

export interface CompletionResult {
  text: string;
  usage: CompletionUsage;
  /** Raw provider payload, kept for debugging. */
  raw?: unknown;
}

export class AIError extends Error {
  readonly status?: number;
  readonly body?: string;
  /**
   * The call was cancelled by the app, not refused by the provider.
   *
   * A cancelled call is not a failed plan: the day stays as it is.
   */
  readonly cancelled?: boolean;
  constructor(message: string, status?: number, body?: string, cancelled = false) {
    super(message);
    this.name = 'AIError';
    this.status = status;
    this.body = body;
    this.cancelled = cancelled;
  }
}

/**
 * A model that runs on the phone's own machine needs no key.
 *
 * Ollama, LM Studio and the rest of the local OpenAI-compatible servers
 * answer without a bearer token. The app used to refuse to talk to them at
 * all, because "is a provider set up" was the same question as "is there an
 * API key". The two are not the same question.
 *
 * The rule lives in `providerCompat.ts`, next to the rest of the rules about
 * what a provider accepts.
 */

/**
 * Is there a model to talk to?
 *
 * The endpoint and the model name have to be there, and the endpoint has to
 * be one the app can call. The key is only needed when the endpoint is
 * somewhere else.
 *
 * A plain http endpoint that is not the user's own machine is not a model
 * the app can call: the letter, the goals and the day's digest would go
 * out in the clear. The app says no before it sends anything.
 */
export function providerReady(settings: ProviderSettings): boolean {
  if (!isUsableBaseUrl(settings.baseUrl)) return false;
  if (settings.model.trim().length === 0) return false;
  if (isCleartextEndpoint(settings.baseUrl)) return false;
  if (settings.apiKey.trim().length > 0) return true;
  return isLocalEndpoint(settings.baseUrl);
}

const PLAN_JSON_SCHEMA = (): { name: string; schema: Record<string, unknown>; strict: boolean } => {
  const schema = PlanSchema.toJSONSchema({
    target: 'draft-2020-12',
    io: 'input',
  }) as unknown as Record<string, unknown>;
  return { name: 'plan', schema, strict: false };
};

/** plan.md 6.2 — a plan may carry two days, so the answer is a list. */
const PLAN_SET_JSON_SCHEMA = (): { name: string; schema: Record<string, unknown>; strict: boolean } => {
  const schema = PlanSetSchema.toJSONSchema({
    target: 'draft-2020-12',
    io: 'input',
  }) as unknown as Record<string, unknown>;
  return { name: 'plan-set', schema, strict: false };
};

/** How long a single completion may take before it is given up on. */
export const COMPLETION_TIMEOUT_MS = 90_000;

/**
 * How many shapes one call may be sent in.
 *
 * The first shape is the one the app wants. Each refusal that names a
 * parameter buys one more shape: the token limit in the other field, the
 * structured-output mode dropped, the temperature dropped. Four is one more
 * than the three refusals that can happen, so the last attempt is always
 * the plain one.
 */
const MAX_SHAPES = 4;

/**
 * One completion against an OpenAI-compatible endpoint.
 * The frozen system prompt is sent unchanged on every call so the provider
 * can cache it.
 *
 * The request always has a deadline. A provider that accepts the connection
 * and then goes quiet would otherwise leave the planning call pending
 * forever, and the day would never start.
 *
 * The deadline covers the whole call, not one attempt of it: a provider
 * that refuses a shape and a provider that answers both live inside the
 * same ninety seconds.
 */
export async function complete(
  settings: ProviderSettings,
  request: CompletionRequest,
  signal?: AbortSignal,
): Promise<CompletionResult> {
  const endpoint = chatEndpoint(settings.baseUrl);
  if (endpoint.length === 0) {
    throw new AIError('No endpoint is set');
  }

  // plan.md 16.4 — the day's data and the key must not go out in the clear.
  // The call is refused before anything is sent, and the message says why
  // in words the Settings screen can show.
  if (isCleartextEndpoint(settings.baseUrl)) {
    throw new AIError('The endpoint has to be https');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), COMPLETION_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort);
  // A signal that was already aborted never fires again, so the call it
  // cancelled would still have gone out to the provider. The request that
  // was cancelled before it started does not start.
  if (signal?.aborted) controller.abort();

  // A local server takes no bearer token. Sending an empty one makes some of
  // them answer 401, and a token on a plain connection is a token on the
  // wire: the key is only sent over an encrypted one.
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (settings.apiKey.trim().length > 0 && !isCleartextEndpoint(settings.baseUrl)) {
    headers.Authorization = `Bearer ${settings.apiKey}`;
  }

  /**
   * What the app asks for.
   *
   * The shape is remembered between calls: a provider that refused a field
   * once will refuse it again, and the second night should not pay for the
   * first night's discovery.
   */
  let maxTokensField: MaxTokensField = compat.maxTokensField(settings.baseUrl);
  let sendSchema = request.jsonSchema !== undefined && compat.jsonSchemaEnabled(settings.baseUrl);
  let sendTemperature = true;

  type Payload = {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
      prompt_tokens_details?: { cached_tokens?: number };
    };
  };

  let payload: Payload | undefined;

  try {
    for (let shape = 0; shape < MAX_SHAPES; shape += 1) {
      const body: Record<string, unknown> = {
        model: settings.model,
        messages: [
          { role: 'system', content: request.system },
          ...request.messages.map((message) => ({ role: message.role, content: message.content })),
        ],
        [maxTokensField]: request.maxTokens ?? settings.maxTokens,
      };
      if (sendTemperature) body.temperature = request.temperature ?? settings.temperature;
      if (sendSchema && request.jsonSchema) {
        body.response_format = {
          type: 'json_schema',
          json_schema: {
            name: request.jsonSchema.name,
            schema: request.jsonSchema.schema,
            strict: request.jsonSchema.strict ?? false,
          },
        };
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const text = await response.text();
        // A refusal that names a parameter is an answer, and the app can ask
        // again in the shape the provider asked for.
        if (maxTokensRejection(response.status, text) && maxTokensField === 'max_tokens') {
          maxTokensField = 'max_completion_tokens';
          compat.rememberMaxTokensField(settings.baseUrl, maxTokensField);
          continue;
        }
        if (responseFormatRejection(response.status, text) && sendSchema) {
          sendSchema = false;
          compat.disableJsonSchema(settings.baseUrl);
          continue;
        }
        if (temperatureRejection(response.status, text) && sendTemperature) {
          sendTemperature = false;
          continue;
        }
        throw new AIError(`Planner request failed with ${response.status}`, response.status, text);
      }

      // The body is read inside the deadline. A provider that sends the
      // headers and then goes quiet would otherwise hold the call open with
      // nothing left to wait for.
      payload = (await response.json()) as Payload;
      break;
    }
  } catch (error) {
    if (controller.signal.aborted) {
      // The app cancelled the call: the day is not failed, it is left alone.
      if (signal?.aborted) {
        throw new AIError('The planner call was cancelled', undefined, undefined, true);
      }
      throw new AIError('The planner did not answer in time');
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forwardAbort);
  }

  if (!payload) {
    throw new AIError('The provider refused every shape of the request');
  }

  const text = payload.choices?.[0]?.message?.content ?? '';
  const usage: CompletionUsage = {
    promptTokens: payload.usage?.prompt_tokens ?? 0,
    completionTokens: payload.usage?.completion_tokens ?? 0,
    totalTokens: payload.usage?.total_tokens ?? 0,
    cachedPromptTokens: payload.usage?.prompt_tokens_details?.cached_tokens ?? 0,
  };

  return { text, usage, raw: payload };
}

/** Ask for a plan in structured output mode. */
export async function completePlan(
  settings: ProviderSettings,
  request: Omit<CompletionRequest, 'jsonSchema'>,
  signal?: AbortSignal,
  days = 1,
): Promise<CompletionResult> {
  const jsonSchema = days > 1 ? PLAN_SET_JSON_SCHEMA() : PLAN_JSON_SCHEMA();
  return complete(settings, { ...request, jsonSchema }, signal);
}

/** Pull the JSON object out of a model answer. */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) throw new AIError('Empty model response');
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    // The model wrote prose around the answer. A plan is one object or a
    // list of them, so both are looked for: the object first, because an
    // object may hold the list inside it.
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        // Not an object after all. The list is tried next.
      }
    }
    const arrayStart = candidate.indexOf('[');
    const arrayEnd = candidate.lastIndexOf(']');
    if (arrayStart >= 0 && arrayEnd > arrayStart) {
      try {
        return JSON.parse(candidate.slice(arrayStart, arrayEnd + 1));
      } catch {
        // Not a list either.
      }
    }
    throw new AIError('Model response was not valid JSON');
  }
}

/**
 * THE SYSTEM — what the provider will accept.
 *
 * Source of truth: docs/plan.md 16.2 — "OpenAI-compatible API, so the
 * provider is a swappable setting" and "Structured output or JSON-schema
 * mode where the provider supports it".
 *
 * "OpenAI-compatible" is a promise about the shape of the answer, not about
 * every parameter. The providers people actually run differ: one wants
 * `max_completion_tokens`, one has never heard of `response_format`, one
 * refuses a temperature below 1. The app can ask for one shape, read the
 * refusal, and ask for the other shape instead.
 *
 * The rules live here, away from the network, so they can be tested without
 * a server.
 */

/** The field the provider takes the token limit in. */
export type MaxTokensField = 'max_tokens' | 'max_completion_tokens';

/**
 * The host of an endpoint, as the user typed it.
 *
 * The scheme may be missing ("api.example.com/v1") and the port may be
 * there ("api.example.com:8080/v1"), so the host is read by hand. React
 * Native's `URL` is a partial polyfill that does not parse a hostname out
 * of a string, so it cannot be used here.
 */
export function hostOf(baseUrl: string): string {
  let value = baseUrl.trim();
  if (value.length === 0) return '';
  // The scheme, if there is one.
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  // The credentials, if there are any.
  value = value.replace(/^[^/@]*@/, '');
  // An IPv6 host is written in brackets.
  if (value.startsWith('[')) {
    const end = value.indexOf(']');
    if (end > 0) return value.slice(1, end).toLowerCase();
  }
  const host = value.split(/[/:?#]/)[0] ?? '';
  return host.toLowerCase();
}

/** The shape of an IPv4 address. */
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/**
 * Is this an address on the user's own network?
 *
 * The loopback range, the private ranges of a home network and the name of
 * a machine on the same network are all "the user's own". A model on one of
 * them needs no key, and plain http is enough: the traffic never leaves
 * the room.
 */
function isPrivateIpv4(host: string): boolean {
  const match = IPV4.exec(host);
  if (!match) return false;
  const first = Number(match[1]);
  const second = Number(match[2]);
  if (first === 127) return true; // 127.0.0.0/8, the loopback range
  if (first === 10) return true; // 10.0.0.0/8
  if (first === 192 && second === 168) return true; // 192.168.0.0/16
  if (first === 172 && second >= 16 && second <= 31) return true; // 172.16.0.0/12
  return false;
}

/**
 * Is this host the user's own machine or network?
 *
 * The phone itself, the machine behind the emulator, the private addresses
 * of a home network and the name of a machine on that network are all the
 * user's own. Everything else is somebody else's computer.
 */
export function isPrivateHost(host: string): boolean {
  const value = host.trim().toLowerCase();
  if (value.length === 0) return false;
  if (value === 'localhost' || value.endsWith('.localhost')) return true;
  if (value === '::1' || value === '0.0.0.0') return true;
  // 10.0.2.2 is the host machine as seen from the Android emulator.
  if (value === '10.0.2.2') return true;
  // A .local hostname is a machine on the same network.
  if (value.endsWith('.local')) return true;
  return isPrivateIpv4(value);
}

/**
 * A model that runs on the phone's own machine needs no key.
 *
 * Ollama, LM Studio and the rest of the local OpenAI-compatible servers
 * answer without a bearer token. The app used to refuse to talk to them at
 * all, because "is a provider set up" was the same question as "is there an
 * API key". The two are not the same question.
 *
 * A server on the user's own network counts as local too: it needs no key
 * and it is allowed to answer in plain http, because the traffic stays
 * inside the house.
 */
export function isLocalEndpoint(baseUrl: string): boolean {
  return isPrivateHost(hostOf(baseUrl));
}

/**
 * Is the endpoint a plain, unencrypted connection?
 *
 * plan.md 16.4 — the user's data is the user's. Every night the letter,
 * the goals, the constraints and the day's digest go to the provider, and
 * a bearer token goes with them. On a plain http connection to a host that
 * is not the user's own, all of it is on the wire in the clear, where the
 * next router on the path can read it.
 *
 * The rule is the app's own: a remote endpoint has to be https. A local
 * one may be plain, because it is the user's own machine.
 */
export function isCleartextEndpoint(baseUrl: string): boolean {
  const normalized = normalizeBaseUrl(baseUrl);
  const scheme = normalized.slice(0, normalized.indexOf('://')).toLowerCase();
  if (scheme !== 'http') return false;
  return !isLocalEndpoint(baseUrl);
}

/**
 * The endpoint as the user typed it, with the scheme and the trailing slash
 * fixed.
 *
 * People paste "api.openai.com" and people paste "api.openai.com/v1/". The
 * first is a host without a scheme and the second is a path with a slash on
 * the end, and both of them have to work. A local endpoint is plain http:
 * the model is on the same network and there is no certificate to trust.
 */
export function normalizeBaseUrl(baseUrl: string): string {
  let value = baseUrl.trim();
  if (value.length === 0) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    value = `${isLocalEndpoint(value) ? 'http' : 'https'}://${value}`;
  }
  return value.replace(/\/+$/, '');
}

/**
 * Is this an endpoint the app can actually call?
 *
 * A scheme of http or https and a host. A host that was written without a
 * scheme has to look like one — a name with a dot in it, or the local
 * machine — because a single word is a model name that was typed into the
 * wrong field, not an address.
 */
export function isUsableBaseUrl(baseUrl: string): boolean {
  const normalized = normalizeBaseUrl(baseUrl);
  if (normalized.length === 0) return false;
  const match = /^([a-z][a-z0-9+.-]*):\/\/([^/?#\s]+)/i.exec(normalized);
  if (!match) return false;
  const scheme = match[1]?.toLowerCase() ?? '';
  if (scheme !== 'http' && scheme !== 'https') return false;
  const authority = match[2] ?? '';
  const host = authority.replace(/^[^@]*@/, '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  if (host.length === 0) return false;
  // The scheme was left out, so the host has to carry the shape of a host.
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(baseUrl.trim())) {
    return host.includes('.') || host === 'localhost';
  }
  return true;
}

/**
 * The URL the completion is posted to.
 *
 * The endpoint people paste is sometimes the base and sometimes the whole
 * thing: "https://api.example.com/v1" and
 * "https://api.example.com/v1/chat/completions" are both written down in
 * the wild. The second one used to be asked for twice, and the provider
 * answered 404 for a request that was perfectly formed.
 */
export function chatEndpoint(baseUrl: string): string {
  const normalized = normalizeBaseUrl(baseUrl);
  if (normalized.length === 0) return '';
  if (/\/chat\/completions$/i.test(normalized)) return normalized;
  return `${normalized}/chat/completions`;
}

/**
 * Does the provider want the token limit in a different field?
 *
 * The newer strong models refuse `max_tokens` and name the field they want
 * instead: "Unsupported parameter: 'max_tokens' is not supported with this
 * model. Use 'max_completion_tokens' instead." A refusal that names the
 * field is an answer, and the app can ask again in the other shape.
 */
export function maxTokensRejection(status: number, body: string): boolean {
  if (status !== 400 && status !== 422) return false;
  return body.toLowerCase().includes('max_completion_tokens');
}

/**
 * Does the provider refuse the structured-output mode?
 *
 * plan.md 16.2 asks for "structured output or JSON-schema mode where the
 * provider supports it". A provider that does not support it says so, and
 * the app asks without it. The prompt already asks for JSON and the answer
 * is read out of the prose around it, so the night still lands.
 */
export function responseFormatRejection(status: number, body: string): boolean {
  if (status !== 400 && status !== 415 && status !== 422 && status !== 501) return false;
  const text = body.toLowerCase();
  return (
    text.includes('response_format') ||
    text.includes('json_schema') ||
    text.includes('structured output')
  );
}

/**
 * Does the provider refuse the temperature?
 *
 * The reasoning models take the default and nothing else, and they say so:
 * "Unsupported value: 'temperature' does not support 0.7 with this model.
 * Only the default (1) is supported." The plan is written by the prompt,
 * not by the temperature, so the day is the same without it.
 */
export function temperatureRejection(status: number, body: string): boolean {
  if (status !== 400 && status !== 422) return false;
  const text = body.toLowerCase();
  if (!text.includes('temperature')) return false;
  return (
    text.includes('unsupported') ||
    text.includes('not supported') ||
    text.includes('does not support') ||
    text.includes('only the default')
  );
}

/**
 * Is this a failure worth trying again?
 *
 * A refused key and a wrong model are the same answer twice. A busy
 * provider, a broken gateway and a dropped connection are not.
 */
export function isTransientStatus(status: number): boolean {
  return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}

/**
 * What the app has learned about one provider.
 *
 * The lessons are kept for the session: a provider that refused a shape
 * once will refuse it again, and the second night should not pay for the
 * first night's discovery.
 */
export class ProviderCompat {
  private readonly maxTokensFields = new Map<string, MaxTokensField>();
  private readonly jsonSchemaByEndpoint = new Map<string, boolean>();

  /** The field this provider takes the token limit in. */
  maxTokensField(baseUrl: string): MaxTokensField {
    return this.maxTokensFields.get(this.key(baseUrl)) ?? 'max_tokens';
  }

  rememberMaxTokensField(baseUrl: string, field: MaxTokensField): void {
    this.maxTokensFields.set(this.key(baseUrl), field);
  }

  /** Whether the structured-output mode is still worth asking for. */
  jsonSchemaEnabled(baseUrl: string): boolean {
    return this.jsonSchemaByEndpoint.get(this.key(baseUrl)) ?? true;
  }

  disableJsonSchema(baseUrl: string): void {
    this.jsonSchemaByEndpoint.set(this.key(baseUrl), false);
  }

  /** Ask for the structured-output mode again. */
  enableJsonSchema(baseUrl: string): void {
    this.jsonSchemaByEndpoint.set(this.key(baseUrl), true);
  }

  private key(baseUrl: string): string {
    return normalizeBaseUrl(baseUrl).toLowerCase();
  }
}

/** The lessons of the running app. */
export const compat = new ProviderCompat();

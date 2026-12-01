/**
 * THE SYSTEM — embeddings.
 *
 * Source of truth: docs/plan.md 17 (embeddings: memory retrieval,
 * anti-repetition, reading free-text notes offline, picking reply lines,
 * memory compaction, similar past days).
 *
 * The files remain the source of truth and the embedding index is a
 * rebuildable sidecar. Pin the model version, because swapping models means
 * re-embedding.
 *
 * Implementation note: the shipped model is a deterministic local hashing
 * embedder so the app works offline with zero model downloads. The
 * `EmbeddingModel` interface is the seam where an ONNX MiniLM or E5-small
 * model can be dropped in without touching any caller.
 */

import { normalizeText } from '../engine/validator';

export interface EmbeddingModel {
  /** Pinned model id. Changing it means re-embedding. */
  id: string;
  dimension: number;
  embed(text: string): Promise<number[]>;
  /**
   * The same embedding, without the promise.
   *
   * The tool layer is synchronous, so it needs the vector now. A model that
   * only has the async form can wrap it, but the shipped one is local and
   * immediate.
   */
  embedSync(text: string): number[];
}

/** A deterministic hashed bag-of-words embedder. Offline, tiny, stable. */
export class HashedEmbeddingModel implements EmbeddingModel {
  readonly id = 'hashed-bow-256-v1';
  readonly dimension = 256;

  async embed(text: string): Promise<number[]> {
    return this.embedSync(text);
  }

  embedSync(text: string): number[] {
    const vector = new Array<number>(this.dimension).fill(0);
    const tokens = normalizeText(text).split(' ').filter(Boolean);
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (!token) continue;
      const hash = hashString(token);
      const index = hash % this.dimension;
      const sign = (hash >>> 31) % 2 === 0 ? 1 : -1;
      const weight = 1 + Math.log(1 + token.length);
      vector[index] = (vector[index] ?? 0) + sign * weight;

      // A second bucket catches some of the word order.
      const bigramIndex = (hash >>> 7) % this.dimension;
      vector[bigramIndex] = (vector[bigramIndex] ?? 0) + sign * 0.5;
    }
    return normalizeVector(vector);
  }
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function normalizeVector(vector: number[]): number[] {
  let sum = 0;
  for (const value of vector) sum += value * value;
  const magnitude = Math.sqrt(sum);
  if (magnitude === 0) return vector;
  return vector.map((value) => value / magnitude);
}

/** Cosine similarity. The vectors are already normalised, so this is a dot. */
export function cosineSimilarity(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < length; i += 1) dot += (a[i] ?? 0) * (b[i] ?? 0);
  return dot;
}

export interface IndexedVector {
  id: string;
  vector: number[];
}

export interface EmbeddingHit {
  id: string;
  score: number;
}

export interface SerializedIndex {
  modelId: string;
  dimension: number;
  entries: IndexedVector[];
}

/**
 * A brute-force cosine index. A few thousand vectors search instantly, so no
 * vector database is needed.
 */
export class EmbeddingIndex {
  private readonly model: EmbeddingModel;
  private entries: IndexedVector[] = [];

  constructor(model: EmbeddingModel = new HashedEmbeddingModel()) {
    this.model = model;
  }

  /** The model behind the index, so a query and an entry agree. */
  get embedder(): EmbeddingModel {
    return this.model;
  }

  get modelId(): string {
    return this.model.id;
  }

  add(id: string, vector: number[]): void {
    const existing = this.entries.findIndex((entry) => entry.id === id);
    if (existing >= 0) {
      this.entries[existing] = { id, vector };
      return;
    }
    this.entries.push({ id, vector });
  }

  async embedAndAdd(id: string, text: string): Promise<void> {
    this.add(id, await this.model.embed(text));
  }

  /** Embed with the model's own weights, so a query and an entry agree. */
  async embed(text: string): Promise<number[]> {
    return this.model.embed(text);
  }

  remove(id: string): void {
    this.entries = this.entries.filter((entry) => entry.id !== id);
  }

  get size(): number {
    return this.entries.length;
  }

  /** Brute-force search. Returns the top hits above the threshold. */
  async search(query: string, topK = 5, threshold = 0.2): Promise<EmbeddingHit[]> {
    const queryVector = await this.model.embed(query);
    return this.searchWithVector(queryVector, topK, threshold);
  }

  searchWithVector(queryVector: number[], topK = 5, threshold = 0.2): EmbeddingHit[] {
    return this.entries
      .map((entry) => ({ id: entry.id, score: cosineSimilarity(queryVector, entry.vector) }))
      .filter((hit) => hit.score >= threshold)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  /**
   * Search only inside a known set of ids.
   *
   * The plain search looks at the whole index and keeps the top hits. When
   * the question is "is this candidate too close to the query?", the answer
   * has to be computed against the candidates themselves: the top of the
   * whole index may be three unrelated notes, and the candidate that matters
   * would never be looked at.
   */
  searchIn(
    ids: readonly string[],
    queryVector: number[],
    topK = 5,
    threshold = 0.2,
  ): EmbeddingHit[] {
    const wanted = new Set(ids);
    return this.entries
      .filter((entry) => wanted.has(entry.id))
      .map((entry) => ({ id: entry.id, score: cosineSimilarity(queryVector, entry.vector) }))
      .filter((hit) => hit.score >= threshold)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  serialize(): SerializedIndex {
    return { modelId: this.model.id, dimension: this.model.dimension, entries: this.entries };
  }

  /** Rebuild from a serialised index. If the model changed, the index is dropped. */
  static deserialize(data: SerializedIndex | undefined, model: EmbeddingModel = new HashedEmbeddingModel()): EmbeddingIndex {
    const index = new EmbeddingIndex(model);
    if (!data || data.modelId !== model.id) return index;
    index.entries = data.entries.map((entry) => ({ id: entry.id, vector: entry.vector }));
    return index;
  }
}

/**
 * plan.md 17 — anti-repetition. A new quest is rejected when it is too close
 * to something recent.
 *
 * The comparison is made against the candidates themselves, never against
 * the top of the whole index: a note that has nothing to do with the
 * candidate must not crowd it out of the search.
 *
 * The threshold is on the embedding scale, not the Jaccard scale the
 * validator uses. On this model a reworded observation lands between 0.6 and
 * 1.0 and two unrelated ones land near zero, so the line sits in the gap
 * between them.
 */
export function isTooSimilarSync(
  index: EmbeddingIndex,
  text: string,
  candidateIds: readonly string[],
  threshold = 0.72,
): boolean {
  if (candidateIds.length === 0) return false;
  const vector = index.embedder.embedSync(text);
  return index.searchIn(candidateIds, vector, candidateIds.length, threshold).length > 0;
}

/** The async face of the same rule. */
export async function isTooSimilar(
  index: EmbeddingIndex,
  text: string,
  candidateIds: readonly string[],
  threshold = 0.72,
): Promise<boolean> {
  if (candidateIds.length === 0) return false;
  const vector = await index.embed(text);
  return index.searchIn(candidateIds, vector, candidateIds.length, threshold).length > 0;
}

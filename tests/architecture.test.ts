/**
 * THE SYSTEM — the architecture.
 *
 * The layers of the app and the rule about what may depend on what.
 *
 * The engine is the pure part: the rules of the world, with no React, no
 * Skia, no device and no provider. Everything else is built on top of it.
 * The rule is not a preference — a rule that lives in the engine and is
 * typed by the theme is a rule whose vocabulary the presentation layer
 * owns, and a day is a day until the palette changes.
 *
 * So the layers are written down here, and every source file is read on
 * every run. An import that crosses a line the app did not allow is a
 * failing test rather than an accident nobody notices until the module
 * that imported it is deleted.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, normalize, relative, dirname } from 'node:path';

const ROOT = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** The layer a file belongs to. */
function layerOf(file: string): string {
  const rel = relative(ROOT, file).split('\\').join('/');
  if (rel.startsWith('app/')) return 'app';
  const match = rel.match(/^src\/([^/]+)/);
  return match?.[1] ?? 'unknown';
}

/**
 * What each layer may reach for.
 *
 * The order of the layers is the order of the app: the engine knows nothing,
 * the theme draws what the engine knows, the domain decides what a screen
 * shows, the memory writes it down, the AI plans it, and the screens, the
 * services, the state and the app sit on top.
 */
const ALLOWED: Record<string, string[]> = {
  engine: ['engine'],
  theme: ['engine', 'theme'],
  domain: ['engine', 'theme', 'domain'],
  memory: ['engine', 'memory'],
  ai: ['engine', 'theme', 'domain', 'memory', 'ai'],
  components: ['engine', 'theme', 'domain', 'hooks', 'services', 'state', 'components'],
  hooks: ['engine', 'theme', 'domain', 'services', 'state', 'hooks'],
  services: ['engine', 'theme', 'domain', 'memory', 'ai', 'native', 'state', 'services'],
  state: ['engine', 'theme', 'domain', 'memory', 'ai', 'services', 'native', 'state'],
  native: ['services', 'native'],
  app: [
    'engine',
    'theme',
    'domain',
    'memory',
    'ai',
    'components',
    'hooks',
    'services',
    'state',
    'native',
    'app',
  ],
};

/**
 * The two exceptions, named by file.
 *
 * The shell is the app's frame and reads the store; the background worker
 * has no React context and reads the file on the device. Neither may reach
 * for the other's door: a component that writes to the device behind the
 * app's back, and a worker that reaches into the React store, are two ways
 * of owning the world at once.
 */
const EXCEPTIONS: Array<{ from: string; file: string; to: string }> = [
  { from: 'app', file: 'src/state/store.tsx', to: 'state' },
  { from: 'components', file: 'src/state/store.tsx', to: 'state' },
  { from: 'hooks', file: 'src/state/store.tsx', to: 'state' },
  { from: 'services', file: 'src/state/persistence.ts', to: 'state' },
];

const SOURCES = [...walk(join(ROOT, 'app')), ...walk(join(ROOT, 'src'))];

/** The relative import specifiers of a file, with the line they are on. */
function importsOf(file: string): Array<{ spec: string; line: number }> {
  const text = readFileSync(file, 'utf8');
  const out: Array<{ spec: string; line: number }> = [];
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    const match = line.match(/from\s+'(\.[^']+)'/);
    if (match?.[1]) out.push({ spec: match[1], line: index + 1 });
  });
  return out;
}

/** The file a relative specifier names, if it is one of ours. */
function resolve(from: string, spec: string): string | undefined {
  const target = normalize(join(ROOT, dirname(relative(ROOT, from)), spec));
  const candidates = [
    `${target}.ts`,
    `${target}.tsx`,
    join(target, 'index.ts'),
    join(target, 'index.tsx'),
  ];
  return candidates.find((candidate) => {
    try {
      readFileSync(candidate, 'utf8');
      return true;
    } catch {
      return false;
    }
  });
}

describe('the layers of the app', () => {
  it('does not reach across a line the app does not allow', () => {
    const wrong: string[] = [];
    for (const source of SOURCES) {
      const from = layerOf(source);
    const allowed = ALLOWED[from] ?? [];
      for (const { spec, line } of importsOf(source)) {
        const target = resolve(source, spec);
        if (!target) continue;
        const to = layerOf(target);
        if (to === from) continue;
        const targetPath = relative(ROOT, target).split('\\').join('/');
        if (!allowed.includes(to)) {
          wrong.push(`${relative(ROOT, source)}:${line} reaches ${to} (${targetPath})`);
          continue;
        }
        // The state layer is reached through one named door per layer: the
        // shell and the hooks read the store, the worker reads the file.
        if (to === 'state') {
          const named = EXCEPTIONS.find(
            (exception) =>
              exception.from === from &&
              exception.to === to &&
              targetPath === exception.file,
          );
          if (!named) {
            wrong.push(
              `${relative(ROOT, source)}:${line} reaches ${to} through ${targetPath} — the only door is the one the app named`,
            );
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('keeps the engine free of the app around it', () => {
    // The rule that matters most: the engine is pure and testable, and it
    // imports nothing that draws, talks to a device or talks to a model.
    const outside: string[] = [];
    for (const source of SOURCES.filter((file) => layerOf(file) === 'engine')) {
      for (const { spec, line } of importsOf(source)) {
        const target = resolve(source, spec);
        if (!target) continue;
        if (layerOf(target) !== 'engine') {
          outside.push(`${relative(ROOT, source)}:${line} reaches ${relative(ROOT, target)}`);
        }
      }
    }
    expect(outside).toEqual([]);
  });

  it('has no cycle in the imports', () => {
    // A cycle is not an error in itself, but it makes a module's meaning
    // depend on which file was read first, and the app is plain modules.
    const graph = new Map<string, string[]>();
    for (const source of SOURCES) {
      const deps: string[] = [];
      for (const { spec } of importsOf(source)) {
        const target = resolve(source, spec);
        if (target) deps.push(target);
      }
      graph.set(source, deps);
    }

    const seen = new Set<string>();
    const stack: string[] = [];
    const cycles: string[] = [];

    const visit = (node: string): void => {
      const at = stack.indexOf(node);
      if (at >= 0) {
        cycles.push([...stack.slice(at), node].map((file) => relative(ROOT, file)).join(' -> '));
        return;
      }
      if (seen.has(node)) return;
      seen.add(node);
      stack.push(node);
      for (const dep of graph.get(node) ?? []) visit(dep);
      stack.pop();
    };

    for (const source of SOURCES) visit(source);
    expect([...new Set(cycles)]).toEqual([]);
  });
});

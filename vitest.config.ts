import { defineConfig, type Plugin } from 'vitest/config';

/**
 * The binary assets are stubs under test.
 *
 * The fonts and the grain are real files in the app: a `.ttf` is a font and
 * a `.png` is a texture. Neither can be parsed as a module, so the tests
 * that touch a file which loads one get an empty module instead. The tests
 * are about the names and the rules, not about the bytes.
 */
function stubAssets(): Plugin {
  return {
    name: 'stub-assets',
    enforce: 'pre',
    load(id) {
      if (/\.(ttf|otf|png|jpg|jpeg|webp)$/.test(id)) {
        return 'export default 1;';
      }
      return undefined;
    },
  };
}

export default defineConfig({
  plugins: [stubAssets()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
});

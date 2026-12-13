import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // throwaway experiments under .scratch never run with the real suite
    exclude: ['.scratch/**', ...configDefaults.exclude],
    // Several tests sweep hundreds of generated challenges or the whole adventure. They take 1-3 s on a
    // fast machine and can pass vitest's 5 s default on a 2-core CI runner, so they get room to finish.
    testTimeout: 30_000,
  },
});

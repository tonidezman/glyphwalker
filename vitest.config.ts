import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // throwaway experiments under .scratch never run with the real suite
    exclude: ['.scratch/**', ...configDefaults.exclude],
  },
});

/**
 * Loads every mode so it can register itself (see registry.ts). Each src/modes/<id>/index.ts is fetched as a
 * chunk of its own on the first call, so the modes (and the stores their notes read) never weigh on the first
 * download; the title adds their rows once they are in.
 */
const LOADERS = import.meta.glob('./*/index.ts');

let loading: Promise<void> | null = null;

/** Load every mode. Resolves once all have registered; one that failed to load is tried again on the next call. */
export function loadModes(): Promise<void> {
  loading ??= Promise.allSettled(Object.values(LOADERS).map((load) => load())).then((results) => {
    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length) {
      loading = null;
      console.error('[glyphwalker] a mode failed to load', ...failed.map((r) => (r as PromiseRejectedResult).reason));
    }
  });
  return loading;
}

/**
 * Loads the frozen pools on demand: each JSON file is its own chunk, fetched the first time a mode needs it,
 * so the pools never weigh on the page's first load. Versions are read from the file names.
 */
import { isRecord } from '../shared/store';
import type { DailyPool, PoolItem, RunPool } from './types';

export type { DailyDay, DailyPool, PoolItem, QuirePool, RunPool, TrialEntry } from './types';

const DAILY_FILES = import.meta.glob('./daily-v*.json', { import: 'default' });
const RUN_FILES = import.meta.glob('./run-v*.json', { import: 'default' });

const versionsOf = (files: Record<string, unknown>, prefix: string): number[] =>
  Object.keys(files)
    .map((f) => new RegExp(`^\\./${prefix}-v(\\d+)\\.json$`).exec(f))
    .flatMap((m) => (m ? [Number(m[1])] : []))
    .sort((a, b) => a - b);

/** Pool versions this build carries. */
export const dailyVersions = (): number[] => versionsOf(DAILY_FILES, 'daily');
export const runVersions = (): number[] => versionsOf(RUN_FILES, 'run');

const daily = new Map<number, DailyPool>();
const runs = new Map<number, RunPool>();

const isItemList = (x: unknown): x is PoolItem[] => Array.isArray(x) && x.every((i) => isRecord(i) && typeof i.solution === 'string');

function asDaily(x: unknown, version: number): DailyPool {
  if (!isRecord(x) || x.kind !== 'daily' || x.version !== version || !isItemList(x.items) || !Array.isArray(x.days) || !x.days.length) throw new Error(`daily-v${version}.json is not a daily pool`);
  return x as unknown as DailyPool;
}

function asRun(x: unknown, version: number): RunPool {
  if (!isRecord(x) || x.kind !== 'run' || x.version !== version || !isItemList(x.items) || !Array.isArray(x.quires)) throw new Error(`run-v${version}.json is not a run pool`);
  return x as unknown as RunPool;
}

export async function loadDailyPool(version: number): Promise<DailyPool> {
  const have = daily.get(version);
  if (have) return have;
  const file = DAILY_FILES[`./daily-v${version}.json`];
  if (!file) throw new Error(`no daily pool v${version}`);
  const pool = asDaily(await file(), version);
  daily.set(version, pool);
  return pool;
}

export async function loadRunPool(version: number): Promise<RunPool> {
  const have = runs.get(version);
  if (have) return have;
  const file = RUN_FILES[`./run-v${version}.json`];
  if (!file) throw new Error(`no run pool v${version}`);
  const pool = asRun(await file(), version);
  runs.set(version, pool);
  return pool;
}

/** A pool already loaded, or null (scenes are only entered once their pool has loaded). */
export const dailyPool = (version: number): DailyPool | null => daily.get(version) ?? null;
export const runPool = (version: number): RunPool | null => runs.get(version) ?? null;

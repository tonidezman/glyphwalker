/**
 * Forge ids name a puzzle (snippet, fault and start) so records and schedulers can store them:
 * `forge@<version>:<operator>:<seed>` plus `.<attempt>` when the operator needed another roll.
 *
 * Bump FORGE_VERSION whenever an operator, the corpus or the cursor choice changes what a seed forges
 * (tests/forge.test.ts pins a few ids to their content and fails until the version moves), so an id stored by
 * an older build never silently names a different puzzle. The teaching route may still vary with the request's
 * level or seal; the puzzle does not.
 */
export const FORGE_VERSION = 2;

export interface ForgeId {
  version: number;
  op: string;
  seed: number;
  attempt: number;
}

export const forgeId = (op: string, seed: number, attempt = 0): string =>
  `forge@${FORGE_VERSION}:${op}:${seed}${attempt ? `.${attempt}` : ''}`;

/** The parts of a forge id, or null for anything else (bank ids, ids from before versioning). */
export function parseForgeId(id: string): ForgeId | null {
  const m = /^forge@(\d+):([a-z0-9-]+):(\d+)(?:\.(\d+))?$/.exec(id);
  return m ? { version: Number(m[1]), op: m[2], seed: Number(m[3]), attempt: Number(m[4] ?? 0) } : null;
}

/**
 * The game's version, read from package.json at build time (only the one string is bundled), so the Credits and a
 * bug report name the build being played. Empty if it cannot be read.
 */
const found = import.meta.glob<string>('../../package.json', { eager: true, import: 'version' });

export const VERSION: string = Object.values(found).find((v) => typeof v === 'string') ?? '';

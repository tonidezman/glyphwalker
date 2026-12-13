import { listAchievements, startPlayClock } from '../../achievements';
import { beltFacts } from '../../achievements/facts';
import { loadLedger } from '../../learn/ledger';
import { BELTS } from '../../learn/skills';
import { registerMode } from '../registry';
import { rankOf } from './view';

/** The title-menu line: achievements earned and the belt worn. */
function note(): string {
  const all = listAchievements();
  const earned = all.filter((a) => a.earned !== null).length;
  const rank = rankOf(beltFacts(loadLedger()));
  return `${earned} / ${all.length} achievements${rank ? ` · ${BELTS[rank - 1].name} belt` : ''}`;
}

// Play time counts from the moment the game loads, whichever screen is up (see src/achievements/clock.ts).
startPlayClock();

registerMode({
  id: 'profile',
  label: 'Profile',
  // after Practice (45) and the Gauntlet (50): a look back over every mode
  order: 60,
  note,
  open: async (app) => new (await import('./scene')).ProfileScene(app),
});

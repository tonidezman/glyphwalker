import { loadLedger } from '../../learn/ledger';
import { dueFrom } from '../../learn/schedule';
import { SKILLS } from '../../learn/skills';
import { registerMode } from '../registry';

/** The title-menu line: what is due and how much of the tree the player has met. */
function note(): string {
  const led = loadLedger();
  const met = Object.values(led.skills).filter((e) => e.stage >= 1).length;
  if (!met) return 'Skill tree, reviews and drills';
  const due = dueFrom(led, Date.now(), 999).length;
  return `${due ? `${due} due · ` : ''}${met} / ${SKILLS.length} skills`;
}

registerMode({
  id: 'practice',
  label: 'Practice',
  order: 45,
  note,
  open: async (app) => new (await import('./scene')).PracticeScene(app),
});

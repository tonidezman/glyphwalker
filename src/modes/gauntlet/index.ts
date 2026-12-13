import { DIFFICULTY_INFO, getDifficulty } from '../../rules';
import { loadRunPool, runVersions } from '../pools';
import { registerMode } from '../registry';
import { CURRENT_POOL } from './code';
import { bestScore, loadHistory, loadRun } from './history';
import { ROMAN, settle } from './run';

const modeName = (d: keyof typeof DIFFICULTY_INFO) => DIFFICULTY_INFO[d].name;

/** The title-menu line: the run in progress, or the best score in the mode in effect. (Same as gauntletNote.) */
function note(): string {
  const saved = loadRun();
  if (saved) {
    const { run } = settle(saved);
    if (run.outcome !== 'running') return 'A fight was cut short · the run is over';
    return `Run in Quire ${ROMAN[run.act]} · ${run.hp / 2} hearts · ${modeName(run.difficulty)}`;
  }
  const best = bestScore(loadHistory(), getDifficulty());
  return best ? `Best ${best} · ${modeName(getDifficulty())}` : `Three quires, one life · ${modeName(getDifficulty())}`;
}

registerMode({
  id: 'gauntlet',
  label: 'Gauntlet',
  order: 50,
  note,
  // the lobby once its code and the pools it needs now (the current one, and a saved run's) have loaded
  open: async (app) => {
    const saved = loadRun();
    const need = new Set([CURRENT_POOL, ...(saved && runVersions().includes(saved.pool) ? [saved.pool] : [])]);
    const [{ GauntletScene }] = await Promise.all([import('./scene'), ...[...need].map(loadRunPool)]);
    return new GauntletScene(app);
  },
  via: 'iris',
});

import { registerMode } from '../registry';
import { kataNumber, loadKata, utcDay } from './kata';
import { loadBook, nextSlot, streakOn } from './record';

/** The title-menu line: today's kata number, how far today got, the streak. (Same as the hub's dailyNote.) */
function note(now = new Date()): string {
  const day = utcDay(now);
  const book = loadBook();
  const streak = streakOn(book, day);
  const slot = nextSlot(book.days[day]);
  const head = `#${kataNumber(day)}`;
  if (slot === -1) return `${head} done · streak ${streak}`;
  if (slot > 0) return `${head} · ${slot} of 3 played`;
  return streak ? `${head} · streak ${streak}` : `${head} · three new katas`;
}

registerMode({
  id: 'daily',
  label: 'Daily Kata',
  order: 40,
  note: () => note(),
  // the hub once its code and the day's pool (its own chunk) have loaded
  open: async (app) => {
    const [{ DailyScene }] = await Promise.all([import('./scene'), loadKata(utcDay(new Date()))]);
    return new DailyScene(app);
  },
  via: 'iris',
});

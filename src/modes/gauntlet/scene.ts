/**
 * The Gauntlet: a lobby, the quire map, spoils, rests, the stationer and the anvil, and the end of a run. Fights
 * and katas are their own scenes. Every step is saved; a fight or kata in progress is marked live, so a reload
 * counts it as lost or given up (see run.ts settle).
 */
import type { App } from '../../app';
import { audio } from '../../audio';
import type { Scene } from '../../core/game';
import { el, esc } from '../../core/util';
import { getDifficulty, getSettings, rules, setDifficulty } from '../../rules';
import { loadRunPool, runPool, runVersions, type RunPool } from '../pools';
import { Toasts } from '../../ui/widgets';
import { Backdrop } from '../shared/backdrop';
import { NOT_YANKED, YANKED, yankText } from '../shared/clipboard';
import { shortDate, utcDay } from '../shared/day';
import { parOf, type Puzzle, type PuzzleResult } from '../shared/puzzle';
import { PuzzleRunner, type RunnerConfig } from '../shared/runner';
import { blotCount, combineMods, temperable } from './boons';
import { CODE_LENGTH, CURRENT_POOL, daySeed, FULL_LENGTH, isCodeChar, parseRunCode, randomSeed, runCode, weekOf, weekSeed, weekStart } from './code';
import { fightDeck, fightSpec, nodePuzzles, trialFor } from './content';
import { bestScore, loadHistory, loadRun, loadWeekly, recordRun, recordWeekly, saveRun, weeklyBest, type RunRecord } from './history';
import { buildMap, nodeById, QUIRES, type RunMap, type RunNode } from './map';
import {
  abandon,
  anvilStudy,
  beginFight,
  beginKata,
  breakdown,
  buy,
  cannotBuy,
  choices,
  closeKatas,
  enter,
  katasAt,
  keepKata,
  leave,
  newRun,
  owedOf,
  PASS,
  resolveFight,
  rest,
  restDefault,
  rewardOptions,
  ROMAN,
  settle,
  swapOptions,
  takeReward,
  temperAt,
  type RunCtx,
  type RunState,
} from './run';
import { anvilHtml, codeOf, lobbyHtml, mapHtml, modeName, overHtml, overShareLine, recordLine, recordNote, restHtml, rewardHtml, shopHtml, swapHtml, type LobbyItem, type OverView } from './view';

type View = 'lobby' | 'map' | 'reward' | 'rest' | 'shop' | 'anvil' | 'over';

export class GauntletScene implements Scene {
  private root = el('div', 'gauntlet');
  private toasts = new Toasts();
  private backdrop = new Backdrop('ink');
  private view: View = 'lobby';
  private run: RunState | null = null;
  private map: RunMap | null = null;
  private pool: RunPool | null = null;
  private history: RunRecord[] = loadHistory();
  private over: OverView | null = null;
  /** Something the player should know once: a kata or fight cut short by a reload. */
  private notice: string | null = null;
  // lobby
  private items: LobbyItem[] = [];
  private sel = 0;
  private code = '';
  private typing = false;
  private note = '';
  private loading = false;
  // map, spoils, rests, the stationer and the anvil
  private pick = 0;
  private shopNote = '';
  /** A gloss chosen from a full margin's spoils, waiting for the held gloss it replaces. */
  private swapIn: string | null = null;

  constructor(private app: App) {
    const saved = loadRun();
    if (!saved) return;
    if (!runPool(saved.pool)) {
      // a run from a pool this build does not carry: nothing can replay it
      saveRun(abandon(saved));
      return;
    }
    const { run, note } = settle(saved);
    this.notice = note;
    this.run = run;
    if (run.outcome !== 'running') this.finishRun(run, true);
    else saveRun(run);
  }

  enter() {
    this.app.game.ui.appendChild(this.root);
    this.app.game.ui.appendChild(this.toasts.el);
    this.root.classList.toggle('calm', getSettings().calm);
    this.show();
  }

  exit() {
    this.root.remove();
    this.toasts.el.remove();
  }

  private get ctx(): RunCtx {
    return { map: this.map!, pool: this.pool!, rules: rules(this.run!.difficulty) };
  }

  /** Pick the screen the state calls for (also after coming back from a fight or a kata). */
  private show() {
    const s = this.run;
    const open = s?.open && this.map ? nodeById(this.map, s.open) : undefined;
    if (this.over) this.view = 'over';
    else if (!s || !this.map) this.view = 'lobby';
    else if (s.reward) this.view = 'reward';
    else if (open?.kind === 'rest' || open?.kind === 'shop' || open?.kind === 'anvil') this.view = open.kind;
    else this.view = 'map';
    // a rest that heals nothing (Hardcore, or a hero already whole) starts on Study
    this.pick = this.view === 'rest' && s ? restDefault(s, rules(s.difficulty)) : 0;
    this.shopNote = '';
    this.swapIn = null;
    if (this.view === 'lobby') {
      audio.music('title');
      this.buildLobby();
    } else if (this.view === 'over') audio.music(null);
    else audio.music(QUIRES[s!.act].music);
    this.draw();
  }

  private draw() {
    const s = this.run;
    const r = rules();
    let html: string;
    switch (this.view) {
      case 'lobby':
        html = lobbyHtml({ items: this.items, sel: this.sel, code: this.code, typing: this.typing, note: this.note, difficulty: getDifficulty(), best: bestScore(this.history, getDifficulty()), history: this.history });
        break;
      case 'over':
        html = overHtml(this.over!);
        break;
      case 'reward':
        html = this.swapIn ? swapHtml(s!, this.swapIn, swapOptions(s!, this.swapIn), this.pick) : rewardHtml(s!, this.pick);
        break;
      case 'rest':
        html = restHtml(s!, this.pick, r);
        break;
      case 'shop':
        html = shopHtml(s!, this.pick, this.shopNote);
        break;
      case 'anvil':
        html = anvilHtml(s!, temperable(s!.boons), this.pick);
        break;
      default:
        html = mapHtml({ run: s!, map: this.map!, choices: this.choices(), sel: this.pick, rules: r, notice: this.notice });
    }
    this.root.innerHTML = html;
    this.root.querySelector('.gx-li.sel')?.scrollIntoView({ block: 'nearest' });
    // a shelf too big for the window scrolls its cards (see .gx-choose): the chosen one stays in view
    this.root.querySelector('.gx-choose .gx-card.sel')?.scrollIntoView({ block: 'nearest' });
  }

  private choices(): RunNode[] {
    return this.run && this.map ? choices(this.run, this.map) : [];
  }

  /* ---------- the lobby ---------- */

  private buildLobby() {
    const s = this.run;
    const today = utcDay(new Date());
    const week = weekOf(today);
    this.items = [];
    if (s) this.items.push({ id: 'continue', label: 'Continue run', note: `Quire ${ROMAN[s.act]} · ${s.hp / 2} hearts · ${modeName(s.difficulty)} · #${codeOf(s)}` });
    const over = s ? ' · gives up the run in progress' : '';
    this.items.push({ id: 'new', label: 'New run', note: `a fresh seed on ${modeName(getDifficulty())}${over}` });
    this.items.push({ id: 'today', label: "Today's run", note: `#${runCode(daySeed(today), CURRENT_POOL)} · the same for everyone today${over}` });
    const best = weeklyBest(loadWeekly(), week, getDifficulty());
    this.items.push({ id: 'week', label: 'Gauntlet of the week', note: `#${runCode(weekSeed(week), CURRENT_POOL)} · week of ${shortDate(weekStart(week))} · ${best === null ? 'no run yet this week' : `week best ${best}`}${over}` });
    this.items.push({ id: 'code', label: 'Play a code', note: '⏎ to type a run code' });
    this.history.forEach((h, i) => this.items.push({ id: `replay:${i}`, label: recordLine(h), note: recordNote(h) }));
    this.sel = Math.min(this.sel, this.items.length - 1);
    if (this.notice && !this.note) this.note = `<span class="lbl err">left</span>${esc(this.notice)}`;
  }

  private lobbyKey(tok: string) {
    if (this.typing) return this.typeKey(tok);
    const n = this.items.length;
    if (tok === 'j' || tok === '<Down>') this.sel = (this.sel + 1) % n;
    else if (tok === 'k' || tok === '<Up>') this.sel = (this.sel + n - 1) % n;
    else if (tok === 'q' || tok === '<Esc>') {
      audio.sfx('menuBack');
      this.app.title();
      return;
    } else if (tok === '<CR>' || tok === ' ' || tok === 'l' || (tok === 'i' && this.items[this.sel].id === 'code')) return this.select();
    else return;
    audio.sfx('menuMove');
    this.note = '';
    this.draw();
  }

  private select() {
    const it = this.items[this.sel];
    const today = utcDay(new Date());
    if (it.id === 'continue') return this.resume();
    if (it.id === 'new') this.start(randomSeed(), CURRENT_POOL);
    else if (it.id === 'today') this.start(daySeed(today), CURRENT_POOL);
    else if (it.id === 'week') this.start(weekSeed(weekOf(today)), CURRENT_POOL);
    else if (it.id === 'code') {
      this.typing = true;
      audio.sfx('menuSelect');
      this.draw();
    } else {
      const h = this.history[Number(it.id.slice('replay:'.length))];
      if (!runVersions().includes(h.pool)) {
        // a run from a pool retired before release
        audio.sfx('locked');
        this.note = `<span class="lbl err">E475</span>That run was dealt from pool v${h.pool}, which this copy of Glyphwalker does not have.`;
        this.draw();
        return;
      }
      this.start(h.seed, h.pool);
    }
  }

  /** Back into the run in progress, on the difficulty it was started on. */
  private resume() {
    const s = this.run!;
    if (s.difficulty !== getDifficulty()) setDifficulty(s.difficulty);
    this.pool = runPool(s.pool);
    this.map = buildMap(s.seed, this.pool!);
    // a reload may have left a puzzle node with every kata played: it resolves now
    const open = s.open ? nodeById(this.map, s.open) : undefined;
    if ((open?.kind === 'puzzle' || open?.kind === 'trial') && s.done.length >= katasAt(open.kind)) this.setRun(closeKatas(s, this.ctx));
    audio.sfx('menuSelect');
    this.show();
  }

  private typeKey(tok: string) {
    if (tok === '<Esc>') this.typing = false;
    else if (tok === '<BS>' || tok === '<C-h>') this.code = this.code.slice(0, -1);
    else if (tok === '<CR>') {
      const code = parseRunCode(this.code);
      if (!code) {
        audio.sfx('locked');
        this.note = `<span class="lbl err">E474</span>A run code is ${CODE_LENGTH} letters and digits after its pool number, like ${runCode(12345678, CURRENT_POOL)}.`;
      } else if (!runVersions().includes(code.pool)) {
        audio.sfx('locked');
        this.note = `<span class="lbl err">E475</span>That code names pool v${code.pool}, which this copy of Glyphwalker does not have.`;
      } else {
        this.typing = false;
        this.start(code.seed, code.pool);
        return;
      }
    } else if (isCodeChar(tok) && this.code.length < FULL_LENGTH) {
      this.code += tok.toUpperCase();
      audio.sfx('type');
    } else return;
    this.draw();
  }

  /**
   * A new run on the mode in effect; a run in progress is recorded as given up first. This week's seed on the
   * current pool is the Gauntlet of the week, however it was chosen (the lobby, a typed code, a replay).
   */
  private start(seed: number, version: number) {
    if (this.loading) return;
    const pool = runPool(version);
    if (!pool) {
      // an older pool named by a code: fetch it first
      this.loading = true;
      this.note = `Fetching pool v${version}…`;
      this.draw();
      // a pool that arrives once the player has left the lobby starts (and saves) no run
      const here = () => this.app.game.scene === this && !this.app.game.busy;
      loadRunPool(version).then(
        () => {
          this.loading = false;
          if (!here()) return;
          this.note = '';
          this.start(seed, version);
        },
        () => {
          this.loading = false;
          if (!here()) return;
          audio.sfx('locked');
          this.note = `<span class="lbl err">E484</span>Pool v${version} could not be opened.`;
          this.draw();
        },
      );
      return;
    }
    if (this.run) this.finishRun(abandon(this.run), false);
    const thisWeek = weekOf(utcDay(new Date()));
    const weekly = seed === weekSeed(thisWeek) && version === CURRENT_POOL ? thisWeek : null;
    this.over = null;
    this.notice = null;
    this.pool = pool;
    this.run = newRun(seed, rules(), version, weekly);
    this.map = buildMap(seed, pool);
    saveRun(this.run);
    audio.sfx('menuSelect');
    this.show();
  }

  /* ---------- the map ---------- */

  private mapKey(tok: string) {
    const s = this.run!;
    const opts = this.choices();
    if (tok === 'q' || tok === '<Esc>') {
      audio.sfx('menuBack');
      this.app.title();
      return;
    }
    if (s.open) {
      if (tok === '<CR>' || tok === ' ') this.face(nodeById(this.map!, s.open)!);
      return;
    }
    if (['j', 'k', 'h', 'l', '<Down>', '<Up>', '<Left>', '<Right>'].includes(tok) && opts.length > 1) {
      const dir = tok === 'k' || tok === 'h' || tok === '<Up>' || tok === '<Left>' ? -1 : 1;
      this.pick = (this.pick + dir + opts.length) % opts.length;
      audio.sfx('menuMove');
      this.draw();
    } else if ((tok === '<CR>' || tok === ' ') && opts[this.pick]) {
      const node = opts[this.pick];
      this.notice = null;
      this.setRun(enter(s, this.ctx, node.id));
      audio.sfx(node.kind === 'shop' ? 'pickup' : 'menuSelect');
      this.face(node);
    }
  }

  /** Play the open node: a fight or katas as their own scenes; the rest are screens of this one. */
  private face(node: RunNode) {
    if (this.app.game.busy) return;
    if (node.kind === 'puzzle' || node.kind === 'trial') return this.katas(node);
    if (node.kind === 'rest' || node.kind === 'shop' || node.kind === 'anvil') return this.show();
    const s = this.run!;
    const mods = combineMods(s.boons);
    const spec = fightSpec(s.seed, node, rules().battle);
    const owed = owedOf(s);
    this.setRun(beginFight(s, this.map!));
    audio.sfx('encounter');
    audio.music(null);
    this.app.battle({
      kind: spec.kind,
      warden: spec.warden,
      theme: spec.theme,
      hp: s.hp,
      maxHp: s.maxHp,
      mods,
      deck: fightDeck(spec, mods.deny ?? [], this.pool!),
      seed: spec.seed,
      source: 'gauntlet',
      ...(spec.rounds ? { rounds: spec.rounds } : {}),
      // a damage gloss's fraction owed from the last fight carries on (see hurtScale)
      ...(owed ? { owed } : {}),
      onEnd: (res) => {
        this.setRun(resolveFight(this.run!, this.ctx, res));
        this.app.game.go(this, 'fade');
      },
    });
  }

  /** A puzzle node's katas or a trial, resumed at the first kata without a result. */
  private katas(node: RunNode) {
    const s = this.run!;
    if (s.done.length >= katasAt(node.kind)) {
      this.setRun(closeKatas(s, this.ctx));
      return this.show();
    }
    const mods = combineMods(s.boons);
    const deny = mods.deny ?? [];
    const trial = node.kind === 'trial' ? trialFor(s.seed, node, deny, this.pool!) : null;
    const ps: Puzzle[] = trial ? [trial.puzzle] : nodePuzzles(s.seed, node, deny, this.pool!);
    const refused = trial?.deny ?? deny;
    const sealNames = [trial?.policy.deny.length ? trial.policy.name : '', deny.length ? mods.sealName : ''].filter(Boolean).join(' + ');
    const back = () => {
      this.setRun(closeKatas(this.run!, this.ctx));
      this.app.game.go(this, 'fade');
    };
    const cfg: RunnerConfig = {
      source: 'gauntlet',
      heading: `Gauntlet · Quire ${ROMAN[node.act]}`,
      puzzles: ps,
      labels: trial ? ['trial'] : ps.map((_, i) => `kata ${i + 1}`),
      startAt: s.done.length,
      badge: modeName(s.difficulty),
      backdrop: 'ink',
      ...(refused.length ? { deny: refused, denyName: sealNames } : {}),
      ...(mods.freeKeys ? { freeKeys: mods.freeKeys } : {}),
      ...(trial ? { rule: { name: trial.policy.name, text: trial.policy.text }, ...(trial.policy.over !== undefined ? { over: trial.policy.over } : {}) } : {}),
      onBegin: (i, p) => this.setRun(beginKata(this.run!, this.map!, i, { id: p.id, par: parOf(p) })),
      onResult: (i, r: PuzzleResult) => this.setRun(keepKata(this.run!, this.map!, i, r)),
      onDone: back,
      onQuit: back,
    };
    this.app.game.go(new PuzzleRunner(this.app, cfg), 'iris');
  }

  /* ---------- spoils, rests, the stationer and the anvil ---------- */

  private choiceKey(tok: string, count: number, take: (i: number) => void) {
    if (['h', 'k', '<Left>', '<Up>'].includes(tok)) this.pick = (this.pick + count - 1) % count;
    else if (['l', 'j', '<Right>', '<Down>'].includes(tok)) this.pick = (this.pick + 1) % count;
    else if (/^[1-9]$/.test(tok) && Number(tok) <= count) this.pick = Number(tok) - 1;
    else if (tok === '<CR>' || tok === ' ') return take(this.pick);
    else return;
    audio.sfx('menuMove');
    this.shopNote = '';
    this.draw();
  }

  private rewardKey(tok: string) {
    const w = this.run!.reward!;
    const swapIn = this.swapIn;
    if (swapIn) {
      // a full margin: which held gloss gives way to the new one (Esc goes back to the spoils)
      const held = swapOptions(this.run!, swapIn);
      if (tok === 'q' || tok === '<Esc>' || !held.length) {
        audio.sfx('menuBack');
        this.swapIn = null;
        this.pick = Math.max(0, w.glosses.indexOf(swapIn));
        return this.draw();
      }
      return this.choiceKey(tok, held.length, (i) => {
        audio.sfx('pickup');
        this.setRun(takeReward(this.run!, swapIn, held[i]));
        this.show();
      });
    }
    const ids = rewardOptions(w);
    this.choiceKey(tok, ids.length, (i) => {
      const id = ids[i];
      if (w.swap && w.glosses.includes(id)) {
        audio.sfx('menuSelect');
        this.swapIn = id;
        this.pick = 0;
        return this.draw();
      }
      audio.sfx(id === w.blot ? 'bossRoar' : id === PASS ? 'menuBack' : 'pickup');
      this.setRun(takeReward(this.run!, id));
      this.show();
    });
  }

  private restKey(tok: string) {
    this.choiceKey(tok, 2, (i) => {
      const heal = i === 0;
      audio.sfx(heal ? 'heal' : 'menuSelect');
      this.setRun(rest(this.run!, this.ctx, heal ? 'heal' : 'study'));
      this.show();
    });
  }

  private shopKey(tok: string) {
    const s = this.run!;
    const wares = s.wares ?? [];
    const leaveShop = () => {
      audio.sfx('menuBack');
      this.setRun(leave(this.run!, this.ctx));
      this.show();
    };
    if (tok === 'q' || tok === '<Esc>') return leaveShop();
    this.choiceKey(tok, wares.length + 1, (i) => {
      if (i === wares.length) return leaveShop();
      const why = cannotBuy(s, wares[i]);
      if (why) {
        audio.sfx('locked');
        this.shopNote = `<span class="lbl err">no</span>${esc(why)}`;
        this.draw();
        return;
      }
      audio.sfx(wares[i].id === 'mend' ? 'heal' : 'pickup');
      this.setRun(buy(s, this.ctx, i));
      this.shopNote = '';
      this.draw();
    });
  }

  private anvilKey(tok: string) {
    const s = this.run!;
    const options = temperable(s.boons);
    const n = Math.max(1, options.length);
    const walkOn = () => {
      audio.sfx('menuBack');
      this.setRun(leave(this.run!, this.ctx));
      this.show();
    };
    if (tok === 'q' || tok === '<Esc>') return walkOn();
    this.choiceKey(tok, n + 1, (i) => {
      if (i === n) return walkOn();
      audio.sfx(options.length ? 'pickup' : 'menuSelect');
      this.setRun(options.length ? temperAt(s, this.ctx, options[i]) : anvilStudy(s, this.ctx));
      this.show();
    });
  }

  /* ---------- keeping the run ---------- */

  private setRun(s: RunState) {
    this.run = s;
    saveRun(s);
    if (s.outcome !== 'running') this.finishRun(s, true);
  }

  /** Record a finished run (and its week's best); `show` puts its score card up. */
  private finishRun(s: RunState, show: boolean) {
    const r = rules(s.difficulty);
    const { lines, total } = breakdown(s, r);
    const best = bestScore(this.history, s.difficulty);
    const record: RunRecord = {
      seed: s.seed,
      pool: s.pool,
      difficulty: s.difficulty,
      day: utcDay(new Date()),
      outcome: s.outcome === 'running' ? 'fled' : s.outcome,
      act: s.act,
      score: total,
      blots: blotCount(s.boons),
      ...(s.week !== null ? { week: s.week } : {}),
    };
    this.history = recordRun(record);
    const weekly = s.week !== null ? recordWeekly(s.week, s.difficulty, total) : null;
    saveRun({ ...s, outcome: s.outcome === 'running' ? 'fled' : s.outcome });
    this.run = null;
    // new achievements (a won run, its blots, a new best): on the score card, after its fanfare
    this.app.noteAchievements(show ? (s.outcome === 'won' ? 3000 : 1500) : 0);
    if (!show) return;
    this.over = {
      run: s,
      lines,
      total,
      best: Math.max(best, total),
      isBest: total > best,
      weekly: weekly && s.week !== null ? { best: weeklyBest(weekly.book, s.week, s.difficulty) ?? total, isBest: weekly.isBest } : null,
      notice: this.notice,
    };
    this.notice = null;
    setTimeout(() => audio.sfx(s.outcome === 'won' ? 'finale' : 'defeat'), 300);
  }

  private overKey(tok: string) {
    const o = this.over!;
    if (tok === 'y') {
      void yankText(overShareLine(o)).then((ok) => {
        audio.sfx(ok ? 'menuSelect' : 'locked');
        this.toasts.show(ok ? YANKED : NOT_YANKED);
      });
    } else if (tok === 'r') {
      this.over = null;
      this.start(o.run.seed, o.run.pool);
    } else if (tok === '<CR>' || tok === ' ' || tok === 'q' || tok === '<Esc>') {
      audio.sfx('menuBack');
      this.over = null;
      this.map = null;
      this.show();
    }
  }

  /* ---------- Scene ---------- */

  key(tok: string, repeat = false) {
    if (this.app.game.busy) return;
    if (repeat && !['j', 'k', 'h', 'l', '<Down>', '<Up>', '<Left>', '<Right>', '<BS>'].includes(tok)) return;
    switch (this.view) {
      case 'lobby':
        return this.lobbyKey(tok);
      case 'map':
        return this.mapKey(tok);
      case 'reward':
        return this.rewardKey(tok);
      case 'rest':
        return this.restKey(tok);
      case 'shop':
        return this.shopKey(tok);
      case 'anvil':
        return this.anvilKey(tok);
      case 'over':
        return this.overKey(tok);
    }
  }

  update(dt: number) {
    this.backdrop.update(dt);
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number) {
    this.backdrop.draw(ctx, w, h, getSettings().calm);
  }
}

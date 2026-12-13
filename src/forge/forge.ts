/** Forging one challenge: corrupt a snippet, place the cursor, find the teaching route, then look for a shorter best. */
import type { Challenge } from '../battle/challenges';
import { parseKeys, Vim, type Pos } from '../vim';
import { CORPUS } from './corpus';
import { FILES } from './files';
import { forgeId } from './ids';
import type { ForgeRequest } from './index';
import { commandsOf, motionCommands, motionsOf, motionSkills, MoveCache, Navigator, repairCommands, toolLevel, VOCAB, vocabFor, type Vocab } from './nav';
import { OPS, type Fault, type FaultOp, type Level, type Plan, type Repair } from './ops';
import { prove } from './prove';
import { below, choose, normSeed, seeded, strHash, weightedOrder, type Rand } from './rand';
import { SHEETS } from './sheets';

/** Runtime proving budget: only short pars are worth a search in the browser (see prove.ts for throughput). */
export const RUNTIME_PROOF = { maxKeys: 2, maxNodes: 2500, belowPar: 4 } as const;

/** The highest level: a request without one may draw every operator, Act II and Act III families included. */
export const MAX_LEVEL: Level = 15;
/** Act I levels: navigation drills (a request for w or f) draw only these operators' short snippets. */
const ACT_ONE = 5;

/** Longest navigation (keys) per step in a teaching solution, by level. */
const NAV_BUDGET = [4, 4, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6];
/** Normal-mode command keys a level 1 or level 2 teaching line never exceeds with the full vocabulary. */
const ACT_ONE_COMMANDS = [6, 10];
/** Operator attempts per request (each tries up to four starting cursors). */
const MAX_TRIES = 12;

export interface Forged {
  challenge: Challenge;
  op: FaultOp;
  /** The Normal-mode commands the teaching solution types (Insert text excluded), for checking seals. */
  commands: string[];
}

/** The vocabulary without the motions a request refuses (ForgeRequest.motions); the same object when it refuses none. */
function keptVocab(v: Vocab, ok?: (motion: string) => boolean): Vocab {
  if (!ok) return v;
  const motions = v.motions.filter(ok);
  const counted = v.counted.filter(ok);
  const find = v.find && ['f', 't', 'F', 'T'].every(ok);
  return motions.length === v.motions.length && counted.length === v.counted.length && find === v.find ? v : { ...v, motions, counted, find };
}

/** Does a teaching solution type only motions the request allows? */
const keepsTo = (req: Omit<ForgeRequest, 'seed'>, text: string, cursor: Pos, keys: string): boolean =>
  !req.motions || (motionsOf(text, cursor, keys)?.every(req.motions) ?? false);

/**
 * The latest tool a best line may type: what the request's level has taught, and whatever the teaching line
 * itself types. A best line is what Hard judges and times a round by and what a ghost rival types, so an Act II
 * register round is never raced by a `:g` line (level 14), nor a repeat at level 2 or 7 by a Visual block (11).
 */
const toolCap = (req: Omit<ForgeRequest, 'seed'>, text: string, cursor: Pos, teaching: string): number =>
  Math.max(req.level ?? MAX_LEVEL, toolLevel(text, cursor, teaching) ?? 1);

/** Does the request want a motion skill (w, f, count...) that the level's vocabulary can teach? */
function wantsMotion(req: ForgeRequest): boolean {
  const vocab = vocabFor(req.level ?? MAX_LEVEL);
  const motions = new Set([...vocab.motions, ...(vocab.find ? ['f', 't', 'F', 'T', ';'] : []), 'count']);
  return (req.skills ?? []).some((s) => motions.has(s));
}

/**
 * The operators a request allows, before any challenge is built. A wanted motion may come from any Act I
 * operator's route; Act II operators come only for their own skills or when their family is asked for.
 */
export function eligibleOps(req: ForgeRequest): FaultOp[] {
  const wants = req.skills ?? [];
  const byNav = wantsMotion(req);
  const families = req.families ?? [];
  return OPS.filter(
    (op) =>
      op.level <= (req.level ?? MAX_LEVEL) &&
      (!families.length || (op.family !== undefined && families.includes(op.family))) &&
      (!wants.length || op.skills.some((s) => wants.includes(s)) || (byNav && op.level <= ACT_ONE)),
  );
}

export function forge(req: ForgeRequest): Forged | null {
  const seed = normSeed(req.seed);
  const r = seeded(seed, 0xf0e5);
  // Motion skills show up on routes that aim at one cell, so favour operators whose fix starts on one.
  const aim = wantsMotion(req);
  const order = weightedOrder(r, eligibleOps(req), (op) => (req.level && op.level === req.level ? 3 : 1) * (aim && op.aims ? 4 : 1));
  // Spread the attempts: a narrow request (one eligible operator) gets several tries at it.
  const each = Math.min(6, Math.max(2, Math.ceil(MAX_TRIES / Math.max(1, order.length))));
  let tries = 0;
  for (const op of order)
    for (let attempt = 0; attempt < each; attempt++) {
      // A request that keeps missing (a rare skill under a seal) gives up rather than stall a frame.
      if (++tries > MAX_TRIES) return null;
      const f = forgeOp(op, seed, req, attempt);
      if (f) return f;
    }
  return null;
}

/** One operator, one seed: deterministic. */
export function forgeOp(op: FaultOp, seed: number, req: Omit<ForgeRequest, 'seed'> = {}, attempt = 0): Forged | null {
  const s = normSeed(seed);
  const r = seeded(s, strHash(op.id), attempt);
  const fault = corrupt(op, r);
  // The engine reads a final newline as the end of the last line, not as an empty line after it.
  if (!fault || fault.text === fault.target || fault.text.endsWith('\n') || fault.target.endsWith('\n')) return null;
  const id = forgeId(op.id, s, attempt);
  if (fault.plan) return planned(op, fault, fault.plan, id, req);
  const deny = req.deny ?? [];
  const level = req.level ?? MAX_LEVEL;
  const vocab = keptVocab(vocabFor(level), req.motions);
  const lines = fault.text.split('\n');
  const cache = new MoveCache();
  // f t F T only aim within a line: a drill that asks for them starts on the fault's own line.
  const finds = req.skills?.some((k) => 'ftFT;'.includes(k) && k.length === 1);
  const siteRows = finds ? lines.flatMap((l, row) => ([...l].some((_, col) => fault.repairs.some((rp) => rp.at({ row, col }))) ? [row] : [])) : [];
  // A request for one of several teaching fixes (O rather than o) keeps just those; the rest stay as shortcuts.
  const asked = (rp: Repair) => [...rp.skills, ...(rp.then?.skills ?? [])].some((k) => req.skills?.includes(k));
  const chosen = fault.repairs.filter(asked);
  const teaching = chosen.length ? chosen : fault.repairs;
  const shortcuts = [...fault.repairs.filter((rp) => !teaching.includes(rp)), ...(fault.shortcuts ?? [])];
  for (let t = 0; t < 4; t++) {
    const cursor = pickCursor(r, lines, t, siteRows);
    const nav = new Navigator(fault.text, cursor, fault.target, cache);
    // Teaching route in the level's vocabulary; the cheapest known fix (shortcuts, full vocabulary) seeds `best`.
    const [teach, quick] =
      vocab === VOCAB.full ? nav.solveWith(teaching, shortcuts, { vocab, deny }) : [nav.solve(teaching, { vocab, deny }), null];
    if (!teach) continue;
    // Some walking makes better practice: a fault right under the cursor is usually re-rolled.
    if (teach.steps.every((st) => !st.route.length) && t < 3 && r() < 0.75) continue;
    // Long walks in a small vocabulary (jjwej3l) teach nothing: try another start instead.
    if (teach.steps.some((st) => parseKeys(st.route.join('')).length > NAV_BUDGET[level - 1])) continue;
    const skills = [...new Set([...teach.steps.flatMap((st) => st.repair.skills), ...motionSkills(teach.steps.flatMap((st) => st.route))])];
    if (req.skills?.length && !skills.some((k) => req.skills!.includes(k))) continue;
    // the route keeps to the allowed motions; a fix that types another one (d$ for a hero without `$`) does not
    if (!keepsTo(req, fault.text, cursor, teach.keys)) continue;
    // A chained repair's later steps are steps of their own.
    const commands = teach.steps.flatMap((st) => [...st.route.flatMap(motionCommands), ...repairCommands(st.repair)]);
    // and a walk around a missing rune (kkb for gg) never makes an early round longer than the full road's are
    if (vocab !== vocabFor(level) && level <= ACT_ONE_COMMANDS.length && commands.length > ACT_ONE_COMMANDS[level - 1]) continue;
    // A shortcut with a later tool than the cap (a Visual block for a j. chain) is dropped and the search goes again.
    const cap = toolCap(req, fault.text, cursor, teach.keys);
    const late = (sol: { keys: string } | null) => !!sol && (toolLevel(fault.text, cursor, sol.keys) ?? Infinity) > cap;
    let pool = [...teaching, ...shortcuts];
    let alt = quick ?? nav.solveWith([], pool, { vocab: VOCAB.full, deny })[1];
    for (let i = 0; alt && late(alt) && i < 3; i++) {
      const used = new Set(alt.steps.map((st) => st.repair));
      pool = pool.filter((rp) => !used.has(rp));
      alt = pool.length ? nav.solveWith([], pool, { vocab: VOCAB.full, deny })[1] : null;
    }
    if (late(alt)) alt = null;
    const best = shorter(fault.text, cursor, fault.target, teach.length, alt && alt.length < teach.length ? [alt.keys] : [], deny);
    const challenge: Challenge = {
      kind: 'edit',
      prompt: fault.prompt,
      text: fault.text,
      target: fault.target,
      cursor,
      solution: teach.keys,
      ...(best ? { best } : {}),
      skills,
      id,
    };
    if (!solves(challenge, challenge.solution) || (best && !solves(challenge, best))) continue;
    return { challenge, op, commands };
  }
  return null;
}

/** A self-routed fault: verify the operator's own teaching solution, check seals and skills, look for a best. */
function planned(op: FaultOp, fault: Fault, plan: Plan, id: string, req: Omit<ForgeRequest, 'seed'>): Forged | null {
  const deny = req.deny ?? [];
  const commands = commandsOf(fault.text, plan.cursor, plan.keys);
  if (!commands || commands.some((k) => deny.includes(k))) return null;
  if (req.skills?.length && !plan.skills.some((k) => req.skills!.includes(k))) return null;
  if (!keepsTo(req, fault.text, plan.cursor, plan.keys)) return null;
  const cap = toolCap(req, fault.text, plan.cursor, plan.keys);
  const allowed = (plan.alts ?? []).filter(
    (a) => commandsOf(fault.text, plan.cursor, a)?.every((k) => !deny.includes(k)) && (toolLevel(fault.text, plan.cursor, a) ?? Infinity) <= cap,
  );
  const best = shorter(fault.text, plan.cursor, fault.target, parseKeys(plan.keys).length, allowed, deny);
  const challenge: Challenge = {
    kind: 'edit',
    prompt: fault.prompt,
    text: fault.text,
    target: fault.target,
    cursor: plan.cursor,
    solution: plan.keys,
    ...(best ? { best } : {}),
    skills: [...new Set(plan.skills)],
    id,
  };
  return solves(challenge, challenge.solution) ? { challenge, op, commands } : null;
}

/** Try texts in a seeded random order (not a walk from a random start, which favours texts after misfits) until the operator fits. */
function corrupt(op: FaultOp, r: Rand): Fault | null {
  const left = [...(op.source === 'files' ? FILES : op.source === 'sheets' ? SHEETS : CORPUS)];
  while (left.length) {
    const from = left.splice(below(r, left.length), 1)[0];
    const f = op.apply(from.text.split('\n'), r, from);
    if (f) return f;
  }
  return null;
}

function pickCursor(r: Rand, lines: readonly string[], t: number, prefer: readonly number[] = []): Pos {
  if (t === 0 && !prefer.length && r() < 0.4) return { row: 0, col: 0 };
  const rows = lines.flatMap((l, i) => (l.trim() && (!prefer.length || prefer.includes(i)) ? [i] : []));
  if (!rows.length) return { row: 0, col: 0 };
  const row = choose(r, rows);
  const cols = [...lines[row]].flatMap((c, i) => (c !== ' ' ? [i] : []));
  return { row, col: choose(r, cols) };
}

/**
 * A strictly shorter solution than the teaching one (`par` keys): known alternatives, then, for short pars,
 * a bounded search whose alphabet includes the dot and ; so it can also shorten repeated fixes.
 */
function shorter(text: string, cursor: Pos, target: string, par: number, seeds: readonly string[], deny: readonly string[]): string | undefined {
  const known = Math.min(par, ...seeds.map((s) => parseKeys(s).length));
  const proof = prove(text, cursor, target, {
    maxKeys: known <= RUNTIME_PROOF.belowPar ? Math.min(known - 1, RUNTIME_PROOF.maxKeys) : 0,
    maxNodes: RUNTIME_PROOF.maxNodes,
    deny,
    seeds,
    repeat: true,
  });
  return proof.keys !== null && parseKeys(proof.keys).length < par ? proof.keys : undefined;
}

/** Do these keys, typed from the challenge's start, reach its target in Normal mode without a bell? */
export function solves(c: Challenge, keys: string): boolean {
  const v = new Vim({ text: c.text, cursor: c.cursor });
  for (const k of parseKeys(keys)) if (v.feed(k).bell) return false;
  return v.mode === 'normal' && v.getText() === c.target;
}

/** Everything wrong with an edit challenge (empty when it is sound): used by the tests on forged and banked items. */
export function problems(c: Challenge): string[] {
  const out: string[] = [];
  if (c.kind !== 'edit' || c.target === undefined) return ['not an edit challenge'];
  if (c.text === c.target) out.push('text already equals the target');
  if (c.prompt.length < 10) out.push('prompt too short');
  if (!c.id) out.push('no id');
  if (!c.skills?.length) out.push('no skills');
  if (!solves(c, c.solution)) out.push(`solution ${c.solution} does not reach the target`);
  if (c.best !== undefined) {
    if (!solves(c, c.best)) out.push(`best ${c.best} does not reach the target`);
    if (parseKeys(c.best).length >= parseKeys(c.solution).length) out.push(`best ${c.best} is not shorter than ${c.solution}`);
  }
  return out;
}

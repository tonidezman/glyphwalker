/**
 * The Save data screen inside Options: export every saved entry as a dated JSON file, import one back (it is read,
 * checked and described first, and replaces nothing until the player presses y), or erase it all (y/n as well).
 * Keyboard only. The file work itself is pure (src/core/backup.ts); this module adds the browser's part: a Blob
 * offered through a download link, and the file picker. Nothing goes over the network.
 */
import { describeBackup, backupFileName, backupText, eraseGameData, makeBackup, parseBackup, restoreBackup, type Backup, type KeyStore } from '../core/backup';
import { esc } from '../core/util';

type Sound = 'menuMove' | 'menuSelect' | 'menuBack' | 'locked';

/** What the screen needs from the page; the title passes the real ones, tests their own. */
export interface SaveDataDeps {
  /** localStorage, or null where the page may not use it (a locked-down private window). */
  store(): KeyStore | null;
  /** Offer `text` as a file named `name`; false if the browser could not. */
  download(name: string, text: string): boolean;
  /** Open the file picker; `onText` gets the chosen file's text, `onError` a reason it could not be read. False if there is no picker. */
  pick(onText: (text: string) => void, onError: (why: string) => void): boolean;
  /** Everything was replaced or erased: start the game again from storage. */
  restart(): void;
  now(): Date;
  /** A map's name, for the description of a backup's adventure. */
  nameOf(map: string): string | undefined;
  sfx(name: Sound): void;
  /** The screen changed by itself (a picked file was read): draw it again. */
  changed(): void;
}

type Step = { kind: 'list' } | { kind: 'import'; backup: Backup; facts: string[] } | { kind: 'erase' } | { kind: 'restarting'; text: string };

interface Action {
  id: 'export' | 'import' | 'erase';
  label: string;
  note: string;
  help: string;
}

export const DATA_ACTIONS: readonly Action[] = [
  {
    id: 'export',
    label: 'Export save',
    note: 'Download a dated .json file',
    help: 'Your adventure, records, achievements, golf bests and settings, in one small file. Nothing is sent anywhere.',
  },
  {
    id: 'import',
    label: 'Import save',
    note: 'Restore from an exported file',
    help: 'Pick a file made by Export save. You see what it holds and confirm before anything here is replaced.',
  },
  {
    id: 'erase',
    label: 'Erase all data',
    note: 'Start again from nothing',
    help: 'Deletes everything Glyphwalker keeps in this browser. You are asked first.',
  },
];

const GAP = '<span class="gap"></span>';
const BACK = ['q', '<Esc>', '<C-[>', 'h', '<Left>'];

/** The save data screen's state and keys. The title draws `html()` under its logo and hands it every key. */
export class SaveDataScreen {
  sel = 0;
  step: Step = { kind: 'list' };
  /** A line under the list: what the last action did, or why it could not. */
  note: { text: string; err: boolean } | null = null;
  /** False once the screen is left: a file picked after that is dropped. */
  private open = true;

  constructor(private deps: SaveDataDeps) {}

  close() {
    this.open = false;
  }

  /** 'back' when the player leaves the screen. */
  key(tok: string): 'back' | 'stay' {
    const s = this.step;
    if (s.kind === 'restarting') return 'stay';
    if (s.kind === 'import' || s.kind === 'erase') {
      if (tok === 'y' || tok === 'Y') {
        if (s.kind === 'import') this.restore(s.backup);
        else this.erase();
      } else if (tok === 'n' || tok === 'N' || BACK.includes(tok)) {
        this.step = { kind: 'list' };
        this.note = { text: s.kind === 'import' ? 'Nothing was changed.' : 'Nothing was erased.', err: false };
        this.deps.sfx('menuBack');
      }
      return 'stay';
    }
    const n = DATA_ACTIONS.length;
    if (tok === 'j' || tok === '<Down>') {
      this.sel = (this.sel + 1) % n;
      this.note = null;
      this.deps.sfx('menuMove');
    } else if (tok === 'k' || tok === '<Up>') {
      this.sel = (this.sel + n - 1) % n;
      this.note = null;
      this.deps.sfx('menuMove');
    } else if (tok === '<CR>' || tok === 'l' || tok === ' ' || tok === '<Right>') {
      this.act(DATA_ACTIONS[this.sel].id);
    } else if (BACK.includes(tok)) {
      this.deps.sfx('menuBack');
      return 'back';
    }
    return 'stay';
  }

  private act(id: Action['id']) {
    const store = this.deps.store();
    if (!store) {
      this.fail('This browser gives Glyphwalker no storage here (a private window, perhaps), so there is no save to work with.');
      return;
    }
    if (id === 'export') {
      const now = this.deps.now();
      const name = backupFileName(now);
      let text: string;
      try {
        text = backupText(makeBackup(store, now));
      } catch {
        return this.fail('This browser would not let Glyphwalker read its storage, so there is nothing to export.');
      }
      if (!this.deps.download(name, text)) return this.fail('This browser would not save the file.');
      this.note = { text: `Saved ${name} to your downloads. Keep it somewhere safe.`, err: false };
      this.deps.sfx('menuSelect');
    } else if (id === 'import') {
      this.note = null;
      const picked = this.deps.pick(
        (text) => this.received(text),
        (why) => this.unreadable(why),
      );
      if (!picked) return this.fail('This browser offers no way to choose a file here.');
      this.deps.sfx('menuSelect');
    } else {
      this.step = { kind: 'erase' };
      this.note = null;
      this.deps.sfx('menuSelect');
    }
  }

  /** A picked file's text: refused with a reason, or described and put to the player. Nothing is written yet. */
  received(text: string) {
    if (!this.open || this.step.kind !== 'list') return;
    const parsed = parseBackup(text);
    if (!parsed.ok) this.fail(parsed.why);
    else {
      this.step = { kind: 'import', backup: parsed.backup, facts: describeBackup(parsed.backup, this.deps.nameOf) };
      this.note = null;
      this.deps.sfx('menuSelect');
    }
    this.deps.changed();
  }

  /** The picked file could not be read at all. */
  unreadable(why: string) {
    if (!this.open || this.step.kind !== 'list') return;
    this.fail(why);
    this.deps.changed();
  }

  private restore(b: Backup) {
    const store = this.deps.store();
    const r = store ? restoreBackup(store, b) : { ok: false as const, why: 'This browser gives Glyphwalker no storage here, so nothing was restored.' };
    if (!r.ok) {
      this.step = { kind: 'list' };
      return this.fail(r.why);
    }
    this.step = { kind: 'restarting', text: 'Save restored. Glyphwalker starts again with it…' };
    this.deps.sfx('menuSelect');
    this.deps.restart();
  }

  private erase() {
    try {
      const store = this.deps.store();
      if (store) eraseGameData(store);
    } catch {
      this.step = { kind: 'list' };
      return this.fail('This browser would not let Glyphwalker erase its data.');
    }
    this.step = { kind: 'restarting', text: 'Everything is erased. Glyphwalker starts again, fresh…' };
    this.deps.sfx('menuBack');
    this.deps.restart();
  }

  private fail(text: string) {
    this.note = { text, err: true };
    this.deps.sfx('locked');
  }

  html(): string {
    const s = this.step;
    if (s.kind === 'restarting') return `<div class="confirm sd-confirm" role="status">${esc(s.text)}</div>`;
    if (s.kind === 'import') {
      const facts = s.facts.map((f) => `<li>${esc(f)}</li>`).join('');
      return `<div class="confirm sd-confirm"><div class="sd-q">Restore this save?</div><ul class="sd-facts">${facts}</ul>
        <p class="sd-warn">It replaces everything Glyphwalker keeps in this browser now.</p>
        <kbd>y</kbd> yes, restore it ${GAP} <kbd>n</kbd> no, keep what is here</div>`;
    }
    if (s.kind === 'erase') {
      return `<div class="confirm sd-confirm danger"><div class="sd-q">Erase all data?</div>
        <p class="sd-warn">Your adventure, records, achievements, golf bests and settings in this browser are deleted for good. Export save first if you may want them back.</p>
        <kbd>y</kbd> yes, erase everything ${GAP} <kbd>n</kbd> no, keep it</div>`;
    }
    const rows = DATA_ACTIONS.map((a, i) => `<li class="${i === this.sel ? 'sel' : ''}${a.id === 'erase' ? ' danger' : ''}"><span class="lbl">${a.label}</span><span class="note">${esc(a.note)}</span></li>`);
    const line = this.note ?? { text: DATA_ACTIONS[this.sel].help, err: false };
    return `<div class="sd-head">Save data</div>
      <p class="sd-lede">Your progress lives in this browser only. Browsers can clear a site's storage (Safari does after seven days without a visit), so export a copy now and then; it also carries your game to another browser or computer.</p>
      <ul class="menu opts sd-list">${rows.join('')}</ul>
      <div class="o-help${line.err ? ' err' : ''}" role="status">${esc(line.text)}</div>
      <div class="t-foot"><kbd>j</kbd><kbd>k</kbd> choose ${GAP} <kbd>⏎</kbd> select ${GAP} <kbd>q</kbd> back</div>`;
  }
}

/* ---------- the browser's part ---------- */

/** Offer `text` as a download named `name`: a Blob behind a link the page clicks for you (nothing leaves the machine). */
export function downloadText(name: string, text: string, type = 'application/json'): boolean {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    // never put in the page: the page is editable (Game.trapKeys), and a browser follows no link inside editable text
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return true;
  } catch {
    return false;
  }
}

/** The file input the picker is open on: held, so it cannot be collected before the browser reports the file. */
let picking: HTMLInputElement | null = null;

/**
 * Open the browser's file picker for a save file; `onText` gets the chosen file's text. Call it from a key handler:
 * a browser only opens a picker in answer to the player's own key or click.
 */
export function pickTextFile(onText: (text: string) => void, onError: (why: string) => void): boolean {
  try {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    picking = input;
    input.addEventListener('change', () => {
      picking = null;
      const file = input.files?.[0];
      if (!file) return;
      file.text().then(onText, () => onError('That file could not be read.'));
    });
    input.addEventListener('cancel', () => {
      picking = null;
    });
    input.click();
    return true;
  } catch {
    return false;
  }
}

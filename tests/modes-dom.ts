/**
 * A forgiving stand-in for the browser, so the mode scenes (the puzzle runner, golf, Practice) can be driven key
 * by key under vitest, which runs in node. Every element answers every query with an element of its own (made
 * on first ask and kept until its HTML is replaced), so a scene renders into nothing while its logic runs as it
 * does in the browser. `installLooseDom()` puts a document and an empty localStorage in place with
 * vi.stubGlobal; `vi.unstubAllGlobals()` takes them away.
 */
import { vi } from 'vitest';
import type { App } from '../src/app';
import type { Scene } from '../src/core/game';

export class LooseElement {
  className = '';
  textContent = '';
  children: LooseElement[] = [];
  parentNode: LooseElement | null = null;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  offsetWidth = 0;
  private html = '';
  private found = new Map<string, LooseElement>();

  get innerHTML(): string {
    return this.html;
  }
  set innerHTML(v: string) {
    this.html = v;
    this.found.clear();
  }
  get classList() {
    const parts = () => this.className.split(/\s+/).filter(Boolean);
    const set = (list: string[]) => (this.className = list.join(' '));
    return {
      add: (...c: string[]) => set([...new Set([...parts(), ...c])]),
      remove: (...c: string[]) => set(parts().filter((p) => !c.includes(p))),
      contains: (c: string) => parts().includes(c),
      toggle: (c: string, on?: boolean) => {
        const want = on ?? !parts().includes(c);
        set(want ? [...new Set([...parts(), c])] : parts().filter((p) => p !== c));
        return want;
      },
    };
  }
  /** Any selector finds an element: the same one until this element's HTML changes. */
  querySelector(sel: string): LooseElement {
    let e = this.found.get(sel);
    if (!e) this.found.set(sel, (e = new LooseElement()));
    return e;
  }
  querySelectorAll(): LooseElement[] {
    return [];
  }
  appendChild<T extends LooseElement>(c: T): T {
    c.parentNode = this;
    this.children.push(c);
    return c;
  }
  append(...cs: LooseElement[]) {
    for (const c of cs) this.appendChild(c);
  }
  remove() {
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  setAttribute() {}
  scrollIntoView() {}
  /** A canvas that draws nothing, for views that paint sprites into data URLs (the Gauntlet's hearts). */
  width = 0;
  height = 0;
  getContext() {
    return { fillStyle: '', imageSmoothingEnabled: false, fillRect() {}, drawImage() {} };
  }
  toDataURL() {
    return 'data:,';
  }
}

export class MemoryStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
  clear = () => this.m.clear();
  key = (i: number) => [...this.m.keys()][i] ?? null;
  get length() {
    return this.m.size;
  }
}

/** A document whose elements are LooseElements, and an empty localStorage (returned). */
export function installLooseDom(): MemoryStorage {
  const storage = new MemoryStorage();
  vi.stubGlobal('document', {
    hidden: false,
    createElement: () => new LooseElement(),
    createDocumentFragment: () => new LooseElement(),
  });
  vi.stubGlobal('localStorage', storage);
  return storage;
}

/** Just enough of the App for a scene: its UI layer, scene switches (recorded) and the title. */
export function looseApp(): App & { went: Scene[]; titles: number } {
  const app = {
    went: [] as Scene[],
    titles: 0,
    game: {
      ui: new LooseElement(),
      busy: false,
      go(next: Scene) {
        app.went.push(next);
      },
    },
    title() {
      app.titles++;
    },
    noteAchievements() {},
  };
  return app as unknown as App & { went: Scene[]; titles: number };
}

/** Feed a Vim key string (`dw`, `ihi<Esc>`) to a scene as fresh key presses. */
export function typeKeys(scene: Scene, toks: readonly string[]) {
  for (const t of toks) scene.key(t, false);
}

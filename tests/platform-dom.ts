/**
 * Just enough of a browser for the Game shell to run under vitest (which runs in node, with no DOM):
 * elements that hold classes, children and HTML, a window and a document that keep their listeners, a
 * localStorage, and requestAnimationFrame on top of the (fake) timers. `installDom()` puts them in place
 * with vi.stubGlobal; `vi.unstubAllGlobals()` takes them away.
 */
import { vi } from 'vitest';

type Listener = (e: any) => void;

class Events {
  private map = new Map<string, Listener[]>();
  addEventListener(type: string, fn: Listener) {
    this.map.set(type, [...(this.map.get(type) ?? []), fn]);
  }
  removeEventListener(type: string, fn: Listener) {
    this.map.set(type, (this.map.get(type) ?? []).filter((f) => f !== fn));
  }
  /** Calls every listener of `type`; returns the event. */
  dispatch<E extends object>(type: string, e: E = {} as E): E {
    for (const fn of this.map.get(type) ?? []) fn(e);
    return e;
  }
  listeners(type: string): number {
    return (this.map.get(type) ?? []).length;
  }
}

export class FakeElement extends Events {
  id = '';
  className = '';
  innerHTML = '';
  textContent = '';
  children: FakeElement[] = [];
  parentNode: FakeElement | null = null;
  attrs = new Map<string, string>();
  dataset: Record<string, string> = {};
  style: Record<string, unknown> & { setProperty(k: string, v: string): void } = {
    setProperty(k: string, v: string) {
      (this as Record<string, unknown>)[k] = v;
    },
  };
  width = 0;
  height = 0;
  contentEditable = 'inherit';
  spellcheck = true;
  scrollTop = 0;
  scrollHeight = 0;
  clientHeight = 0;
  offsetWidth = 0;
  constructor(public tagName = 'div') {
    super();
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
  get childNodes() {
    return this.children;
  }
  get isConnected(): boolean {
    let n: FakeElement | null = this;
    while (n.parentNode) n = n.parentNode;
    return n === fakeDocument.documentElement;
  }
  appendChild<T extends FakeElement>(c: T): T {
    c.parentNode?.removeChild(c);
    c.parentNode = this;
    this.children.push(c);
    return c;
  }
  append(...cs: FakeElement[]) {
    for (const c of cs) this.appendChild(c);
  }
  removeChild(c: FakeElement) {
    this.children = this.children.filter((x) => x !== c);
    c.parentNode = null;
    return c;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  setAttribute(k: string, v: string) {
    this.attrs.set(k, String(v));
  }
  getAttribute(k: string) {
    return this.attrs.get(k) ?? null;
  }
  removeAttribute(k: string) {
    this.attrs.delete(k);
  }
  focus() {
    fakeDocument.activeElement = this;
  }
  /** Only `.class` selectors, searched depth first through children appended as elements. */
  querySelector(sel: string): FakeElement | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  querySelectorAll(sel: string): FakeElement[] {
    const cls = sel.startsWith('.') ? sel.slice(1) : null;
    const out: FakeElement[] = [];
    const walk = (n: FakeElement) => {
      for (const c of n.children) {
        if (cls && c.classList.contains(cls)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  scrollIntoView() {}
  getContext() {
    // a 2D context that accepts every call and property
    return new Proxy({}, { get: () => () => undefined, set: () => true });
  }
  getBoundingClientRect() {
    return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 };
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

class FakeDocument extends Events {
  documentElement = new FakeElement('html');
  body = new FakeElement('body');
  activeElement: FakeElement | null = null;
  hidden = false;
  visibilityState: 'visible' | 'hidden' = 'visible';
  constructor() {
    super();
    this.documentElement.appendChild(this.body);
  }
  getElementById(id: string): FakeElement | null {
    const walk = (n: FakeElement): FakeElement | null => {
      if (n.id === id) return n;
      for (const c of n.children) {
        const hit = walk(c);
        if (hit) return hit;
      }
      return null;
    };
    return walk(this.documentElement);
  }
  createElement(tag: string) {
    return new FakeElement(tag);
  }
  querySelector(sel: string) {
    return this.documentElement.querySelector(sel);
  }
}

class FakeWindow extends Events {
  innerWidth = 1280;
  innerHeight = 720;
  devicePixelRatio = 1;
  location = { origin: 'http://localhost', href: 'http://localhost/' };
  /** What `matchMedia(query).matches` answers, by query. */
  media: Record<string, boolean> = {};
  setTimeout = (fn: () => void, ms?: number) => setTimeout(fn, ms) as unknown as number;
  clearTimeout = (id: number) => clearTimeout(id);
  setInterval = (fn: () => void, ms?: number) => setInterval(fn, ms) as unknown as number;
  clearInterval = (id: number) => clearInterval(id);
  getSelection = () => ({ toString: () => '' });
  matchMedia = (q: string) => ({ matches: !!this.media[q], media: q, addEventListener() {}, removeEventListener() {} });
}

export let fakeDocument = new FakeDocument();
export let fakeWindow = new FakeWindow();
export let storage = new MemoryStorage();

/** A fresh page: #game, #ui and #fx in the body, empty storage, timers faked. */
export function installDom(opts: { media?: Record<string, boolean>; storage?: MemoryStorage } = {}) {
  fakeDocument = new FakeDocument();
  fakeWindow = new FakeWindow();
  fakeWindow.media = opts.media ?? {};
  storage = opts.storage ?? new MemoryStorage();
  for (const [id, tag] of [
    ['game', 'canvas'],
    ['ui', 'div'],
    ['fx', 'canvas'],
  ]) {
    const e = new FakeElement(tag);
    e.id = id;
    fakeDocument.body.appendChild(e);
  }
  vi.stubGlobal('document', fakeDocument);
  vi.stubGlobal('window', fakeWindow);
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('location', fakeWindow.location);
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => setTimeout(() => cb(Date.now()), 16));
  return { document: fakeDocument, window: fakeWindow, storage };
}

/** A key event as the browser sends it (`key` as KeyboardEvent.key, `code` as KeyboardEvent.code). */
export function keyEvent(key: string, opts: { code?: string; repeat?: boolean; ctrl?: boolean } = {}) {
  const code = opts.code ?? (key.length === 1 ? `Key${key.toUpperCase()}` : key);
  return {
    key,
    code,
    repeat: !!opts.repeat,
    ctrlKey: !!opts.ctrl,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

export const press = (key: string, opts?: Parameters<typeof keyEvent>[1]) => fakeWindow.dispatch('keydown', keyEvent(key, opts));
export const lift = (key: string, opts?: Parameters<typeof keyEvent>[1]) => fakeWindow.dispatch('keyup', keyEvent(key, opts));

// Remembering the settings. In the Claude artifact they live in the viewer's private db document
// (data/users/<id>/settings); localStorage is the fallback and the quick first answer.
// Loading comes first: nothing is saved before the stored state has been read.

import type { Settings } from "../core/index.ts";
import { parseSettings, storableSettings } from "../core/index.ts";

interface DocSnap {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}
interface DocRef {
  get(): Promise<DocSnap>;
  set(data: Record<string, unknown>): Promise<void>;
}
interface DbApi {
  doc(path: string): DocRef;
}
interface UserApi {
  id(): Promise<string | null>;
}
interface ClaudeRuntime {
  use(name: string): Promise<unknown>;
}

const KEY = "evolution.settings.v1";

function runtime(): ClaudeRuntime | null {
  const c = (window as unknown as { claude?: ClaudeRuntime }).claude;
  return c && typeof c.use === "function" ? c : null;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      () => {
        clearTimeout(t);
        resolve(null);
      },
    );
  });
}

export class SettingsStore {
  private doc: DocRef | null = null;
  private last = "";
  private busy = false;
  private pending: Settings | null = null;
  /** False until the stored state has been read; saving waits for it. */
  loaded = false;

  /** The copy in the browser, read at once (no waiting). */
  loadLocal(): Settings | null {
    try {
      const text = localStorage.getItem(KEY);
      return text === null ? null : parseSettings(text);
    } catch {
      return null;
    }
  }

  /** The copy in the viewer's private document, or null when there is none or it cannot be reached. */
  async loadRemote(timeoutMs = 2500): Promise<Settings | null> {
    const claude = runtime();
    if (!claude) return null;
    return withTimeout(this.openDoc(claude), timeoutMs);
  }

  private async openDoc(claude: ClaudeRuntime): Promise<Settings | null> {
    const [db, user] = (await Promise.all([claude.use("db"), claude.use("user")])) as [DbApi | null, UserApi | null];
    if (!db || !user) return null;
    const id = await user.id();
    if (!id) return null;
    this.doc = db.doc(`data/users/${id}/settings`);
    const snap = await this.doc.get();
    return snap.exists ? parseSettings(snap.data()) : null;
  }

  /** Call once after loading, with what is on screen now: later saves only happen on change. */
  markLoaded(current: Settings): void {
    this.last = JSON.stringify(storableSettings(current));
    this.loaded = true;
  }

  /** Stores the settings when they changed. Never throws. */
  async save(s: Settings): Promise<void> {
    if (!this.loaded) return;
    const out = storableSettings(s);
    const text = JSON.stringify(out);
    if (text === this.last) return;
    this.last = text;
    try {
      localStorage.setItem(KEY, text);
    } catch {
      /* private mode or full: the db copy still counts */
    }
    if (!this.doc) return;
    if (this.busy) {
      this.pending = out;
      return;
    }
    this.busy = true;
    try {
      let next: Settings | null = out;
      while (next) {
        this.pending = null;
        try {
          await this.doc.set(next as unknown as Record<string, unknown>);
        } catch {
          /* not saved this time; the next change tries again */
        }
        next = this.pending;
      }
    } finally {
      this.busy = false;
    }
  }
}

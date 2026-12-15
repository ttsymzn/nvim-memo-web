import type { KeyValueStore } from './repo';

/** Unsaved editor text kept in browser storage so it survives closing the tab. */
export interface Draft {
  /** Editor text at the time of the backup. */
  text: string;
  /** Editor text of the memo as last loaded from or written to the repository. */
  base: string;
  /** The memo was not in the repository yet. */
  isNew: boolean;
  /** Date.now() of the backup. */
  at: number;
}

/**
 * Local backups of unsaved buffers, one map per repository under a single key.
 * Writes are serialized so an older map can never overwrite a newer one.
 */
export class Drafts {
  private drafts = new Map<string, Draft>();
  private loaded: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private store: KeyValueStore,
    label: string,
  ) {
    this.key = `drafts:${label}`;
  }

  private readonly key: string;

  private load() {
    this.loaded ??= this.store
      .get<[string, Draft][]>(this.key)
      .then((entries) => {
        // Edits made before the load finished win over what was stored.
        const stored = new Map(entries ?? []);
        for (const [path, d] of this.drafts) stored.set(path, d);
        this.drafts = stored;
      })
      .catch((e) => console.warn('Failed to load drafts', e));
    return this.loaded;
  }

  async all(): Promise<Map<string, Draft>> {
    await this.load();
    return new Map(this.drafts);
  }

  set(path: string, draft: Draft): Promise<void> {
    this.drafts.set(path, draft);
    return this.persist();
  }

  delete(path: string): Promise<void> {
    if (!this.drafts.has(path)) return Promise.resolve();
    this.drafts.delete(path);
    return this.persist();
  }

  private persist(): Promise<void> {
    const run = async () => {
      await this.load();
      try {
        await this.store.set(this.key, [...this.drafts]);
      } catch (e) {
        console.warn('Failed to store drafts', e);
      }
    };
    const p = this.queue.then(run);
    this.queue = p;
    return p;
  }
}

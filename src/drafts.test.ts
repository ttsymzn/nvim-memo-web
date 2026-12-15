import { describe, expect, it } from 'vitest';
import { Drafts, type Draft } from './drafts';
import type { KeyValueStore } from './repo';

function memoryStore(initial: [string, unknown][] = []) {
  const m = new Map<string, unknown>(initial);
  const store: KeyValueStore = {
    async get<T>(k: string) {
      return structuredClone(m.get(k)) as T | undefined;
    },
    async set(k, v) {
      await new Promise((r) => setTimeout(r, 1));
      m.set(k, structuredClone(v));
    },
  };
  return { m, store };
}

const draft = (text: string, at = 1): Draft => ({ text, base: '', isNew: true, at });

describe('Drafts', () => {
  it('survives a reload (a new instance on the same store)', async () => {
    const { store } = memoryStore();
    const a = new Drafts(store, 'r');
    await a.set('x.md', draft('hello'));
    const b = new Drafts(store, 'r');
    expect((await b.all()).get('x.md')?.text).toBe('hello');
  });

  it('keeps the latest write when calls overlap', async () => {
    const { store } = memoryStore();
    const a = new Drafts(store, 'r');
    void a.set('x.md', draft('1'));
    void a.set('x.md', draft('12'));
    void a.set('y.md', draft('y'));
    await a.delete('y.md');
    const b = new Drafts(store, 'r');
    const all = await b.all();
    expect(all.get('x.md')?.text).toBe('12');
    expect(all.has('y.md')).toBe(false);
  });

  it('merges stored drafts with ones set before loading', async () => {
    const { store } = memoryStore([['drafts:r', [['old.md', draft('old')]]]]);
    const a = new Drafts(store, 'r');
    await a.set('new.md', draft('new'));
    expect([...(await a.all()).keys()].sort()).toEqual(['new.md', 'old.md']);
  });

  it('separates repositories', async () => {
    const { store } = memoryStore();
    await new Drafts(store, 'a').set('x.md', draft('a'));
    expect((await new Drafts(store, 'b').all()).size).toBe(0);
  });
});

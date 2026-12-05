/**
 * An in-memory stand-in for the Devvit Redis client, used by the unit tests.
 *
 * It implements exactly the commands the ledger, market and tick use — including
 * WATCH/MULTI/EXEC with per-key versions, so an optimistic transaction in a test
 * behaves like the real thing: `exec()` returns null when a watched key moved.
 */

type Store = {
  strings: Map<string, string>;
  hashes: Map<string, Map<string, string>>;
  sets: Map<string, Map<string, number>>;
  /** Bumped on every write so a transaction can detect interference. */
  versions: Map<string, number>;
};

function newStore(): Store {
  return { strings: new Map(), hashes: new Map(), sets: new Map(), versions: new Map() };
}

export type FakeRedis = ReturnType<typeof createFakeRedis>;

export function createFakeRedis() {
  let store = newStore();

  const bump = (key: string): void => {
    store.versions.set(key, (store.versions.get(key) ?? 0) + 1);
  };

  const hashOf = (key: string): Map<string, string> => {
    const existing = store.hashes.get(key);
    if (existing) return existing;
    const created = new Map<string, string>();
    store.hashes.set(key, created);
    return created;
  };

  const setOf = (key: string): Map<string, number> => {
    const existing = store.sets.get(key);
    if (existing) return existing;
    const created = new Map<string, number>();
    store.sets.set(key, created);
    return created;
  };

  const client = {
    async get(key: string): Promise<string | undefined> {
      return store.strings.get(key);
    },
    async set(key: string, value: string): Promise<string> {
      store.strings.set(key, value);
      bump(key);
      return 'OK';
    },
    async del(...keys: string[]): Promise<number> {
      let removed = 0;
      for (const key of keys) {
        if (store.strings.delete(key)) removed += 1;
        if (store.hashes.delete(key)) removed += 1;
        if (store.sets.delete(key)) removed += 1;
        bump(key);
      }
      return removed;
    },
    async hGet(key: string, field: string): Promise<string | undefined> {
      return store.hashes.get(key)?.get(field);
    },
    async hGetAll(key: string): Promise<Record<string, string>> {
      return Object.fromEntries(store.hashes.get(key) ?? []);
    },
    async hKeys(key: string): Promise<string[]> {
      return [...(store.hashes.get(key)?.keys() ?? [])];
    },
    async hMGet(key: string, fields: string[]): Promise<(string | null)[]> {
      const hash = store.hashes.get(key);
      return fields.map((field) => hash?.get(field) ?? null);
    },
    async hSet(key: string, fieldValues: Record<string, string>): Promise<number> {
      const hash = hashOf(key);
      let added = 0;
      for (const [field, value] of Object.entries(fieldValues)) {
        if (!hash.has(field)) added += 1;
        hash.set(field, value);
      }
      bump(key);
      return added;
    },
    async hSetNX(key: string, field: string, value: string): Promise<number> {
      const hash = hashOf(key);
      if (hash.has(field)) return 0;
      hash.set(field, value);
      bump(key);
      return 1;
    },
    async hDel(key: string, fields: string[]): Promise<number> {
      const hash = store.hashes.get(key);
      if (!hash) return 0;
      let removed = 0;
      for (const field of fields) if (hash.delete(field)) removed += 1;
      bump(key);
      return removed;
    },
    async hIncrBy(key: string, field: string, value: number): Promise<number> {
      const hash = hashOf(key);
      const next = (Number.parseInt(hash.get(field) ?? '0', 10) || 0) + value;
      hash.set(field, String(next));
      bump(key);
      return next;
    },
    async zAdd(key: string, ...members: { score: number; member: string }[]): Promise<number> {
      const set = setOf(key);
      let added = 0;
      for (const entry of members) {
        if (!set.has(entry.member)) added += 1;
        set.set(entry.member, entry.score);
      }
      bump(key);
      return added;
    },
    async zIncrBy(key: string, member: string, value: number): Promise<number> {
      const set = setOf(key);
      const next = (set.get(member) ?? 0) + value;
      set.set(member, next);
      bump(key);
      return next;
    },
    async zRange(
      key: string,
      start: number | string,
      stop: number | string,
      options?: { reverse?: boolean; by?: 'score' | 'lex' | 'rank' }
    ): Promise<{ member: string; score: number }[]> {
      const set = setOf(key);
      const rows = [...set.entries()]
        .map(([member, score]) => ({ member, score }))
        .sort((a, b) => (options?.reverse ? b.score - a.score : a.score - b.score));
      const from = typeof start === 'number' ? start : Number.parseInt(start, 10) || 0;
      const to = typeof stop === 'number' ? stop : Number.parseInt(stop, 10);
      const end = to < 0 ? rows.length + to : to;
      return rows.slice(from, end + 1);
    },
    async zScore(key: string, member: string): Promise<number | undefined> {
      return store.sets.get(key)?.get(member);
    },
    async zRem(key: string, members: string[]): Promise<number> {
      const set = store.sets.get(key);
      if (!set) return 0;
      let removed = 0;
      for (const member of members) if (set.delete(member)) removed += 1;
      bump(key);
      return removed;
    },

    async watch(...keys: string[]) {
      const snapshot = new Map<string, number>();
      for (const key of keys) snapshot.set(key, store.versions.get(key) ?? 0);
      const queue: (() => void)[] = [];
      const tx = {
        async multi(): Promise<void> {
          return undefined;
        },
        async unwatch(): Promise<void> {
          snapshot.clear();
          queue.length = 0;
        },
        hSet(key: string, fieldValues: Record<string, string>) {
          queue.push(() => {
            const hash = hashOf(key);
            for (const [field, value] of Object.entries(fieldValues)) hash.set(field, value);
            bump(key);
          });
          return tx;
        },
        hDel(key: string, fields: string[]) {
          queue.push(() => {
            const hash = store.hashes.get(key);
            for (const field of fields) hash?.delete(field);
            bump(key);
          });
          return tx;
        },
        hIncrBy(key: string, field: string, value: number) {
          queue.push(() => {
            const hash = hashOf(key);
            hash.set(field, String((Number.parseInt(hash.get(field) ?? '0', 10) || 0) + value));
            bump(key);
          });
          return tx;
        },
        async exec(): Promise<unknown[] | null> {
          for (const [key, version] of snapshot) {
            if ((store.versions.get(key) ?? 0) !== version) return null;
          }
          const results = queue.map((run) => {
            run();
            return 'OK';
          });
          queue.length = 0;
          return results;
        },
      };
      return tx;
    },
  };

  return {
    ...client,
    /** Test-only: wipe every key between cases. */
    __reset(): void {
      store = newStore();
    },
    /** Test-only: read a hash directly, for assertions. */
    __hash(key: string): Record<string, string> {
      return Object.fromEntries(store.hashes.get(key) ?? []);
    },
    __set(key: string): Record<string, number> {
      return Object.fromEntries(store.sets.get(key) ?? []);
    },
    /** Test-only: force a concurrent write, to exercise a retry. */
    __touch(key: string): void {
      bump(key);
    },
  };
}

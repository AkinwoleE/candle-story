interface Entry<T> {
  exp: number;
  data?: T;
  inflight?: Promise<T>;
}

const MAX_ENTRIES = 400;
const store = new Map<string, Entry<unknown>>();

function touch(key: string, entry: Entry<unknown>) {
  store.delete(key);
  store.set(key, entry);
  while (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
}

/** In-process TTL cache with in-flight dedupe and a bounded LRU. Fine for one server instance. */
export function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit?.data !== undefined && hit.exp > Date.now()) {
    touch(key, hit);
    return Promise.resolve(hit.data);
  }
  if (hit?.inflight) return hit.inflight;

  const inflight = fn()
    .then((data) => {
      touch(key, { exp: Date.now() + ttlMs, data });
      return data;
    })
    .catch((error) => {
      const current = store.get(key) as Entry<T> | undefined;
      if (current?.inflight === inflight) store.delete(key);
      throw error;
    });

  touch(key, { exp: 0, inflight });
  return inflight;
}

export function createLimiter(concurrency: number) {
  let active = 0;
  const queue: Array<() => void> = [];

  const pump = () => {
    while (active < concurrency && queue.length) {
      const job = queue.shift();
      if (!job) return;
      active += 1;
      job();
    }
  };

  return function limit<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        fn().then(resolve, reject).finally(() => {
          active -= 1;
          pump();
        });
      });
      pump();
    });
  };
}

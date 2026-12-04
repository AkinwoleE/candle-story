interface Entry<T> {
  exp: number;
  data?: T;
  inflight?: Promise<T>;
}

const store = new Map<string, Entry<unknown>>();

/** In-process TTL cache with in-flight dedupe. Fine for one server instance. */
export function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit?.data !== undefined && hit.exp > Date.now()) return Promise.resolve(hit.data);
  if (hit?.inflight) return hit.inflight;

  const inflight = fn()
    .then((data) => {
      store.set(key, { exp: Date.now() + ttlMs, data });
      return data;
    })
    .catch((error) => {
      const current = store.get(key) as Entry<T> | undefined;
      if (current?.inflight === inflight) store.delete(key);
      throw error;
    });

  store.set(key, { exp: 0, inflight });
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

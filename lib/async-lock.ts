const tails = new Map<string, Promise<unknown>>();

export function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = tails.get(key) ?? Promise.resolve();
  const run = previous.then(task, task);
  tails.set(key, run);
  void run.finally(() => {
    if (tails.get(key) === run) tails.delete(key);
  });
  return run;
}

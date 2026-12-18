type Queued = {
  task: () => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
};

const pending: Queued[] = [];
let working = false;

export function enqueueJobAdd<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    pending.push({
      task,
      resolve: (value) => resolve(value as T),
      reject,
    });
    void run();
  });
}

async function run() {
  if (working) return;
  working = true;
  try {
    while (pending.length > 0) {
      const next = pending.shift();
      if (!next) break;
      try {
        next.resolve(await next.task());
      } catch (error) {
        next.reject(error);
      }
    }
  } finally {
    working = false;
    if (pending.length > 0) void run();
  }
}

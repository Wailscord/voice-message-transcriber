const NAME = "voice-message-transcriber", STORE = "files", SIZE = "size:";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = use(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

const listeners = new Set<(loaded: number, total: number) => void>();

export function onDownload(fn: (loaded: number, total: number) => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

async function readAll({ body, headers }: Response): Promise<Uint8Array<ArrayBuffer>> {
  if (!body) return new Uint8Array();
  const total = Number(headers.get("content-length")) || 0;
  const parts: Uint8Array[] = [];
  let loaded = 0;
  for (const reader = body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    loaded += value.length;
    for (const fn of listeners) fn(loaded, total);
  }
  const whole = new Uint8Array(loaded);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

export const modelCache = {
  async match(address: string): Promise<Response | undefined> {
    const data = await run<Uint8Array<ArrayBuffer> | undefined>("readonly", (store) => store.get(address)).catch(() => undefined);
    return data && new Response(data, { headers: { "content-length": String(data.length) } });
  },
  async put(address: string, response: Response): Promise<void> {
    const data = await readAll(response);
    await run("readwrite", (store) => {
      store.put(data.length, SIZE + address);
      return store.put(data, address);
    });
  },
};

export const clearModels = () => run("readwrite", (store) => store.clear());

export async function modelsSize(): Promise<number> {
  const sizes = await run<number[]>("readonly", (store) => store.getAll(IDBKeyRange.bound(SIZE, `${SIZE}\uffff`)));
  return sizes.reduce((sum, size) => sum + size, 0);
}

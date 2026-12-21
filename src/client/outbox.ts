import { z } from "zod";

// Changes wait here until the server confirms them, so work done on a train without signal isn't lost.
type Outbox<Item> = {
  pending: () => Record<string, Item>;
  queue: (key: string, item: Item) => void;
  /** Sends every waiting item. Returns true when nothing is left waiting. */
  flush: (send: (key: string, item: Item) => Promise<void>) => Promise<boolean>;
};

/** Parsed JSON, or undefined for text that isn't JSON (schema checks then reject it). */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function createOutbox<Item>(
  storageKey: string,
  itemSchema: z.ZodType<Item>,
  merge: (older: Item | undefined, newer: Item) => Item,
): Outbox<Item> {
  const pending = (): Record<string, Item> => {
    const stored = localStorage.getItem(storageKey);
    if (stored === null) return {};
    const parsed = z
      .record(z.string(), itemSchema)
      .safeParse(parseJson(stored));
    if (parsed.success) return parsed.data;
    console.error(`Dropping unreadable outbox ${storageKey}`, parsed.error);
    localStorage.removeItem(storageKey);
    return {};
  };

  const store = (items: Record<string, Item>) => {
    if (Object.keys(items).length === 0) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, JSON.stringify(items));
  };

  const queue = (key: string, item: Item) => {
    const items = pending();
    store({ ...items, [key]: merge(items[key], item) });
  };

  const flush = async (send: (key: string, item: Item) => Promise<void>) => {
    let allSent = true;
    for (const [key, item] of Object.entries(pending())) {
      try {
        await send(key, item);
      } catch (error) {
        console.warn(`Not sent yet; it stays on this device (${key})`, error);
        allSent = false;
        continue;
      }
      // Remove only what was sent; a newer change made meanwhile stays queued.
      const latest = pending();
      if (JSON.stringify(latest[key]) === JSON.stringify(item)) {
        store(
          Object.fromEntries(
            Object.entries(latest).filter(([pendingKey]) => pendingKey !== key),
          ),
        );
      }
    }
    return allSent && Object.keys(pending()).length === 0;
  };

  return { pending, queue, flush };
}

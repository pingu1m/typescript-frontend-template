import { type LedgerEvent, type Result, err, ok } from "../domain/index.ts";
import { decodeHistory, encodeHistory } from "./codec.ts";

export type StoreError =
  | { readonly code: "conflict"; readonly expected: number; readonly actual: number }
  | { readonly code: "corrupt"; readonly reason: string };

type History = Result<readonly LedgerEvent[], StoreError>;

/** Where one account's events are kept. */
export type EventStore = {
  /**
   * The whole history, oldest event first. Returns the same object until the history changes,
   * which is what lets React read it with `useSyncExternalStore`.
   */
  readonly load: () => History;
  /**
   * Appends `events` only if the history still has `expectedLength` events (optimistic
   * concurrency). On `conflict` the caller reloads and decides again with the same command id.
   */
  readonly append: (
    expectedLength: number,
    events: readonly LedgerEvent[],
  ) => Result<null, StoreError>;
  /** Calls `onChange` after every change, including ones made in another browser tab. */
  readonly subscribe: (onChange: () => void) => () => void;
};

/** The slice of the Web Storage API the store needs, so tests can pass a plain map. */
export type TextStorage = Pick<Storage, "getItem" | "setItem">;

/** Where change notices from other tabs arrive: `window` in the browser. */
export type StorageEvents = Pick<Window, "addEventListener" | "removeEventListener">;

/** The storage key of the history. */
export const STORAGE_KEY = "ledger:history";

/**
 * An event store over Web Storage. The length check is exact within one tab; two tabs writing
 * in the same instant can still race, because Web Storage has no compare-and-set. A server-side
 * store must do this check atomically.
 */
export function createEventStore(storage: TextStorage, events?: StorageEvents): EventStore {
  const listeners = new Set<() => void>();
  let cachedText: string | null | undefined;
  // Stryker disable next-line ArrayDeclaration: never read; `cachedText` starts undefined and `getItem` returns a string or null, so the first load always replaces it
  let cached: History = ok([]);

  function load(): History {
    const text = storage.getItem(STORAGE_KEY);
    if (text !== cachedText) {
      cachedText = text;
      const decoded = decodeHistory(text);
      cached = decoded.ok ? decoded : err({ code: "corrupt", reason: decoded.error });
    }
    return cached;
  }

  function append(
    expectedLength: number,
    newEvents: readonly LedgerEvent[],
  ): Result<null, StoreError> {
    const history = load();
    if (!history.ok) {
      return history;
    }
    const actual = history.value.length;
    if (actual !== expectedLength) {
      return err({ code: "conflict", expected: expectedLength, actual });
    }
    if (newEvents.length > 0) {
      storage.setItem(STORAGE_KEY, encodeHistory([...history.value, ...newEvents]));
      listeners.forEach((listener) => {
        listener();
      });
    }
    return ok(null);
  }

  function subscribe(onChange: () => void): () => void {
    const onStorage = (event: StorageEvent): void => {
      if (event.key === STORAGE_KEY || event.key === null) onChange();
    };
    listeners.add(onChange);
    events?.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(onChange);
      events?.removeEventListener("storage", onStorage);
    };
  }

  return { load, append, subscribe };
}

/** Web Storage held in memory, for tests and simulations. */
export function memoryStorage(): TextStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

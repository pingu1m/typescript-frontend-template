import { expect, test, vi } from "vitest";
import { type Command, type LedgerEvent, type Request } from "../domain/index.ts";
import { handle, newCommandId, submit } from "./handle.ts";
import { STORAGE_KEY, createEventStore, memoryStorage } from "./store.ts";
import { id, units } from "../testing/ledger.ts";

const command = (key: string, request: Request): Command => ({ id: id(key), ...request });

function loaded(store: ReturnType<typeof createEventStore>): readonly LedgerEvent[] {
  const history = store.load();
  return history.ok ? history.value : [];
}

test("a rejected command appends nothing", () => {
  const store = createEventStore(memoryStorage());
  handle(store, command("1", { kind: "open" }));
  const result = handle(store, command("2", { kind: "withdraw", amount: units(1) }));
  expect(result.ok || result.error).toMatchObject({
    kind: "rejected",
    error: { code: "insufficient-funds" },
  });
  expect(loaded(store)).toHaveLength(1);
});

test("a stale append is a conflict", () => {
  const store = createEventStore(memoryStorage());
  handle(store, command("1", { kind: "open" }));
  expect(store.append(0, [])).toEqual({
    ok: false,
    error: { code: "conflict", expected: 0, actual: 1 },
  });
});

test("load returns the same object until the history changes", () => {
  const store = createEventStore(memoryStorage());
  expect(store.load()).toBe(store.load());
  const before = store.load();
  handle(store, command("1", { kind: "open" }));
  expect(store.load()).not.toBe(before);
});

test("subscribers hear about every append", () => {
  const store = createEventStore(memoryStorage());
  let heard = 0;
  const unsubscribe = store.subscribe(() => (heard += 1));
  handle(store, command("1", { kind: "open" }));
  unsubscribe();
  handle(store, command("2", { kind: "deposit", amount: units(1) }));
  expect(heard).toBe(1);
});

test("a corrupt stored history is reported, never replaced", () => {
  const storage = memoryStorage();
  storage.setItem(STORAGE_KEY, "not json");
  const store = createEventStore(storage);
  const result = handle(store, command("1", { kind: "open" }));
  expect(result.ok || result.error).toMatchObject({ kind: "store", error: { code: "corrupt" } });
  expect(storage.getItem(STORAGE_KEY)).toBe("not json");
});

test("submit retries a conflict with the same id, so the command lands once", () => {
  const base = createEventStore(memoryStorage());
  submit(base, command("1", { kind: "open" }));
  let isFirstAttempt = true;
  const racing = {
    ...base,
    append: (expected: number, events: readonly LedgerEvent[]) => {
      if (isFirstAttempt) {
        isFirstAttempt = false;
        base.append(expected, [{ kind: "deposited", commandId: id("other"), amount: units(5) }]);
      }
      return base.append(expected, events);
    },
  };
  const result = submit(racing, command("2", { kind: "deposit", amount: units(3) }));
  expect(result.ok).toBe(true);
  expect(loaded(base).map((event) => event.commandId)).toEqual([id("1"), id("other"), id("2")]);
});

test("submit gives up after three conflicts in a row", () => {
  const base = createEventStore(memoryStorage());
  let attempts = 0;
  const alwaysRacing = {
    ...base,
    append: (expected: number) => {
      attempts += 1;
      return { ok: false, error: { code: "conflict", expected, actual: expected + 1 } } as const;
    },
  };
  const result = submit(alwaysRacing, command("1", { kind: "open" }));
  expect(result.ok || result.error).toMatchObject({ kind: "store", error: { code: "conflict" } });
  expect(attempts).toBe(3);
});

test("fresh command ids are distinct 64-bit decimal numbers", () => {
  const ids = Array.from({ length: 100 }, newCommandId);
  expect(new Set(ids).size).toBe(100);
  for (const fresh of ids) {
    expect(fresh).toMatch(/^(0|[1-9][0-9]{0,19})$/);
    expect(BigInt(fresh)).toBeLessThan(2n ** 64n);
  }
});

test.each([
  ["a store failure that is not a conflict", "not json", { kind: "store" }],
  [
    "a corrupt history",
    '{"version":1,"events":[{"kind":"closed","commandId":"a"}]}',
    { kind: "corrupt" },
  ],
  ["a rejection", null, { kind: "rejected" }],
])("submit retries only conflicts: %s is tried once", (_why, saved, failure) => {
  const storage = memoryStorage();
  if (saved !== null) storage.setItem(STORAGE_KEY, saved);
  const base = createEventStore(storage);
  let loads = 0;
  const counting = {
    ...base,
    load: () => {
      loads += 1;
      return base.load();
    },
  };
  const result = submit(counting, command("1", { kind: "withdraw", amount: units(1) }));
  expect(result.ok || result.error).toMatchObject(failure);
  expect(loads).toBe(1);
});

test("a malformed random id fails loudly instead of becoming a command id", () => {
  vi.stubGlobal(
    "BigUint64Array",
    class {
      toString() {
        return "a b";
      }
    },
  );
  const random = vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => array);
  try {
    expect(newCommandId).toThrow("crypto.getRandomValues returned a malformed id");
  } finally {
    random.mockRestore();
    vi.unstubAllGlobals();
  }
});

import { expect, test } from "vitest";
import { STORAGE_KEY, createEventStore, memoryStorage } from "./store.ts";
import { id } from "../testing/ledger.ts";

/** A `storage` notice as another tab's write delivers it; `null` is a `clear()` of the storage. */
const storageNotice = (key: string | null): Event => Object.assign(new Event("storage"), { key });

test("appending to a corrupt history reports it and writes nothing", () => {
  const storage = memoryStorage();
  storage.setItem(STORAGE_KEY, "not json");
  const store = createEventStore(storage);
  let heard = 0;
  store.subscribe(() => (heard += 1));

  const result = store.append(0, [{ kind: "opened", commandId: id(1) }]);

  expect(result).toEqual({
    ok: false,
    error: { code: "corrupt", reason: "the stored history is not JSON" },
  });
  expect(storage.getItem(STORAGE_KEY)).toBe("not json");
  expect(heard).toBe(0);
});

test("appending no events writes nothing and notifies no one", () => {
  const storage = memoryStorage();
  const store = createEventStore(storage);
  let heard = 0;
  store.subscribe(() => (heard += 1));

  expect(store.append(0, [])).toEqual({ ok: true, value: null });
  expect(storage.getItem(STORAGE_KEY)).toBeNull();
  expect(heard).toBe(0);
});

test("another tab's write to the history, or a cleared storage, notifies; other keys don't", () => {
  const target = new EventTarget();
  const store = createEventStore(memoryStorage(), target);
  const heard: string[] = [];
  const stop = store.subscribe(() => heard.push("change"));

  target.dispatchEvent(storageNotice("unrelated"));
  expect(heard).toEqual([]);
  target.dispatchEvent(storageNotice(STORAGE_KEY));
  target.dispatchEvent(storageNotice(null));
  expect(heard).toEqual(["change", "change"]);

  stop();
  target.dispatchEvent(storageNotice(STORAGE_KEY));
  target.dispatchEvent(storageNotice(null));
  expect(heard).toEqual(["change", "change"]);
});

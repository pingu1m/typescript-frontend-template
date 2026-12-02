/**
 * Deterministic simulation: two clients race on one event store.
 *
 * Each client works through its own requests. A step is either "load the history" or "decide on
 * what was loaded and try to append". A generated schedule says which client steps next, so every
 * interleaving is reproducible from fast-check's seed, with no timers or threads. The checks are
 * the ones concurrency bugs break: the history replays, no command reported applied is missing,
 * and none is stored twice.
 */
import fc from "fast-check";
import { expect, test } from "vitest";
import {
  type Account,
  type Command,
  type CommandId,
  type DomainError,
  type LedgerEvent,
  type Request,
  type Result,
  decide,
  ok,
  replay,
} from "../domain/index.ts";
import { type EventStore, createEventStore, memoryStorage } from "./store.ts";
import { id, requests } from "../testing/ledger.ts";

type Decider = (account: Account, command: Command) => Result<readonly LedgerEvent[], DomainError>;
type Fate = { readonly applied: CommandId | undefined };

type Client = {
  readonly requests: readonly Request[];
  next: number;
  inFlight: CommandId | undefined;
  loaded: { readonly length: number; readonly account: Account } | undefined;
  readonly fates: Fate[];
};

function newClient(list: readonly Request[]): Client {
  return { requests: list, next: 0, inFlight: undefined, loaded: undefined, fates: [] };
}

function finish(client: Client, fate: Fate): void {
  client.fates.push(fate);
  client.next += 1;
  client.inFlight = undefined;
}

function load(store: EventStore): readonly LedgerEvent[] {
  const history = store.load();
  if (!history.ok) throw new Error(`the store failed to load: ${history.error.code}`);
  return history.value;
}

/** One step against the store: load, or decide and append (keeping the id across retries). */
function step(client: Client, store: EventStore, freshId: () => CommandId, decider: Decider): void {
  const request = client.requests[client.next];
  if (request === undefined) return;
  if (client.loaded === undefined) {
    const history = load(store);
    const account = replay(history);
    if (!account.ok) throw new Error("the stored history does not replay");
    client.loaded = { length: history.length, account: account.value };
    return;
  }
  const { length, account } = client.loaded;
  client.loaded = undefined;
  client.inFlight ??= freshId();
  const decided = decider(account, { id: client.inFlight, ...request });
  if (!decided.ok) {
    finish(client, { applied: undefined });
  } else if (store.append(length, decided.value).ok) {
    finish(client, { applied: client.inFlight });
  }
}

/** Runs both clients following `schedule`, then lets them finish in turn. */
function simulate(
  store: EventStore,
  clients: Client[],
  schedule: readonly boolean[],
  decider: Decider,
): void {
  let counter = 0;
  const freshId = (): CommandId => id((counter += 1));
  const [first, second] = clients;
  if (first === undefined || second === undefined) throw new Error("two clients");
  for (const isSecond of schedule) {
    step(isSecond ? second : first, store, freshId, decider);
  }
  for (
    let round = 0;
    round < 1_000 && clients.some((c) => c.next < c.requests.length);
    round += 1
  ) {
    clients.forEach((client) => {
      step(client, store, freshId, decider);
    });
  }
}

const clientRequests = fc.array(requests({ withClose: false }), { minLength: 1, maxLength: 8 });
const schedules = fc.array(fc.boolean(), { maxLength: 60 });

/** The property the spec's `no-lost-commands` invariant names, for any store and decider. */
function neverLoseOrDuplicate(
  makeStore: () => EventStore,
  decider: Decider,
): fc.IPropertyWithHooks<[Request[], Request[], boolean[]]> {
  return fc.property(clientRequests, clientRequests, schedules, (one, two, schedule) => {
    const store = makeStore();
    const clients = [newClient(one), newClient(two)];
    try {
      simulate(store, clients, schedule, decider);
    } catch {
      return false;
    }
    const history = load(store);
    const stored = new Set(history.map((event) => event.commandId));
    const reported = clients.flatMap((c) =>
      c.fates.flatMap((f) => (f.applied === undefined ? [] : [f.applied])),
    );
    return (
      replay(history).ok && stored.size === history.length && reported.every((c) => stored.has(c))
    );
  });
}

const realStore = (): EventStore => createEventStore(memoryStorage());

/** A store that ignores the expected length: what a missing version check looks like. */
function storeWithoutVersionCheck(): EventStore {
  const store = realStore();
  return { ...store, append: (_expected, events) => store.append(load(store).length, events) };
}

/** Spec version 1: any id at or below the highest applied one counted as already processed. */
const decideByIdOrder: Decider = (account, command) => {
  const highest = Math.max(0, ...[...account.applied].map(Number));
  return Number(command.id) <= highest ? ok([]) : decide(account, command);
};

test("concurrent clients never lose or duplicate commands", () => {
  fc.assert(neverLoseOrDuplicate(realStore, decide));
});

test("the simulation catches a store without the version check", () => {
  const outcome = fc.check(neverLoseOrDuplicate(storeWithoutVersionCheck, decide), {
    numRuns: 500,
  });
  expect(outcome.failed).toBe(true);
});

test("the simulation catches retries recognized by id order (spec version 1)", () => {
  const outcome = fc.check(neverLoseOrDuplicate(realStore, decideByIdOrder), { numRuns: 500 });
  expect(outcome.failed).toBe(true);
});

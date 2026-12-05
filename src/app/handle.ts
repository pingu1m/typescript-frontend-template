import {
  type Command,
  type CommandId,
  type DomainError,
  type LedgerEvent,
  type ReplayError,
  type Result,
  commandId,
  decide,
  err,
  ok,
  replay,
} from "../domain/index.ts";
import type { EventStore, StoreError } from "./store.ts";

export type HandleError =
  | { readonly kind: "rejected"; readonly error: DomainError }
  | { readonly kind: "corrupt"; readonly error: ReplayError }
  | { readonly kind: "store"; readonly error: StoreError };

/** Loads the history, asks the core, appends what it decided. Returns the appended events. */
export function handle(
  store: EventStore,
  command: Command,
): Result<readonly LedgerEvent[], HandleError> {
  const history = store.load();
  if (!history.ok) {
    return err({ kind: "store", error: history.error });
  }
  const account = replay(history.value);
  if (!account.ok) {
    return err({ kind: "corrupt", error: account.error });
  }
  const decided = decide(account.value, command);
  if (!decided.ok) {
    return err({ kind: "rejected", error: decided.error });
  }
  const appended = store.append(history.value.length, decided.value);
  return appended.ok ? ok(decided.value) : err({ kind: "store", error: appended.error });
}

/** How often {@link submit} retries after a write conflict before giving up. */
const CONFLICT_RETRIES = 3;

/**
 * {@link handle}, retried with the same command id when another writer got there first. The id
 * makes the retry safe: if the first attempt landed after all, the core answers with no events.
 */
export function submit(
  store: EventStore,
  command: Command,
): Result<readonly LedgerEvent[], HandleError> {
  let result = handle(store, command);
  for (let attempt = 1; attempt < CONFLICT_RETRIES && isConflict(result); attempt += 1) {
    result = handle(store, command);
  }
  return result;
}

function isConflict(result: Result<unknown, HandleError>): boolean {
  if (result.ok) return false;
  // Stryker disable next-line ConditionalExpression: only a store error carries the code "conflict" today, so dropping the kind check changes nothing until a rejection code of that name exists
  if (result.error.kind !== "store") return false;
  return result.error.error.code === "conflict";
}

/**
 * A fresh idempotency key: 64 random bits written in decimal, the id the backends' HTTP contract
 * takes (`src/api/http-store.ts` refuses any other), so a screen works over either service. The
 * shell owns randomness so the core never reads it.
 */
export function newCommandId(): CommandId {
  const fresh = commandId(String(crypto.getRandomValues(new BigUint64Array(1))));
  if (fresh === undefined) {
    throw new Error("crypto.getRandomValues returned a malformed id");
  }
  return fresh;
}

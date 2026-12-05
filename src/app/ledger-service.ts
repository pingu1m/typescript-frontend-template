import {
  type Amount,
  type Command,
  type DomainError,
  type Result,
  balanceOf,
  err,
  ok,
  replay,
} from "../domain/index.ts";
import { type HandleError, submit } from "./handle.ts";
import type { EventStore } from "./store.ts";

/** One account as a reader sees it: the HTTP contract's `AccountView` without the id. */
export type AccountView = {
  readonly status: "unopened" | "open" | "closed";
  readonly balance: Amount;
  /** How many events the account's history holds. */
  readonly version: number;
};

/**
 * Failure codes outside the core's rejections. The first three are the HTTP contract's
 * (`contracts/api/ledger.openapi.json`); `unreachable` and `bad-response` are the client's own.
 */
export type FailureCode =
  "invalid-request" | "corrupt-history" | "unreadable-event" | "unreachable" | "bad-response";

/** Why a command was not accepted or a read had no answer. */
export type ServiceError =
  | { readonly kind: "rejected"; readonly code: DomainError["code"] }
  | { readonly kind: "conflict" }
  | { readonly kind: "failed"; readonly code: FailureCode; readonly message: string };

/**
 * One account, read and commanded, wherever its history lives. `localLedger` keeps it in the
 * browser's event store (the app's default); `createHttpStore` in `src/api/http-store.ts` asks a
 * backend built from a sibling template. A repeated command id is a safe retry in both.
 */
export type LedgerService = {
  readonly read: () => Promise<Result<AccountView, ServiceError>>;
  readonly send: (command: Command) => Promise<Result<null, ServiceError>>;
};

function failed(code: FailureCode, message: string): ServiceError {
  return { kind: "failed", code, message };
}

function readLocal(store: EventStore): Result<AccountView, ServiceError> {
  const history = store.load();
  if (!history.ok) {
    return err(failed("unreadable-event", "the stored history can't be read"));
  }
  const account = replay(history.value);
  if (!account.ok) {
    return err(failed("corrupt-history", "the stored history doesn't replay"));
  }
  return ok({
    status: account.value.status.kind,
    balance: balanceOf(account.value),
    version: history.value.length,
  });
}

function serviceError(error: HandleError): ServiceError {
  switch (error.kind) {
    case "rejected":
      return { kind: "rejected", code: error.error.code };
    case "corrupt":
      return failed("corrupt-history", "the stored history doesn't replay");
    case "store":
      return error.error.code === "conflict"
        ? { kind: "conflict" }
        : failed("unreadable-event", "the stored history can't be read");
  }
}

/** The service over a local event store, through the same `submit` the screens use. */
export function localLedger(store: EventStore): LedgerService {
  return {
    read: () => Promise.resolve(readLocal(store)),
    send: (command) => {
      const result = submit(store, command);
      return Promise.resolve(result.ok ? ok(null) : err(serviceError(result.error)));
    },
  };
}

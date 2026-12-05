import type { Command, CommandId } from "./command.ts";
import type { DomainError, ReplayError } from "./error.ts";
import type { LedgerEvent } from "./event.ts";
import { type Amount, ZERO, checkedAdd, checkedSub, isZero } from "./money.ts";
import { type Result, err, ok } from "./result.ts";

/**
 * The business state the rules read. A balance exists only while the account is open, so "a
 * closed account with money" can't be written.
 */
export type Status =
  | { readonly kind: "unopened" }
  | { readonly kind: "open"; readonly balance: Amount }
  | { readonly kind: "closed" };

/**
 * One account: the status the rules read, plus the ids of commands that produced events
 * (idempotency bookkeeping). Retries are recognized by exact id, never by id order.
 */
export type Account = {
  readonly status: Status;
  readonly applied: ReadonlySet<CommandId>;
};

/** The state before any event. */
export const NEW_ACCOUNT: Account = { status: { kind: "unopened" }, applied: new Set() };

export function balanceOf(account: Account): Amount {
  return account.status.kind === "open" ? account.status.balance : ZERO;
}

/**
 * Decides which events a command produces, changing nothing. A command whose id already produced
 * events returns no events (a safe retry); a rejected one returns the reason and records nothing.
 */
export function decide(
  account: Account,
  command: Command,
): Result<readonly LedgerEvent[], DomainError> {
  if (account.applied.has(command.id)) {
    return ok([]);
  }
  const decided = decideStatus(account.status, command);
  return decided.ok ? ok([decided.value]) : decided;
}

/** The ledger rules: the one event a fresh command produces in this status, or why it can't. */
export function decideStatus(status: Status, command: Command): Result<LedgerEvent, DomainError> {
  switch (status.kind) {
    case "unopened":
      return command.kind === "open"
        ? ok({ kind: "opened", commandId: command.id })
        : err({ code: "not-open" });
    case "open":
      return decideOpen(status.balance, command);
    case "closed":
      return err({ code: "account-closed" });
    // Stryker disable next-line ConditionalExpression,BlockStatement: unreachable while the types hold; the compiler proves the switch exhaustive and tests can't pass an off-type value without an `as` assertion
    default: {
      const unhandled: never = status;
      return unhandled;
    }
  }
}

function decideOpen(balance: Amount, command: Command): Result<LedgerEvent, DomainError> {
  const commandId = command.id;
  switch (command.kind) {
    case "open":
      return err({ code: "already-open" });
    case "deposit":
      if (isZero(command.amount)) {
        return err({ code: "zero-amount" });
      }
      return checkedAdd(balance, command.amount) === undefined
        ? err({ code: "balance-overflow" })
        : ok({ kind: "deposited", commandId, amount: command.amount });
    case "withdraw":
      if (isZero(command.amount)) {
        return err({ code: "zero-amount" });
      }
      return checkedSub(balance, command.amount) === undefined
        ? err({ code: "insufficient-funds", balance, requested: command.amount })
        : ok({ kind: "withdrew", commandId, amount: command.amount });
    case "close":
      return isZero(balance)
        ? ok({ kind: "closed", commandId })
        : err({ code: "non-zero-balance", balance });
    // Stryker disable next-line ConditionalExpression,BlockStatement: unreachable while the types hold; the compiler proves the switch exhaustive and tests can't pass an off-type value without an `as` assertion
    default: {
      const unhandled: never = command;
      return unhandled;
    }
  }
}

/**
 * Folds one event into the account. An event that can't follow the current state, or whose
 * command already ran, means the stored history is corrupt: it is an error, never ignored.
 */
export function evolve(account: Account, event: LedgerEvent): Result<Account, ReplayError> {
  const status = account.applied.has(event.commandId)
    ? undefined
    : evolveStatus(account.status, event);
  if (status === undefined) {
    return err({ code: "unexpected-event", event });
  }
  return ok({ status, applied: new Set([...account.applied, event.commandId]) });
}

/** The ledger rules for history: the status after one event, or `undefined` if impossible. */
export function evolveStatus(status: Status, event: LedgerEvent): Status | undefined {
  switch (status.kind) {
    case "unopened":
      return event.kind === "opened" ? { kind: "open", balance: ZERO } : undefined;
    case "open":
      return evolveOpen(status.balance, event);
    case "closed":
      return undefined;
    // Stryker disable next-line ConditionalExpression,BlockStatement: unreachable while the types hold; the compiler proves the switch exhaustive and tests can't pass an off-type value without an `as` assertion
    default: {
      const unhandled: never = status;
      return unhandled;
    }
  }
}

function evolveOpen(balance: Amount, event: LedgerEvent): Status | undefined {
  switch (event.kind) {
    case "opened":
      return undefined;
    case "deposited":
      return openWith(checkedAdd(balance, event.amount));
    case "withdrew":
      return openWith(checkedSub(balance, event.amount));
    case "closed":
      return isZero(balance) ? { kind: "closed" } : undefined;
    // Stryker disable next-line ConditionalExpression,BlockStatement: unreachable while the types hold; the compiler proves the switch exhaustive and tests can't pass an off-type value without an `as` assertion
    default: {
      const unhandled: never = event;
      return unhandled;
    }
  }
}

function openWith(balance: Amount | undefined): Status | undefined {
  return balance === undefined ? undefined : { kind: "open", balance };
}

/** Folds a whole history, oldest event first; stops at the first impossible event. */
export function replay(events: Iterable<LedgerEvent>): Result<Account, ReplayError> {
  let account = NEW_ACCOUNT;
  for (const event of events) {
    const next = evolve(account, event);
    if (!next.ok) {
      return next;
    }
    account = next.value;
  }
  return ok(account);
}

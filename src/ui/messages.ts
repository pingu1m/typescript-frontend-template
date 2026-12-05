import type { DomainError, LedgerEvent, Result, Status } from "../domain/index.ts";
import type { HandleError } from "../app/handle.ts";
import type { StoreError } from "../app/store.ts";

export type Feedback = { readonly tone: "success" | "error"; readonly text: string };

function rejectionMessage(error: DomainError): string {
  switch (error.code) {
    case "already-open":
      return "The account is already open.";
    case "not-open":
      return "Open the account first.";
    case "account-closed":
      return "The account is closed.";
    case "zero-amount":
      return "Enter an amount above zero.";
    case "insufficient-funds":
      return `Insufficient funds: the balance is ${error.balance.toString()}.`;
    case "balance-overflow":
      return "That deposit would make the balance too large.";
    case "non-zero-balance":
      return `Withdraw the remaining ${error.balance.toString()} before closing.`;
    // Stryker disable next-line ConditionalExpression,BlockStatement: unreachable while the types hold; the compiler proves the switch exhaustive and tests can't pass an off-type value without an `as` assertion
    default: {
      const unhandled: never = error;
      return unhandled;
    }
  }
}

export function storeMessage(error: StoreError): string {
  switch (error.code) {
    case "conflict":
      return "Another tab changed the account at the same moment. Try again.";
    case "corrupt":
      return `The saved history can't be read, so nothing was changed (${error.reason}).`;
    // Stryker disable next-line ConditionalExpression,BlockStatement: unreachable while the types hold; the compiler proves the switch exhaustive and tests can't pass an off-type value without an `as` assertion
    default: {
      const unhandled: never = error;
      return unhandled;
    }
  }
}

export function eventLabel(event: LedgerEvent): string {
  switch (event.kind) {
    case "opened":
      return "Opened";
    case "deposited":
      return `Deposited ${event.amount.toString()}`;
    case "withdrew":
      return `Withdrew ${event.amount.toString()}`;
    case "closed":
      return "Closed";
    // Stryker disable next-line ConditionalExpression,BlockStatement: unreachable while the types hold; the compiler proves the switch exhaustive and tests can't pass an off-type value without an `as` assertion
    default: {
      const unhandled: never = event;
      return unhandled;
    }
  }
}

export function statusLabel(status: Status): string {
  switch (status.kind) {
    case "unopened":
      return "Not opened";
    case "open":
      return "Open";
    case "closed":
      return "Closed";
    // Stryker disable next-line ConditionalExpression,BlockStatement: unreachable while the types hold; the compiler proves the switch exhaustive and tests can't pass an off-type value without an `as` assertion
    default: {
      const unhandled: never = status;
      return unhandled;
    }
  }
}

export function feedbackFor(result: Result<readonly LedgerEvent[], HandleError>): Feedback {
  if (result.ok) {
    const [event] = result.value;
    return {
      tone: "success",
      text: event === undefined ? "Already done." : `${eventLabel(event)}.`,
    };
  }
  switch (result.error.kind) {
    case "rejected":
      return { tone: "error", text: rejectionMessage(result.error.error) };
    case "store":
      return { tone: "error", text: storeMessage(result.error.error) };
    case "corrupt":
      return { tone: "error", text: "The saved history is inconsistent, so nothing was changed." };
    // Stryker disable next-line ConditionalExpression,BlockStatement: unreachable while the types hold; the compiler proves the switch exhaustive and tests can't pass an off-type value without an `as` assertion
    default: {
      const unhandled: never = result.error;
      return unhandled;
    }
  }
}

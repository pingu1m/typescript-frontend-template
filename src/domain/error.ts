import type { LedgerEvent } from "./event.ts";
import type { Amount } from "./money.ts";

/**
 * Why a command was rejected. A rejected command records nothing.
 *
 * `code` is part of the public contract (`contracts/ledger/*.scenario` spells it): add codes,
 * never rename or reuse one.
 */
export type DomainError =
  | { readonly code: "already-open" }
  | { readonly code: "not-open" }
  | { readonly code: "account-closed" }
  | { readonly code: "zero-amount" }
  | { readonly code: "insufficient-funds"; readonly balance: Amount; readonly requested: Amount }
  | { readonly code: "balance-overflow" }
  | { readonly code: "non-zero-balance"; readonly balance: Amount };

/** Why a stored history can't be folded into an account: the log is corrupt. */
export type ReplayError = { readonly code: "unexpected-event"; readonly event: LedgerEvent };

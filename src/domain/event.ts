import type { CommandId } from "./command.ts";
import type { Amount } from "./money.ts";

/**
 * A fact recorded in the account's history; the history is the source of truth. Every event
 * carries the id of the command that caused it, so replay also restores which commands ran.
 */
export type LedgerEvent =
  | { readonly kind: "opened"; readonly commandId: CommandId }
  | { readonly kind: "deposited"; readonly commandId: CommandId; readonly amount: Amount }
  | { readonly kind: "withdrew"; readonly commandId: CommandId; readonly amount: Amount }
  | { readonly kind: "closed"; readonly commandId: CommandId };

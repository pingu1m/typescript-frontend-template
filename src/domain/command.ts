import type { Amount } from "./money.ts";

declare const commandIdBrand: unique symbol;

/**
 * A client-chosen idempotency key. Ids are unique per account but need not arrive in order; a
 * command whose id already produced events is a no-op.
 */
export type CommandId = string & { readonly [commandIdBrand]: true };

/** Letters, digits, `-` and `_`, 1 to 64 characters: a UUID fits, and ids stay safe to display. */
const COMMAND_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function isCommandId(text: string): text is CommandId {
  return COMMAND_ID_PATTERN.test(text);
}

export function commandId(text: string): CommandId | undefined {
  return isCommandId(text) ? text : undefined;
}

/** What a command asks the account to do. */
export type Request =
  | { readonly kind: "open" }
  | { readonly kind: "deposit"; readonly amount: Amount }
  | { readonly kind: "withdraw"; readonly amount: Amount }
  | { readonly kind: "close" };

export type Command = { readonly id: CommandId } & Request;

/**
 * The trust boundary: stored history and user input arrive as untyped text and leave as domain
 * values, or as a rejection. Nothing else in the app reads raw storage or raw input.
 *
 * Amounts travel as decimal strings: JSON has no bigint, and a JSON number above 2^53 − 1 loses
 * precision before any schema sees it.
 */
import * as z from "zod";
import {
  type Amount,
  type CommandId,
  type LedgerEvent,
  type Result,
  amount,
  commandId,
  err,
  ok,
} from "../domain/index.ts";

/**
 * The format of the stored history. A new event shape gets a new number and an upcaster on read,
 * so older histories still load; `codec.test.ts` keeps a version-1 history to prove it.
 */
const HISTORY_VERSION = 1;

/** A whole number written in base 10 with no sign or leading zeros, at most 20 digits. */
const DECIMAL_DIGITS = /^(0|[1-9][0-9]{0,19})$/;

const amountSchema = z
  .string()
  .regex(DECIMAL_DIGITS, "a whole number of minor units")
  .transform((text, context): Amount => {
    const parsed = amount(BigInt(text));
    if (parsed === undefined) {
      context.addIssue({ code: "custom", message: "at most 2^64 - 1" });
      return z.NEVER;
    }
    return parsed;
  });

const commandIdSchema = z.string().transform((text, context): CommandId => {
  const parsed = commandId(text);
  if (parsed === undefined) {
    context.addIssue({ code: "custom", message: "not a valid command id" });
    return z.NEVER;
  }
  return parsed;
});

const eventSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("opened"), commandId: commandIdSchema }),
  z.strictObject({
    kind: z.literal("deposited"),
    commandId: commandIdSchema,
    amount: amountSchema,
  }),
  z.strictObject({ kind: z.literal("withdrew"), commandId: commandIdSchema, amount: amountSchema }),
  z.strictObject({ kind: z.literal("closed"), commandId: commandIdSchema }),
]);

const historySchema = z.strictObject({
  version: z.literal(HISTORY_VERSION),
  events: z.array(eventSchema),
});

/** Parses stored text into events; a missing value is an empty history. */
export function decodeHistory(text: string | null): Result<readonly LedgerEvent[], string> {
  if (text === null) {
    return ok([]);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return err("the stored history is not JSON");
  }
  const parsed = historySchema.safeParse(json);
  return parsed.success ? ok(parsed.data.events) : err(z.prettifyError(parsed.error));
}

export function encodeHistory(events: readonly LedgerEvent[]): string {
  const stored = events.map((event) =>
    event.kind === "deposited" || event.kind === "withdrew"
      ? { ...event, amount: event.amount.toString() }
      : event,
  );
  return JSON.stringify({ version: HISTORY_VERSION, events: stored });
}

/** Parses what a person typed into an amount field. Zero passes: the core owns that rule. */
export function parseAmountInput(text: string): Amount | undefined {
  const parsed = amountSchema.safeParse(text.trim());
  return parsed.success ? parsed.data : undefined;
}

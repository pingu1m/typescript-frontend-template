/** Builders, generators and the scenario vocabulary, shared by tests. Only tests import this. */
import fc from "fast-check";
import {
  type Amount,
  type CommandId,
  type DomainError,
  type LedgerEvent,
  type Request,
  type Result,
  amount,
  commandId,
} from "../domain/index.ts";

export function units(value: bigint | number): Amount {
  const built = amount(BigInt(value));
  if (built === undefined) {
    throw new RangeError(`${String(value)} is not a valid amount`);
  }
  return built;
}

export function id(text: string | number): CommandId {
  const built = commandId(String(text));
  if (built === undefined) {
    throw new RangeError(`${String(text)} is not a valid command id`);
  }
  return built;
}

/** Amounts from 0 to `max`. fast-check biases toward small values and the bounds. */
export function amounts(max: bigint): fc.Arbitrary<Amount> {
  return fc.bigInt({ min: 0n, max }).map(units);
}

/** Ledger requests weighted toward money moves; `close` is optional because it ends a history. */
export function requests(options: { readonly withClose: boolean }): fc.Arbitrary<Request> {
  const money = amounts(1_000n);
  const choices: fc.WeightedArbitrary<Request>[] = [
    { arbitrary: fc.constant({ kind: "open" }), weight: 1 },
    { arbitrary: money.map((value) => ({ kind: "deposit", amount: value })), weight: 4 },
    { arbitrary: money.map((value) => ({ kind: "withdraw", amount: value })), weight: 4 },
  ];
  if (options.withClose) {
    choices.push({ arbitrary: fc.constant({ kind: "close" }), weight: 1 });
  }
  return fc.oneof(...choices);
}

/** An outcome spelled the way `contracts/ledger/*.scenario` spells it. */
export function describeOutcome(result: Result<readonly LedgerEvent[], DomainError>): string {
  if (!result.ok) {
    return `error ${result.error.code}`;
  }
  if (result.value.length === 0) {
    return "no-op";
  }
  return result.value.map(describeEvent).join(", ");
}

function describeEvent(event: LedgerEvent): string {
  switch (event.kind) {
    case "opened":
      return "opened";
    case "deposited":
      return `deposited ${event.amount.toString()}`;
    case "withdrew":
      return `withdrew ${event.amount.toString()}`;
    case "closed":
      return "closed";
    default: {
      const unhandled: never = event;
      return unhandled;
    }
  }
}

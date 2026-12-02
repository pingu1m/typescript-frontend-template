/**
 * The contract table in `specs/ledger.md`, read a second time as plain conditions on bigints, and
 * compared with the rules for every status and command at the boundary amounts. This is the
 * frontend stand-in for the Rust template's Kani proof `decide_matches_the_spec`: exhaustive over
 * the chosen values, not over every input.
 */
import { expect, test } from "vitest";
import { type Command, MAX_AMOUNT_UNITS, type Request, type Status, decide } from "./index.ts";
import { describeOutcome, id, units } from "../testing/ledger.ts";

/** What the spec table says the outcome is, written from the table, not from the code. */
function expected(status: Status, request: Request): string {
  if (status.kind === "closed") return "error account-closed";
  if (status.kind === "unopened") return request.kind === "open" ? "opened" : "error not-open";
  const balance = status.balance;
  if (request.kind === "open") return "error already-open";
  if (request.kind === "close") return balance === 0n ? "closed" : "error non-zero-balance";
  const moved = request.amount;
  if (moved === 0n) return "error zero-amount";
  if (request.kind === "deposit") {
    return balance + moved > MAX_AMOUNT_UNITS
      ? "error balance-overflow"
      : `deposited ${moved.toString()}`;
  }
  return moved > balance ? "error insufficient-funds" : `withdrew ${moved.toString()}`;
}

/** Balances at both ends of the range, where off-by-one rules break. */
const BALANCES = [0n, 1n, 2n, 50n, MAX_AMOUNT_UNITS - 1n, MAX_AMOUNT_UNITS];

function boundaryAmounts(balance: bigint): bigint[] {
  const around = [balance - 1n, balance, balance + 1n, MAX_AMOUNT_UNITS - balance];
  return [0n, 1n, MAX_AMOUNT_UNITS, ...around].filter((n) => n >= 0n && n <= MAX_AMOUNT_UNITS);
}

function requestsAround(balance: bigint): Request[] {
  const moves = boundaryAmounts(balance).flatMap((n): Request[] => [
    { kind: "deposit", amount: units(n) },
    { kind: "withdraw", amount: units(n) },
  ]);
  return [{ kind: "open" }, { kind: "close" }, ...moves];
}

test("decide matches the spec", () => {
  const statuses: Status[] = [
    { kind: "unopened" },
    { kind: "closed" },
    ...BALANCES.map((balance): Status => ({ kind: "open", balance: units(balance) })),
  ];
  for (const status of statuses) {
    const balance = status.kind === "open" ? status.balance : 0n;
    for (const request of requestsAround(balance)) {
      const command: Command = { id: id("spec"), ...request };
      const account = { status, applied: new Set<never>() };
      expect(
        describeOutcome(decide(account, command)),
        JSON.stringify({ status, request }, toText),
      ).toBe(expected(status, request));
    }
  }
});

function toText(_key: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}

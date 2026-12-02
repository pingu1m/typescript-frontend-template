/**
 * The invariants in `specs/ledger.md`, checked with fast-check over generated command histories.
 * Sampled evidence, not proof: a failure prints a seed and a shrunk counterexample to replay.
 */
import fc from "fast-check";
import { expect, test } from "vitest";
import {
  type Account,
  type Command,
  type LedgerEvent,
  MAX_AMOUNT_UNITS,
  NEW_ACCOUNT,
  type Status,
  balanceOf,
  decide,
  decideStatus,
  evolve,
  evolveStatus,
  replay,
} from "./index.ts";
import { amounts, id, requests } from "../testing/ledger.ts";

const commands = fc
  .array(requests({ withClose: true }), { maxLength: 60 })
  .map((list) => list.map((request, index): Command => ({ id: id(index + 1), ...request })));

/** Runs every command through `decide` and `evolve`, returning the final state and the log. */
function run(list: readonly Command[]): { account: Account; log: LedgerEvent[] } {
  let account = NEW_ACCOUNT;
  const log: LedgerEvent[] = [];
  for (const command of list) {
    const decided = decide(account, command);
    for (const event of decided.ok ? decided.value : []) {
      const next = evolve(account, event);
      if (!next.ok) {
        throw new Error("decide emitted an event that does not replay");
      }
      account = next.value;
      log.push(event);
    }
  }
  return { account, log };
}

const anyBalance = amounts(MAX_AMOUNT_UNITS);
const anyStatus: fc.Arbitrary<Status> = fc.oneof(
  fc.constant({ kind: "unopened" } as const),
  anyBalance.map((balance) => ({ kind: "open", balance }) as const),
  fc.constant({ kind: "closed" } as const),
);
const anyCommand: fc.Arbitrary<Command> = fc
  .oneof(
    requests({ withClose: true }),
    anyBalance.map((value) => ({ kind: "withdraw", amount: value }) as const),
  )
  .map((request) => ({ id: id("x"), ...request }));

test("replaying the log reproduces the state", () => {
  fc.assert(
    fc.property(commands, (list) => {
      const { account, log } = run(list);
      expect(replay(log)).toEqual({ ok: true, value: account });
    }),
  );
});

test("balance is deposits minus withdrawals", () => {
  fc.assert(
    fc.property(commands, (list) => {
      const { account, log } = run(list);
      let deposited = 0n;
      let withdrawn = 0n;
      for (const event of log) {
        if (event.kind === "deposited") deposited += event.amount;
        if (event.kind === "withdrew") withdrawn += event.amount;
      }
      expect(withdrawn <= deposited).toBe(true);
      expect(balanceOf(account)).toBe(deposited - withdrawn);
    }),
  );
});

test("retrying an applied command is a no-op", () => {
  fc.assert(
    fc.property(commands, (list) => {
      const { account, log } = run(list);
      const applied = list.filter((command) => log.some((event) => event.commandId === command.id));
      for (const command of applied) {
        expect(decide(account, command)).toEqual({ ok: true, value: [] });
      }
    }),
  );
});

test("nothing follows a close", () => {
  fc.assert(
    fc.property(commands, (list) => {
      const { log } = run(list);
      const position = log.findIndex((event) => event.kind === "closed");
      if (position >= 0) {
        expect(position).toBe(log.length - 1);
      }
    }),
  );
});

test("an accepted withdrawal lowers the balance by exactly the amount", () => {
  fc.assert(
    fc.property(anyBalance, anyBalance, (balance, requested) => {
      const status: Status = { kind: "open", balance };
      const decided = decideStatus(status, { id: id("w"), kind: "withdraw", amount: requested });
      const after = decided.ok ? evolveStatus(status, decided.value) : status;
      const expected = decided.ok ? balance - requested : balance;
      expect(after).toEqual({ kind: "open", balance: expected });
    }),
  );
});

test("an accepted deposit raises the balance by exactly the amount", () => {
  fc.assert(
    fc.property(anyBalance, anyBalance, (balance, added) => {
      const status: Status = { kind: "open", balance };
      const decided = decideStatus(status, { id: id("d"), kind: "deposit", amount: added });
      const after = decided.ok ? evolveStatus(status, decided.value) : status;
      const expected = decided.ok ? balance + added : balance;
      expect(after).toEqual({ kind: "open", balance: expected });
    }),
  );
});

test("every accepted event replays", () => {
  fc.assert(
    fc.property(anyStatus, anyCommand, (status, command) => {
      const decided = decideStatus(status, command);
      if (decided.ok) {
        expect(evolveStatus(status, decided.value)).toBeDefined();
      }
    }),
  );
});

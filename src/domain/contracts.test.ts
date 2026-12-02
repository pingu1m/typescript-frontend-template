/**
 * Runs the human-owned acceptance scenarios in `contracts/ledger/*.scenario`: the same files the
 * Rust core passes. A failing scenario means the code changed behavior, not that the scenario is
 * wrong.
 */
import { expect, test } from "vitest";
import { type Account, type Command, NEW_ACCOUNT, type Request, decide, evolve } from "./index.ts";
import { describeOutcome, id, units } from "../testing/ledger.ts";

const scenarios = import.meta.glob<string>("../../contracts/ledger/*.scenario", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Parses `<id> <open | deposit N | withdraw N | close>`. */
function parseCommand(text: string): Command {
  const [commandId = "", verb, quantity = ""] = text.trim().split(/\s+/);
  const amountOf = (): ReturnType<typeof units> => units(BigInt(quantity));
  const requests: Record<string, () => Request> = {
    open: () => ({ kind: "open" }),
    deposit: () => ({ kind: "deposit", amount: amountOf() }),
    withdraw: () => ({ kind: "withdraw", amount: amountOf() }),
    close: () => ({ kind: "close" }),
  };
  const build = verb === undefined ? undefined : requests[verb];
  if (build === undefined) {
    throw new Error(`unknown command \`${text}\``);
  }
  return { id: id(commandId), ...build() };
}

function checkScenario(path: string, text: string): void {
  let account: Account = NEW_ACCOUNT;
  text.split("\n").forEach((raw, index) => {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) return;
    const [command = "", outcome = ""] = line.split("=>");
    const result = decide(account, parseCommand(command));
    expect(describeOutcome(result), `${path}:${String(index + 1)}: ${line}`).toBe(outcome.trim());
    for (const event of result.ok ? result.value : []) {
      const next = evolve(account, event);
      if (!next.ok) throw new Error("decide emitted an event that does not replay");
      account = next.value;
    }
  });
}

test("every ledger scenario holds", () => {
  const entries = Object.entries(scenarios);
  expect(entries.length).toBeGreaterThan(0);
  for (const [path, text] of entries) {
    checkScenario(path, text);
  }
});

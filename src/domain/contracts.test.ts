/**
 * Runs the human-owned acceptance scenarios in `contracts/ledger/*.scenario`: the same files the
 * Rust core passes. A failing scenario means the code changed behavior, not that the scenario is
 * wrong.
 *
 * A `*.scenario.pending` file is a scenario of the spec's next version, merged by a spec PR before
 * its implementation (docs/spec-governance.md#changing-an-approved-spec). It must not hold yet:
 * once the core satisfies it, the implementation PR renames it to `.scenario`.
 */
import { expect, test } from "vitest";
import { type Account, type Command, NEW_ACCOUNT, type Request, decide, evolve } from "./index.ts";
import { describeOutcome, id, units } from "../testing/ledger.ts";

const scenarios = import.meta.glob<string>("../../contracts/ledger/*.scenario", {
  query: "?raw",
  import: "default",
  eager: true,
});

const pendingScenarios = import.meta.glob<string>("../../contracts/ledger/*.scenario.pending", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Parses `<id> <open | deposit N | withdraw N | close>`; `undefined` for any other verb. */
function parseCommand(text: string): Command | undefined {
  const [commandId = "", verb, quantity = ""] = text.trim().split(/\s+/);
  const amountOf = (): ReturnType<typeof units> => units(BigInt(quantity));
  const requests: Record<string, () => Request> = {
    open: () => ({ kind: "open" }),
    deposit: () => ({ kind: "deposit", amount: amountOf() }),
    withdraw: () => ({ kind: "withdraw", amount: amountOf() }),
    close: () => ({ kind: "close" }),
  };
  const build = verb === undefined ? undefined : requests[verb];
  return build === undefined ? undefined : { id: id(commandId), ...build() };
}

/** Where the core first disagrees with a scenario's text, or `undefined` when it holds throughout. */
function scenarioProblem(text: string): string | undefined {
  let account: Account = NEW_ACCOUNT;
  for (const [index, raw] of text.split("\n").entries()) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const [command = "", outcome = ""] = line.split("=>");
    const parsed = parseCommand(command);
    const at = `line ${String(index + 1)}`;
    if (parsed === undefined) return `${at}: unknown command \`${command.trim()}\``;
    const result = decide(account, parsed);
    if (describeOutcome(result) !== outcome.trim()) {
      return `${at}: \`${line}\` gave \`${describeOutcome(result)}\``;
    }
    for (const event of result.ok ? result.value : []) {
      const next = evolve(account, event);
      if (!next.ok) throw new Error("decide emitted an event that does not replay");
      account = next.value;
    }
  }
  return undefined;
}

test("no pending scenario holds yet", () => {
  const holding = Object.entries(pendingScenarios)
    .filter(([, text]) => scenarioProblem(text) === undefined)
    .map(([path]) => path);
  expect(holding, "the core satisfies these; rename each to `.scenario`").toEqual([]);
});

test("a scenario the core breaks is reported at its line", () => {
  expect(scenarioProblem("1 open => opened\n2 open => opened\n")).toBe(
    "line 2: `2 open => opened` gave `error already-open`",
  );
  expect(scenarioProblem("1 open => opened\n2 fly => opened\n")).toBe(
    "line 2: unknown command `2 fly`",
  );
  expect(scenarioProblem("# a comment\n\n1 open => opened\n")).toBeUndefined();
});

test("every ledger scenario holds", () => {
  const entries = Object.entries(scenarios);
  expect(entries.length).toBeGreaterThan(0);
  for (const [path, text] of entries) {
    expect(scenarioProblem(text), path).toBeUndefined();
  }
});

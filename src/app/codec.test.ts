import fc from "fast-check";
import { expect, test } from "vitest";
import { MAX_AMOUNT_UNITS, type LedgerEvent } from "../domain/index.ts";
import { decodeHistory, encodeHistory, parseAmountInput } from "./codec.ts";
import { amounts, id, units } from "../testing/ledger.ts";

const stored = (events: unknown[]): string => JSON.stringify({ version: 1, events });

test("a stored history round-trips, including the largest amount", () => {
  const events: LedgerEvent[] = [
    { kind: "opened", commandId: id("a") },
    { kind: "deposited", commandId: id("b"), amount: units(MAX_AMOUNT_UNITS) },
    { kind: "withdrew", commandId: id("c"), amount: units(MAX_AMOUNT_UNITS) },
    { kind: "closed", commandId: id("d") },
  ];
  expect(decodeHistory(encodeHistory(events))).toEqual({ ok: true, value: events });
});

test("any amount survives encoding", () => {
  fc.assert(
    fc.property(amounts(MAX_AMOUNT_UNITS), (value) => {
      const events: LedgerEvent[] = [{ kind: "deposited", commandId: id("x"), amount: value }];
      expect(decodeHistory(encodeHistory(events))).toEqual({ ok: true, value: events });
    }),
  );
});

test("a version-1 history written before any format change still loads", () => {
  const versionOne =
    '{"version":1,"events":[{"kind":"opened","commandId":"a"},' +
    '{"kind":"deposited","commandId":"b","amount":"18446744073709551615"},' +
    '{"kind":"withdrew","commandId":"c","amount":"5"},{"kind":"closed","commandId":"d"}]}';
  expect(decodeHistory(versionOne)).toEqual({
    ok: true,
    value: [
      { kind: "opened", commandId: id("a") },
      { kind: "deposited", commandId: id("b"), amount: units(MAX_AMOUNT_UNITS) },
      { kind: "withdrew", commandId: id("c"), amount: units(5) },
      { kind: "closed", commandId: id("d") },
    ],
  });
});

test("nothing stored is an empty history", () => {
  expect(decodeHistory(null)).toEqual({ ok: true, value: [] });
});

test.each([
  ["not JSON", "{"],
  ["an unknown version", JSON.stringify({ version: 2, events: [] })],
  ["an unknown event kind", stored([{ kind: "refunded", commandId: "a" }])],
  ["an unknown field", stored([{ kind: "opened", commandId: "a", by: "eve" }])],
  ["a missing command id", stored([{ kind: "opened" }])],
  ["a malformed command id", stored([{ kind: "opened", commandId: "a b" }])],
  ["an amount as a JSON number", stored([{ kind: "deposited", commandId: "a", amount: 5 }])],
  ["a negative amount", stored([{ kind: "deposited", commandId: "a", amount: "-5" }])],
  ["a fractional amount", stored([{ kind: "deposited", commandId: "a", amount: "1.5" }])],
  [
    "an amount above 2^64 - 1",
    stored([{ kind: "deposited", commandId: "a", amount: "18446744073709551616" }]),
  ],
  ["a null amount", stored([{ kind: "withdrew", commandId: "a", amount: null }])],
])("stored history with %s is rejected", (_why, text) => {
  expect(decodeHistory(text).ok).toBe(false);
});

test.each([
  ["{", "the stored history is not JSON"],
  [
    stored([{ kind: "deposited", commandId: "a", amount: "18446744073709551616" }]),
    "✖ at most 2^64 - 1\n  → at events[0].amount",
  ],
  [
    stored([{ kind: "opened", commandId: "a b" }]),
    "✖ not a valid command id\n  → at events[0].commandId",
  ],
])("the rejection of %j says why and where", (text, reason) => {
  expect(decodeHistory(text)).toEqual({ ok: false, error: reason });
});

test.each(["", "abc", "-1", "1.5", "1e3", "01", "18446744073709551616"])(
  "the amount input %j is rejected",
  (text) => {
    expect(parseAmountInput(text)).toBeUndefined();
  },
);

test("the amount input accepts whole minor units, including zero", () => {
  expect(parseAmountInput(" 42 ")).toBe(42n);
  expect(parseAmountInput("0")).toBe(0n);
  expect(parseAmountInput("18446744073709551615")).toBe(MAX_AMOUNT_UNITS);
});

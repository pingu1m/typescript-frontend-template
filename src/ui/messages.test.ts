import { expect, test } from "vitest";
import { type DomainError, err, ok } from "../domain/index.ts";
import { feedbackFor } from "./messages.ts";
import { id, units } from "../testing/ledger.ts";

/** The approved wording for every rejection code; a new code fails here until it has one. */
const REJECTIONS: [DomainError, string][] = [
  [{ code: "already-open" }, "The account is already open."],
  [{ code: "not-open" }, "Open the account first."],
  [{ code: "account-closed" }, "The account is closed."],
  [{ code: "zero-amount" }, "Enter an amount above zero."],
  [
    { code: "insufficient-funds", balance: units(4), requested: units(9) },
    "Insufficient funds: the balance is 4.",
  ],
  [{ code: "balance-overflow" }, "That deposit would make the balance too large."],
  [{ code: "non-zero-balance", balance: units(3) }, "Withdraw the remaining 3 before closing."],
];

test.each(REJECTIONS)("the rejection %o reads %j", (error, text) => {
  expect(feedbackFor(err({ kind: "rejected", error }))).toEqual({ tone: "error", text });
});

test("every outcome of a command has its own wording", () => {
  const outcomes = [
    feedbackFor(ok([{ kind: "deposited", commandId: id(1), amount: units(5) }])),
    feedbackFor(ok([])),
    feedbackFor(err({ kind: "store", error: { code: "conflict", expected: 1, actual: 2 } })),
    feedbackFor(err({ kind: "store", error: { code: "corrupt", reason: "bad JSON" } })),
    feedbackFor(
      err({
        kind: "corrupt",
        error: { code: "unexpected-event", event: { kind: "closed", commandId: id(1) } },
      }),
    ),
  ];
  expect(outcomes).toEqual([
    { tone: "success", text: "Deposited 5." },
    { tone: "success", text: "Already done." },
    { tone: "error", text: "Another tab changed the account at the same moment. Try again." },
    { tone: "error", text: "The saved history can't be read, so nothing was changed (bad JSON)." },
    { tone: "error", text: "The saved history is inconsistent, so nothing was changed." },
  ]);
});

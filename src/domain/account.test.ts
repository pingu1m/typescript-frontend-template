import { expect, test } from "vitest";
import { type Account, type Status, decide, evolve, evolveStatus, replay } from "./account.ts";
import type { LedgerEvent } from "./event.ts";
import { ZERO } from "./money.ts";
import { id, units } from "../testing/ledger.ts";

function openWith(balance: number): Account {
  const events: LedgerEvent[] = [{ kind: "opened", commandId: id(1) }];
  if (balance > 0) {
    events.push({ kind: "deposited", commandId: id(2), amount: units(balance) });
  }
  const account = replay(events);
  if (!account.ok) {
    throw new Error("the fixture history must replay");
  }
  return account.value;
}

test("withdrawing more than the balance is rejected with both amounts", () => {
  expect(decide(openWith(10), { id: id(3), kind: "withdraw", amount: units(11) })).toEqual({
    ok: false,
    error: { code: "insufficient-funds", balance: units(10), requested: units(11) },
  });
});

test("an applied command id is a no-op", () => {
  expect(decide(openWith(10), { id: id(2), kind: "deposit", amount: units(5) })).toEqual({
    ok: true,
    value: [],
  });
});

test("an id that was never applied is decided even if it sorts lower", () => {
  const later = evolve(openWith(10), { kind: "deposited", commandId: id(5), amount: units(1) });
  expect(later.ok && decide(later.value, { id: id(4), kind: "deposit", amount: units(3) })).toEqual(
    { ok: true, value: [{ kind: "deposited", commandId: id(4), amount: units(3) }] },
  );
});

test("a closed account rejects everything", () => {
  const closed = evolve(openWith(0), { kind: "closed", commandId: id(3) });
  expect(closed.ok && closed.value.status).toEqual({ kind: "closed" });
  expect(closed.ok && decide(closed.value, { id: id(4), kind: "open" })).toEqual({
    ok: false,
    error: { code: "account-closed" },
  });
});

test("a close event with money left is corrupt history", () => {
  const closed = { kind: "closed", commandId: id(9) } as const;
  expect(evolveStatus({ kind: "open", balance: units(5) }, closed)).toBeUndefined();
  expect(evolveStatus({ kind: "open", balance: ZERO }, closed)).toEqual({ kind: "closed" });
});

test("evolve rejects an event whose command already ran", () => {
  const event: LedgerEvent = { kind: "deposited", commandId: id(1), amount: units(5) };
  expect(evolve(openWith(0), event)).toEqual({
    ok: false,
    error: { code: "unexpected-event", event },
  });
});

test("events that can't follow the status are corrupt history", () => {
  const opened: LedgerEvent = { kind: "opened", commandId: id(1) };
  const deposited: LedgerEvent = { kind: "deposited", commandId: id(2), amount: units(5) };
  const withdrew: LedgerEvent = { kind: "withdrew", commandId: id(3), amount: units(6) };
  const closed: LedgerEvent = { kind: "closed", commandId: id(4) };
  const impossible: [Status, LedgerEvent][] = [
    [{ kind: "unopened" }, deposited],
    [{ kind: "unopened" }, withdrew],
    [{ kind: "unopened" }, closed],
    [{ kind: "open", balance: units(5) }, opened],
    [{ kind: "open", balance: units(5) }, withdrew],
    [{ kind: "closed" }, opened],
    [{ kind: "closed" }, deposited],
    [{ kind: "closed" }, closed],
  ];
  for (const [status, event] of impossible) {
    expect(evolveStatus(status, event), `${status.kind} then ${event.kind}`).toBeUndefined();
  }
});

test("replay stops at the first impossible event", () => {
  const second: LedgerEvent = { kind: "opened", commandId: id(2) };
  const history: LedgerEvent[] = [
    { kind: "opened", commandId: id(1) },
    second,
    { kind: "closed", commandId: id(3) },
  ];
  expect(replay(history)).toEqual({
    ok: false,
    error: { code: "unexpected-event", event: second },
  });
});

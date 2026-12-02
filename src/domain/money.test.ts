import { expect, test } from "vitest";
import { MAX_AMOUNT_UNITS, ZERO, amount, checkedAdd, checkedSub } from "./money.ts";
import { units } from "../testing/ledger.ts";

test("subtraction below zero is undefined", () => {
  expect(checkedSub(units(5), units(6))).toBeUndefined();
});

test("addition past 2^64 - 1 is undefined", () => {
  expect(checkedAdd(units(MAX_AMOUNT_UNITS), units(1))).toBeUndefined();
});

test("subtraction to exactly zero is allowed", () => {
  expect(checkedSub(units(7), units(7))).toBe(ZERO);
});

test("negative and oversized amounts can't be built", () => {
  expect(amount(-1n)).toBeUndefined();
  expect(amount(MAX_AMOUNT_UNITS + 1n)).toBeUndefined();
  expect(amount(MAX_AMOUNT_UNITS)).toBe(MAX_AMOUNT_UNITS);
});

test("a JavaScript number can't hold the largest amount", () => {
  expect(BigInt(Number(MAX_AMOUNT_UNITS))).not.toBe(MAX_AMOUNT_UNITS);
});

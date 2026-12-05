import { expect, test } from "vitest";
import * as z from "zod";
import { type Result, err, ok } from "../domain/index.ts";
import { UNSIGNED_64_MAX, decimalId, errorBody, parseBody, reachable } from "./http.ts";

test.each([
  ["0", 0n],
  ["7", 7n],
  ["18446744073709551615", UNSIGNED_64_MAX],
  ["18446744073709551616", undefined],
  ["99999999999999999999", undefined],
  ["100000000000000000000", undefined],
  ["01", undefined],
  ["-1", undefined],
  ["1.0", undefined],
  ["", undefined],
  [" 1", undefined],
  ["1 ", undefined],
  ["550e8400-e29b-41d4-a716-446655440000", undefined],
])("decimalId(%j) is %s", (text, id) => {
  expect(decimalId(text)).toBe(id);
});

test("errorBody reads only a `{code, message}` body", () => {
  expect(errorBody({ code: "c", message: "m", extra: 1 })).toEqual({ code: "c", message: "m" });
  expect(errorBody({ code: "c" })).toBeUndefined();
  expect(errorBody({ code: 1, message: "m" })).toBeUndefined();
  expect(errorBody("<html>")).toBeUndefined();
});

test("parseBody keeps 64-bit integers exact and names what broke the contract", () => {
  const schema = z.object({ id: z.bigint() });
  expect(parseBody(schema, '{"id":18446744073709551615}')).toEqual(ok({ id: UNSIGNED_64_MAX }));
  expect(parseBody(schema, "{")).toEqual(
    err({ code: "bad-response", message: "the response is not JSON" }),
  );
  expect(parseBody(schema, '{"id":"1"}')).toEqual(
    err({
      code: "bad-response",
      message: "✖ Invalid input: expected bigint, received string\n  → at id",
    }),
  );
});

test("reachable passes a result through and turns a throw into `unreachable`", async () => {
  const wrap = (failure: unknown) => ({ wrapped: failure });
  const answered: Result<number, unknown> = ok(1);
  expect(await reachable(() => Promise.resolve(answered), wrap)).toEqual(ok(1));
  expect(await reachable(() => Promise.reject(new TypeError("fetch failed")), wrap)).toEqual(
    err({ wrapped: { code: "unreachable", message: "fetch failed" } }),
  );
  expect(await reachable(() => Promise.reject(new Error("refused")), wrap)).toEqual(
    err({ wrapped: { code: "unreachable", message: "refused" } }),
  );
  // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- a non-Error rejection is the case under test
  expect(await reachable(() => Promise.reject("offline"), wrap)).toEqual(
    err({ wrapped: { code: "unreachable", message: "offline" } }),
  );
});

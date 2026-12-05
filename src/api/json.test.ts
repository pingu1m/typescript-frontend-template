import { expect, test, vi } from "vitest";
import { parseJson, stringifyJson } from "./json.ts";

test("parseJson keeps every integer exact", () => {
  expect(parseJson('{"a":18446744073709551615,"b":[0,-3],"c":1.5,"d":"7"}')).toEqual({
    a: 18446744073709551615n,
    b: [0n, -3n],
    c: 1.5,
    d: "7",
  });
});

test("parseJson reads integers written with an exponent or a fraction part", () => {
  expect(parseJson("[1e3, 1.0, -2E2]")).toEqual([1000n, 1n, -200n]);
});

test("without source access, parseJson keeps safe integers and marks larger ones", () => {
  const parse = JSON.parse;
  const withoutSource = vi
    .spyOn(JSON, "parse")
    .mockImplementation((text: string, reviver?: (key: string, value: unknown) => unknown) => {
      const parsed: unknown = parse(text, (key: string, value: unknown) =>
        reviver ? reviver(key, value) : value,
      );
      return parsed;
    });
  try {
    expect(parseJson("[9007199254740991, 9007199254740993, 1.5]")).toEqual([
      9007199254740991n,
      expect.any(Symbol),
      1.5,
    ]);
  } finally {
    withoutSource.mockRestore();
  }
});

test("stringifyJson writes integers as exact digits and leaves out undefined fields", () => {
  expect(stringifyJson({ id: 2n ** 64n - 1n, command: "open", amount: undefined })).toBe(
    '{"id":18446744073709551615,"command":"open"}',
  );
  expect(stringifyJson([1n, -2n, 1.5, 'a"b', true, null, { "k k": [] }])).toBe(
    '[1,-2,1.5,"a\\"b",true,null,{"k k":[]}]',
  );
  expect(stringifyJson({})).toBe("{}");
});

test("stringifyJson and parseJson round-trip integers above 2^53", () => {
  const value = { id: 1n, nested: { amount: 2n ** 64n - 1n }, list: [9007199254740993n] };
  expect(parseJson(stringifyJson(value))).toEqual(value);
});

/**
 * JSON for an HTTP contract whose integers may pass 2^53 - 1 (the backends' ids and amounts are
 * unsigned 64-bit). `JSON.parse` turns such a number into the nearest double, silently; these
 * functions keep every integer exact as a `bigint`. Nothing here knows a domain, so it stays when
 * the example is replaced.
 */

/** A JSON value whose integers are `bigint`; an `undefined` field is left out, as `JSON` does. */
export type Json =
  | bigint
  | string
  | number
  | boolean
  | null
  | readonly Json[]
  | { readonly [key: string]: Json | undefined };

/** Stands in for an integer this runtime can't read exactly, so schemas reject it. */
const INEXACT = Symbol("inexact integer");

/**
 * Parses JSON with every integer as a `bigint`, read from its source text. A runtime without
 * `JSON.parse` source access (older Safari) gets exact values up to 2^53 - 1 and a marker above.
 */
export function parseJson(text: string): unknown {
  return JSON.parse(text, (_key, value: unknown, context?: { readonly source?: string }) => {
    if (!isWholeNumber(value)) return value;
    // Stryker disable next-line StringLiteral: any non-digit stand-in for a missing source fails the digits test the same way
    const source = context?.source ?? "";
    if (/^-?\d+$/.test(source)) return BigInt(source);
    return Number.isSafeInteger(value) ? BigInt(value) : INEXACT;
  });
}

function isWholeNumber(value: unknown): value is number {
  return Number.isInteger(value);
}

/** Writes `value` as JSON with every `bigint` as exact digits. */
export function stringifyJson(value: Json): string {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return `[${value.map(stringifyJson).join(",")}]`;
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  const fields = Object.entries(value).flatMap(([key, field]) =>
    field === undefined ? [] : [`${JSON.stringify(key)}:${stringifyJson(field)}`],
  );
  return `{${fields.join(",")}}`;
}

/**
 * JSON for the HTTP contract, whose ids and amounts are unsigned 64-bit integers. `JSON.parse`
 * turns a number above 2^53 - 1 into the nearest double, silently; these functions keep every
 * integer exact as a `bigint`.
 */
import type { components } from "./schema.d.ts";

/** A command body, as the contract types it. */
export type CommandBody = components["schemas"]["CommandRequest"];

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

/** Writes a command body with its integers as exact digits. */
export function encodeCommand(body: CommandBody): string {
  const amount = body.amount === undefined ? "" : `,"amount":${body.amount.toString()}`;
  return `{"id":${body.id.toString()},"command":${JSON.stringify(body.command)}${amount}}`;
}

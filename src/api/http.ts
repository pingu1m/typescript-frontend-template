/**
 * The domain-free half of an HTTP adapter for a backend built from `python-template` or
 * `rust-template`: their 64-bit decimal ids, their `{code, message}` error body, parsing a success
 * body at the trust boundary, and a thrown `fetch` as a value. Nothing here knows a domain, so it
 * stays when the example is replaced, like `json.ts`; a new adapter maps `ClientFailure` into its
 * own service error.
 */
import * as z from "zod";
import { type Result, err, ok } from "../domain/index.ts";
import { parseJson } from "./json.ts";

/** The largest unsigned 64-bit integer: the backends' bound on ids. */
export const UNSIGNED_64_MAX = 2n ** 64n - 1n;

/** A decimal number with no leading zero and at most 20 digits. */
const DECIMAL = /^(0|[1-9][0-9]{0,19})$/;

/** The client's own failures: no answer, or an answer that breaks the contract. */
export type ClientFailure = {
  readonly code: "unreachable" | "bad-response";
  readonly message: string;
};

/** The error body every sibling backend sends with a 4xx or 5xx status. */
export type ErrorBody = { readonly code: string; readonly message: string };

const errorBodySchema = z.object({ code: z.string(), message: z.string() });

/** `text` as a 64-bit unsigned id, or `undefined` when the backends would refuse it. */
export function decimalId(text: string): bigint | undefined {
  if (!DECIMAL.test(text)) return undefined;
  const id = BigInt(text);
  return id > UNSIGNED_64_MAX ? undefined : id;
}

/** The `{code, message}` body of a refusal, or `undefined` when the body has another shape. */
export function errorBody(body: unknown): ErrorBody | undefined {
  const parsed = errorBodySchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

/** Parses a success body with `schema`, or reports it as a `bad-response`. */
export function parseBody<T>(schema: z.ZodType<T>, text: string): Result<T, ClientFailure> {
  let json: unknown;
  try {
    json = parseJson(text);
  } catch {
    return err({ code: "bad-response", message: "the response is not JSON" });
  }
  const parsed = schema.safeParse(json);
  return parsed.success
    ? ok(parsed.data)
    : err({ code: "bad-response", message: z.prettifyError(parsed.error) });
}

/** Runs `call`; a thrown error (no network, a refused connection) becomes `unreachable`. */
export async function reachable<T, E>(
  call: () => Promise<Result<T, E>>,
  failure: (unreachable: ClientFailure) => E,
): Promise<Result<T, E>> {
  try {
    return await call();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return err(failure({ code: "unreachable", message }));
  }
}

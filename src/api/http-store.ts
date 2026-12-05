/**
 * The ledger service over HTTP: an adapter for a backend built from `python-template` or
 * `rust-template`, typed by the generated `schema.d.ts`. Every response is parsed at this trust
 * boundary; a body that doesn't match the contract is a `bad-response`, never a guess.
 */
import createClient from "openapi-fetch";
import * as z from "zod";
import type {
  AccountView,
  FailureCode,
  LedgerService,
  ServiceError,
} from "../app/ledger-service.ts";
import {
  type Amount,
  type Command,
  type DomainError,
  type Result,
  amount,
  err,
  ok,
} from "../domain/index.ts";
import { parseJson, stringifyJson } from "./json.ts";
import type { components, paths } from "./schema.d.ts";

/** A command body, as the contract types it. */
type CommandBody = components["schemas"]["CommandRequest"];

/** The largest unsigned 64-bit integer: the contract's bound on ids. */
const UNSIGNED_64_MAX = 2n ** 64n - 1n;

/** A decimal command id that fits in 64 bits, the only kind the HTTP contract accepts. */
const DECIMAL_ID = /^(0|[1-9][0-9]{0,19})$/;

/** HTTP 409: another writer appended first. */
const STATUS_CONFLICT = 409;
/** HTTP 422: the ledger's rules refused the command. */
const STATUS_REJECTED = 422;

/** Every rejection code of the core; a `Record` so a new code fails to compile until listed. */
const DOMAIN_CODES: Readonly<Record<DomainError["code"], true>> = {
  "already-open": true,
  "not-open": true,
  "account-closed": true,
  "zero-amount": true,
  "insufficient-funds": true,
  "balance-overflow": true,
  "non-zero-balance": true,
};

/** The failure codes a server may send; the others are the client's own. */
const SERVER_FAILURES: readonly FailureCode[] = [
  "invalid-request",
  "corrupt-history",
  "unreadable-event",
];

const amountSchema = z.bigint().transform((value, context): Amount => {
  const parsed = amount(value);
  if (parsed === undefined) {
    context.addIssue("an amount from 0 to 2^64 - 1");
    return z.NEVER;
  }
  return parsed;
});

const accountViewSchema = z.object({
  status: z.enum(["unopened", "open", "closed"]),
  balance: amountSchema,
  version: z.bigint().min(0n).max(BigInt(Number.MAX_SAFE_INTEGER)).transform(Number),
});

const commandResultSchema = z.object({
  command_id: z.bigint().min(0n).max(UNSIGNED_64_MAX),
  outcome: z.string(),
});

const errorBodySchema = z.object({ code: z.string(), message: z.string() });

function isDomainCode(code: string): code is DomainError["code"] {
  return Object.hasOwn(DOMAIN_CODES, code);
}

function isServerFailure(code: string): code is FailureCode {
  return SERVER_FAILURES.some((known) => known === code);
}

function failed(code: FailureCode, message: string): ServiceError {
  return { kind: "failed", code, message };
}

/** The contract's body for a command, or `undefined` when its id is not a 64-bit number. */
function commandBody(command: Command): CommandBody | undefined {
  if (!DECIMAL_ID.test(command.id)) return undefined;
  const id = BigInt(command.id);
  if (id > UNSIGNED_64_MAX) return undefined;
  switch (command.kind) {
    case "deposit":
    case "withdraw":
      return { id, command: command.kind, amount: command.amount };
    case "open":
    case "close":
      return { id, command: command.kind };
  }
}

/** Maps a refusal to the service's error, from the status and the `{code, message}` body. */
function refusal(status: number, body: unknown): ServiceError {
  const parsed = errorBodySchema.safeParse(body);
  if (!parsed.success) {
    return failed("bad-response", `HTTP ${String(status)} without an error body`);
  }
  const { code, message } = parsed.data;
  if (status === STATUS_CONFLICT) return { kind: "conflict" };
  if (status === STATUS_REJECTED && isDomainCode(code)) return { kind: "rejected", code };
  if (status !== STATUS_REJECTED && isServerFailure(code)) return failed(code, message);
  return failed("bad-response", `HTTP ${String(status)} with unknown code \`${code}\``);
}

/** Parses a success body with `schema`, or reports it as a `bad-response`. */
function parseBody<T>(schema: z.ZodType<T>, text: string): Result<T, ServiceError> {
  let json: unknown;
  try {
    json = parseJson(text);
  } catch {
    return err(failed("bad-response", "the response is not JSON"));
  }
  const parsed = schema.safeParse(json);
  return parsed.success
    ? ok(parsed.data)
    : err(failed("bad-response", z.prettifyError(parsed.error)));
}

async function reachable<T>(
  call: () => Promise<Result<T, ServiceError>>,
): Promise<Result<T, ServiceError>> {
  try {
    return await call();
  } catch (error) {
    return err(failed("unreachable", error instanceof Error ? error.message : String(error)));
  }
}

export type HttpStoreOptions = {
  /** The backend's origin and path prefix, e.g. `https://ledger.example.com`. */
  readonly baseUrl: string;
  /** The account this service reads and commands. */
  readonly accountId: string;
  /** Stands in for the network in tests; the global `fetch` by default. */
  readonly fetch?: (request: Request) => Promise<Response>;
};

/**
 * The service over the HTTP contract. Command ids must be decimal numbers below 2^64, because
 * the contract's ids are; any other id is refused as `invalid-request` before a request is sent.
 */
export function createHttpStore(options: HttpStoreOptions): LedgerService {
  const client = createClient<paths>({
    baseUrl: options.baseUrl,
    fetch: options.fetch ?? ((request) => fetch(request)),
  });
  const path = { account_id: options.accountId };

  async function read(): Promise<Result<AccountView, ServiceError>> {
    const { data, error, response } = await client.GET("/accounts/{account_id}", {
      params: { path },
      parseAs: "text",
    });
    return data === undefined
      ? err(refusal(response.status, error))
      : parseBody(accountViewSchema, data);
  }

  async function send(command: Command): Promise<Result<null, ServiceError>> {
    const body = commandBody(command);
    if (body === undefined) {
      return err(failed("invalid-request", "the HTTP contract takes decimal 64-bit command ids"));
    }
    const { data, error, response } = await client.POST("/accounts/{account_id}/commands", {
      params: { path },
      body,
      bodySerializer: stringifyJson,
      parseAs: "text",
    });
    if (data === undefined) return err(refusal(response.status, error));
    const result = parseBody(commandResultSchema, data);
    return result.ok ? ok(null) : result;
  }

  return { read: () => reachable(read), send: (command) => reachable(() => send(command)) };
}

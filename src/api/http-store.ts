/**
 * The ledger service over HTTP: an adapter for a backend built from `python-template` or
 * `rust-template`, typed by the generated `schema.d.ts`. Every response is parsed at this trust
 * boundary; a body that doesn't match the contract is a `bad-response`, never a guess. The
 * ledger's routes, codes and shapes live here; the domain-free helpers live in `http.ts`.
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
import {
  type ClientFailure,
  UNSIGNED_64_MAX,
  decimalId,
  errorBody,
  parseBody,
  reachable,
} from "./http.ts";
import { stringifyJson } from "./json.ts";
import type { components, paths } from "./schema.d.ts";

/** A command body, as the contract types it. */
type CommandBody = components["schemas"]["CommandRequest"];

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

function isDomainCode(code: string): code is DomainError["code"] {
  return Object.hasOwn(DOMAIN_CODES, code);
}

function isServerFailure(code: string): code is FailureCode {
  return SERVER_FAILURES.some((known) => known === code);
}

function failed(code: FailureCode, message: string): ServiceError {
  return { kind: "failed", code, message };
}

function clientFailed({ code, message }: ClientFailure): ServiceError {
  return failed(code, message);
}

/** Parses a success body; a body that breaks the contract becomes the service's error. */
function parsed<T>(schema: z.ZodType<T>, text: string): Result<T, ServiceError> {
  const result = parseBody(schema, text);
  return result.ok ? result : err(clientFailed(result.error));
}

/** The contract's body for a command, or `undefined` when its id is not a 64-bit number. */
function commandBody(command: Command): CommandBody | undefined {
  const id = decimalId(command.id);
  if (id === undefined) return undefined;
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
  const refused = errorBody(body);
  if (refused === undefined) {
    return failed("bad-response", `HTTP ${String(status)} without an error body`);
  }
  const { code, message } = refused;
  if (status === STATUS_CONFLICT) return { kind: "conflict" };
  if (status === STATUS_REJECTED && isDomainCode(code)) return { kind: "rejected", code };
  if (status !== STATUS_REJECTED && isServerFailure(code)) return failed(code, message);
  return failed("bad-response", `HTTP ${String(status)} with unknown code \`${code}\``);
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
 * `newCommandId` in `src/app/handle.ts` makes ids of that kind, so the shipped screens work over it.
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
      : parsed(accountViewSchema, data);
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
    const result = parsed(commandResultSchema, data);
    return result.ok ? ok(null) : result;
  }

  return {
    read: () => reachable(read, clientFailed),
    send: (command) => reachable(() => send(command), clientFailed),
  };
}

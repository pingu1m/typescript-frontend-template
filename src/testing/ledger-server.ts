/**
 * An in-process stand-in for a backend: the HTTP contract's two routes as a `fetch` function,
 * answered by a {@link LedgerService} (the local one in tests). It writes the wire format the
 * contract describes, integers as exact digits, so `HttpStore` is tested without a live server.
 */
import { parseJson } from "../api/json.ts";
import type { LedgerService, ServiceError } from "../app/ledger-service.ts";
import { type Command, amount, commandId } from "../domain/index.ts";

/** HTTP status for each kind of service error. */
const STATUS: Readonly<Record<ServiceError["kind"], number>> = {
  rejected: 422,
  conflict: 409,
  failed: 500,
};

function reply(status: number, body: string): Response {
  return new Response(body, { status, headers: { "content-type": "application/json" } });
}

function refuse(error: ServiceError): Response {
  switch (error.kind) {
    case "rejected":
      return reply(STATUS.rejected, JSON.stringify({ code: error.code, message: "refused" }));
    case "conflict":
      return reply(STATUS.conflict, JSON.stringify({ code: "conflict", message: "retry" }));
    case "failed": {
      const status = error.code === "invalid-request" ? 400 : STATUS.failed;
      return reply(status, JSON.stringify({ code: error.code, message: error.message }));
    }
  }
}

function invalid(): Response {
  return refuse({ kind: "failed", code: "invalid-request", message: "malformed request" });
}

function field(json: object, name: string): unknown {
  return Object.entries(json).find(([key]) => key === name)?.[1];
}

/** The command a request body names, or `undefined` when it breaks the contract. */
function commandOf(json: unknown): Command | undefined {
  if (typeof json !== "object" || json === null) return undefined;
  const rawId = field(json, "id");
  const rawAmount = field(json, "amount");
  const id = typeof rawId === "bigint" ? commandId(rawId.toString()) : undefined;
  const money = typeof rawAmount === "bigint" ? amount(rawAmount) : undefined;
  if (id === undefined) return undefined;
  const kind = field(json, "command");
  if (kind === "open" || kind === "close") return { id, kind };
  if ((kind === "deposit" || kind === "withdraw") && money !== undefined) {
    return { id, kind, amount: money };
  }
  return undefined;
}

/** The routes `/accounts/{id}` and `/accounts/{id}/commands`, for any account id. */
export function ledgerServer(service: LedgerService): (request: Request) => Promise<Response> {
  return async (request) => {
    const { pathname } = new URL(request.url);
    if (request.method === "GET" && /^\/accounts\/[\w-]+$/.test(pathname)) {
      const view = await service.read();
      if (!view.ok) return refuse(view.error);
      const { status, balance, version } = view.value;
      return reply(
        200,
        `{"account_id":"a","status":"${status}","balance":${balance.toString()},"version":${String(version)}}`,
      );
    }
    if (request.method === "POST" && /^\/accounts\/[\w-]+\/commands$/.test(pathname)) {
      const command = commandOf(parseJson(await request.text()));
      if (command === undefined) return invalid();
      const sent = await service.send(command);
      return sent.ok
        ? reply(200, `{"command_id":${command.id},"outcome":"done"}`)
        : refuse(sent.error);
    }
    return reply(404, JSON.stringify({ code: "not-found", message: pathname }));
  };
}

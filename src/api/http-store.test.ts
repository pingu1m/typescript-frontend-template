import { describe, expect, test, vi } from "vitest";
import { type LedgerService, localLedger } from "../app/ledger-service.ts";
import { STORAGE_KEY, createEventStore, memoryStorage } from "../app/store.ts";
import { MAX_AMOUNT_UNITS, type Request } from "../domain/index.ts";
import { ledgerServer } from "../testing/ledger-server.ts";
import { id, units } from "../testing/ledger.ts";
import { createHttpStore } from "./http-store.ts";
import { encodeCommand, parseJson } from "./json.ts";

/** Any origin: requests never leave the process. */
const BASE_URL = "http://ledger.test";

function overHttp(local: LedgerService): LedgerService {
  return createHttpStore({ baseUrl: BASE_URL, accountId: "a-1", fetch: ledgerServer(local) });
}

/** A service whose server always answers `status` with `body`, to test the error mapping. */
function answering(status: number, body: string): LedgerService {
  return createHttpStore({
    baseUrl: BASE_URL,
    accountId: "a-1",
    fetch: () => Promise.resolve(new Response(body, { status })),
  });
}

const send = (service: LedgerService, key: string | number, request: Request) =>
  service.send({ id: id(key), ...request });

const adapters: readonly [string, () => LedgerService][] = [
  ["the local ledger", () => localLedger(createEventStore(memoryStorage()))],
  ["HttpStore", () => overHttp(localLedger(createEventStore(memoryStorage())))],
];

describe.each(adapters)("%s", (_name, make) => {
  test("a new account reads as unopened with nothing in it", async () => {
    expect(await make().read()).toEqual({
      ok: true,
      value: { status: "unopened", balance: 0n, version: 0 },
    });
  });

  test("accepted commands change what the account reads", async () => {
    const service = make();
    expect(await send(service, 1, { kind: "open" })).toEqual({ ok: true, value: null });
    await send(service, 2, { kind: "deposit", amount: units(MAX_AMOUNT_UNITS) });
    await send(service, 3, { kind: "withdraw", amount: units(1) });
    expect(await service.read()).toEqual({
      ok: true,
      value: { status: "open", balance: MAX_AMOUNT_UNITS - 1n, version: 3 },
    });
  });

  test("a rejected command reports the core's code and changes nothing", async () => {
    const service = make();
    await send(service, 1, { kind: "open" });
    expect(await send(service, 2, { kind: "withdraw", amount: units(5) })).toEqual({
      ok: false,
      error: { kind: "rejected", code: "insufficient-funds" },
    });
    expect(await service.read()).toMatchObject({ ok: true, value: { version: 1 } });
  });

  test("a repeated command id is a safe retry", async () => {
    const service = make();
    await send(service, 1, { kind: "open" });
    await send(service, 2, { kind: "deposit", amount: units(7) });
    expect(await send(service, 2, { kind: "deposit", amount: units(7) })).toEqual({
      ok: true,
      value: null,
    });
    expect(await service.read()).toMatchObject({ ok: true, value: { balance: 7n, version: 2 } });
  });
});

test("the local ledger reports an unreadable and an inconsistent history", async () => {
  const unreadable = memoryStorage();
  unreadable.setItem(STORAGE_KEY, "not json");
  const inconsistent = memoryStorage();
  inconsistent.setItem(
    STORAGE_KEY,
    '{"version":1,"events":[{"kind":"deposited","commandId":"1","amount":"5"}]}',
  );
  for (const [storage, code, message] of [
    [unreadable, "unreadable-event", "the stored history can't be read"],
    [inconsistent, "corrupt-history", "the stored history doesn't replay"],
  ] as const) {
    const service = localLedger(createEventStore(storage));
    const error = { kind: "failed", code, message };
    expect(await service.read()).toEqual({ ok: false, error });
    expect(await send(service, 1, { kind: "open" })).toEqual({ ok: false, error });
  }
});

test("the local ledger reports a write conflict that outlasts the retries", async () => {
  const store = createEventStore(memoryStorage());
  const racing = {
    ...store,
    append: () => ({ ok: false, error: { code: "conflict", expected: 0, actual: 1 } }) as const,
  };
  expect(await send(localLedger(racing), 1, { kind: "open" })).toEqual({
    ok: false,
    error: { kind: "conflict" },
  });
});

test("HttpStore refuses a non-numeric command id without a request", async () => {
  let requests = 0;
  const service = createHttpStore({
    baseUrl: BASE_URL,
    accountId: "a-1",
    fetch: () => {
      requests += 1;
      return Promise.resolve(new Response("{}"));
    },
  });
  for (const key of ["abc", "01", "18446744073709551616"]) {
    expect(await send(service, key, { kind: "open" })).toMatchObject({
      ok: false,
      error: { kind: "failed", code: "invalid-request" },
    });
  }
  expect(await send(service, "18446744073709551615", { kind: "open" })).toMatchObject({
    ok: false,
    error: { code: "bad-response" },
  });
  expect(requests).toBe(1);
});

test("HttpStore sends the command the contract describes", async () => {
  const bodies: string[] = [];
  const service = createHttpStore({
    baseUrl: BASE_URL,
    accountId: "a-1",
    fetch: async (request) => {
      bodies.push(`${request.method} ${new URL(request.url).pathname} ${await request.text()}`);
      return new Response('{"command_id":18446744073709551615,"outcome":"opened"}');
    },
  });
  await send(service, 1, { kind: "open" });
  await send(service, "18446744073709551615", { kind: "deposit", amount: units(MAX_AMOUNT_UNITS) });
  await send(service, 2, { kind: "withdraw", amount: units(3) });
  await send(service, 0, { kind: "close" });
  expect(bodies).toEqual([
    'POST /accounts/a-1/commands {"id":1,"command":"open"}',
    'POST /accounts/a-1/commands {"id":18446744073709551615,"command":"deposit","amount":18446744073709551615}',
    'POST /accounts/a-1/commands {"id":2,"command":"withdraw","amount":3}',
    'POST /accounts/a-1/commands {"id":0,"command":"close"}',
  ]);
});

test.each([
  [409, '{"code":"conflict","message":"m"}', { kind: "conflict" }],
  [422, '{"code":"zero-amount","message":"m"}', { kind: "rejected", code: "zero-amount" }],
  [400, '{"code":"invalid-request","message":"m"}', { kind: "failed", code: "invalid-request" }],
  [500, '{"code":"corrupt-history","message":"m"}', { kind: "failed", code: "corrupt-history" }],
  [500, '{"code":"unreadable-event","message":"m"}', { kind: "failed", code: "unreadable-event" }],
  [422, '{"code":"made-up","message":"m"}', { kind: "failed", code: "bad-response" }],
  [500, '{"code":"zero-amount","message":"m"}', { kind: "failed", code: "bad-response" }],
  [422, '{"code":"invalid-request","message":"m"}', { kind: "failed", code: "bad-response" }],
  [502, "<html>bad gateway</html>", { kind: "failed", code: "bad-response" }],
  [500, '{"code":"corrupt-history"}', { kind: "failed", code: "bad-response" }],
])("HttpStore maps HTTP %i %s to an error", async (status, body, error) => {
  const service = answering(status, body);
  expect(await send(service, 1, { kind: "open" })).toMatchObject({ ok: false, error });
  expect(await service.read()).toMatchObject({ ok: false, error });
});

test.each([
  ["not JSON", "{"],
  ["an unknown status", '{"account_id":"a","status":"frozen","balance":0,"version":0}'],
  ["a negative balance", '{"account_id":"a","status":"open","balance":-1,"version":1}'],
  [
    "a balance above 2^64 - 1",
    '{"account_id":"a","status":"open","balance":18446744073709551616,"version":1}',
  ],
  ["a fractional balance", '{"account_id":"a","status":"open","balance":1.5,"version":1}'],
  ["a balance as text", '{"account_id":"a","status":"open","balance":"5","version":1}'],
  ["a missing version", '{"account_id":"a","status":"open","balance":5}'],
])("HttpStore rejects an account view with %s", async (_why, body) => {
  expect(await answering(200, body).read()).toMatchObject({
    ok: false,
    error: { kind: "failed", code: "bad-response" },
  });
});

test("HttpStore's own errors say what went wrong", async () => {
  expect(await answering(502, "<html>").read()).toEqual({
    ok: false,
    error: { kind: "failed", code: "bad-response", message: "HTTP 502 without an error body" },
  });
  expect(await answering(500, '{"code":"x-y","message":"m"}').read()).toEqual({
    ok: false,
    error: { kind: "failed", code: "bad-response", message: "HTTP 500 with unknown code `x-y`" },
  });
  expect(await answering(200, "{").read()).toEqual({
    ok: false,
    error: { kind: "failed", code: "bad-response", message: "the response is not JSON" },
  });
  expect(
    await answering(200, '{"account_id":"a","status":"open","balance":-1,"version":1}').read(),
  ).toEqual({
    ok: false,
    error: {
      kind: "failed",
      code: "bad-response",
      message: "✖ an amount from 0 to 2^64 - 1\n  → at balance",
    },
  });
  expect(await send(answering(200, "{}"), "a", { kind: "open" })).toEqual({
    ok: false,
    error: {
      kind: "failed",
      code: "invalid-request",
      message: "the HTTP contract takes decimal 64-bit command ids",
    },
  });
});

test("HttpStore rejects a command result that breaks the contract", async () => {
  expect(await send(answering(200, '{"outcome":"opened"}'), 1, { kind: "open" })).toMatchObject({
    ok: false,
    error: { code: "bad-response" },
  });
});

test("HttpStore reports a network failure as unreachable", async () => {
  const service = createHttpStore({
    baseUrl: BASE_URL,
    accountId: "a-1",
    fetch: () => Promise.reject(new TypeError("fetch failed")),
  });
  expect(await service.read()).toEqual({
    ok: false,
    error: { kind: "failed", code: "unreachable", message: "fetch failed" },
  });
  expect(await send(service, 1, { kind: "open" })).toMatchObject({
    ok: false,
    error: { code: "unreachable" },
  });
});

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

test("without a fetch option, HttpStore uses the global fetch", async () => {
  const urls: string[] = [];
  vi.stubGlobal("fetch", (request: globalThis.Request) => {
    urls.push(request.url);
    return Promise.resolve(
      new Response('{"account_id":"a-1","status":"unopened","balance":0,"version":0}'),
    );
  });
  try {
    const service = createHttpStore({ baseUrl: BASE_URL, accountId: "a-1" });
    expect(await service.read()).toEqual({
      ok: true,
      value: { status: "unopened", balance: 0n, version: 0 },
    });
    expect(urls).toEqual([`${BASE_URL}/accounts/a-1`]);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("encodeCommand writes integers as exact digits and leaves out a missing amount", () => {
  expect(encodeCommand({ id: 2n ** 64n - 1n, command: "open" })).toBe(
    '{"id":18446744073709551615,"command":"open"}',
  );
  expect(parseJson(encodeCommand({ id: 1n, command: "withdraw", amount: 9n }))).toEqual({
    id: 1n,
    command: "withdraw",
    amount: 9n,
  });
});

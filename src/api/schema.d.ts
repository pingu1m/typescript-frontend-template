/** Generated from `contracts/api/ledger.openapi.json` by `scripts/api-types.ts`; do not edit. */
export interface paths {
  readonly "/accounts/{account_id}": {
    readonly parameters: {
      readonly query?: never;
      readonly header?: never;
      readonly path?: never;
      readonly cookie?: never;
    };
    /** Read an account's current state */
    readonly get: operations["getAccount"];
    readonly put?: never;
    readonly post?: never;
    readonly delete?: never;
    readonly options?: never;
    readonly head?: never;
    readonly patch?: never;
    readonly trace?: never;
  };
  readonly "/accounts/{account_id}/commands": {
    readonly parameters: {
      readonly query?: never;
      readonly header?: never;
      readonly path?: never;
      readonly cookie?: never;
    };
    readonly get?: never;
    readonly put?: never;
    /** Submit a command to an account */
    readonly post: operations["submitCommand"];
    readonly delete?: never;
    readonly options?: never;
    readonly head?: never;
    readonly patch?: never;
    readonly trace?: never;
  };
}
export type webhooks = Record<string, never>;
export interface components {
  schemas: {
    /** @enum {string} */
    readonly AccountStatus: "unopened" | "open" | "closed";
    /** @description An account's current state, replayed from its events. */
    readonly AccountView: {
      readonly account_id: string;
      readonly balance: components["schemas"]["Unsigned64"];
      readonly status: components["schemas"]["AccountStatus"];
      /** @description How many events the account's stream holds. */
      readonly version: number;
    };
    /** @enum {string} */
    readonly CommandName: "open" | "deposit" | "withdraw" | "close";
    /** @description A command for one account. `amount` is required for deposit and withdraw, else absent. */
    readonly CommandRequest: {
      /** @description Minor units, e.g. cents. */
      readonly amount?: components["schemas"]["Unsigned64"];
      readonly command: components["schemas"]["CommandName"];
      /** @description Client-chosen idempotency key, unique per account. */
      readonly id: components["schemas"]["Unsigned64"];
    };
    /** @description An accepted command (or a safe retry) and its outcome in the contract vocabulary. */
    readonly CommandResult: {
      readonly command_id: components["schemas"]["Unsigned64"];
      /** @description `opened`, `deposited N`, `withdrew N`, `closed` or `no-op`. */
      readonly outcome: string;
    };
    /** @description Why a request was refused or failed. `code` is stable; `message` is for people. */
    readonly ErrorBody: {
      readonly code: string;
      readonly message: string;
    };
    readonly Unsigned64: bigint;
  };
  responses: never;
  parameters: never;
  requestBodies: never;
  headers: never;
  pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
  readonly getAccount: {
    readonly parameters: {
      readonly query?: never;
      readonly header?: never;
      readonly path: {
        readonly account_id: string;
      };
      readonly cookie?: never;
    };
    readonly requestBody?: never;
    readonly responses: {
      /** @description Successful Response */
      readonly 200: {
        headers: {
          readonly [name: string]: unknown;
        };
        content: {
          readonly "application/json": components["schemas"]["AccountView"];
        };
      };
      /** @description The request is malformed: `invalid-request`. */
      readonly 400: {
        headers: {
          readonly [name: string]: unknown;
        };
        content: {
          readonly "application/json": components["schemas"]["ErrorBody"];
        };
      };
      /** @description `corrupt-history` or `unreadable-event`. */
      readonly 500: {
        headers: {
          readonly [name: string]: unknown;
        };
        content: {
          readonly "application/json": components["schemas"]["ErrorBody"];
        };
      };
    };
  };
  readonly submitCommand: {
    readonly parameters: {
      readonly query?: never;
      readonly header?: never;
      readonly path: {
        readonly account_id: string;
      };
      readonly cookie?: never;
    };
    readonly requestBody: {
      readonly content: {
        readonly "application/json": components["schemas"]["CommandRequest"];
      };
    };
    readonly responses: {
      /** @description Successful Response */
      readonly 200: {
        headers: {
          readonly [name: string]: unknown;
        };
        content: {
          readonly "application/json": components["schemas"]["CommandResult"];
        };
      };
      /** @description The request is malformed: `invalid-request`. */
      readonly 400: {
        headers: {
          readonly [name: string]: unknown;
        };
        content: {
          readonly "application/json": components["schemas"]["ErrorBody"];
        };
      };
      /** @description Another writer appended first: `conflict`. */
      readonly 409: {
        headers: {
          readonly [name: string]: unknown;
        };
        content: {
          readonly "application/json": components["schemas"]["ErrorBody"];
        };
      };
      /** @description The ledger's rules refuse the command. */
      readonly 422: {
        headers: {
          readonly [name: string]: unknown;
        };
        content: {
          readonly "application/json": components["schemas"]["ErrorBody"];
        };
      };
      /** @description `corrupt-history` or `unreadable-event`. */
      readonly 500: {
        headers: {
          readonly [name: string]: unknown;
        };
        content: {
          readonly "application/json": components["schemas"]["ErrorBody"];
        };
      };
    };
  };
}

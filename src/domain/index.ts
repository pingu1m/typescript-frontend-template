/**
 * The pure decision core of the example ledger, in the decider shape: `decide` turns state and a
 * command into events or an error, `evolve` folds one event into state, `replay` folds a history.
 *
 * Nothing here touches the DOM, storage, network, clock or randomness. Three checks hold that:
 * `tsconfig.domain.json` compiles this folder without DOM or Node types, dependency-cruiser's
 * `domain-is-pure` rule refuses imports from outside it, and ESLint's `domain/purity` block bans
 * `Date`, `Math.random`, `throw` and browser globals. See `docs/functional-patterns.md`.
 */
export {
  type Account,
  type Status,
  NEW_ACCOUNT,
  balanceOf,
  decide,
  decideStatus,
  evolve,
  evolveStatus,
  replay,
} from "./account.ts";
export { type Command, type CommandId, type Request, commandId } from "./command.ts";
export type { DomainError, ReplayError } from "./error.ts";
export type { LedgerEvent } from "./event.ts";
export { type Amount, MAX_AMOUNT_UNITS, amount } from "./money.ts";
export { type Result, err, ok } from "./result.ts";

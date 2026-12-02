declare const amountBrand: unique symbol;

/**
 * Money in whole minor units (for example cents), between 0 and 2^64 − 1.
 *
 * A `bigint` with a brand: only {@link amount}, {@link checkedAdd} and {@link checkedSub} produce
 * one, so a negative or oversized amount can't exist. Raw `a - b` on two amounts type-checks but
 * yields a plain `bigint`, which the compiler refuses wherever an `Amount` is expected.
 *
 * Not `number`: JavaScript numbers are exact only up to 2^53 − 1, so a balance near the Rust
 * core's `u64` limit would silently round.
 */
export type Amount = bigint & { readonly [amountBrand]: true };

/** The largest amount, 2^64 − 1: the same bound as the Rust core's `u64`. */
export const MAX_AMOUNT_UNITS = 18_446_744_073_709_551_615n;

function isAmount(units: bigint): units is Amount {
  return units >= 0n && units <= MAX_AMOUNT_UNITS;
}

/** The amount with these minor units, or `undefined` when they are negative or above the bound. */
export function amount(units: bigint): Amount | undefined {
  return isAmount(units) ? units : undefined;
}

/** The zero amount. */
// eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- 0 is within bounds; a literal can't pass through the type guard at module level without a branch
export const ZERO = 0n as Amount;

export function isZero(value: Amount): boolean {
  return value === ZERO;
}

/** The sum, or `undefined` when it would exceed {@link MAX_AMOUNT_UNITS}. */
export function checkedAdd(left: Amount, right: Amount): Amount | undefined {
  return amount(left + right);
}

/** The difference, or `undefined` when it would go below zero. */
export function checkedSub(left: Amount, right: Amount): Amount | undefined {
  return amount(left - right);
}

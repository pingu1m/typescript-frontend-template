import { expect, test } from "vitest";
import { bundle, jobResults } from "./evidence.ts";

/** A full commit id, the shape `git rev-parse HEAD` prints. */
const COMMIT = "a".repeat(40);
const gate = (commit: string, result: string): unknown => ({ change: { commit }, result });
const allGreen = { gate: "success", e2e: "success", mutants: "skipped" };

test("job results come from CI's needs context", () => {
  const needs = { gate: { result: "success", outputs: {} }, e2e: { result: "failure" }, x: 1 };
  expect(jobResults(needs)).toEqual({ gate: "success", e2e: "failure", x: "unknown" });
  expect(jobResults(null)).toEqual({});
});

test("a bundle passes when the required jobs succeed and the rest succeed or skip", () => {
  expect(bundle(COMMIT, gate(COMMIT, "passed"), allGreen).result).toBe("passed");
});

test.each([
  ["a required job was skipped", gate(COMMIT, "passed"), { ...allGreen, e2e: "skipped" }],
  ["another job failed", gate(COMMIT, "passed"), { ...allGreen, mutants: "failure" }],
  ["a job was cancelled", gate(COMMIT, "passed"), { ...allGreen, mutants: "cancelled" }],
  ["the gate evidence failed", gate(COMMIT, "failed"), allGreen],
  ["the gate evidence names another commit", gate("b".repeat(40), "passed"), allGreen],
  ["the gate evidence is missing", null, allGreen],
])("a bundle fails when %s", (_why, gateEvidence, jobs) => {
  expect(bundle(COMMIT, gateEvidence, jobs).result).toBe("failed");
});

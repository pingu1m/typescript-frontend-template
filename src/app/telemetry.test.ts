import { expect, test } from "vitest";
import type { Metric } from "web-vitals";
import {
  NO_TELEMETRY,
  type TelemetryEvent,
  type VitalSource,
  startTelemetry,
} from "./telemetry.ts";

/** A commit id, as the build stamps it. */
const RELEASE = "0123456789abcdef0123456789abcdef01234567";

function recorder(): {
  readonly events: TelemetryEvent[];
  readonly report: (e: TelemetryEvent) => void;
} {
  const events: TelemetryEvent[] = [];
  return { events, report: (event) => events.push(event) };
}

function metric(name: Metric["name"], value: number, rating: Metric["rating"]): Metric {
  return {
    name,
    value,
    rating,
    delta: value,
    id: "v1",
    entries: [],
    navigationType: "navigate",
  };
}

test("each Web Vital reaches the reporter with the release", () => {
  const { events, report } = recorder();
  const lcp: VitalSource = (onMetric) => {
    onMetric(metric("LCP", 1800, "good"));
  };
  const cls: VitalSource = (onMetric) => {
    onMetric(metric("CLS", 0.3, "poor"));
  };
  startTelemetry(report, RELEASE, new EventTarget(), [lcp, cls]);
  expect(events).toEqual([
    { kind: "web-vital", release: RELEASE, name: "LCP", value: 1800, rating: "good" },
    { kind: "web-vital", release: RELEASE, name: "CLS", value: 0.3, rating: "poor" },
  ]);
});

test("uncaught errors and unhandled rejections are reported until stopped", () => {
  const { events, report } = recorder();
  const target = new EventTarget();
  const stop = startTelemetry(report, RELEASE, target, []);
  target.dispatchEvent(Object.assign(new Event("error"), { message: "boom" }));
  target.dispatchEvent(
    Object.assign(new Event("unhandledrejection"), { reason: new Error("lost") }),
  );
  target.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: "text" }));
  target.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: 42 }));
  target.dispatchEvent(new Event("error"));
  stop();
  target.dispatchEvent(Object.assign(new Event("error"), { message: "after stop" }));
  target.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: "after stop" }));
  expect(events).toEqual([
    { kind: "error", release: RELEASE, errorType: "uncaught", message: "boom" },
    { kind: "error", release: RELEASE, errorType: "unhandled-rejection", message: "lost" },
    { kind: "error", release: RELEASE, errorType: "unhandled-rejection", message: "text" },
    { kind: "error", release: RELEASE, errorType: "unhandled-rejection", message: "unknown error" },
    { kind: "error", release: RELEASE, errorType: "uncaught", message: "unknown error" },
  ]);
});

test("a rejection event without a reason is still reported", () => {
  const { events, report } = recorder();
  const target = new EventTarget();
  startTelemetry(report, RELEASE, target, []);
  target.dispatchEvent(new Event("unhandledrejection"));
  expect(events).toEqual([
    { kind: "error", release: RELEASE, errorType: "unhandled-rejection", message: "unknown error" },
  ]);
});

test("the default reporter accepts any event and does nothing", () => {
  expect(() => {
    NO_TELEMETRY({ kind: "error", release: RELEASE, errorType: "uncaught", message: "x" });
  }).not.toThrow();
});

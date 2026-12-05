/**
 * The telemetry port: one function, {@link Report}, that receives Web Vitals and uncaught errors.
 * The default reporter drops everything, so nothing leaves the browser until a project wires an
 * adapter (an error tracker, an OTLP endpoint, the console) in `src/main.tsx`. The core never
 * imports this module (dependency-cruiser's `telemetry-stays-in-shell`). See `docs/operations.md`.
 */
import { type Metric, onCLS, onINP, onLCP } from "web-vitals";

/** What a report carries; `release` is the commit the running build was made from. */
export type TelemetryEvent =
  | {
      readonly kind: "web-vital";
      readonly release: string;
      readonly name: Metric["name"];
      readonly value: number;
      readonly rating: Metric["rating"];
    }
  | {
      readonly kind: "error";
      readonly release: string;
      /** Low-cardinality, for OpenTelemetry's `error.type`. */
      readonly errorType: "uncaught" | "unhandled-rejection";
      readonly message: string;
    };

export type Report = (event: TelemetryEvent) => void;

/** The default adapter: it drops every event. */
export const NO_TELEMETRY: Report = () => undefined;

/** A Web Vitals subscription such as `onLCP`. */
export type VitalSource = (onMetric: (metric: Metric) => void) => void;

/** The Core Web Vitals the SLO names (`ops/slo.yaml`). */
const CORE_WEB_VITALS: readonly VitalSource[] = [onLCP, onINP, onCLS];

/** Where uncaught errors are announced: `window` in the browser. */
export type ErrorEvents = Pick<EventTarget, "addEventListener" | "removeEventListener">;

function messageOf(value: unknown): string {
  if (value instanceof Error) return value.message;
  return typeof value === "string" ? value : "unknown error";
}

/**
 * Sends Web Vitals and uncaught errors to `report`. Returns a function that stops the error
 * listeners; Web Vitals subscriptions last for the page's life.
 */
export function startTelemetry(
  report: Report,
  release: string,
  target: ErrorEvents,
  vitals: readonly VitalSource[] = CORE_WEB_VITALS,
): () => void {
  vitals.forEach((subscribe) => {
    subscribe(({ name, value, rating }) => {
      report({ kind: "web-vital", release, name, value, rating });
    });
  });
  const onError = (event: Event): void => {
    const message = "message" in event ? messageOf(event.message) : "unknown error";
    report({ kind: "error", release, errorType: "uncaught", message });
  };
  const onRejection = (event: Event): void => {
    const message = "reason" in event ? messageOf(event.reason) : "unknown error";
    report({ kind: "error", release, errorType: "unhandled-rejection", message });
  };
  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  return () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
  };
}

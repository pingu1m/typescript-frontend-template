import { type JSX, useState, useSyncExternalStore } from "react";
import {
  type LedgerEvent,
  MAX_AMOUNT_UNITS,
  type Request,
  balanceOf,
  replay,
} from "../domain/index.ts";
import { newCommandId, submit } from "../app/handle.ts";
import type { EventStore } from "../app/store.ts";
import { CloseAccount } from "./CloseAccount.tsx";
import { MoneyForm } from "./MoneyForm.tsx";
import { type Feedback, eventLabel, feedbackFor, statusLabel, storeMessage } from "./messages.ts";

/** The amount field's message when the text is not a whole, in-range number. */
const INVALID_AMOUNT: Feedback = {
  tone: "error",
  text: `Enter a whole number of cents, at most ${MAX_AMOUNT_UNITS.toString()}.`,
};

export function App({ store }: { readonly store: EventStore }): JSX.Element {
  const history = useSyncExternalStore(store.subscribe, store.load);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  if (!history.ok) {
    return <Problem text={storeMessage(history.error)} />;
  }
  // State is derived during render by replaying the log; it is never copied into React state.
  const account = replay(history.value);
  if (!account.ok) {
    return <Problem text="The saved history is inconsistent and can't be shown." />;
  }
  const status = account.value.status;

  function send(request: Request): void {
    setFeedback(feedbackFor(submit(store, { id: newCommandId(), ...request })));
  }

  return (
    <main>
      <h1>Ledger</h1>
      <p>Status: {statusLabel(status)}</p>
      <p>Balance: {balanceOf(account.value).toString()}</p>
      {status.kind === "unopened" && (
        <button
          type="button"
          onClick={() => {
            send({ kind: "open" });
          }}
        >
          Open account
        </button>
      )}
      {status.kind === "open" && (
        <>
          <MoneyForm
            onMove={send}
            onInvalid={() => {
              setFeedback(INVALID_AMOUNT);
            }}
          />
          <CloseAccount
            onConfirm={() => {
              send({ kind: "close" });
            }}
          />
        </>
      )}
      <p role="status" className={feedback?.tone}>
        {feedback?.text}
      </p>
      <HistoryList events={history.value} />
    </main>
  );
}

function HistoryList({ events }: { readonly events: readonly LedgerEvent[] }): JSX.Element {
  return (
    <section aria-labelledby="history-title">
      <h2 id="history-title">History</h2>
      {events.length === 0 ? (
        <p>No events yet.</p>
      ) : (
        <ol>
          {events.map((event) => (
            <li key={event.commandId}>{eventLabel(event)}</li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Problem({ text }: { readonly text: string }): JSX.Element {
  return (
    <main>
      <h1>Ledger</h1>
      <p role="alert">{text}</p>
    </main>
  );
}

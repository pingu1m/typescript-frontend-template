import { useActorRef, useSelector } from "@xstate/react";
import { type JSX, useEffect, useId } from "react";
import { closeDialogMachine } from "./close-dialog.ts";

export function CloseAccount({ onConfirm }: { readonly onConfirm: () => void }): JSX.Element {
  const actor = useActorRef(closeDialogMachine);
  const isConfirming = useSelector(actor, (snapshot) => snapshot.matches("confirming"));
  const titleId = useId();

  // The one Effect in the app: it keeps a subscription to the dialog's actor, an external
  // system from React's point of view.
  useEffect(() => {
    const subscription = actor.on("closeRequested", onConfirm);
    return () => {
      subscription.unsubscribe();
    };
  }, [actor, onConfirm]);

  return (
    <>
      <button
        type="button"
        disabled={isConfirming}
        onClick={() => {
          actor.send({ type: "request" });
        }}
      >
        Close account
      </button>
      {isConfirming && (
        <dialog open aria-labelledby={titleId}>
          <h2 id={titleId}>Close this account?</h2>
          <p>Closing is final: the account takes no more deposits or withdrawals.</p>
          <button
            type="button"
            // eslint-disable-next-line jsx-a11y/no-autofocus -- a non-modal dialog must move focus into itself when it opens
            autoFocus
            onClick={() => {
              actor.send({ type: "cancel" });
            }}
          >
            Keep it open
          </button>
          <button
            type="button"
            onClick={() => {
              actor.send({ type: "confirm" });
            }}
          >
            Close for good
          </button>
        </dialog>
      )}
    </>
  );
}

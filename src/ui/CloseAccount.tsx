import { useActorRef, useSelector } from "@xstate/react";
import { type JSX, useEffect, useEffectEvent, useId } from "react";
import { closeDialogMachine } from "./close-dialog.ts";

export function CloseAccount({ onConfirm }: { readonly onConfirm: () => void }): JSX.Element {
  const actor = useActorRef(closeDialogMachine);
  const isConfirming = useSelector(actor, (snapshot) => snapshot.matches("confirming"));
  const titleId = useId();

  // An Effect Event reads the latest `onConfirm` without making the subscription restart on
  // every render, because the parent passes a new function each time.
  const confirmClose = useEffectEvent(onConfirm);

  // The one Effect in the app: it keeps a subscription to the dialog's actor, an external
  // system from React's point of view.
  // Stryker disable ArrayDeclaration: `useActorRef` keeps one actor for the component's life, so `[]` and `[actor]` run the Effect the same times
  useEffect(() => {
    const subscription = actor.on("closeRequested", confirmClose);
    // Stryker disable next-line BlockStatement: `useActorRef` stops the actor on unmount and on Strict Mode's remount, and stopping clears its listeners, so no test can see a missed unsubscribe
    return () => {
      // Stryker disable next-line CallExpression: same as above, stopping the actor already drops this listener
      subscription.unsubscribe();
    };
  }, [actor]);
  // Stryker restore ArrayDeclaration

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

import { emit, setup } from "xstate";

/**
 * The confirm-before-close workflow. Closing is final, so the only way to emit `closeRequested`
 * is `request` then `confirm`; `src/ui/CloseAccount.test.tsx` walks every path of this model
 * against the rendered component.
 */
export const closeDialogMachine = setup({
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions, @typescript-eslint/no-unnecessary-type-assertion -- XState v5 reads the event types from this typed empty object; without it every event is untyped
  types: {} as {
    events: { type: "request" } | { type: "cancel" } | { type: "confirm" };
    emitted: { type: "closeRequested" };
  },
}).createMachine({
  id: "closeDialog",
  initial: "idle",
  states: {
    idle: { on: { request: "confirming" } },
    confirming: {
      on: {
        cancel: "idle",
        confirm: { target: "idle", actions: emit({ type: "closeRequested" }) },
      },
    },
  },
});

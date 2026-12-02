/**
 * Model-based tests: the close-dialog machine is the approved intent, and every path generated
 * from it is replayed against the rendered component. An event the model forbids in a state must
 * have no control the user can reach there.
 */
import { render, screen } from "@testing-library/react";
import { type UserEvent, userEvent } from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { createActor } from "xstate";
import { getSimplePaths } from "xstate/graph";
import { CloseAccount } from "./CloseAccount.tsx";
import { closeDialogMachine } from "./close-dialog.ts";

type DialogEvent = { type: "request" | "cancel" | "confirm" };

/** The button that sends each model event. */
const CONTROLS: Record<DialogEvent["type"], string> = {
  request: "Close account",
  cancel: "Keep it open",
  confirm: "Close for good",
};

/** Clicks the control for `event` if the model allows it; otherwise checks it can't be used. */
async function perform(user: UserEvent, event: DialogEvent, isAllowed: boolean): Promise<void> {
  const control = screen.queryByRole("button", { name: CONTROLS[event.type] });
  if (isAllowed) {
    expect(control, `${event.type} should be available`).not.toBeNull();
    await user.click(control ?? document.body);
  } else {
    expect(control === null || control.hasAttribute("disabled"), `${event.type} is forbidden`).toBe(
      true,
    );
  }
}

// Each vertex is a state plus the event that reached it, so the paths cover every transition,
// including the ones that return to `idle`.
const paths = getSimplePaths(closeDialogMachine, {
  serializeState: (state, event) =>
    `${JSON.stringify(state.value)} after ${event?.type ?? "start"}`,
});

test("every modelled path of the close dialog matches the machine", async () => {
  expect(paths.length).toBeGreaterThanOrEqual(4);
  for (const path of paths) {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(<CloseAccount onConfirm={onConfirm} />);
    const model = createActor(closeDialogMachine).start();
    let closes = 0;
    model.on("closeRequested", () => (closes += 1));
    for (const { event } of path.steps) {
      if (event.type.startsWith("xstate.")) continue;
      await perform(user, event, model.getSnapshot().can(event));
      model.send(event);
      expect(screen.queryByRole("dialog") !== null).toBe(model.getSnapshot().matches("confirming"));
      expect(onConfirm).toHaveBeenCalledTimes(closes);
    }
    unmount();
  }
});

test("confirming twice closes once", async () => {
  const onConfirm = vi.fn();
  const user = userEvent.setup();
  render(<CloseAccount onConfirm={onConfirm} />);
  await user.click(screen.getByRole("button", { name: "Close account" }));
  await user.dblClick(screen.getByRole("button", { name: "Close for good" }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test("the machine never asks to close without a confirmation first", () => {
  const actor = createActor(closeDialogMachine).start();
  const asked = vi.fn();
  actor.on("closeRequested", asked);
  actor.send({ type: "confirm" });
  actor.send({ type: "request" });
  actor.send({ type: "cancel" });
  actor.send({ type: "confirm" });
  expect(asked).not.toHaveBeenCalled();
});

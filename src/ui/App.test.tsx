import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { act } from "react";
import { expect, test } from "vitest";
import { STORAGE_KEY, type TextStorage, createEventStore, memoryStorage } from "../app/store.ts";
import { App } from "./App.tsx";
import { id } from "../testing/ledger.ts";

function renderApp(storage: TextStorage = memoryStorage()) {
  const user = userEvent.setup();
  render(<App store={createEventStore(storage, window)} />);
  return { user, storage };
}

const historyItems = (): (string | null)[] =>
  within(screen.getByRole("region", { name: "History" }))
    .queryAllByRole("listitem")
    .map((item) => item.textContent);

const feedback = (): string | null => screen.getByRole("status").textContent;

async function move(user: ReturnType<typeof userEvent.setup>, button: string, cents: string) {
  await user.type(screen.getByRole("textbox", { name: "Amount in cents" }), cents);
  await user.click(screen.getByRole("button", { name: button }));
}

test("a customer opens the account and moves money", async () => {
  const { user } = renderApp();
  expect(screen.getByText("Status: Not opened")).toBeDefined();

  await user.click(screen.getByRole("button", { name: "Open account" }));
  await move(user, "Deposit", "100");
  await move(user, "Withdraw", "30");

  expect(screen.getByText("Balance: 70")).toBeDefined();
  expect(feedback()).toBe("Withdrew 30.");
  expect(historyItems()).toEqual(["Opened", "Deposited 100", "Withdrew 30"]);
});

test("a rejected command explains why and records nothing", async () => {
  const { user } = renderApp();
  await user.click(screen.getByRole("button", { name: "Open account" }));
  await move(user, "Withdraw", "5");

  expect(feedback()).toBe("Insufficient funds: the balance is 0.");
  expect(historyItems()).toEqual(["Opened"]);
});

test("text that is not a whole number never reaches the core", async () => {
  const { user } = renderApp();
  await user.click(screen.getByRole("button", { name: "Open account" }));
  await move(user, "Deposit", "1.5");

  expect(feedback()).toMatch(/^Enter a whole number of cents/);
  expect(historyItems()).toEqual(["Opened"]);
});

test("closing needs a confirmation and an empty balance", async () => {
  const { user } = renderApp();
  await user.click(screen.getByRole("button", { name: "Open account" }));
  await move(user, "Deposit", "10");
  await user.click(screen.getByRole("button", { name: "Close account" }));
  await user.click(screen.getByRole("button", { name: "Close for good" }));
  expect(feedback()).toBe("Withdraw the remaining 10 before closing.");

  await move(user, "Withdraw", "10");
  await user.click(screen.getByRole("button", { name: "Close account" }));
  await user.click(screen.getByRole("button", { name: "Close for good" }));

  expect(screen.getByText("Status: Closed")).toBeDefined();
  expect(screen.queryByRole("button")).toBeNull();
  expect(historyItems().at(-1)).toBe("Closed");
});

test("a change saved by another tab shows up", () => {
  const { storage } = renderApp();
  const elsewhere = createEventStore(storage);
  elsewhere.append(0, [{ kind: "opened", commandId: id("tab2") }]);
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
  });
  expect(screen.getByText("Status: Open")).toBeDefined();
});

test("a corrupt saved history is reported and offers no actions", () => {
  const storage = memoryStorage();
  storage.setItem(STORAGE_KEY, '{"version":1,"events":[{"kind":"opened"}]}');
  renderApp(storage);
  expect(screen.getByRole("alert").textContent).toMatch(/can't be read/);
  expect(screen.queryByRole("button")).toBeNull();
});

test("a new account says its history is empty", () => {
  renderApp();
  expect(screen.getByText("No events yet.")).toBeDefined();
  expect(historyItems()).toEqual([]);
});

test("a saved history that reads but doesn't replay is reported and offers no actions", () => {
  const storage = memoryStorage();
  storage.setItem(
    STORAGE_KEY,
    '{"version":1,"events":[{"kind":"deposited","commandId":"a","amount":"5"}]}',
  );
  renderApp(storage);
  expect(screen.getByRole("alert").textContent).toBe(
    "The saved history is inconsistent and can't be shown.",
  );
  expect(screen.queryByRole("button")).toBeNull();
});

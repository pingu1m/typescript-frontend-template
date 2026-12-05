import { fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { MoneyForm } from "./MoneyForm.tsx";

test("pressing Enter deposits the amount and keeps the page from reloading", async () => {
  const onMove = vi.fn();
  const user = userEvent.setup();
  render(<MoneyForm onMove={onMove} onInvalid={vi.fn()} />);
  const field = screen.getByRole("textbox", { name: "Amount in cents" });
  await user.type(field, "25");

  const isDefaultAllowed = fireEvent.submit(field);

  expect(isDefaultAllowed).toBe(false);
  expect(onMove).toHaveBeenCalledExactlyOnceWith({ kind: "deposit", amount: 25n });
  expect(field).toHaveProperty("value", "");
});

import { type JSX, useId, useState } from "react";
import type { Request } from "../domain/index.ts";
import { parseAmountInput } from "../app/codec.ts";

type Move = Extract<Request, { kind: "deposit" | "withdraw" }>;

export function MoneyForm({
  onMove,
  onInvalid,
}: {
  readonly onMove: (move: Move) => void;
  readonly onInvalid: () => void;
}): JSX.Element {
  const [text, setText] = useState("");
  const inputId = useId();

  function move(kind: Move["kind"]): void {
    const value = parseAmountInput(text);
    if (value === undefined) {
      onInvalid();
      return;
    }
    onMove({ kind, amount: value });
    setText("");
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        move("deposit");
      }}
    >
      <label htmlFor={inputId}>Amount in cents</label>
      <input
        id={inputId}
        inputMode="numeric"
        autoComplete="off"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      <button type="submit">Deposit</button>
      <button
        type="button"
        onClick={() => {
          move("withdraw");
        }}
      >
        Withdraw
      </button>
    </form>
  );
}

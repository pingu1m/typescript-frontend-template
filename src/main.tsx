import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createEventStore } from "./app/store.ts";
import { App } from "./ui/App.tsx";
import "./ui/app.css";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("index.html must contain #root");
}
createRoot(root).render(
  <StrictMode>
    <App store={createEventStore(window.localStorage, window)} />
  </StrictMode>,
);

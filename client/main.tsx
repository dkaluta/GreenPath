import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { applyDemoParam } from "./features/demo/mode";
import { attachPress } from "./lib/press";
import "./styles/global.css";

// ?demo=1 or ?demo=0: demo mode on or off, then out of the address.
applyDemoParam(window.location, window.history);

// A soft press on buttons, not the phone's blue tap square.
attachPress();

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Could not find #root in index.html");

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { applyDemoParam } from "./features/demo/mode";
import { attachRipple } from "./lib/ripple";
import "./styles/global.css";

// ?demo=1 or ?demo=0: demo mode on or off, then out of the address.
applyDemoParam(window.location, window.history);

// A ripple where a button is pressed, not the phone's blue tap square.
attachRipple();

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Could not find #root in index.html");

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

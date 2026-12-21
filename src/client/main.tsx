import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { SignInGate } from "./SignInGate";
import { applyTheme, savedTheme } from "./theme-mode";
import "./theme.css";

// Before the first render, so a light-mode owner never sees a dark flash.
applyTheme(savedTheme());

// Only in built apps: in development the worker would serve stale files.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
    console.error("Installing for offline use failed", error);
  });
}

const root = document.getElementById("root");
if (root === null) throw new Error("Missing #root element in index.html");

createRoot(root).render(
  <StrictMode>
    <SignInGate>
      <App />
    </SignInGate>
  </StrictMode>,
);

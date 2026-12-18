import React from "react";
import ReactDOM from "react-dom/client";
import { RACK_ORDER } from "./components/office/ServerRoom";
import AccessScreen from "./components/AccessScreen";
import { hosted, session } from "./services/access";
import App from "./App";
import LiveOpsView from "./components/live-ops/LiveOpsView";
import { loadLanguage } from "./i18n/loadLanguage";
import { loadStoredLanguage } from "./i18n/language";
import { useGameStore } from "./store/useGameStore";
import "./index.css";

// The sign-in backdrop has the same fixed rack layout, without a live subscription.
// Entering the game reloads the page and the real server snapshot replaces the backdrop.
function prepareBackdrop() {
  useGameStore.setState(({ telemetry }) => ({
    telemetry: {
      ...telemetry,
      services: RACK_ORDER.map((id, i) => ({
        id, name: id, session_id: "cover", status: "healthy", tier: i < 3 ? "critical" : "standard",
        latency_ms: 32, error_rate: 0, dependencies: [],
      })),
    },
  }));
}

// no routing library is used: a single dependency-free path branch picks the
// spectator dashboard for /live-ops, and the normal game everywhere else
const RootComponent = window.location.pathname === "/live-ops" ? LiveOpsView : App;

// non-english dictionaries are lazy chunks: fetch the stored language's before the first render so
// no component ever sees a missing dictionary (index.html paints a splash meanwhile); if the fetch
// fails (offline, cold cache) fall back to the bundled english instead of blocking the app
async function boot() {
  if (import.meta.env.DEV) {
    (window as unknown as { __GAME_STORE__: typeof useGameStore }).__GAME_STORE__ = useGameStore;
  }
  try {
    await loadLanguage(loadStoredLanguage());
  } catch {
    useGameStore.setState({ language: "en" });
  }
  // dev-only art review page for the character system; never part of a production bundle
  let Root: React.ComponentType = RootComponent;
  if (hosted && !session) {
    prepareBackdrop();
    Root = AccessScreen;
  }
  if (import.meta.env.DEV && window.location.pathname === "/character-lab") {
    Root = (await import("./components/office/characters/CharacterLab")).default;
  }
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <Root />
    </React.StrictMode>
  );
}

void boot();

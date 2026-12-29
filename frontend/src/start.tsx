import React from "react";
import ReactDOM from "react-dom/client";
import { loadLanguage } from "./i18n/loadLanguage";
import { loadStoredLanguage } from "./i18n/language";
import { useGameStore } from "./store/useGameStore";
import "./game.css";
import "./index.css";

// non-english dictionaries are lazy chunks: fetch the stored language's before the first render so
// no component ever sees a missing dictionary (index.html paints a splash meanwhile); if the fetch
// fails (offline, cold cache) fall back to the bundled english instead of blocking the app
export async function renderScreen<Props extends object>(Root: React.ComponentType<Props>, props: Props) {
  if (import.meta.env.DEV) {
    (window as unknown as { __GAME_STORE__: typeof useGameStore }).__GAME_STORE__ = useGameStore;
  }
  try {
    await loadLanguage(loadStoredLanguage());
  } catch {
    useGameStore.setState({ language: "en" });
  }
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <Root {...props} />
    </React.StrictMode>
  );
}

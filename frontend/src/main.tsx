import { hosted, identify, session } from "./services/access";

// Keep route-only code out of the game. Fetch the office and controls together
// so the title always mounts with its scenery, even on a cold connection.
async function boot() {
  // Stores select account-specific keys at module initialization.
  if (hosted) await identify();
  const startup = import("./start");
  if (hosted && !session) {
    const [{ renderScreen }, { default: AccessScreen, prepareBackdrop }] = await Promise.all([
      startup, import("./components/AccessScreen"),
    ]);
    prepareBackdrop();
    return renderScreen(AccessScreen, {});
  }
  if (import.meta.env.DEV && window.location.pathname === "/character-lab") {
    const [{ renderScreen }, { default: Lab }] = await Promise.all([
      startup, import("./components/office/characters/CharacterLab"),
    ]);
    return renderScreen(Lab, {});
  }
  if (window.location.pathname === "/live-ops") {
    const [{ renderScreen }, { default: LiveOpsView }] = await Promise.all([
      startup, import("./components/live-ops/LiveOpsView"),
    ]);
    return renderScreen(LiveOpsView, {});
  }
  const [{ renderScreen }, { default: App }, { default: IsometricOffice }] = await Promise.all([
    startup,
    import("./App"),
    import("./components/office/IsometricOffice"),
  ]);
  return renderScreen(App, { IsometricOffice });
}

void boot();

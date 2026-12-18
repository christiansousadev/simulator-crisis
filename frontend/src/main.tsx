import { hosted, identify } from "./services/access";

async function boot() {
  if (hosted) await identify();
  await import("./start");
}

void boot();

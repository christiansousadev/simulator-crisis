import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, preview } from "vite";

// The test API URL is compiled into this bundle. Never replace a user's deployable dist/.
const outDir = await mkdtemp(join(tmpdir(), "incidentzero-preview-"));
const config = { build: { outDir, emptyOutDir: false }, preview: { port: Number(process.argv[2]), host: "127.0.0.1", strictPort: true } };
await build(config);
await preview(config);

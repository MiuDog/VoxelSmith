// Runs a TypeScript script that imports engine code ("@/..." aliases, type-only imports),
// using the Vite that ships with Vitest, so no extra dependency is needed.
// Usage: node scripts/run-ts.mjs <script.ts> [args...]
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createViteServer } from "vitest/node";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [script, ...args] = process.argv.slice(2);
if (!script) {
  console.error("usage: node scripts/run-ts.mjs <script.ts> [args...]");
  process.exit(2);
}

const server = await createViteServer({
  root,
  configFile: path.join(root, "vitest.config.ts"),
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: "custom",
  optimizeDeps: { noDiscovery: true, include: [] },
});
let code = 0;
try {
  const mod = await server.ssrLoadModule(path.resolve(root, script));
  if (typeof mod.main === "function") code = (await mod.main(args)) ?? 0;
} catch (e) {
  console.error(e);
  code = 1;
} finally {
  await server.close();
}
process.exit(code);

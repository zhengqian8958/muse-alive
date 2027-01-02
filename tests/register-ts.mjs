// Lightweight Node.js loader hook so `node --test` can import the project's
// bundler-style extensionless TypeScript modules (`./foo` -> `./foo.ts`) and
// JSON files without installing extra packages. Bun resolves these natively.
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL) {
      const base = new URL(specifier, context.parentURL);
      const basePath = fileURLToPath(base);
      if (!existsSync(basePath)) {
        for (const ext of [".ts", ".tsx", ".mjs", ".js"]) {
          const candidate = `${basePath}${ext}`;
          if (existsSync(candidate)) {
            return { url: pathToFileURL(candidate).href, shortCircuit: true };
          }
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".json")) {
      const raw = readFileSync(fileURLToPath(url), "utf8");
      return {
        format: "module",
        source: `export default ${raw};`,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

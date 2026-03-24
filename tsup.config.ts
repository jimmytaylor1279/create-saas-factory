import { defineConfig } from "tsup";

// IMPORTANT: CLI config must be first (clean:true runs first).
// Library config must be second with clean:false to avoid wiping CLI output.
export default defineConfig([
  // Config 1: CLI — self-contained binary, bundles all deps
  {
    entry: ["src/cli.ts"],
    format: ["esm"],
    target: "node18",
    outDir: "dist",
    clean: true,
    splitting: false,
    sourcemap: true,
    dts: false,
    banner: {
      js: [
        "#!/usr/bin/env node",
        'import { createRequire } from "module";',
        "const require = createRequire(import.meta.url);",
      ].join("\n"),
    },
    noExternal: [/(.*)/],
    esbuildOptions(options) {
      options.platform = "node";
    },
  },
  // Config 2: Library — normal ESM, consumers install deps
  {
    entry: ["src/index.ts"],
    format: ["esm"],
    target: "node18",
    outDir: "dist",
    clean: false, // CRITICAL: do not wipe CLI output from config 1
    splitting: false,
    sourcemap: true,
    dts: true,
    esbuildOptions(options) {
      options.platform = "node";
    },
  },
]);

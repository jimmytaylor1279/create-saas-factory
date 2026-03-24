import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, "..");

function readJSON(file: string) {
  return JSON.parse(readFileSync(join(ROOT, file), "utf-8"));
}

test("publish: package.json has required npm fields", () => {
  const pkg = readJSON("package.json");
  for (const field of ["name", "version", "main", "exports", "engines", "bin", "files", "license"]) {
    assert.ok(pkg[field] !== undefined, `missing field: ${field}`);
  }
});

test("publish: main points to dist/index.js", () => {
  const pkg = readJSON("package.json");
  assert.equal(pkg.main, "./dist/index.js");
});

test("publish: exports map uses correct structure", () => {
  const pkg = readJSON("package.json");
  assert.deepEqual(pkg.exports, { ".": { import: "./dist/index.js", types: "./dist/index.d.ts" } });
});

test("publish: bin points to dist/cli.js", () => {
  const pkg = readJSON("package.json");
  assert.equal(pkg.bin["saas-factory"], "./dist/cli.js");
});

test("publish: has prepublishOnly script that includes build", () => {
  const pkg = readJSON("package.json");
  assert.ok(pkg.scripts.prepublishOnly, "prepublishOnly script missing");
  assert.ok(pkg.scripts.prepublishOnly.includes("build"), "prepublishOnly should include build");
});

test("publish: files array includes dist, README.md, LICENSE", () => {
  const pkg = readJSON("package.json");
  for (const f of ["dist", "README.md", "LICENSE"]) {
    assert.ok(pkg.files.includes(f), `files should include ${f}`);
  }
});

test("publish: .gitignore exists and contains node_modules and dist", () => {
  const content = readFileSync(join(ROOT, ".gitignore"), "utf-8");
  assert.ok(content.includes("node_modules"), ".gitignore should contain node_modules");
  assert.ok(content.includes("dist"), ".gitignore should contain dist");
});

test("publish: .npmignore exists and excludes src/ but not dist", () => {
  const content = readFileSync(join(ROOT, ".npmignore"), "utf-8");
  assert.ok(content.includes("src/"), ".npmignore should exclude src/");
  assert.ok(!content.includes("dist"), ".npmignore should not exclude dist");
});

test("publish: LICENSE file exists and contains MIT", () => {
  const content = readFileSync(join(ROOT, "LICENSE"), "utf-8");
  assert.ok(content.includes("MIT"), "LICENSE should contain MIT");
});

test("publish: tsup.config.ts has both cli and index entry points", () => {
  const content = readFileSync(join(ROOT, "tsup.config.ts"), "utf-8");
  assert.ok(content.includes("src/cli.ts"), "tsup config should include cli entry");
  assert.ok(content.includes("src/index.ts"), "tsup config should include index entry");
});

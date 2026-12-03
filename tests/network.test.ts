import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

test("el código de la aplicación no contiene fetch ni XHR", () => {
  const sources = files("src").filter((file) => file.endsWith(".ts") || file.endsWith(".tsx"));
  for (const file of sources) {
    const text = readFileSync(file, "utf8");
    assert.equal(/\bfetch\s*\(/.test(text), false, `fetch encontrado en ${file}`);
    assert.equal(/XMLHttpRequest/.test(text), false, `XHR encontrado en ${file}`);
  }
});

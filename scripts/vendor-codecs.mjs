/**
 * Copy jSquash codecs + wasm-feature-detect into vendor/ for chrome.runtime packaging.
 * Run after npm install: node scripts/vendor-codecs.mjs
 */
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const vendor = join(root, "vendor");
const nm = join(root, "node_modules");

function mustExist(path) {
  if (!existsSync(path)) {
    throw new Error(`Missing ${path}. Run npm install first.`);
  }
}

mustExist(join(nm, "@jsquash"));
mustExist(join(nm, "wasm-feature-detect"));

rmSync(vendor, { recursive: true, force: true });
mkdirSync(vendor, { recursive: true });

for (const pkg of ["jpeg", "png", "webp", "oxipng"]) {
  cpSync(join(nm, "@jsquash", pkg), join(vendor, "@jsquash", pkg), { recursive: true });
}

mkdirSync(join(vendor, "wasm-feature-detect"), { recursive: true });
cpSync(
  join(nm, "wasm-feature-detect", "dist", "esm", "index.js"),
  join(vendor, "wasm-feature-detect", "index.js")
);

// Tiny package.json so import maps / tooling can resolve the name.
writeFileSync(
  join(vendor, "wasm-feature-detect", "package.json"),
  JSON.stringify({ name: "wasm-feature-detect", type: "module", main: "index.js" }, null, 2)
);

const readme = `# Vendored codecs

Copied from npm by \`node scripts/vendor-codecs.mjs\`.

- @jsquash/jpeg (MozJPEG)
- @jsquash/webp (libwebp)
- @jsquash/png + @jsquash/oxipng (PNG encode / optimise)
- wasm-feature-detect

Do not edit by hand. Re-run the script after upgrading packages.
`;
writeFileSync(join(vendor, "README.md"), readme);

console.log("Vendored codecs into vendor/");

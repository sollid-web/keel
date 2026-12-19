// Builds the static site into dist/: the page, Keel's own sdk/ (unchanged), the ethers browser
// bundle and the recorded receipts. No bundler: the browser loads sdk/ through an import map.
import { cpSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist");

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "vendor"), { recursive: true });
mkdirSync(join(out, "data"), { recursive: true });

cpSync(join(root, "web"), out, { recursive: true });
cpSync(join(root, "sdk"), join(out, "sdk"), { recursive: true });

const bundle = join(root, "node_modules", "ethers", "dist", "ethers.min.js");
if (!existsSync(bundle)) throw new Error(`ethers browser bundle not found at ${bundle}`);
cpSync(bundle, join(out, "vendor", "ethers.min.js"));

cpSync(join(root, "fixtures", "atlantic-receipts.json"), join(out, "data", "atlantic-receipts.json"));
cpSync(join(root, "evidence", "quota-snapshots.json"), join(out, "data", "quota-snapshots.json"));

console.log("built dist/: index.html, sdk/, vendor/ethers.min.js, data/");

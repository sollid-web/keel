// Compile the vendored contracts into fixtures/artifacts.json. Dev only: `node fixtures/compile.mjs`.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import solc from "solc";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "contracts");
const sources = Object.fromEntries(
  readdirSync(dir).filter((f) => f.endsWith(".sol")).map((f) => [f, { content: readFileSync(join(dir, f), "utf8") }]),
);
const input = {
  language: "Solidity",
  sources,
  settings: {
    evmVersion: "shanghai",
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
  },
};
const output = JSON.parse(solc.compile(JSON.stringify(input), { import: (p) => ({ contents: readFileSync(join(dir, p.replace(/^\.\//, "")), "utf8") }) }));
const errors = (output.errors ?? []).filter((e) => e.severity === "error");
if (errors.length) {
  console.error(errors.map((e) => e.formattedMessage).join("\n"));
  process.exit(1);
}
const artifacts = {};
for (const name of ["ChallengeSponsor", "ReferenceApp", "MockRegistry"]) {
  const file = `${name}.sol`;
  const c = output.contracts[file][name];
  artifacts[name] = { abi: c.abi, bytecode: `0x${c.evm.bytecode.object}` };
}
writeFileSync(join(here, "artifacts.json"), `${JSON.stringify({ solc: solc.version(), evmVersion: "shanghai", artifacts }, null, 1)}\n`);
console.log("wrote fixtures/artifacts.json with", Object.keys(artifacts).join(", "));

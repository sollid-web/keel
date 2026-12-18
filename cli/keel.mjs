#!/usr/bin/env node
// keel: preflight guard and fee attribution for Pharos sponsored (0x53) transactions.
import { parseArgs } from "node:util";
import { Interface, getAddress, parseUnits } from "ethers";
import {
  ATLANTIC,
  CHALLENGE_SPONSOR,
  attribute,
  budgets,
  connect,
  gwei,
  inspect,
  preflight,
  preflightRaw,
  pros,
  readSponsorState,
  runBoundaries,
  toJson,
} from "../sdk/index.mjs";
import { PINNED } from "./pinned.mjs";

const HELP = `keel: know before you sign whether a Pharos sponsor will pay, and after, who paid.

Usage
  keel preflight --sender <addr> [--to <addr>] (--data <hex> | --fn <sig> [--args a,b])
                 [--value <wei>] [--gas-limit <n>] [--max-fee <gwei>] [--payer-data <hex>]
  keel check-raw <signed 0x53 hex> [--sponsor <addr>]
  keel inspect <txhash> [--sponsor <addr>]
  keel budget <addr> [<addr> ...]
  keel boundaries --a <addr> --b <addr> --c <addr> [--to <addr>] [--selector <0x...>]
  keel prove

Common options
  --sponsor <addr>   Sponsor contract (default: ChallengeSponsor ${CHALLENGE_SPONSOR})
  --rpc <url>        RPC endpoint (default: $KEEL_RPC or ${ATLANTIC.rpc})
  --chain-id <n>     Expected chain id (default: ${ATLANTIC.chainId})
  --json             Machine-readable output
  -h, --help

Exit codes
  0  safe to send / every check passed
  2  sendable, but wastes budget (preflight warn)
  3  do not send / a check failed
  1  Keel could not run (bad input, RPC down)

Nothing here signs or sends a transaction. No private key is read.`;

const options = {
  sender: { type: "string" },
  to: { type: "string" },
  data: { type: "string" },
  fn: { type: "string" },
  args: { type: "string" },
  value: { type: "string" },
  "gas-limit": { type: "string" },
  "max-fee": { type: "string" },
  "max-priority-fee": { type: "string" },
  "payer-data": { type: "string" },
  nonce: { type: "string" },
  sponsor: { type: "string" },
  rpc: { type: "string" },
  "chain-id": { type: "string" },
  a: { type: "string" },
  b: { type: "string" },
  c: { type: "string" },
  selector: { type: "string" },
  "wrong-target": { type: "string" },
  json: { type: "boolean", default: false },
  help: { type: "boolean", short: "h", default: false },
};

const MARK = { pass: "✓", info: "·", warn: "!", refuse: "✗" };

function out(line = "") {
  process.stdout.write(`${line}\n`);
}

function fail(message) {
  process.stderr.write(`keel: ${message}\n`);
  process.exit(1);
}

function encodeCall(sig, rawArgs) {
  const signature = sig.startsWith("function ") ? sig : `function ${sig}`;
  const iface = new Interface([signature]);
  const fragment = iface.fragments[0];
  const args = rawArgs === undefined || rawArgs === "" ? [] : rawArgs.split(",").map((s) => s.trim());
  if (args.length !== fragment.inputs.length) fail(`${fragment.format()} takes ${fragment.inputs.length} argument(s); got ${args.length}.`);
  return iface.encodeFunctionData(fragment, args);
}

function printPreflight(result) {
  const q = result.quote;
  out(`${MARK[result.verdict === "send" ? "pass" : result.verdict]} ${result.title}`);
  out();
  for (const c of result.checks) {
    out(`  ${MARK[c.level]} ${c.message}`);
    if (c.fix && c.level !== "pass") out(`      fix: ${c.fix}`);
  }
  out();
  out(`  sender     ${q.sender}`);
  out(`  sponsor    ${q.sponsor}${result.sponsorDecision ? ` (${result.sponsorDecision.name})` : ""}`);
  out(`  call       ${q.to} ${q.selector ?? ""}`);
  out(`  gas limit  ${q.gasLimit}${q.suggestedGasLimit !== null ? `  (Keel suggests ${q.suggestedGasLimit})` : ""}`);
  out(`  max fee    ${gwei(q.maxFeePerGas)}${q.suggestedMaxFeePerGas ? `  (Keel suggests ${gwei(q.suggestedMaxFeePerGas)})` : ""}`);
  out(`  reserves   ${pros(q.reserveWei)}${q.remainingWei !== null ? ` of ${pros(q.remainingWei)}` : ""}`);
}

const EXIT = { send: 0, warn: 2, refuse: 3 };

async function cmdCheckRaw(provider, v, positionals) {
  const raw = positionals[0];
  if (!raw || !/^0x53[0-9a-fA-F]+$/.test(raw)) fail("check-raw needs a signed type 0x53 transaction, as hex starting 0x53.");
  const result = await preflightRaw(provider, raw, { sponsor: v.sponsor });
  if (v.json) out(toJson(result));
  else {
    printPreflight(result);
    out(`  envelope   ${result.envelope.hash}`);
  }
  return EXIT[result.verdict];
}

async function cmdPreflight(provider, v, sponsor) {
  if (!v.sender) fail("preflight needs --sender.");
  let to = v.to;
  if (!to) {
    const state = await readSponsorState(provider, sponsor, null);
    if (!state.allowedTarget) fail("This sponsor does not publish an allowed target. Pass --to.");
    to = state.allowedTarget;
  }
  const data = v.data ?? (v.fn ? encodeCall(v.fn, v.args) : "0x");
  const result = await preflight(provider, {
    sponsor,
    sender: v.sender,
    to,
    data,
    value: v.value === undefined ? 0n : BigInt(v.value),
    gasLimit: v["gas-limit"] === undefined ? undefined : BigInt(v["gas-limit"]),
    maxFeePerGas: v["max-fee"] === undefined ? undefined : parseUnits(v["max-fee"], "gwei"),
    maxPriorityFeePerGas: v["max-priority-fee"] === undefined ? undefined : parseUnits(v["max-priority-fee"], "gwei"),
    nonce: v.nonce === undefined ? undefined : BigInt(v.nonce),
    payerData: v["payer-data"],
  });

  if (v.json) out(toJson(result));
  else printPreflight(result);
  return EXIT[result.verdict];
}

function printAttribution(hash, receipt, a) {
  out(`${a.ok ? "✓" : "✗"} ${hash}`);
  out(`  ${a.headline}`);
  out(`  class      ${a.feeClass}${a.paidBy ? ` (paid by ${a.paidBy})` : ""}`);
  out(`  sender     ${receipt.from}  moved ${pros(a.senderDebitWei)}`);
  out(`  payer      ${receipt.payer ?? "none"}  budget moved ${a.budgetDebitWei === null ? "n/a" : pros(a.budgetDebitWei)}`);
  out(`  quoted     ${pros(a.quotedWei)}  (gasLimit ${receipt.gasLimit} × ${gwei(receipt.maxFeePerGas)})`);
  out(`  charged    ${pros(a.actualFeeWei)}  (gasUsed ${receipt.gasUsed} × ${gwei(receipt.effectiveGasPrice)})`);
  for (const c of a.checks) out(`  ${c.pass ? "✓" : "✗"} ${c.label}`);
  for (const n of a.notes) out(`  · ${n}`);
}

async function cmdInspect(provider, v, positionals, sponsor) {
  const hash = positionals[0];
  if (!hash || !/^0x[0-9a-fA-F]{64}$/.test(hash)) fail("inspect needs a transaction hash.");
  const { receipt, attribution } = await inspect(provider, hash, { sponsor });
  if (v.json) out(toJson({ receipt, attribution }));
  else printAttribution(hash, receipt, attribution);
  return attribution.ok ? 0 : 3;
}

async function cmdBudget(provider, v, positionals, sponsor) {
  if (positionals.length === 0) fail("budget needs at least one address.");
  const snap = await budgets(provider, sponsor, positionals);
  if (v.json) out(toJson(snap));
  else {
    out(`sponsor ${snap.sponsor} at block ${snap.block}${snap.paused ? " (PAUSED)" : ""}`);
    if (snap.vault) out(`  pool ${pros(snap.vault.lockedWei)} locked, gas price cap ${gwei(snap.vault.maxGasPriceWei)}`);
    if (snap.allowedTarget) out(`  pays for ${snap.allowedTarget} ${snap.allowedSelector}, gas limit ≤ ${snap.maxGasLimitPerTx}`);
    for (const r of snap.accounts) {
      out(`  ${r.account}  budget ${pros(r.remainingWei)}${r.granted === false ? " (never granted)" : ""}  balance ${pros(r.balanceWei)}  nonce ${r.nonce}`);
    }
  }
  return 0;
}

async function cmdBoundaries(provider, v, sponsor) {
  if (!v.a || !v.b || !v.c) fail("boundaries needs --a, --b and --c.");
  const report = await runBoundaries(provider, { sponsor, a: v.a, b: v.b, c: v.c, target: v.to, selector: v.selector, wrongTarget: v["wrong-target"] });
  if (v.json) out(toJson(report));
  else {
    out(`${report.ok ? "✓" : "✗"} ${report.passed}/${report.total} boundaries hold. Read-only: nothing was signed or sent.`);
    out(`  sponsor ${report.sponsor}, pays for ${report.target} ${report.selector}`);
    out(`  budgets  A ${pros(report.budgets.a)}  B ${pros(report.budgets.b)}  C ${pros(report.budgets.c)}`);
    out();
    for (const r of report.results) {
      const said = r.sponsorDecision ?? `willPay=${r.willPay}`;
      out(`  ${r.pass ? "✓" : "✗"} [${r.boundary}] ${r.title}`);
      out(`      sponsor: ${said} (expected ${r.expected})   keel: ${r.keelVerdict}`);
    }
  }
  return report.ok ? 0 : 3;
}

async function cmdProve(provider, v) {
  const rows = [];
  for (const p of PINNED) {
    const { receipt, attribution } = await inspect(provider, p.hash, { sponsor: CHALLENGE_SPONSOR });
    rows.push({ ...p, receipt, attribution, pass: attribution.ok && attribution.feeClass === p.expect });
  }
  const ok = rows.every((r) => r.pass);
  if (v.json) out(toJson({ ok, rows }));
  else {
    for (const r of rows) {
      out(`${r.pass ? "✓" : "✗"} ${r.label}: ${r.attribution.feeClass} (expected ${r.expect})`);
      out(`    ${ATLANTIC.explorer}/tx/${r.hash}`);
    }
    out(ok ? "PASS" : "FAIL");
  }
  return ok ? 0 : 3;
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs({ args: process.argv.slice(2), options, allowPositionals: true });
  } catch (error) {
    fail(error.message);
  }
  const { values: v, positionals } = parsed;
  const [command, ...rest] = positionals;
  if (v.help || !command) {
    out(HELP);
    return v.help ? 0 : 1;
  }
  const expectedChain = BigInt(v["chain-id"] ?? ATLANTIC.chainId);
  const provider = connect({ rpc: v.rpc ?? process.env.KEEL_RPC ?? ATLANTIC.rpc, chainId: expectedChain });
  const sponsor = getAddress(v.sponsor ?? CHALLENGE_SPONSOR);
  try {
    // staticNetwork means ethers never asks the node its chain id, so ask once here.
    const actualChain = BigInt(await provider.send("eth_chainId", []));
    if (actualChain !== expectedChain) fail(`the RPC is chain ${actualChain}, not ${expectedChain}. Fix --rpc or pass --chain-id.`);
    switch (command) {
      case "preflight":
        return await cmdPreflight(provider, v, sponsor);
      case "check-raw":
        return await cmdCheckRaw(provider, v, rest);
      case "inspect":
        return await cmdInspect(provider, v, rest, sponsor);
      case "budget":
        return await cmdBudget(provider, v, rest, sponsor);
      case "boundaries":
        return await cmdBoundaries(provider, v, sponsor);
      case "prove":
        return await cmdProve(provider, v);
      default:
        fail(`unknown command "${command}". Run keel --help.`);
    }
  } finally {
    provider.destroy();
  }
}

main().then(
  (code) => process.exit(code ?? 0),
  (error) => fail(error?.shortMessage ?? error?.message ?? String(error)),
);
